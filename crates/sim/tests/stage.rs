//! Aturan khusus tiap stage.

use sim::content::Content;
use sim::night::{Nature, Night};
use sim::session::{Action, ActionError, Phase, Session};

/// Data game dengan satu stage saja.
fn only(stage: &str) -> Content {
    let mut content = Content::builtin().unwrap();
    content.stages.retain(|s| s.id == stage);
    assert_eq!(content.stages.len(), 1, "{stage}");
    content
}

fn inspect(check: &str) -> Action {
    Action::Inspect {
        check: check.into(),
    }
}

fn run(session: &mut Session, actions: &[Action]) {
    for action in actions {
        session
            .apply(action)
            .unwrap_or_else(|e| panic!("{action:?}: {e}"));
    }
}

/// Malam pertama di stage ini yang memakai semua pemeriksaan ini.
fn session_with(stage: &str, checks: &[&str]) -> Session {
    (0..1_000)
        .map(|seed| Session::new(only(stage), seed))
        .find(|s| {
            let available = &s.content().balance.night.available_checks;
            checks.iter().all(|c| available.iter().any(|a| a == c))
        })
        .unwrap()
}

/// Kalimat yang dibaca pemain harus menyebut angka yang benar-benar berlaku.
#[test]
fn rule_texts_match_the_numbers() {
    let content = Content::builtin().unwrap();
    let rule = |id: &str| content.stages.iter().find(|s| s.id == id).unwrap();
    let patience = |id: &str| rule(id).effects.patience_seconds.unwrap();
    let rupiah = |n: i32| format!("Rp{}.000", n.abs() / 1000);

    let jalan = rule("jalan");
    assert!(jalan.rule.contains(&format!("{} detik", patience("jalan"))));
    assert!(jalan.rule.contains(&rupiah(jalan.effects.pay_bonus)) && jalan.effects.pay_bonus < 0);
    let rain = rule("hujan");
    for check in ["voice", "steps"] {
        let seconds = rain.effects.check_seconds[check];
        assert!(rain.rule.contains(&format!("{seconds} detik")), "{check}");
    }
    assert!(
        rule("kabut")
            .rule
            .contains(&format!("{} detik", patience("kabut")))
    );
    let grave = rule("makam");
    assert_eq!(grave.effects.ghosts, Some(3));
    assert!(grave.rule.contains("tiga hantu") && content.balance.night.ghosts == 2);
    assert!(grave.rule.contains(&rupiah(grave.effects.pay_bonus)) && grave.effects.pay_bonus > 0);
    let gusts = rule("bambu").effects.gusts.as_ref().unwrap();
    assert!(
        rule("bambu")
            .rule
            .contains(&format!("{} detik", gusts.relight_seconds))
    );
    let mut in_dark: Vec<_> = content
        .checks
        .iter()
        .filter(|c| !gusts.needs_light.contains(&c.id))
        .map(|c| c.label.to_lowercase())
        .collect();
    in_dark.sort();
    assert_eq!(in_dark, ["bau", "cerita", "suara"]);
}

#[test]
fn quiet_road_gives_time_but_pays_less() {
    let session = Session::new(only("jalan"), 1);
    assert_eq!(session.patience_ms(), 65_000);
    assert_eq!(session.content().pay_for(50), 8_000);
}

#[test]
fn rain_changes_how_long_checks_take() {
    let mut session = session_with("hujan", &["voice", "steps", "smell"]);
    for (check, ms) in [("voice", 15_000), ("steps", 5_000), ("smell", 10_000)] {
        let before = session.patience_ms();
        run(&mut session, &[inspect(check), Action::Tick { ms: ms - 1 }]);
        assert!(matches!(session.phase(), Phase::Inspecting { .. }));
        run(&mut session, &[Action::Tick { ms: 1 }]);
        assert_eq!(session.phase(), &Phase::ShowingFinding);
        assert_eq!(before - session.patience_ms(), ms);
    }
}

#[test]
fn fog_shows_one_true_clue_for_every_customer() {
    for seed in 0..500 {
        let mut session = Session::new(only("kabut"), seed);
        let night = Night::generate(session.content(), seed);
        for customer in &night.customers {
            let known = session.findings().to_vec();
            assert_eq!(known.len(), 1);
            let expected = customer
                .clues
                .iter()
                .find(|id| session.content().clue(id).unwrap().check == known[0].check);
            assert_eq!(known[0].clue.as_ref(), expected);
            assert_eq!(
                session.apply(&inspect(&known[0].check)),
                Err(ActionError::AlreadyChecked(known[0].check.clone()))
            );
            run(&mut session, &[Action::Refuse, Action::Continue]);
            if session.stats().nerve == 0 {
                break;
            }
        }
    }
}

