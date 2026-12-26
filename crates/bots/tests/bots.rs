use bots::{Report, Strategy, measure};
use sim::content::Content;

const NIGHTS: u64 = 1_000;

/// Tanpa aturan stage, supaya hasilnya bisa dihitung tangan.
fn plain() -> Content {
    let mut content = Content::builtin().unwrap();
    for stage in &mut content.stages {
        stage.effects = Default::default();
    }
    content
}

fn report(strategy: Strategy) -> Report {
    measure(&plain(), strategy, NIGHTS)
}

fn best(max_checks: usize, counts: bool) -> Report {
    report(Strategy::Best { max_checks, counts })
}

#[test]
fn blind_strategies_match_hand_calculation() {
    let serve = report(Strategy::ServeAll);
    assert_eq!(
        (serve.correct, serve.money, serve.nerve, serve.reputation),
        (75.0, 80_000.0, 40.0, 62.0)
    );
    let refuse = report(Strategy::RefuseAll);
    assert_eq!(
        (
            refuse.correct,
            refuse.money,
            refuse.nerve,
            refuse.reputation
        ),
        (25.0, 20_000.0, 100.0, 26.0)
    );
}

#[test]
fn every_customer_can_be_read_within_the_patience_limit() {
    let r = best(5, false);
    assert_eq!(
        (
            r.correct,
            r.humans_served,
            r.ghosts_expelled,
            r.perfect_nights
        ),
        (100.0, 100.0, 100.0, 100.0)
    );
    assert!(r.checks <= 5.0);
}

#[test]
fn careful_play_beats_every_blind_strategy() {
    let careful = best(5, false);
    for blind in [Strategy::ServeAll, Strategy::RefuseAll, Strategy::ExpelAll] {
        let r = report(blind);
        assert!(
            careful.correct > r.correct && careful.money > r.money,
            "{blind:?}"
        );
    }
}

#[test]
fn more_information_never_hurts() {
    let results = [
        best(1, false),
        best(2, false),
        best(3, false),
        best(4, false),
        best(5, false),
    ];
    // Toleransi 1 poin untuk kebetulan pada contoh malam yang dipakai.
    assert!(
        results
            .windows(2)
            .all(|w| w[1].correct >= w[0].correct - 1.0),
        "{results:?}"
    );
    assert!(best(5, true).checks < best(5, false).checks);
}

#[test]
fn reports_are_repeatable() {
    let strategy = Strategy::RandomChecks(3);
    assert_eq!(report(strategy), report(strategy));
}

/// Setiap kelompok hantu di setiap stage, bukan hanya rata-ratanya, harus selalu bisa ditebak
/// dalam batas waktu. Main hati-hati juga harus lebih untung daripada asal melayani.
#[test]
fn every_ghost_set_can_be_read_in_every_stage() {
    let content = Content::builtin().unwrap();
    let careful = Strategy::Best {
        max_checks: 5,
        counts: false,
    };
    std::thread::scope(|scope| {
        for stage in &content.stages {
            let mut one = content.clone();
            one.stages = vec![stage.clone()];
            scope.spawn(move || {
                let serve = measure(&one, Strategy::ServeAll, 100);
                for set in &content_sets(&one) {
                    one.balance.night.ghost_sets = vec![set.clone()];
                    let r = measure(&one, careful, 200);
                    let at = format!("{} {set:?}", stage.id);
                    assert_eq!(r.perfect_nights, 100.0, "{at}");
                    assert!(r.money > serve.money && r.nerve > serve.nerve, "{at}");
                }
            });
        }
    });
}

fn content_sets(content: &Content) -> Vec<Vec<String>> {
    content.balance.night.ghost_sets.clone()
}
