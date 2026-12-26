//! Pemain otomatis untuk mengukur keseimbangan. Bot hanya memakai informasi
//! yang juga dilihat pemain: data game, hasil pemeriksaan, dan jurnal.

mod belief;

pub use belief::Planner;
use belief::{Belief, Guess};
use sim::content::Content;
use sim::night::Nature;
use sim::rng::Rng;
use sim::session::{Action, Decision, Phase, Session};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Strategy {
    ServeAll,
    RefuseAll,
    /// Mengusir semua dengan alat acak. Menolak jika semua alat sudah rusak.
    ExpelAll,
    /// Pemeriksaan acak, lalu menebak yang paling mungkin.
    RandomChecks(usize),
    /// Selalu tiga pemeriksaan pertama dari ROUTINE yang tersedia. Ada petunjuk berarti ditolak.
    SafeRoutine,
    /// Memilih pemeriksaan terbaik berdasarkan hasil sebelumnya.
    Best {
        max_checks: usize,
        /// Ikut menghitung sisa hantu dari jurnal malam itu.
        counts: bool,
    },
}

impl Strategy {
    pub const REPORT: [(&str, Strategy); 9] = [
        ("Layani semua", Strategy::ServeAll),
        ("Tolak semua", Strategy::RefuseAll),
        ("Usir semua", Strategy::ExpelAll),
        ("3 cek acak, lalu tebak", Strategy::RandomChecks(3)),
        ("5 cek acak, lalu tebak", Strategy::RandomChecks(5)),
        ("Rutinitas aman (3 cek)", Strategy::SafeRoutine),
        (
            "Terbaik, maks. 4 cek",
            Strategy::Best {
                max_checks: 4,
                counts: false,
            },
        ),
        (
            "Terbaik, maks. 5 cek",
            Strategy::Best {
                max_checks: 5,
                counts: false,
            },
        ),
        (
            "Terbaik + hitung hantu",
            Strategy::Best {
                max_checks: 5,
                counts: true,
            },
        ),
    ];
}

const ROUTINE: [&str; 5] = ["shadow", "smell", "steps", "voice", "story"];

/// Memainkan satu malam sampai selesai.
pub fn play(content: &Content, strategy: Strategy, planner: &mut Planner, seed: u64) -> Session {
    let mut rng = Rng::stream(seed, "bot");
    let mut session = Session::new(content.clone(), seed);
    // Hantu dan pemeriksaan yang berlaku malam ini, sama seperti yang tertulis di Buku Utang.
    let content = &session.content().clone();
    while !matches!(session.phase(), Phase::Finished(_)) {
        let decision = choose(content, strategy, planner, &mut session, &mut rng);
        act(&mut session, decision);
        act(&mut session, Action::Continue);
    }
    session
}

fn act(session: &mut Session, action: Action) {
    if let Err(e) = session.apply(&action) {
        panic!("bot melakukan aksi yang tidak sah, {action:?}: {e}");
    }
}

fn check(content: &Content, session: &mut Session, id: &str) {
    if session.lamp_out() && content.needs_light(id) {
        act(session, Action::Relight);
        let ms = session.relight_ms().expect("malam ini berangin");
        act(session, Action::Tick { ms });
    }
    act(session, Action::Inspect { check: id.into() });
    let ms = content.check_ms(id);
    act(session, Action::Tick { ms });
}

/// Memeriksa berurutan, melewati yang sudah terbaca dan yang tidak cukup waktunya.
fn check_all<'a>(
    content: &Content,
    session: &mut Session,
    ids: impl Iterator<Item = &'a str>,
    count: usize,
) {
    for id in ids {
        let known = session.findings().iter().any(|f| f.check == id);
        if session.checks_done() < count && !known && content.check_ms(id) <= time_left(session) {
            check(content, session, id);
        }
    }
}

/// Waktu untuk memeriksa. Di malam berangin, waktu menyalakan lampu disisihkan
/// karena pemain tidak tahu apakah angin masih akan datang.
fn time_left(session: &Session) -> u32 {
    let reserve = if session.relit() {
        None
    } else {
        session.relight_ms()
    };
    session.patience_ms().saturating_sub(reserve.unwrap_or(0))
}

