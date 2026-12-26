//! Memuat dan memvalidasi data di folder `content/`.

use crate::rng::Rng;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use std::collections::{BTreeMap, BTreeSet};
use std::fmt;

/// Batas petunjuk yang boleh sama antara dua hantu.
const MAX_SHARED_CLUES: usize = 1;
/// Petunjuk minimal yang harus bisa ditemukan dari satu hantu.
pub const MIN_GHOST_CLUES: usize = 2;

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Check {
    pub id: String,
    pub method: String,
    pub label: String,
    pub clear_text: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Clue {
    pub id: String,
    pub check: String,
    pub observation: String,
    pub human_reason: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Tool {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Ghost {
    pub id: String,
    pub name: String,
    pub clues: Vec<String>,
    pub tool: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Stage {
    pub id: String,
    pub name: String,
    pub intro: String,
    /// Aturan khusus stage ini, ditulis untuk pemain.
    pub rule: String,
    #[serde(default)]
    pub effects: StageEffects,
}

/// Yang berubah di satu stage. Yang kosong mengikuti `balance.toml`.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StageEffects {
    pub patience_seconds: Option<u32>,
    pub humans: Option<u32>,
    pub ghosts: Option<u32>,
    /// Ditambahkan ke bayaran tiap manusia.
    #[serde(default)]
    pub pay_bonus: i32,
    /// Lama pemeriksaan tertentu.
    #[serde(default)]
    pub check_seconds: BTreeMap<String, u32>,
    /// Pemeriksaan yang hasilnya langsung diketahui. Dipakai yang pertama tersedia malam itu.
    #[serde(default)]
    pub glimpse: Vec<String>,
    pub gusts: Option<Gusts>,
}

/// Angin yang memadamkan petromaks, paling banyak sekali per pembeli.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Gusts {
    pub customers: u32,
    pub after_seconds: [u32; 2],
    pub relight_seconds: u32,
    /// Pemeriksaan yang tidak bisa dimulai dalam gelap.
    pub needs_light: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Night {
    pub humans: u32,
    pub ghosts: u32,
    pub humans_with_clue: u32,
    pub active_ghosts: Vec<String>,
    /// Kelompok hantu yang boleh berkeliaran bersama. Satu kelompok diundi tiap malam.
    pub ghost_sets: Vec<Vec<String>>,
    pub available_checks: Vec<String>,
    pub patience_seconds: u32,
    pub check_seconds: u32,
    pub arrival_seconds: u32,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Start {
    pub money: i32,
    pub nerve: i32,
    pub reputation: i32,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Effects {
    pub serve_human_reputation: i32,
    pub refuse_human_reputation: i32,
    pub expel_human_reputation: i32,
    pub serve_ghost_nerve: i32,
    pub wrong_tool_nerve: i32,
    pub right_tool_money: i32,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PayTier {
    pub min_reputation: i32,
    pub money: i32,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Balance {
    pub night: Night,
    pub start: Start,
    pub effects: Effects,
    pub pay: Vec<PayTier>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ClueFile {
    checks: Vec<Check>,
    clues: Vec<Clue>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GhostFile {
    tools: Vec<Tool>,
    ghosts: Vec<Ghost>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StageFile {
    stages: Vec<Stage>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Content {
    pub checks: Vec<Check>,
    pub clues: Vec<Clue>,
    pub tools: Vec<Tool>,
    pub ghosts: Vec<Ghost>,
    pub stages: Vec<Stage>,
    pub balance: Balance,
    /// Aturan stage yang sedang berlaku. Diisi oleh [`Content::tonight`].
    pub effects: StageEffects,
}

/// Semua masalah yang ditemukan, supaya data bisa diperbaiki sekali jalan.
#[derive(Debug, Clone, PartialEq)]
pub struct ContentError {
    pub problems: Vec<String>,
}

impl fmt::Display for ContentError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "data game tidak valid:")?;
        for problem in &self.problems {
            write!(f, "\n- {problem}")?;
        }
        Ok(())
    }
}

impl std::error::Error for ContentError {}

fn read<T: DeserializeOwned>(file: &str, text: &str, problems: &mut Vec<String>) -> Option<T> {
    toml::from_str(text)
        .map_err(|e| problems.push(format!("{file}: {e}")))
        .ok()
}

impl Content {
    /// Data yang ikut dibuild bersama game.
    pub fn builtin() -> Result<Self, ContentError> {
        Self::parse(
            include_str!("../../../content/clues.toml"),
            include_str!("../../../content/ghosts.toml"),
            include_str!("../../../content/balance.toml"),
            include_str!("../../../content/stages.toml"),
        )
    }

    pub fn parse(
        clues: &str,
        ghosts: &str,
        balance: &str,
        stages: &str,
    ) -> Result<Self, ContentError> {
        let mut problems = Vec::new();
        let clues = read::<ClueFile>("clues.toml", clues, &mut problems);
        let ghosts = read::<GhostFile>("ghosts.toml", ghosts, &mut problems);
        let balance = read::<Balance>("balance.toml", balance, &mut problems);
        let stages = read::<StageFile>("stages.toml", stages, &mut problems);
        let (Some(c), Some(g), Some(balance), Some(s)) = (clues, ghosts, balance, stages) else {
            return Err(ContentError { problems });
        };
        let content = Content {
            checks: c.checks,
            clues: c.clues,
            tools: g.tools,
            ghosts: g.ghosts,
            stages: s.stages,
            balance,
            effects: StageEffects::default(),
        };
        content.validate(&mut problems);
        if problems.is_empty() {
            Ok(content)
        } else {
            Err(ContentError { problems })
        }
    }

    pub fn clue(&self, id: &str) -> Option<&Clue> {
        self.clues.iter().find(|c| c.id == id)
    }

    pub fn ghost(&self, id: &str) -> Option<&Ghost> {
        self.ghosts.iter().find(|g| g.id == id)
    }

    /// Stage untuk satu seed. Alirannya terpisah dari hantu, jadi tidak membocorkan apa pun.
    pub fn stage(&self, seed: u64) -> &Stage {
        &self.stages[Rng::stream(seed, "stage").index(self.stages.len())]
    }

    /// Data untuk satu malam: aturan stage, hantu yang diundi, dan pemeriksaan yang berguna untuk mereka.
    pub fn tonight(mut self, seed: u64) -> Self {
        self.effects = self.stage(seed).effects.clone();
        let (night, effects) = (&mut self.balance.night, &self.effects);
        night.patience_seconds = effects.patience_seconds.unwrap_or(night.patience_seconds);
        night.humans = effects.humans.unwrap_or(night.humans);
        night.ghosts = effects.ghosts.unwrap_or(night.ghosts);
        let sets = &self.balance.night.ghost_sets;
        if sets.is_empty() {
            return self;
        }
        let active = sets[Rng::stream(seed, "ghost-set").index(sets.len())].clone();
        let useful: BTreeSet<String> = active
            .iter()
            .filter_map(|id| self.ghost(id))
            .flat_map(|g| &g.clues)
            .filter_map(|id| self.clue(id))
            .map(|c| c.check.clone())
            .collect();
        let night = &mut self.balance.night;
        night.available_checks.retain(|c| useful.contains(c));
        night.active_ghosts = active;
        self
    }

    /// Bayaran satu manusia pada reputasi tertentu.
    pub fn pay_for(&self, reputation: i32) -> i32 {
        self.balance
            .pay
            .iter()
            .rev()
            .find(|t| reputation >= t.min_reputation)
            .map_or(0, |t| (t.money + self.effects.pay_bonus).max(0))
    }

    /// Lama satu pemeriksaan malam ini.
    pub fn check_ms(&self, check: &str) -> u32 {
        let usual = self.balance.night.check_seconds;
        self.effects.check_seconds.get(check).unwrap_or(&usual) * 1000
    }

    /// Pemeriksaan yang hasilnya sudah diketahui saat pembeli datang.
    pub fn glimpse(&self) -> Option<&str> {
        let available = &self.balance.night.available_checks;
        let mut options = self.effects.glimpse.iter();
        options.find(|c| available.contains(c)).map(String::as_str)
    }

    pub fn needs_light(&self, check: &str) -> bool {
        let gusts = self.effects.gusts.as_ref();
        gusts.is_some_and(|g| g.needs_light.iter().any(|c| c == check))
    }

    fn validate(&self, out: &mut Vec<String>) {
        self.validate_clues(out);
        self.validate_ghosts(out);
        self.validate_night(out);
        self.validate_stages(out);
        self.validate_numbers(out);
    }

    fn validate_clues(&self, out: &mut Vec<String>) {
        unique(
            "clues.toml: pemeriksaan",
            self.checks.iter().map(|c| &c.id),
            out,
        );
        unique(
            "clues.toml: petunjuk",
            self.clues.iter().map(|c| &c.id),
            out,
        );
        for c in &self.checks {
            let at = format!("clues.toml: pemeriksaan \"{}\"", c.id);
            filled(
                &at,
                &[
                    ("method", &c.method),
                    ("label", &c.label),
                    ("clear_text", &c.clear_text),
                ],
                out,
            );
            if !self.clues.iter().any(|clue| clue.check == c.id) {
                out.push(format!("{at} tidak dipakai petunjuk mana pun"));
            }
        }
        for c in &self.clues {
            let at = format!("clues.toml: petunjuk \"{}\"", c.id);
            filled(
                &at,
                &[
                    ("observation", &c.observation),
                    ("human_reason", &c.human_reason),
                ],
                out,
            );
            if !self.checks.iter().any(|k| k.id == c.check) {
                out.push(format!(
                    "{at} memakai pemeriksaan \"{}\" yang tidak ada",
                    c.check
                ));
            }
        }
    }

    fn validate_ghosts(&self, out: &mut Vec<String>) {
        unique("ghosts.toml: alat", self.tools.iter().map(|t| &t.id), out);
        unique("ghosts.toml: hantu", self.ghosts.iter().map(|g| &g.id), out);
        unique(
            "ghosts.toml: alat milik hantu",
            self.ghosts.iter().map(|g| &g.tool),
            out,
        );
        for t in &self.tools {
            filled(
                &format!("ghosts.toml: alat \"{}\"", t.id),
                &[("name", &t.name)],
                out,
            );
        }
        for (i, g) in self.ghosts.iter().enumerate() {
            let at = format!("ghosts.toml: hantu \"{}\"", g.id);
            filled(&at, &[("name", &g.name)], out);
            if !self.tools.iter().any(|t| t.id == g.tool) {
                out.push(format!("{at} memakai alat \"{}\" yang tidak ada", g.tool));
            }
            let clues: BTreeSet<_> = g.clues.iter().collect();
            if clues.len() != g.clues.len() {
                out.push(format!("{at} menulis petunjuk yang sama lebih dari sekali"));
            }
            if clues.len() < MIN_GHOST_CLUES {
                out.push(format!("{at} butuh minimal {MIN_GHOST_CLUES} petunjuk"));
            }
            let mut checks = BTreeSet::new();
            for id in &clues {
                match self.clue(id) {
                    None => out.push(format!("{at} memakai petunjuk \"{id}\" yang tidak ada")),
                    Some(c) if !checks.insert(&c.check) => out.push(format!(
                        "{at} punya dua petunjuk pada pemeriksaan \"{}\", padahal hanya satu yang bisa tampil",
                        c.check
                    )),
                    Some(_) => {}
                }
            }
            for other in &self.ghosts[i + 1..] {
                let shared: Vec<_> = clues
                    .iter()
                    .filter(|c| other.clues.contains(c))
                    .map(|c| c.as_str())
                    .collect();
                if shared.len() > MAX_SHARED_CLUES {
                    out.push(format!(
                        "{at} dan \"{}\" berbagi {} petunjuk ({}), maksimal {MAX_SHARED_CLUES}",
                        other.id,
                        shared.len(),
                        shared.join(", ")
                    ));
                }
            }
        }
    }

    fn validate_night(&self, out: &mut Vec<String>) {
        let n = &self.balance.night;
        unique("balance.toml: active_ghosts", n.active_ghosts.iter(), out);
        unique(
            "balance.toml: available_checks",
            n.available_checks.iter(),
            out,
        );
        for id in &n.available_checks {
            if !self.checks.iter().any(|c| &c.id == id) {
                out.push(format!(
                    "balance.toml: pemeriksaan \"{id}\" di available_checks tidak ada"
                ));
            }
        }
        if n.ghosts > 0 && n.active_ghosts.is_empty() {
            out.push("balance.toml: active_ghosts kosong, padahal malam ini ada hantu".into());
        }
        for id in &n.active_ghosts {
            let Some(ghost) = self.ghost(id) else {
                out.push(format!(
                    "balance.toml: hantu \"{id}\" di active_ghosts tidak ada"
                ));
                continue;
            };
            for clue in ghost.clues.iter().filter_map(|c| self.clue(c)) {
                if !n.available_checks.contains(&clue.check) {
                    out.push(format!(
                        "balance.toml: petunjuk \"{}\" milik \"{id}\" butuh pemeriksaan \"{}\" yang disembunyikan",
                        clue.id, clue.check
                    ));
                }
            }
        }
        if n.humans_with_clue > n.humans {
            out.push(format!(
                "balance.toml: humans_with_clue ({}) melebihi humans ({})",
                n.humans_with_clue, n.humans
            ));
        }
        if n.humans_with_clue > 0 && n.active_ghosts.is_empty() {
            out.push("balance.toml: petunjuk manusia diambil dari active_ghosts, tetapi daftarnya kosong".into());
        }
        if n.humans == 0 && n.ghosts == 0 {
            out.push("balance.toml: malam ini tidak punya pembeli".into());
        }
        if n.check_seconds == 0 {
            out.push("balance.toml: check_seconds harus lebih dari 0".into());
        } else if n.patience_seconds / n.check_seconds < MIN_GHOST_CLUES as u32 {
            out.push(format!(
                "balance.toml: patience_seconds hanya cukup untuk {} pemeriksaan, minimal {MIN_GHOST_CLUES}",
                n.patience_seconds / n.check_seconds
            ));
        }
    }

    fn validate_stages(&self, out: &mut Vec<String>) {
        unique("stages.toml: stage", self.stages.iter().map(|s| &s.id), out);
        if self.stages.is_empty() {
            out.push("stages.toml: butuh minimal satu stage".into());
        }
        for s in &self.stages {
            filled(
                &format!("stages.toml: stage \"{}\"", s.id),
                &[("name", &s.name), ("intro", &s.intro), ("rule", &s.rule)],
                out,
            );
            self.validate_effects(s, out);
        }
        let night = &self.balance.night;
        for (i, set) in night.ghost_sets.iter().enumerate() {
            let at = format!("balance.toml: ghost_sets baris {}", i + 1);
            unique(&at, set.iter(), out);
            if set.is_empty() {
                out.push(format!("{at} kosong"));
            }
            for id in set.iter().filter(|id| !night.active_ghosts.contains(id)) {
                out.push(format!(
                    "{at} memakai \"{id}\" yang tidak ada di active_ghosts"
                ));
            }
        }
    }

    fn validate_effects(&self, stage: &Stage, out: &mut Vec<String>) {
        let at = format!("stages.toml: stage \"{}\"", stage.id);
        let (e, night) = (&stage.effects, &self.balance.night);
        let patience = e.patience_seconds.unwrap_or(night.patience_seconds);
        let light = e.gusts.iter().flat_map(|g| &g.needs_light);
        for id in e.check_seconds.keys().chain(&e.glimpse).chain(light) {
            if !self.checks.iter().any(|c| &c.id == id) {
                out.push(format!("{at} memakai pemeriksaan \"{id}\" yang tidak ada"));
            }
        }
        if e.check_seconds.values().any(|s| *s == 0 || *s > patience) {
            out.push(format!("{at}: check_seconds harus 1 sampai {patience}"));
        }
        if patience < night.check_seconds * MIN_GHOST_CLUES as u32 {
            out.push(format!(
                "{at}: patience_seconds tidak cukup untuk {MIN_GHOST_CLUES} pemeriksaan"
            ));
        }
        let humans = e.humans.unwrap_or(night.humans);
        if humans < night.humans_with_clue {
            out.push(format!("{at}: humans kurang dari humans_with_clue"));
        }
        if let Some(g) = &e.gusts {
            let [from, to] = g.after_seconds;
            if g.customers > humans + e.ghosts.unwrap_or(night.ghosts) {
                out.push(format!("{at}: gusts.customers melebihi jumlah pembeli"));
            }
            if g.relight_seconds == 0 || from > to || to + g.relight_seconds >= patience {
                out.push(format!(
                    "{at}: angin harus datang sebelum waktu untuk menyalakan lampu habis"
                ));
            }
        }
    }

    fn validate_numbers(&self, out: &mut Vec<String>) {
        let (s, e) = (&self.balance.start, &self.balance.effects);
        for (name, ok, rule) in [
            ("start.money", s.money >= 0, "tidak boleh negatif"),
            ("start.nerve", (1..=100).contains(&s.nerve), "harus 1-100"),
            (
                "start.reputation",
                (0..=100).contains(&s.reputation),
                "harus 0-100",
            ),
            (
                "effects.serve_human_reputation",
                e.serve_human_reputation >= 0,
                "tidak boleh negatif",
            ),
            (
                "effects.refuse_human_reputation",
                e.refuse_human_reputation <= 0,
                "tidak boleh positif",
            ),
            (
                "effects.expel_human_reputation",
                e.expel_human_reputation <= 0,
                "tidak boleh positif",
            ),
            (
                "effects.serve_ghost_nerve",
                e.serve_ghost_nerve <= 0,
                "tidak boleh positif",
            ),
            (
                "effects.wrong_tool_nerve",
                e.wrong_tool_nerve <= 0,
                "tidak boleh positif",
            ),
            (
                "effects.right_tool_money",
                e.right_tool_money >= 0,
                "tidak boleh negatif",
            ),
        ] {
            if !ok {
                out.push(format!("balance.toml: {name} {rule}"));
            }
        }
        let pay = &self.balance.pay;
        if pay.first().map(|t| t.min_reputation) != Some(0) {
            out.push("balance.toml: baris pay pertama harus min_reputation = 0".into());
        }
        if !pay
            .windows(2)
            .all(|w| w[0].min_reputation < w[1].min_reputation)
        {
            out.push("balance.toml: min_reputation pada pay harus urut naik".into());
        }
        if pay.iter().any(|t| t.money < 0) {
            out.push("balance.toml: money pada pay tidak boleh negatif".into());
        }
    }
}

fn unique<'a>(at: &str, ids: impl Iterator<Item = &'a String>, out: &mut Vec<String>) {
    let mut seen = BTreeSet::new();
    for id in ids {
        if id.trim().is_empty() {
            out.push(format!("{at} punya id kosong"));
        } else if !seen.insert(id) {
            out.push(format!("{at} \"{id}\" ditulis lebih dari sekali"));
        }
    }
}

fn filled(at: &str, fields: &[(&str, &String)], out: &mut Vec<String>) {
    for (name, value) in fields {
        if value.trim().is_empty() {
            out.push(format!("{at}: {name} kosong"));
        }
    }
}
