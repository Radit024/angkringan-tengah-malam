//! Jalannya satu malam: waktu, pemeriksaan, keputusan, akibat, dan jurnal.

use crate::content::{Content, Ghost, Stage};
use crate::night::{Customer, Nature, Night};
use crate::rng::Rng;
use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Action {
    /// Waktu nyata yang berlalu sejak aksi sebelumnya.
    Tick {
        ms: u32,
    },
    Inspect {
        check: String,
    },
    /// Menyalakan lagi petromaks yang dipadamkan angin.
    Relight,
    Serve,
    Refuse,
    Expel {
        tool: String,
    },
    /// Menutup hasil pemeriksaan, atau memanggil pembeli berikutnya setelah akibat tampil.
    Continue,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Phase {
    /// Menunggu pilihan pemain. Kesabaran berkurang.
    Waiting,
    /// Pemeriksaan berjalan. Kesabaran berkurang.
    Inspecting {
        check: String,
        remaining_ms: u32,
    },
    /// Petromaks sedang dinyalakan. Kesabaran berkurang.
    Relighting {
        remaining_ms: u32,
    },
    /// Hasil pemeriksaan terakhir tampil. Waktu berhenti.
    ShowingFinding,
    /// Akibat keputusan tampil. Waktu berhenti.
    ShowingOutcome,
    Finished(Ending),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Ending {
    NightOver,
    NerveGone,
}

/// Hasil satu pemeriksaan. `clue` kosong berarti tidak ada yang aneh.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Finding {
    pub check: String,
    pub clue: Option<String>,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Decision {
    Serve,
    Refuse,
    /// Kesabaran habis. Akibatnya sama dengan ditolak.
    TimedOut,
    Expel {
        tool: String,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Stats {
    pub money: i32,
    pub nerve: i32,
    pub reputation: i32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JournalClue {
    pub id: String,
    pub observation: String,
    /// Apakah pemain menemukannya sebelum memutuskan.
    pub found: bool,
    /// Penjelasan jika pembelinya manusia.
    pub human_reason: Option<String>,
}

/// Catatan satu pembeli, baru dibuat setelah keputusan.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JournalEntry {
    pub nature: Nature,
    pub decision: Decision,
    pub clues: Vec<JournalClue>,
    pub checks_done: u32,
    /// Perubahan yang benar-benar terjadi setelah batas 0-100 diterapkan.
    pub change: Stats,
    pub broken_tool: Option<String>,
    pub grudge: bool,
    /// Manusia dilayani, atau hantu ditolak maupun diusir dengan alat yang benar.
    pub correct: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ActionError {
    NotNow,
    UnknownCheck(String),
    AlreadyChecked(String),
    NotEnoughTime,
    UnknownTool(String),
    BrokenTool(String),
    TooDark(String),
    LampIsLit,
}

impl fmt::Display for ActionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotNow => write!(f, "aksi ini belum bisa dilakukan sekarang"),
            Self::UnknownCheck(id) => write!(f, "pemeriksaan \"{id}\" tidak tersedia"),
            Self::AlreadyChecked(id) => write!(f, "pemeriksaan \"{id}\" sudah dilakukan"),
            Self::NotEnoughTime => write!(f, "sisa kesabaran tidak cukup untuk pemeriksaan ini"),
            Self::UnknownTool(id) => write!(f, "alat \"{id}\" tidak dibawa"),
            Self::BrokenTool(id) => write!(f, "alat \"{id}\" sudah rusak"),
            Self::TooDark(id) => write!(f, "terlalu gelap untuk pemeriksaan \"{id}\""),
            Self::LampIsLit => write!(f, "petromaks masih menyala"),
        }
    }
}

impl std::error::Error for ActionError {}

#[derive(Debug, Clone, PartialEq)]
pub struct Session {
    content: Content,
    // Privat, supaya jati diri pembeli hanya bisa dibaca lewat jurnal.
    night: Night,
    current: usize,
    phase: Phase,
    patience_ms: u32,
    findings: Vec<Finding>,
    /// Sisa kesabaran saat angin memadamkan petromaks, untuk tiap pembeli.
    gusts: Vec<Option<u32>>,
    relit: bool,
    stats: Stats,
    broken_tools: Vec<String>,
    journal: Vec<JournalEntry>,
}

impl Session {
    pub fn new(content: Content, seed: u64) -> Self {
        let content = content.tonight(seed);
        let start = &content.balance.start;
        let night = Night::generate(&content, seed);
        let mut session = Self {
            gusts: gusts(&content, seed, night.customers.len()),
            relit: false,
            night,
            current: 0,
            phase: Phase::Waiting,
            patience_ms: content.balance.night.patience_seconds * 1000,
            findings: Vec::new(),
            stats: Stats {
                money: start.money,
                nerve: start.nerve,
                reputation: start.reputation,
            },
            broken_tools: Vec::new(),
            journal: Vec::new(),
            content,
        };
        session.glimpse();
        session
    }

    pub fn content(&self) -> &Content {
        &self.content
    }

    pub fn stage(&self) -> &Stage {
        self.content.stage(self.night.seed)
    }

    pub fn seed(&self) -> u64 {
        self.night.seed
    }

    pub fn phase(&self) -> &Phase {
        &self.phase
    }

    /// Nomor pembeli saat ini, mulai dari 0.
    pub fn customer_index(&self) -> usize {
        self.current
    }

    pub fn customer_count(&self) -> usize {
        self.night.customers.len()
    }

    pub fn patience_ms(&self) -> u32 {
        self.patience_ms
    }

    /// Petromaks padam karena angin dan belum dinyalakan lagi.
    pub fn lamp_out(&self) -> bool {
        !self.relit && self.gusts[self.current].is_some_and(|at| self.patience_ms <= at)
    }

    /// Petromaks sudah dinyalakan lagi, jadi angin tidak akan memadamkannya untuk pembeli ini.
    pub fn relit(&self) -> bool {
        self.relit
    }

    /// Lama menyalakan petromaks. Kosong jika malam ini tidak berangin.
    pub fn relight_ms(&self) -> Option<u32> {
        let gusts = self.content.effects.gusts.as_ref();
        gusts.map(|g| g.relight_seconds * 1000)
    }

    /// Banyaknya pemeriksaan yang dilakukan pemain, tanpa yang terbaca dari kabut.
    pub fn checks_done(&self) -> usize {
        self.findings.len() - usize::from(self.content.glimpse().is_some())
    }

    /// Hasil pemeriksaan pada pembeli saat ini.
    pub fn findings(&self) -> &[Finding] {
        &self.findings
    }

    pub fn stats(&self) -> Stats {
        self.stats
    }

    pub fn journal(&self) -> &[JournalEntry] {
        &self.journal
    }

    /// Alat yang dibawa malam ini, termasuk yang sudah rusak.
    pub fn tools(&self) -> impl Iterator<Item = &str> {
        let active = &self.content.balance.night.active_ghosts;
        self.content
            .ghosts
            .iter()
            .filter(|g| active.contains(&g.id))
            .map(|g| g.tool.as_str())
    }

    pub fn is_broken(&self, tool: &str) -> bool {
        self.broken_tools.iter().any(|t| t == tool)
    }

    /// Menjalankan satu aksi. Aksi yang ditolak tidak mengubah keadaan.
    pub fn apply(&mut self, action: &Action) -> Result<(), ActionError> {
        match action {
            Action::Tick { ms } => {
                self.tick(*ms);
                Ok(())
            }
            Action::Inspect { check } => self.inspect(check),
            Action::Relight => self.relight(),
            Action::Serve => self.decide(Decision::Serve),
            Action::Refuse => self.decide(Decision::Refuse),
            Action::Expel { tool } => {
                self.require_choice()?;
                if !self.tools().any(|t| t == tool) {
                    return Err(ActionError::UnknownTool(tool.clone()));
                }
                if self.is_broken(tool) {
                    return Err(ActionError::BrokenTool(tool.clone()));
                }
                self.decide(Decision::Expel { tool: tool.clone() })
            }
            Action::Continue => self.advance(),
        }
    }

    fn require_choice(&self) -> Result<(), ActionError> {
        match self.phase {
            Phase::Waiting | Phase::ShowingFinding => Ok(()),
            _ => Err(ActionError::NotNow),
        }
    }

    fn tick(&mut self, ms: u32) {
        match &mut self.phase {
            Phase::Waiting => {
                self.patience_ms = self.patience_ms.saturating_sub(ms);
                if self.patience_ms == 0 {
                    self.resolve(Decision::TimedOut);
                }
            }
            Phase::Inspecting {
                check,
                remaining_ms,
            } => {
                // Kelebihan waktu dibuang karena jam berhenti begitu hasilnya tampil.
                let spent = ms.min(*remaining_ms);
                *remaining_ms -= spent;
                self.patience_ms -= spent;
                if *remaining_ms == 0 {
                    let check = std::mem::take(check);
                    let finding = self.look(check);
                    self.findings.push(finding);
                    self.phase = Phase::ShowingFinding;
                }
            }
            Phase::Relighting { remaining_ms } => {
                let spent = ms.min(*remaining_ms);
                *remaining_ms -= spent;
                self.patience_ms -= spent;
                if *remaining_ms == 0 {
                    self.relit = true;
                    self.phase = Phase::Waiting;
                    // Jam tidak berhenti setelah lampu menyala, jadi sisa waktunya tetap dihitung.
                    self.tick(ms - spent);
                }
            }
            Phase::ShowingFinding | Phase::ShowingOutcome | Phase::Finished(_) => {}
        }
    }

    fn inspect(&mut self, check: &str) -> Result<(), ActionError> {
        self.require_choice()?;
        let rules = &self.content.balance.night;
        if !rules.available_checks.iter().any(|c| c == check) {
            return Err(ActionError::UnknownCheck(check.into()));
        }
        if self.findings.iter().any(|f| f.check == check) {
            return Err(ActionError::AlreadyChecked(check.into()));
        }
        if self.lamp_out() && self.content.needs_light(check) {
            return Err(ActionError::TooDark(check.into()));
        }
        let remaining_ms = self.content.check_ms(check);
        if remaining_ms > self.patience_ms {
            return Err(ActionError::NotEnoughTime);
        }
        self.phase = Phase::Inspecting {
            check: check.into(),
            remaining_ms,
        };
        Ok(())
    }

    fn relight(&mut self) -> Result<(), ActionError> {
        self.require_choice()?;
        let Some(remaining_ms) = self.relight_ms().filter(|_| self.lamp_out()) else {
            return Err(ActionError::LampIsLit);
        };
        if remaining_ms > self.patience_ms {
            return Err(ActionError::NotEnoughTime);
        }
        self.phase = Phase::Relighting { remaining_ms };
        Ok(())
    }

    /// Satu petunjuk yang sudah terbaca saat pembeli mendekat.
    fn glimpse(&mut self) {
        if let Some(check) = self.content.glimpse().map(String::from) {
            self.findings.push(self.look(check));
        }
    }

    fn look(&self, check: String) -> Finding {
        let clue = self
            .customer()
            .clues
            .iter()
            .filter_map(|id| self.content.clue(id))
            .find(|c| c.check == check);
        let text = match clue {
            Some(c) => c.observation.clone(),
            None => self
                .content
                .checks
                .iter()
                .find(|c| c.id == check)
                .map(|c| c.clear_text.clone())
                .unwrap_or_default(),
        };
        Finding {
            clue: clue.map(|c| c.id.clone()),
            text,
            check,
        }
    }

    fn customer(&self) -> &Customer {
        &self.night.customers[self.current]
    }

    fn decide(&mut self, decision: Decision) -> Result<(), ActionError> {
        self.require_choice()?;
        self.resolve(decision);
        Ok(())
    }

    fn resolve(&mut self, decision: Decision) {
        let effects = &self.content.balance.effects;
        let customer = self.customer();
        let ghost: Option<&Ghost> = match &customer.nature {
            Nature::Human => None,
            Nature::Ghost(id) => self.content.ghost(id),
        };

        let (mut money, mut nerve, mut reputation) = (0, 0, 0);
        let mut broken_tool = None;
        let mut grudge = false;
        match (&decision, ghost) {
            (Decision::Serve, None) => {
                money = self.content.pay_for(self.stats.reputation);
                reputation = effects.serve_human_reputation;
            }
            (Decision::Serve, Some(_)) => nerve = effects.serve_ghost_nerve,
            (Decision::Refuse | Decision::TimedOut, None) => {
                reputation = effects.refuse_human_reputation;
            }
            (Decision::Refuse | Decision::TimedOut, Some(_)) => grudge = true,
            (Decision::Expel { tool }, None) => {
                reputation = effects.expel_human_reputation;
                broken_tool = Some(tool.clone());
            }
            (Decision::Expel { tool }, Some(g)) if &g.tool == tool => {
                money = effects.right_tool_money;
            }
            (Decision::Expel { tool }, Some(_)) => {
                nerve = effects.wrong_tool_nerve;
                broken_tool = Some(tool.clone());
                grudge = true;
            }
        }
        let correct = match (&decision, ghost) {
            (Decision::Serve, None) | (Decision::Refuse, Some(_)) => true,
            (Decision::Expel { .. }, Some(_)) => broken_tool.is_none(),
            _ => false,
        };

        let clues = customer
            .clues
            .iter()
            .filter_map(|id| self.content.clue(id))
            .map(|c| JournalClue {
                id: c.id.clone(),
                observation: c.observation.clone(),
                found: self.findings.iter().any(|f| f.clue.as_ref() == Some(&c.id)),
                human_reason: ghost.is_none().then(|| c.human_reason.clone()),
            })
            .collect();

        let before = self.stats;
        let after = Stats {
            money: before.money + money,
            nerve: (before.nerve + nerve).clamp(0, 100),
            reputation: (before.reputation + reputation).clamp(0, 100),
        };
        let entry = JournalEntry {
            nature: customer.nature.clone(),
            decision,
            clues,
            checks_done: self.checks_done() as u32,
            change: Stats {
                money: after.money - before.money,
                nerve: after.nerve - before.nerve,
                reputation: after.reputation - before.reputation,
            },
            broken_tool: broken_tool.clone(),
            grudge,
            correct,
        };
        self.stats = after;
        self.broken_tools.extend(broken_tool);
        self.journal.push(entry);
        self.phase = Phase::ShowingOutcome;
    }

    fn advance(&mut self) -> Result<(), ActionError> {
        match self.phase {
            Phase::ShowingFinding => self.phase = Phase::Waiting,
            Phase::ShowingOutcome if self.stats.nerve == 0 => {
                self.phase = Phase::Finished(Ending::NerveGone);
            }
            Phase::ShowingOutcome if self.current + 1 == self.night.customers.len() => {
                self.phase = Phase::Finished(Ending::NightOver);
            }
            Phase::ShowingOutcome => {
                self.current += 1;
                self.findings.clear();
                self.relit = false;
                self.glimpse();
                self.patience_ms = self.content.balance.night.patience_seconds * 1000;
                self.phase = Phase::Waiting;
            }
            _ => return Err(ActionError::NotNow),
        }
        Ok(())
    }
}

/// Kapan angin datang untuk tiap pembeli. Alirannya terpisah, jadi angin tidak membocorkan siapa pun.
fn gusts(content: &Content, seed: u64, customers: usize) -> Vec<Option<u32>> {
    let mut times = vec![None; customers];
    let Some(rules) = &content.effects.gusts else {
        return times;
    };
    let mut rng = Rng::stream(seed, "gusts");
    let [from, to] = rules.after_seconds.map(|s| s * 1000);
    for time in times.iter_mut().take(rules.customers as usize) {
        let after = from + rng.index((to - from + 1) as usize) as u32;
        *time = Some(content.balance.night.patience_seconds * 1000 - after);
    }
    rng.shuffle(&mut times);
    times
}
