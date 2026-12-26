//! Dugaan bot tentang satu pembeli, dihitung dari aturan game dan hasil pemeriksaan.

use sim::content::{Content, MIN_GHOST_CLUES};
use sim::night::Nature;
use sim::session::Session;
use std::collections::{BTreeMap, HashMap};

/// Biaya kecil per pemeriksaan, supaya bot berhenti jika pemeriksaan tidak menambah apa pun.
const CHECK_COST: f64 = 1e-4;
const EPSILON: f64 = 1e-9;

#[derive(Debug, Clone)]
struct Hypothesis {
    ghost: Option<String>,
    /// Pemeriksaan yang memberi petunjuk, beserta ID petunjuknya.
    clues: BTreeMap<String, String>,
    weight: f64,
}

pub enum Guess {
    Human,
    Ghost { id: String, certain: bool },
}

pub struct Belief {
    hypotheses: Vec<Hypothesis>,
    /// Pemeriksaan yang belum dilakukan.
    unchecked: Vec<String>,
    /// Pembeda rencana: hasil sejauh ini dan sisa pembeli yang diperhitungkan.
    key: String,
}

impl Belief {
    pub fn new(content: &Content, session: &Session, counts: bool) -> Self {
        let rules = &content.balance.night;
        let mut ghosts = rules.ghosts;
        let mut clean = rules.humans - rules.humans_with_clue;
        let mut with_clue = rules.humans_with_clue;
        if counts {
            for entry in session.journal() {
                match (&entry.nature, entry.clues.is_empty()) {
                    (Nature::Ghost(_), _) => ghosts -= 1,
                    (Nature::Human, true) => clean -= 1,
                    (Nature::Human, false) => with_clue -= 1,
                }
            }
        }

        let active: Vec<_> = rules
            .active_ghosts
            .iter()
            .filter_map(|id| content.ghost(id))
            .collect();
        let by_check = |ids: &[&String]| -> BTreeMap<String, String> {
            ids.iter()
                .filter_map(|id| content.clue(id))
                .map(|c| (c.check.clone(), c.id.clone()))
                .collect()
        };
        let mut hypotheses = vec![Hypothesis {
            ghost: None,
            clues: BTreeMap::new(),
            weight: f64::from(clean),
        }];
        let pool: Vec<&String> = content
            .clues
            .iter()
            .map(|c| &c.id)
            .filter(|id| active.iter().any(|g| g.clues.contains(id)))
            .collect();
        for id in &pool {
            hypotheses.push(Hypothesis {
                ghost: None,
                clues: by_check(&[id]),
                weight: f64::from(with_clue) / pool.len() as f64,
            });
        }
        for ghost in &active {
            let masks: Vec<u32> = (0..1u32 << ghost.clues.len())
                .filter(|m| m.count_ones() as usize >= MIN_GHOST_CLUES)
                .collect();
            for mask in &masks {
                let ids: Vec<_> = (0..ghost.clues.len())
                    .filter(|i| mask & (1 << i) != 0)
                    .map(|i| &ghost.clues[i])
                    .collect();
                hypotheses.push(Hypothesis {
                    ghost: Some(ghost.id.clone()),
                    clues: by_check(&ids),
                    weight: f64::from(ghosts) / (active.len() * masks.len()) as f64,
                });
            }
        }

        let findings = session.findings();
        hypotheses.retain(|h| {
            h.weight > 0.0
                && findings
                    .iter()
                    .all(|f| h.clues.get(&f.check) == f.clue.as_ref())
        });
        let mut seen: Vec<_> = findings
            .iter()
            .map(|f| format!("{}={}", f.check, f.clue.as_deref().unwrap_or("-")))
            .collect();
        seen.sort();
        Self {
            hypotheses,
            unchecked: rules
                .available_checks
                .iter()
                .filter(|c| !findings.iter().any(|f| &f.check == *c))
                .cloned()
                .collect(),
            key: format!(
                "{} {ghosts}/{clean}/{with_clue} {}",
                rules.active_ghosts.join("+"),
                seen.join(" ")
            ),
        }
    }

    pub fn guess(&self) -> Guess {
        let all: Vec<_> = self.hypotheses.iter().collect();
        let totals = totals(&all);
        let sum: f64 = totals.values().sum();
        let mut best = (None, 0.0);
        for (ghost, weight) in totals {
            if weight > best.1 + EPSILON {
                best = (ghost, weight);
            }
        }
        match best.0 {
            None => Guess::Human,
            Some(id) => Guess::Ghost {
                id: id.clone(),
                certain: best.1 >= sum - EPSILON,
            },
        }
    }
}

fn totals<'a>(hypotheses: &[&'a Hypothesis]) -> BTreeMap<Option<&'a String>, f64> {
    let mut totals = BTreeMap::new();
    for h in hypotheses {
        *totals.entry(h.ghost.as_ref()).or_insert(0.0) += h.weight;
    }
    totals
}

/// Mencari pemeriksaan berikutnya dengan menelusuri semua kemungkinan hasil.
#[derive(Default)]
pub struct Planner {
    known: HashMap<(String, usize, u32), Option<String>>,
}

impl Planner {
    /// `None` berarti pemeriksaan lagi tidak akan memperbaiki tebakan.
    pub fn next_check(
        &mut self,
        content: &Content,
        belief: &Belief,
        left: usize,
        time_ms: u32,
    ) -> Option<String> {
        let key = (belief.key.clone(), left, time_ms);
        if let Some(known) = self.known.get(&key) {
            return known.clone();
        }
        let all: Vec<_> = belief.hypotheses.iter().collect();
        let unchecked: Vec<_> = belief
            .unchecked
            .iter()
            .map(|c| (c, content.check_ms(c)))
            .collect();
        let choice = best(&all, &unchecked, left, time_ms).1.cloned();
        self.known.insert(key, choice.clone());
        choice
    }
}

/// Nilai terbaik (bobot tebakan benar dikurangi biaya) dan pemeriksaan pertamanya.
fn best<'a>(
    hypotheses: &[&Hypothesis],
    unchecked: &[(&'a String, u32)],
    left: usize,
    time_ms: u32,
) -> (f64, Option<&'a String>) {
    let totals = totals(hypotheses);
    let sum: f64 = totals.values().sum();
    let mut result = (totals.values().copied().fold(0.0, f64::max), None);
    if left == 0 || totals.len() <= 1 {
        return result;
    }
    for (check, cost_ms) in unchecked.iter().filter(|(_, cost)| *cost <= time_ms) {
        let mut outcomes: BTreeMap<Option<&String>, Vec<&Hypothesis>> = BTreeMap::new();
        for h in hypotheses {
            outcomes.entry(h.clues.get(*check)).or_default().push(h);
        }
        let rest: Vec<_> = unchecked
            .iter()
            .filter(|(c, _)| c != check)
            .copied()
            .collect();
        let value: f64 = outcomes
            .values()
            .map(|group| best(group, &rest, left - 1, time_ms - cost_ms).0)
            .sum::<f64>()
            - CHECK_COST * sum;
        if value > result.0 + EPSILON {
            result = (value, Some(check));
        }
    }
    result
}
