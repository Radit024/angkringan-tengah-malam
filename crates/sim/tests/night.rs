use sim::content::{Content, Ghost};
use sim::night::{Customer, Nature, Night};
use sim::rng::Rng;
use std::collections::{BTreeMap, BTreeSet, HashSet};

const NIGHTS: u64 = 10_000;

fn content() -> Content {
    Content::builtin().unwrap()
}

/// Malam dengan pocong, genderuwo, dan tuyul saja, tanpa aturan stage.
fn trio() -> Content {
    let mut content = content();
    content.balance.night.ghost_sets =
        vec![["pocong", "genderuwo", "tuyul"].map(String::from).into()];
    for stage in &mut content.stages {
        stage.effects = Default::default();
    }
    content.tonight(0)
}

/// Memeriksa aturan keadilan langsung dari data, tanpa memakai kode pembuat malam.
fn check_fair(content: &Content, night: &Night) -> Result<(), String> {
    let rules = &content.balance.night;
    let active: Vec<&Ghost> = content
        .ghosts
        .iter()
        .filter(|g| rules.active_ghosts.contains(&g.id))
        .collect();
    let (mut humans, mut ghosts, mut humans_with_clue) = (0, 0, 0);

    for (i, customer) in night.customers.iter().enumerate() {
        let at = format!("seed {} pembeli {i}", night.seed);
        let clues: BTreeSet<_> = customer.clues.iter().collect();
        let checks: BTreeSet<_> = clues
            .iter()
            .filter_map(|id| content.clue(id))
            .map(|c| &c.check)
            .filter(|c| rules.available_checks.contains(c))
            .collect();
        if clues.len() != customer.clues.len() || checks.len() != clues.len() {
            return Err(format!("{at}: ada petunjuk yang tidak bisa ditemukan"));
        }
        match &customer.nature {
            Nature::Human => {
                humans += 1;
                humans_with_clue += u32::from(!clues.is_empty());
                if clues.len() > 1 {
                    return Err(format!("{at}: manusia punya {} petunjuk", clues.len()));
                }
                if !clues
                    .iter()
                    .all(|c| active.iter().any(|g| g.clues.contains(c)))
                {
                    return Err(format!("{at}: petunjuk manusia bukan milik hantu aktif"));
                }
            }
            Nature::Ghost(id) => {
                ghosts += 1;
                if clues.len() < 2 {
                    return Err(format!("{at}: hantu hanya punya {} petunjuk", clues.len()));
                }
                if 2 * rules.check_seconds > rules.patience_seconds {
                    return Err(format!("{at}: dua petunjuk tidak sempat ditemukan"));
                }
                // Setiap pasangan petunjuk harus menunjuk tepat satu jenis hantu.
                for a in &clues {
                    for b in clues.iter().filter(|b| *b > a) {
                        let matches: Vec<_> = active
                            .iter()
                            .filter(|g| g.clues.contains(a) && g.clues.contains(b))
                            .map(|g| &g.id)
                            .collect();
                        if matches != [id] {
                            return Err(format!("{at}: {a}+{b} menunjuk {matches:?}, bukan {id}"));
                        }
                    }
                }
            }
        }
    }
    if (humans, ghosts, humans_with_clue) != (rules.humans, rules.ghosts, rules.humans_with_clue) {
        return Err(format!(
            "seed {}: {humans} manusia, {ghosts} hantu, {humans_with_clue} manusia berpetunjuk",
            night.seed
        ));
    }
    Ok(())
}

fn describe(night: &Night) -> String {
    let one = |c: &Customer| {
        let who = match &c.nature {
            Nature::Human => "manusia",
            Nature::Ghost(id) => id,
        };
        format!("{who}:{}", c.clues.join("+"))
    };
    night
        .customers
        .iter()
        .map(one)
        .collect::<Vec<_>>()
        .join(" ")
}

#[test]
fn ten_thousand_nights_are_fair() {
    let all = content();
    let (mut sets, mut stages) = (BTreeMap::new(), BTreeMap::new());
    for seed in 0..NIGHTS {
        let content = all.clone().tonight(seed);
        check_fair(&content, &Night::generate(&content, seed)).unwrap();
        *sets
            .entry(content.balance.night.active_ghosts.join("+"))
            .or_insert(0) += 1;
        *stages.entry(all.stage(seed).id.clone()).or_insert(0) += 1;
    }
    // Setiap kelompok hantu dan setiap stage muncul kira-kira sama sering.
    for (counts, options) in [(sets, 9), (stages, 5)] {
        assert_eq!(counts.len(), options);
        let expected = NIGHTS as f64 / options as f64;
        assert!(
            counts
                .values()
                .all(|c| (f64::from(*c) - expected).abs() / expected < 0.15),
            "{counts:?}"
        );
    }
}

/// Stage tidak boleh menjadi petunjuk: tiap hantu sama seringnya di setiap stage.
#[test]
fn stage_says_nothing_about_ghosts() {
    let all = content();
    let mut seen: BTreeMap<(String, String), i32> = BTreeMap::new();
    for seed in 0..NIGHTS {
        let night = Night::generate(&all.clone().tonight(seed), seed);
        for customer in &night.customers {
            if let Nature::Ghost(id) = &customer.nature {
                *seen
                    .entry((all.stage(seed).id.clone(), id.clone()))
                    .or_insert(0) += 1;
            }
        }
    }
    assert_eq!(seen.len(), 25);
    // Dekat Makam memang punya tiga hantu, dan pemain diberi tahu. Yang dibandingkan jenisnya.
    for ((stage, _), n) in &mut seen {
        let effects = &all.stages.iter().find(|s| &s.id == stage).unwrap().effects;
        *n = *n * 6 / effects.ghosts.unwrap_or(all.balance.night.ghosts) as i32;
    }
    for id in &all.balance.night.active_ghosts {
        let counts: Vec<_> = seen
            .iter()
            .filter(|((_, g), _)| g == id)
            .map(|(_, n)| f64::from(*n))
            .collect();
        let average = counts.iter().sum::<f64>() / counts.len() as f64;
        assert!(
            counts.iter().all(|n| (n - average).abs() / average < 0.15),
            "{id}: {counts:?}"
        );
    }
}

