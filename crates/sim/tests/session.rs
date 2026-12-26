use sim::content::Content;
use sim::night::{Customer, Nature, Night};
use sim::rng::Rng;
use sim::session::{Action, ActionError, Decision, Ending, Phase, Session, Stats};

const SEED: u64 = 2026;

/// Selalu tiga hantu yang sama dan tanpa aturan stage, supaya tes aturan tidak bergantung pada undian malam.
fn content() -> Content {
    let mut content = Content::builtin().unwrap();
    content.balance.night.ghost_sets =
        vec![["pocong", "genderuwo", "tuyul"].map(String::from).into()];
    for stage in &mut content.stages {
        stage.effects = Default::default();
    }
    content.tonight(SEED)
}

fn inspect(check: &str) -> Action {
    Action::Inspect {
        check: check.into(),
    }
}

fn expel(tool: &str) -> Action {
    Action::Expel { tool: tool.into() }
}

fn tick(ms: u32) -> Action {
    Action::Tick { ms }
}

fn run(session: &mut Session, actions: &[Action]) {
    for action in actions {
        session
            .apply(action)
            .unwrap_or_else(|e| panic!("{action:?}: {e}"));
    }
}

fn is_human(customer: &Customer) -> bool {
    customer.nature == Nature::Human
}

/// Sesi baru yang sudah sampai pada pembeli pertama yang cocok.
/// Pembeli sebelumnya ditolak, jadi reputasi awalnya bisa sudah berubah.
fn at_customer(wanted: impl Fn(&Customer) -> bool) -> (Session, Customer) {
    let night = Night::generate(&content(), SEED);
    let at = night.customers.iter().position(wanted).unwrap();
    let mut session = Session::new(content(), SEED);
    for _ in 0..at {
        run(&mut session, &[Action::Refuse, Action::Continue]);
    }
    (session, night.customers[at].clone())
}

fn right_tool(customer: &Customer) -> String {
    let Nature::Ghost(id) = &customer.nature else {
        panic!("bukan hantu");
    };
    content().ghost(id).unwrap().tool.clone()
}

fn change(money: i32, nerve: i32, reputation: i32) -> Stats {
    Stats {
        money,
        nerve,
        reputation,
    }
}

#[test]
fn a_perfect_night_can_be_played_to_the_end() {
    let night = Night::generate(&content(), SEED);
    let mut session = Session::new(content(), SEED);
    for (i, customer) in night.customers.iter().enumerate() {
        assert_eq!(session.customer_index(), i);
        run(&mut session, &[inspect("shadow"), tick(10_000)]);
        let decision = if is_human(customer) {
            Action::Serve
        } else {
            expel(&right_tool(customer))
        };
        run(&mut session, &[decision, Action::Continue]);
    }
    assert_eq!(session.phase(), &Phase::Finished(Ending::NightOver));
    // 20.000 + 6 manusia x 10.000 + 2 hantu x 5.000, reputasi 50 + 6 x 2.
    assert_eq!(session.stats(), change(90_000, 100, 62));
    assert_eq!(session.journal().len(), 8);
    assert!(session.journal().iter().all(|e| e.correct && !e.grudge));
    assert_eq!(session.apply(&Action::Serve), Err(ActionError::NotNow));
}

#[test]
fn each_decision_has_the_documented_effect() {
    let human = is_human;
    let ghost = |c: &Customer| !is_human(c);
    let tool = right_tool(&at_customer(ghost).1);
    let wrong = ["scissors", "moringa", "marble"]
        .into_iter()
        .find(|t| *t != tool)
        .unwrap();

    let result = |on_human: bool, action: Action| {
        let (mut session, _) = if on_human {
            at_customer(human)
        } else {
            at_customer(ghost)
        };
        run(&mut session, &[action]);
        session.journal().last().unwrap().clone()
    };
    // (manusia?, aksi, perubahan, alat rusak, dendam, benar)
    for (on_human, action, expected, broken, grudge, correct) in [
        (true, Action::Serve, change(10_000, 0, 2), None, false, true),
        (true, Action::Refuse, change(0, 0, -4), None, false, false),
        (
            true,
            expel("marble"),
            change(0, 0, -10),
            Some("marble"),
            false,
            false,
        ),
        (false, Action::Serve, change(0, -30, 0), None, false, false),
        (false, Action::Refuse, change(0, 0, 0), None, true, true),
        (false, expel(&tool), change(5_000, 0, 0), None, false, true),
        (
            false,
            expel(wrong),
            change(0, -20, 0),
            Some(wrong),
            true,
            false,
        ),
    ] {
        let entry = result(on_human, action.clone());
        let label = format!("manusia={on_human} {action:?}");
        assert_eq!(entry.change, expected, "{label}");
        assert_eq!(entry.broken_tool.as_deref(), broken, "{label}");
        assert_eq!((entry.grudge, entry.correct), (grudge, correct), "{label}");
    }
}