#[test]
fn graveyard_has_three_ghosts_and_pays_more() {
    let session = Session::new(only("makam"), 1);
    let night = Night::generate(session.content(), 1);
    let ghosts = night.customers.iter().filter(|c| c.nature != Nature::Human);
    assert_eq!((ghosts.count(), night.customers.len()), (3, 8));
    assert_eq!(session.content().pay_for(50), 14_000);
}

#[test]
fn wind_puts_the_lamp_out_once_for_four_customers() {
    for seed in 0..500 {
        let mut session = Session::new(only("bambu"), seed);
        let mut gusts = 0;
        for _ in 0..session.customer_count() {
            assert!(!session.lamp_out());
            assert_eq!(session.apply(&Action::Relight), Err(ActionError::LampIsLit));
            let mut waited = 0;
            while !session.lamp_out() && waited < 31 {
                run(&mut session, &[Action::Tick { ms: 1_000 }]);
                waited += 1;
            }
            if session.lamp_out() {
                gusts += 1;
                assert!((8..=30).contains(&waited), "{waited}");
                assert!(
                    session.apply(&inspect("shadow")).is_err(),
                    "bayangan tidak terlihat dalam gelap"
                );
                run(&mut session, &[Action::Relight, Action::Tick { ms: 3_000 }]);
                assert_eq!(session.phase(), &Phase::Waiting);
                run(&mut session, &[Action::Tick { ms: 5_000 }]);
                assert!(!session.lamp_out(), "angin hanya datang sekali");
            }
            run(&mut session, &[Action::Refuse, Action::Continue]);
        }
        assert_eq!(gusts, 4, "seed {seed}");
    }
}

/// Angin tidak boleh lebih sering datang pada hantu, dan waktunya tidak boleh berbeda.
#[test]
fn wind_says_nothing_about_ghosts() {
    let (mut windy, mut windy_ghosts, mut ghosts, mut customers) = (0, 0, 0, 0);
    let (mut human_time, mut ghost_time) = (0, 0);
    for seed in 0..4_000 {
        let mut session = Session::new(only("bambu"), seed);
        let night = Night::generate(session.content(), seed);
        for customer in &night.customers {
            let ghost = customer.nature != Nature::Human;
            let mut waited = 0;
            while !session.lamp_out() && waited < 31 {
                run(&mut session, &[Action::Tick { ms: 1_000 }]);
                waited += 1;
            }
            customers += 1;
            ghosts += u32::from(ghost);
            if session.lamp_out() {
                windy += 1;
                windy_ghosts += u32::from(ghost);
                *(if ghost {
                    &mut ghost_time
                } else {
                    &mut human_time
                }) += waited;
            }
            run(&mut session, &[Action::Refuse, Action::Continue]);
        }
    }
    let share = |part: u32, whole: u32| f64::from(part) / f64::from(whole);
    assert!((share(windy_ghosts, windy) - share(ghosts, customers)).abs() < 0.01);
    let times = (
        share(ghost_time, windy_ghosts),
        share(human_time, windy - windy_ghosts),
    );
    assert!((times.0 - times.1).abs() < 0.5, "{times:?}");
}

/// Besar langkah waktu tidak boleh mengubah hasil, juga saat angin datang dan lampu dinyalakan.
#[test]
fn tick_size_does_not_change_windy_nights() {
    let play = |step: u32| {
        let mut session = Session::new(only("bambu"), 3);
        for _ in 0..8 {
            for total in [30_000, 9_000] {
                for _ in 0..total / step {
                    run(&mut session, &[Action::Tick { ms: step }]);
                }
                let _ = session.apply(&Action::Relight);
            }
            run(&mut session, &[Action::Tick { ms: 3_000 }]);
            run(&mut session, &[Action::Refuse, Action::Continue]);
        }
        session
    };
    let expected = play(1_000);
    for step in [10, 50, 1_500, 3_000] {
        assert!(play(step) == expected, "langkah {step} ms");
    }
}
