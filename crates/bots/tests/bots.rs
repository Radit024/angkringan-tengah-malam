use bots::{Report, Strategy, measure};
use sim::content::Content;

const NIGHTS: u64 = 1_000;

fn report(strategy: Strategy) -> Report {
    measure(&Content::builtin().unwrap(), strategy, NIGHTS)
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

/// Setiap kelompok hantu, bukan hanya rata-ratanya, harus selalu bisa ditebak dalam batas waktu.
#[test]
fn every_ghost_set_can_be_read_within_the_patience_limit() {
    let content = Content::builtin().unwrap();
    for set in &content.balance.night.ghost_sets {
        let mut one = content.clone();
        one.balance.night.ghost_sets = vec![set.clone()];
        let r = measure(
            &one,
            Strategy::Best {
                max_checks: 5,
                counts: false,
            },
            300,
        );
        assert_eq!(r.perfect_nights, 100.0, "{set:?}");
    }
}
