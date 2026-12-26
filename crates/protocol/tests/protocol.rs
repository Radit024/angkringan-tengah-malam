use protocol::{Command, Game, MAX_STEP, Phase, Snapshot, guide};
use serde_json::{Value, json};
use sim::content::Content;
use std::collections::HashMap;
use std::time::Duration;

/// Selalu tiga hantu yang sama dan tanpa aturan stage, supaya tes aturan tidak bergantung pada undian malam.
fn content() -> Content {
    let mut content = Content::builtin().unwrap();
    content.balance.night.ghost_sets =
        vec![["pocong", "genderuwo", "tuyul"].map(String::from).into()];
    for stage in &mut content.stages {
        stage.effects = Default::default();
    }
    content.tonight(0)
}

fn inspect(game: &mut Game, check: &str) {
    game.act(Command::Inspect {
        check: check.into(),
    })
    .unwrap();
    for _ in 0..15 {
        game.advance(Duration::from_secs(1));
    }
}

/// Menunggu pembeli selesai berjalan ke bangku.
fn arrive(game: &mut Game) {
    for _ in 0..content().balance.night.arrival_seconds {
        game.advance(Duration::from_secs(1));
    }
}

/// Malam baru dengan pembeli pertama yang sudah duduk.
fn seated(seed: u64) -> Game {
    let mut game = Game::new(content(), seed);
    arrive(&mut game);
    game
}

fn json_of(snapshot: &Snapshot) -> Value {
    serde_json::to_value(snapshot).unwrap()
}

/// Dua pembeli yang hasil pemeriksaannya sama harus terlihat persis sama,
/// siapa pun mereka sebenarnya. Jika ada yang bocor, isinya akan berbeda.
#[test]
fn snapshot_never_reveals_who_the_customer_is() {
    let content = Content::builtin().unwrap();
    let mut seen: HashMap<String, Value> = HashMap::new();
    let mut arriving: HashMap<String, Value> = HashMap::new();
    let mut compared = 0;
    for seed in 0..2_000 {
        let mut game = Game::new(content.clone(), seed);
        let rumors = game.snapshot().rumors.join("+");
        let tonight = content.clone().tonight(seed);
        // Angin diundi terpisah dari pembeli. Tesnya ada di crates/sim/tests/stage.rs.
        if tonight.effects.gusts.is_some() {
            continue;
        }
        let rumors = format!("{} {rumors}", tonight.stage(seed).id);
        let checks: Vec<_> = tonight
            .balance
            .night
            .available_checks
            .iter()
            .filter(|c| tonight.glimpse() != Some(c))
            .collect();
        for customer in 0..content.balance.night.humans + content.balance.night.ghosts {
            // Selama berjalan pun tidak boleh ada yang berbeda.
            let mut walking = json_of(&game.snapshot());
            for past in ["seed", "journal", "stats"] {
                walking.as_object_mut().unwrap().remove(past).unwrap();
            }
            let first = arriving
                .entry(format!("{rumors} {customer} {}", walking["findings"]))
                .or_insert_with(|| walking.clone());
            assert_eq!(*first, walking, "seed {seed} pembeli {customer}");
            arrive(&mut game);
            for done in 0..=4 {
                if done > 0 {
                    inspect(&mut game, checks[done - 1]);
                }
                let mut view = json_of(&game.snapshot());
                let fields = view.as_object_mut().unwrap();
                // Seed adalah masukan pemain. Sisanya akibat dari pembeli sebelumnya.
                for past in ["seed", "journal", "stats"] {
                    fields.remove(past).unwrap();
                }
                let key = format!("{rumors} {customer} {}", fields["findings"]);
                let first = seen.entry(key).or_insert_with(|| view.clone());
                assert_eq!(*first, view, "seed {seed} pembeli {customer}");
                compared += 1;
            }
            assert_eq!(game.snapshot().journal.len() as u32, customer);
            game.act(Command::Refuse).unwrap();
            assert_eq!(game.snapshot().journal.len() as u32, customer + 1);
            game.act(Command::Continue).unwrap();
        }
    }
    assert!(
        seen.len() * 4 < compared,
        "terlalu sedikit yang dibandingkan: {} dari {compared}",
        seen.len()
    );
}

#[test]
fn snapshot_has_only_the_expected_fields() {
    let view = json_of(&Game::new(content(), u64::MAX).snapshot());
    let mut fields: Vec<_> = view
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    fields.sort_unstable();
    assert_eq!(
        fields,
        [
            "checks",
            "customerCount",
            "customerNumber",
            "findings",
            "journal",
            "lamp",
            "patienceMs",
            "patienceTotalMs",
            "phase",
            "rumors",
            "seed",
            "stage",
            "stats",
            "tools"
        ]
    );
    assert_eq!(view["seed"], "18446744073709551615");
    assert_eq!(
        view["phase"],
        json!({ "kind": "arriving", "remainingMs": 4_000 })
    );
    assert_eq!(view["checks"].as_array().unwrap().len(), 6);
    assert_eq!(view["tools"].as_array().unwrap().len(), 3);
}