#[test]
fn five_checks_fit_but_not_six() {
    let mut session = Session::new(content(), SEED);
    for check in ["shadow", "steps", "smell", "voice", "salt"] {
        run(&mut session, &[inspect(check), tick(10_000)]);
    }
    assert_eq!(session.patience_ms(), 5_000);
    assert_eq!(session.findings().len(), 5);
    assert_eq!(
        session.apply(&inspect("money")),
        Err(ActionError::NotEnoughTime)
    );
    run(&mut session, &[Action::Serve]);
}

#[test]
fn clock_stops_while_results_are_shown() {
    let mut session = Session::new(content(), SEED);
    run(&mut session, &[inspect("shadow"), tick(10_000)]);
    assert_eq!(session.phase(), &Phase::ShowingFinding);
    run(&mut session, &[tick(600_000)]);
    assert_eq!(session.patience_ms(), 45_000);
    run(&mut session, &[Action::Continue, tick(1_000)]);
    assert_eq!(session.patience_ms(), 44_000);
    run(&mut session, &[Action::Refuse, tick(600_000)]);
    assert_eq!(session.phase(), &Phase::ShowingOutcome);
    run(&mut session, &[Action::Continue]);
    assert_eq!(session.patience_ms(), 55_000);
    assert!(session.findings().is_empty());
}

#[test]
fn running_out_of_patience_counts_as_refusing() {
    let (mut session, _) = at_customer(is_human);
    run(&mut session, &[tick(54_999)]);
    assert_eq!(session.phase(), &Phase::Waiting);
    run(&mut session, &[tick(1)]);
    let entry = session.journal().last().unwrap();
    assert_eq!(entry.decision, Decision::TimedOut);
    assert_eq!(entry.change, change(0, 0, -4));

    let (mut session, _) = at_customer(|c| !is_human(c));
    run(&mut session, &[tick(60_000)]);
    let entry = session.journal().last().unwrap();
    assert!(entry.grudge && !entry.correct);
}

#[test]
fn findings_match_the_customer() {
    let content = content();
    let night = Night::generate(&content, SEED);
    let mut session = Session::new(content.clone(), SEED);
    for customer in &night.customers {
        for check in ["shadow", "steps", "smell", "voice", "money"] {
            run(&mut session, &[inspect(check), tick(10_000)]);
            let expected = customer
                .clues
                .iter()
                .find(|id| content.clue(id).unwrap().check == check);
            let finding = session.findings().last().unwrap();
            assert_eq!(finding.clue.as_ref(), expected);
            assert!(!finding.text.is_empty());
        }
        run(&mut session, &[Action::Refuse]);
        let entry = session.journal().last().unwrap();
        assert_eq!(entry.clues.len(), customer.clues.len());
        for clue in &entry.clues {
            // Garam satu-satunya yang tidak diperiksa.
            assert_eq!(clue.found, clue.id != "T7");
            assert_eq!(clue.human_reason.is_some(), is_human(customer));
        }
        run(&mut session, &[Action::Continue]);
    }
}

#[test]
fn invalid_actions_are_refused_without_side_effects() {
    let mut session = Session::new(content(), SEED);
    run(&mut session, &[inspect("shadow")]);
    let refuses = |session: &mut Session, action: Action, error: ActionError| {
        let before = session.clone();
        assert_eq!(session.apply(&action), Err(error));
        assert!(*session == before, "{action:?} mengubah keadaan");
    };
    refuses(&mut session, Action::Serve, ActionError::NotNow);
    refuses(&mut session, expel("marble"), ActionError::NotNow);
    refuses(&mut session, inspect("smell"), ActionError::NotNow);
    refuses(&mut session, Action::Continue, ActionError::NotNow);
    run(&mut session, &[tick(10_000)]);
    refuses(
        &mut session,
        inspect("shadow"),
        ActionError::AlreadyChecked("shadow".into()),
    );
    refuses(
        &mut session,
        inspect("story"),
        ActionError::UnknownCheck("story".into()),
    );
    refuses(
        &mut session,
        expel("nail"),
        ActionError::UnknownTool("nail".into()),
    );
}