fn choose(
    content: &Content,
    strategy: Strategy,
    planner: &mut Planner,
    session: &mut Session,
    rng: &mut Rng,
) -> Action {
    match strategy {
        Strategy::ServeAll => Action::Serve,
        Strategy::RefuseAll => Action::Refuse,
        Strategy::ExpelAll => {
            let tools: Vec<_> = session
                .tools()
                .filter(|t| !session.is_broken(t))
                .map(String::from)
                .collect();
            if tools.is_empty() {
                Action::Refuse
            } else {
                Action::Expel {
                    tool: tools[rng.index(tools.len())].clone(),
                }
            }
        }
        Strategy::RandomChecks(count) => {
            let mut checks = content.balance.night.available_checks.clone();
            rng.shuffle(&mut checks);
            check_all(content, session, checks.iter().map(String::as_str), count);
            decide(content, session, Belief::new(content, session, false))
        }
        Strategy::SafeRoutine => {
            let available = &content.balance.night.available_checks;
            let routine = ROUTINE
                .into_iter()
                .filter(|id| available.iter().any(|c| c == id));
            check_all(content, session, routine, 3);
            if session.findings().iter().any(|f| f.clue.is_some()) {
                Action::Refuse
            } else {
                Action::Serve
            }
        }
        Strategy::Best { max_checks, counts } => loop {
            let belief = Belief::new(content, session, counts);
            let left = max_checks - session.checks_done();
            match planner.next_check(content, &belief, left, time_left(session)) {
                Some(id) => check(content, session, &id),
                None => break decide(content, session, belief),
            }
        },
    }
}

/// Yakin hantu: usir. Curiga hantu tetapi belum pasti, atau alatnya rusak: tolak.
fn decide(content: &Content, session: &Session, belief: Belief) -> Action {
    match belief.guess() {
        Guess::Human => Action::Serve,
        Guess::Ghost { id, certain } => {
            let tool = &content.ghost(&id).expect("hantu ada di data").tool;
            if certain && !session.is_broken(tool) {
                Action::Expel { tool: tool.clone() }
            } else {
                Action::Refuse
            }
        }
    }
}

/// Rata-rata hasil satu cara bermain. Semua angka persen memakai skala 0-100.
#[derive(Debug, Clone, PartialEq)]
pub struct Report {
    pub correct: f64,
    pub humans_served: f64,
    pub ghosts_expelled: f64,
    pub ghosts_served: f64,
    pub perfect_nights: f64,
    pub checks: f64,
    pub money: f64,
    pub nerve: f64,
    pub reputation: f64,
}

pub fn measure(content: &Content, strategy: Strategy, nights: u64) -> Report {
    let mut planner = Planner::default();
    let (mut humans, mut ghosts, mut correct, mut perfect, mut checks) =
        (0u64, 0u64, 0u64, 0u64, 0u64);
    let (mut served_humans, mut served_ghosts, mut expelled) = (0u64, 0u64, 0u64);
    let (mut money, mut nerve, mut reputation) = (0i64, 0i64, 0i64);
    for seed in 0..nights {
        let session = play(content, strategy, &mut planner, seed);
        for entry in session.journal() {
            let served = entry.decision == Decision::Serve;
            if entry.nature == Nature::Human {
                humans += 1;
                served_humans += u64::from(served);
            } else {
                ghosts += 1;
                served_ghosts += u64::from(served);
                expelled +=
                    u64::from(matches!(entry.decision, Decision::Expel { .. }) && entry.correct);
            }
            correct += u64::from(entry.correct);
            checks += u64::from(entry.checks_done);
        }
        perfect += u64::from(session.journal().iter().all(|e| e.correct));
        let stats = session.stats();
        money += i64::from(stats.money);
        nerve += i64::from(stats.nerve);
        reputation += i64::from(stats.reputation);
    }
    let percent = |part: u64, whole: u64| 100.0 * part as f64 / whole as f64;
    let average = |sum: i64| sum as f64 / nights as f64;
    Report {
        correct: percent(correct, humans + ghosts),
        humans_served: percent(served_humans, humans),
        ghosts_expelled: percent(expelled, ghosts),
        ghosts_served: percent(served_ghosts, ghosts),
        perfect_nights: percent(perfect, nights),
        checks: checks as f64 / (humans + ghosts) as f64,
        money: average(money),
        nerve: average(nerve),
        reputation: average(reputation),
    }
}