#[test]
fn commands_use_the_agreed_json() {
    for (text, expected) in [
        (
            r#"{"kind":"inspect","check":"smell"}"#,
            Command::Inspect {
                check: "smell".into(),
            },
        ),
        (r#"{"kind":"relight"}"#, Command::Relight),
        (r#"{"kind":"serve"}"#, Command::Serve),
        (r#"{"kind":"refuse"}"#, Command::Refuse),
        (
            r#"{"kind":"expel","tool":"marble"}"#,
            Command::Expel {
                tool: "marble".into(),
            },
        ),
        (r#"{"kind":"continue"}"#, Command::Continue),
    ] {
        assert_eq!(serde_json::from_str::<Command>(text).unwrap(), expected);
    }
    // Tampilan tidak boleh mengatur waktu.
    assert!(serde_json::from_str::<Command>(r#"{"kind":"tick","ms":1}"#).is_err());
}

#[test]
fn clock_keeps_fractions_and_ignores_long_gaps() {
    let mut game = seated(1);
    for _ in 0..3_000 {
        game.advance(Duration::from_micros(333));
    }
    assert_eq!(game.snapshot().patience_ms, 55_000 - 999);
    game.advance(Duration::from_secs(3_600));
    assert_eq!(
        game.snapshot().patience_ms,
        55_000 - 999 - MAX_STEP.as_millis() as u32
    );
}

#[test]
fn checks_are_enabled_only_when_they_can_be_used() {
    let mut game = seated(1);
    let enabled = |game: &Game| {
        let view = game.snapshot();
        view.checks.iter().filter(|c| c.enabled).count()
    };
    assert_eq!(enabled(&game), 6);
    game.act(Command::Inspect {
        check: "shadow".into(),
    })
    .unwrap();
    assert!(matches!(game.snapshot().phase, Phase::Inspecting { .. }));
    assert_eq!(enabled(&game), 0);
    for _ in 0..10 {
        game.advance(Duration::from_secs(1));
    }
    assert_eq!(enabled(&game), 5);
    for check in ["steps", "smell", "voice", "salt"] {
        inspect(&mut game, check);
    }
    assert_eq!(enabled(&game), 0);
}

#[test]
fn guide_lists_every_ghost_and_rumors_name_three() {
    let content = Content::builtin().unwrap();
    let guide = guide(&content);
    let names: Vec<_> = guide.iter().map(|g| g.name.as_str()).collect();
    assert_eq!(
        names,
        ["Kuntilanak", "Pocong", "Genderuwo", "Tuyul", "Si Kembar"]
    );
    assert!(guide.iter().all(|g| g.clues.len() == 3));
    for seed in 0..200 {
        let view = Game::new(content.clone(), seed).snapshot();
        assert_eq!(view.rumors.len(), 3);
        assert!(view.rumors.iter().all(|r| names.contains(&r.as_str())));
        assert_eq!(view.tools.len(), 3);
        // Setiap petunjuk hantu malam ini punya tombolnya, dan tidak ada tombol yang sia-sia.
        let useful: std::collections::BTreeSet<_> = guide
            .iter()
            .filter(|g| view.rumors.contains(&g.name))
            .flat_map(|g| g.clues.iter().map(|c| c.check.clone()))
            .collect();
        let shown: std::collections::BTreeSet<_> =
            view.checks.iter().map(|c| c.id.clone()).collect();
        assert_eq!(useful, shown);
    }
}

#[test]
fn arrival_costs_no_patience_and_blocks_actions() {
    let mut game = Game::new(content(), 1);
    for customer in 0..2 {
        game.advance(Duration::from_millis(900));
        let view = game.snapshot();
        assert_eq!(view.customer_number, customer + 1);
        assert_eq!(
            view.phase,
            Phase::Arriving {
                remaining_ms: 3_100
            }
        );
        assert_eq!(view.patience_ms, 55_000);
        assert!(view.checks.iter().all(|c| !c.enabled));
        for command in [
            Command::Serve,
            Command::Refuse,
            Command::Continue,
            Command::Inspect {
                check: "shadow".into(),
            },
        ] {
            assert!(game.act(command).is_err());
        }
        // Kelebihan waktu setelah duduk mulai mengurangi kesabaran.
        for _ in 0..4 {
            game.advance(Duration::from_millis(900));
        }
        assert_eq!(game.snapshot().phase, Phase::Waiting);
        assert_eq!(game.snapshot().patience_ms, 55_000 - 500);
        game.act(Command::Refuse).unwrap();
        game.act(Command::Continue).unwrap();
    }
}

#[test]
fn dark_lamp_blocks_only_checks_that_need_light() {
    let mut content = Content::builtin().unwrap();
    content.stages.retain(|s| s.id == "bambu");
    let mut seen = 0;
    for seed in 0..20 {
        let mut game = Game::new(content.clone(), seed);
        arrive(&mut game);
        while !game.snapshot().lamp.unwrap().out && game.snapshot().patience_ms > 5_000 {
            game.advance(Duration::from_millis(500));
        }
        let view = game.snapshot();
        if !view.lamp.unwrap().out {
            continue;
        }
        seen += 1;
        assert!(view.lamp.unwrap().enabled);
        for check in &view.checks {
            let audible = ["smell", "voice", "story"].contains(&check.id.as_str());
            assert_eq!(check.enabled, audible, "{}", check.id);
        }
        game.act(Command::Relight).unwrap();
        assert_eq!(
            game.snapshot().phase,
            Phase::Relighting {
                remaining_ms: 3_000
            }
        );
        for _ in 0..3 {
            game.advance(Duration::from_secs(1));
        }
        let view = game.snapshot();
        assert!(!view.lamp.unwrap().out && view.checks.iter().all(|c| c.enabled));
    }
    assert!(seen > 3);
}

#[test]
fn a_clue_seen_through_the_fog_is_known_before_the_customer_sits() {
    let mut content = Content::builtin().unwrap();
    content.stages.retain(|s| s.id == "kabut");
    let mut game = Game::new(content, 5);
    for _ in 0..3 {
        let view = game.snapshot();
        assert!(matches!(view.phase, Phase::Arriving { .. }));
        assert_eq!(view.findings.len(), 1);
        arrive(&mut game);
        game.act(Command::Refuse).unwrap();
        assert_eq!(game.snapshot().journal.last().unwrap().checks_done, 0);
        game.act(Command::Continue).unwrap();
    }
}