#[test]
fn ten_thousand_nights_with_all_ghosts_are_fair() {
    let mut content = content();
    content.balance.night.active_ghosts = content.ghosts.iter().map(|g| g.id.clone()).collect();
    content.balance.night.available_checks = content.checks.iter().map(|c| c.id.clone()).collect();
    for seed in 0..NIGHTS {
        check_fair(&content, &Night::generate(&content, seed)).unwrap();
    }
}

#[test]
fn fairness_check_catches_unfair_nights() {
    let content = trio();
    let fair = Night::generate(&content, 1);
    let position = |human: bool| {
        fair.customers
            .iter()
            .position(|c| (c.nature == Nature::Human) == human)
            .unwrap()
    };
    let with_clues = |at: usize, clues: &[&str]| {
        let mut night = fair.clone();
        night.customers[at].clues = clues.iter().map(|c| c.to_string()).collect();
        check_fair(&content, &night).unwrap_err()
    };
    assert!(with_clues(position(true), &["T1", "T4"]).contains("manusia punya 2"));
    assert!(with_clues(position(true), &["T3"]).contains("bukan milik hantu aktif"));
    assert!(with_clues(position(false), &["T1"]).contains("hantu hanya punya 1"));
    assert!(with_clues(position(false), &["T1", "T2"]).contains("tidak bisa ditemukan"));
    assert!(with_clues(position(false), &["T5", "T6"]).contains("menunjuk"));
}

#[test]
fn same_seed_gives_same_night() {
    let content = content();
    let mut distinct = HashSet::new();
    for seed in 0..NIGHTS {
        let night = Night::generate(&content, seed);
        assert_eq!(night, Night::generate(&content, seed));
        distinct.insert(describe(&night));
    }
    assert!(
        distinct.len() > 9_000,
        "hanya {} malam berbeda",
        distinct.len()
    );
}

#[test]
fn choices_are_spread_evenly() {
    let content = trio();
    let mut kinds = BTreeMap::new();
    let mut ghost_sets = BTreeMap::new();
    let mut human_clues = BTreeMap::new();
    let mut positions = BTreeMap::new();
    for seed in 0..NIGHTS {
        for (i, c) in Night::generate(&content, seed).customers.iter().enumerate() {
            match &c.nature {
                Nature::Ghost(id) => {
                    *kinds.entry(id.clone()).or_insert(0) += 1;
                    *ghost_sets.entry(c.clues.join("+")).or_insert(0) += 1;
                    *positions.entry(i.to_string()).or_insert(0) += 1;
                }
                Nature::Human => {
                    for clue in &c.clues {
                        *human_clues.entry(clue.clone()).or_insert(0) += 1;
                    }
                }
            }
        }
    }
    for (name, counts, options) in [
        ("jenis hantu", kinds, 3),
        ("kombinasi petunjuk hantu", ghost_sets, 12),
        ("petunjuk manusia", human_clues, 6),
        ("posisi hantu", positions, 8),
    ] {
        assert_eq!(counts.len(), options, "{name}: {counts:?}");
        let expected = counts.values().sum::<i32>() as f64 / options as f64;
        for (key, count) in &counts {
            let off = (f64::from(*count) - expected).abs() / expected;
            assert!(
                off < 0.15,
                "{name} {key}: {count}, seharusnya sekitar {expected:.0}"
            );
        }
    }
}

#[test]
fn human_clue_rules_do_not_change_ghosts_or_order() {
    let base = content();
    let mut changed = base.clone();
    changed.balance.night.humans_with_clue = 1;
    for seed in 0..500 {
        let (a, b) = (
            Night::generate(&base, seed),
            Night::generate(&changed, seed),
        );
        for (x, y) in a.customers.iter().zip(&b.customers) {
            assert_eq!(x.nature, y.nature);
            if x.nature != Nature::Human {
                assert_eq!(x.clues, y.clues);
            }
        }
    }
}

/// Jika tes ini gagal, seed yang sudah dibagikan akan memberi malam yang berbeda.
#[test]
fn published_seeds_stay_the_same() {
    let mut rng = Rng::new(0);
    assert_eq!(
        [rng.next_u64(), rng.next_u64(), rng.next_u64()],
        [
            0xE220_A839_7B1D_CDAF,
            0x6E78_9E6A_A1B9_65F4,
            0x06C4_5D18_8009_454F
        ]
    );
    assert_eq!(
        describe(&Night::generate(&trio(), 2026)),
        "manusia: manusia:T4 tuyul:T1+T6+T9 manusia:T6 tuyul:T6+T9 manusia: manusia:T9 manusia:"
    );
    let tonight = content().tonight(2026);
    assert_eq!(
        format!(
            "{} | {} | {}",
            tonight.stage(2026).id,
            tonight.balance.night.active_ghosts.join("+"),
            describe(&Night::generate(&tonight, 2026))
        ),
        "hujan | kuntilanak+tuyul+si_kembar | manusia: manusia:T9 si_kembar:T1+T2+T8 manusia:T5 si_kembar:T2+T8 manusia: manusia:T6 manusia:"
    );
}
