//! Tipe data bersama antara simulasi dan tampilan.
//!
//! Semua yang ada di [`Snapshot`] boleh dilihat pemain saat itu juga. Jati diri
//! pembeli hanya keluar lewat jurnal, setelah keputusan dibuat.

mod game;

pub use game::{Game, MAX_STEP};

use serde::{Deserialize, Serialize};
use sim::content::Content;
use sim::night::Nature;
use sim::session::{self, Action, Session};
use ts_rs::TS;

/// Aksi pemain. Waktu tidak termasuk, karena dihitung di sisi Rust.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export)]
pub enum Command {
    Inspect { check: String },
    Relight,
    Serve,
    Refuse,
    Expel { tool: String },
    Continue,
}

impl From<Command> for Action {
    fn from(command: Command) -> Self {
        match command {
            Command::Inspect { check } => Action::Inspect { check },
            Command::Relight => Action::Relight,
            Command::Serve => Action::Serve,
            Command::Refuse => Action::Refuse,
            Command::Expel { tool } => Action::Expel { tool },
            Command::Continue => Action::Continue,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
#[ts(export)]
pub enum Phase {
    /// Pembeli berjalan ke bangku. Belum ada yang bisa dilakukan.
    Arriving {
        remaining_ms: u32,
    },
    Waiting,
    Inspecting {
        check: String,
        remaining_ms: u32,
    },
    Relighting {
        remaining_ms: u32,
    },
    ShowingFinding,
    ShowingOutcome,
    Finished {
        ending: Ending,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Ending {
    NightOver,
    NerveGone,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Stats {
    pub money: i32,
    pub nerve: i32,
    pub reputation: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Check {
    pub id: String,
    pub method: String,
    pub label: String,
    /// Lama pemeriksaan ini malam ini.
    pub duration_ms: u32,
    /// Bisa dipilih sekarang: belum dilakukan, waktunya cukup, cukup terang, dan bukan sedang menunggu.
    pub enabled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Finding {
    pub check: String,
    pub text: String,
    /// ID petunjuk yang ditemukan. Kosong jika tidak ada yang aneh.
    pub clue: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Tool {
    pub id: String,
    pub name: String,
    pub broken: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export)]
pub enum Decision {
    Serve,
    Refuse,
    TimedOut,
    Expel { tool: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JournalClue {
    pub id: String,
    pub observation: String,
    pub found: bool,
    pub human_reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JournalEntry {
    /// Nama hantu, atau kosong jika pembelinya manusia.
    pub ghost: Option<String>,
    pub decision: Decision,
    pub clues: Vec<JournalClue>,
    pub checks_done: u32,
    pub change: Stats,
    pub broken_tool: Option<String>,
    pub grudge: bool,
    pub correct: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Stage {
    pub id: String,
    pub name: String,
    pub intro: String,
    pub rule: String,
}

/// Petromaks di malam berangin.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Lamp {
    pub out: bool,
    pub relight_ms: u32,
    /// Bisa dinyalakan sekarang.
    pub enabled: bool,
}

/// Seluruh keadaan yang boleh dilihat pemain saat ini.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Snapshot {
    /// Teks, karena angka JavaScript tidak muat untuk seed 64-bit.
    pub seed: String,
    pub stage: Stage,
    /// Nama hantu yang mungkin datang malam ini, menurut urutan data.
    pub rumors: Vec<String>,
    /// Dimulai dari 1.
    pub customer_number: u32,
    pub customer_count: u32,
    pub phase: Phase,
    pub patience_ms: u32,
    pub patience_total_ms: u32,
    /// Kosong jika petromaks tidak bisa padam malam ini.
    pub lamp: Option<Lamp>,
    pub checks: Vec<Check>,
    pub findings: Vec<Finding>,
    pub tools: Vec<Tool>,
    pub stats: Stats,
    /// Satu catatan per pembeli yang sudah diputuskan, dari yang paling awal.
    pub journal: Vec<JournalEntry>,
}

/// Catatan Buku Utang tentang satu hantu. Yang mungkin datang malam ini ada di `Snapshot::rumors`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GuideGhost {
    pub name: String,
    pub tool: String,
    pub tool_name: String,
    pub clues: Vec<GuideClue>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GuideClue {
    pub id: String,
    pub check: String,
    pub observation: String,
}

/// Urutannya mengikuti data, tidak pernah mengikuti isi malam.
pub fn guide(content: &Content) -> Vec<GuideGhost> {
    let active = &content.balance.night.active_ghosts;
    content
        .ghosts
        .iter()
        .filter(|g| active.contains(&g.id))
        .map(|g| GuideGhost {
            name: g.name.clone(),
            tool: g.tool.clone(),
            tool_name: content
                .tools
                .iter()
                .find(|t| t.id == g.tool)
                .map_or_else(String::new, |t| t.name.clone()),
            clues: g
                .clues
                .iter()
                .filter_map(|id| content.clue(id))
                .map(|c| GuideClue {
                    id: c.id.clone(),
                    check: c.check.clone(),
                    observation: c.observation.clone(),
                })
                .collect(),
        })
        .collect()
}

impl From<session::Stats> for Stats {
    fn from(s: session::Stats) -> Self {
        Self {
            money: s.money,
            nerve: s.nerve,
            reputation: s.reputation,
        }
    }
}

impl Snapshot {
    pub fn of(session: &Session, arrival_ms: u32) -> Self {
        let content = session.content();
        let rules = &content.balance.night;
        let choosing = arrival_ms == 0
            && matches!(
                session.phase(),
                session::Phase::Waiting | session::Phase::ShowingFinding
            );
        let dark = session.lamp_out();
        let can_check = |id: &str| {
            choosing
                && session.patience_ms() >= content.check_ms(id)
                && !(dark && content.needs_light(id))
                && !session.findings().iter().any(|f| f.check == id)
        };

        Self {
            seed: session.seed().to_string(),
            stage: Stage {
                id: session.stage().id.clone(),
                name: session.stage().name.clone(),
                intro: session.stage().intro.clone(),
                rule: session.stage().rule.clone(),
            },
            rumors: content
                .ghosts
                .iter()
                .filter(|g| rules.active_ghosts.contains(&g.id))
                .map(|g| g.name.clone())
                .collect(),
            customer_number: session.customer_index() as u32 + 1,
            customer_count: session.customer_count() as u32,
            phase: match session.phase() {
                _ if arrival_ms > 0 => Phase::Arriving {
                    remaining_ms: arrival_ms,
                },
                session::Phase::Waiting => Phase::Waiting,
                session::Phase::Inspecting {
                    check,
                    remaining_ms,
                } => Phase::Inspecting {
                    check: check.clone(),
                    remaining_ms: *remaining_ms,
                },
                session::Phase::Relighting { remaining_ms } => Phase::Relighting {
                    remaining_ms: *remaining_ms,
                },
                session::Phase::ShowingFinding => Phase::ShowingFinding,
                session::Phase::ShowingOutcome => Phase::ShowingOutcome,
                session::Phase::Finished(ending) => Phase::Finished {
                    ending: match ending {
                        session::Ending::NightOver => Ending::NightOver,
                        session::Ending::NerveGone => Ending::NerveGone,
                    },
                },
            },
            patience_ms: session.patience_ms(),
            patience_total_ms: rules.patience_seconds * 1000,
            lamp: session.relight_ms().map(|relight_ms| Lamp {
                out: dark,
                relight_ms,
                enabled: choosing && dark && session.patience_ms() >= relight_ms,
            }),
            checks: content
                .checks
                .iter()
                .filter(|c| rules.available_checks.contains(&c.id))
                .map(|c| Check {
                    id: c.id.clone(),
                    method: c.method.clone(),
                    label: c.label.clone(),
                    duration_ms: content.check_ms(&c.id),
                    enabled: can_check(&c.id),
                })
                .collect(),
            findings: session
                .findings()
                .iter()
                .map(|f| Finding {
                    check: f.check.clone(),
                    text: f.text.clone(),
                    clue: f.clue.clone(),
                })
                .collect(),
            tools: session
                .tools()
                .filter_map(|id| content.tools.iter().find(|t| t.id == id))
                .map(|t| Tool {
                    id: t.id.clone(),
                    name: t.name.clone(),
                    broken: session.is_broken(&t.id),
                })
                .collect(),
            stats: session.stats().into(),
            journal: session
                .journal()
                .iter()
                .map(|e| journal_entry(content, e))
                .collect(),
        }
    }
}

fn journal_entry(content: &Content, entry: &session::JournalEntry) -> JournalEntry {
    JournalEntry {
        ghost: match &entry.nature {
            Nature::Human => None,
            Nature::Ghost(id) => content.ghost(id).map(|g| g.name.clone()),
        },
        decision: match &entry.decision {
            session::Decision::Serve => Decision::Serve,
            session::Decision::Refuse => Decision::Refuse,
            session::Decision::TimedOut => Decision::TimedOut,
            session::Decision::Expel { tool } => Decision::Expel { tool: tool.clone() },
        },
        clues: entry
            .clues
            .iter()
            .map(|c| JournalClue {
                id: c.id.clone(),
                observation: c.observation.clone(),
                found: c.found,
                human_reason: c.human_reason.clone(),
            })
            .collect(),
        checks_done: entry.checks_done,
        change: entry.change.into(),
        broken_tool: entry.broken_tool.clone(),
        grudge: entry.grudge,
        correct: entry.correct,
    }
}