#[test]
fn broken_tools_stay_broken_and_right_tools_can_be_reused() {
    let (mut session, _) = at_customer(is_human);
    run(&mut session, &[expel("marble"), Action::Continue]);
    assert!(session.is_broken("marble"));
    assert_eq!(
        session.apply(&expel("marble")),
        Err(ActionError::BrokenTool("marble".into()))
    );

    // Seed ini berisi dua Tuyul, jadi kelereng dipakai dua kali.
    let night = Night::generate(&content(), SEED);
    let mut session = Session::new(content(), SEED);
    for customer in &night.customers {
        let action = if is_human(customer) {
            Action::Serve
        } else {
            expel("marble")
        };
        run(&mut session, &[action, Action::Continue]);
    }
    assert!(!session.is_broken("marble"));
    assert_eq!(session.stats().money, 90_000);
}

#[test]
fn losing_all_nerve_ends_the_night() {
    let mut content = content();
    content.balance.start.nerve = 20;
    let mut session = Session::new(content, SEED);
    while !matches!(session.phase(), Phase::Finished(_)) {
        run(&mut session, &[Action::Serve, Action::Continue]);
    }
    assert_eq!(session.phase(), &Phase::Finished(Ending::NerveGone));
    assert_eq!(session.stats().nerve, 0);
    // Perubahan yang dicatat adalah yang benar-benar terjadi, bukan -30.
    assert_eq!(session.journal().last().unwrap().change.nerve, -20);
    assert!(session.journal().len() < session.customer_count());
}

#[test]
fn tick_size_does_not_change_the_result() {
    let play = |step: u32| {
        let mut session = Session::new(content(), SEED);
        let wait = |session: &mut Session, total: u32| {
            for _ in 0..total / step {
                run(session, &[tick(step)]);
            }
        };
        run(&mut session, &[inspect("smell")]);
        wait(&mut session, 12_000);
        run(&mut session, &[Action::Continue]);
        wait(&mut session, 3_000);
        run(&mut session, &[Action::Serve, Action::Continue]);
        wait(&mut session, 60_000);
        session
    };
    let expected = play(1_000);
    for step in [1, 10, 50, 3_000] {
        assert!(
            play(step) == expected,
            "hasil berbeda pada langkah {step} ms"
        );
    }
}

#[test]
fn random_play_is_repeatable_and_keeps_the_rules() {
    let content = content();
    let play = |seed: u64| {
        let mut rng = Rng::stream(seed, "test-player");
        let mut session = Session::new(content.clone(), seed);
        let mut steps = 0;
        while !matches!(session.phase(), Phase::Finished(_)) {
            let action = match rng.index(12) {
                0..4 => tick(rng.index(12_000) as u32),
                4..8 => inspect(&content.checks[rng.index(content.checks.len())].id),
                8 => Action::Serve,
                9 => Action::Refuse,
                10 => expel(&content.tools[rng.index(content.tools.len())].id),
                _ => Action::Continue,
            };
            let _ = session.apply(&action);
            let decided = matches!(session.phase(), Phase::ShowingOutcome | Phase::Finished(_));
            assert_eq!(
                session.journal().len(),
                session.customer_index() + usize::from(decided)
            );
            steps += 1;
            assert!(steps < 10_000, "seed {seed} tidak pernah selesai");
        }
        session
    };
    for seed in 0..2_000 {
        let session = play(seed);
        assert!(session == play(seed), "seed {seed} tidak konsisten");
        let (start, end) = (&content.balance.start, session.stats());
        let sum =
            |f: fn(&Stats) -> i32| session.journal().iter().map(|e| f(&e.change)).sum::<i32>();
        assert_eq!(end.money, start.money + sum(|c| c.money));
        assert_eq!(end.nerve, start.nerve + sum(|c| c.nerve));
        assert_eq!(end.reputation, start.reputation + sum(|c| c.reputation));
        assert!((0..=100).contains(&end.nerve) && (0..=100).contains(&end.reputation));
    }
}
