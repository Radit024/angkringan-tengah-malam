//! Menyusun pembeli satu malam dari seed.

use crate::content::{Content, Ghost, MIN_GHOST_CLUES};
use crate::rng::Rng;

/// Jati diri pembeli. Tidak boleh dikirim ke tampilan sebelum pemain memutuskan.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Nature {
    Human,
    Ghost(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Customer {
    pub nature: Nature,
    /// ID petunjuk yang bisa ditemukan pada pembeli ini.
    pub clues: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Night {
    pub seed: u64,
    pub customers: Vec<Customer>,
}

impl Night {
    pub fn generate(content: &Content, seed: u64) -> Self {
        let rules = &content.balance.night;
        let active: Vec<&Ghost> = rules
            .active_ghosts
            .iter()
            .filter_map(|id| content.ghost(id))
            .collect();
        let human_pool: Vec<&str> = content
            .clues
            .iter()
            .map(|c| c.id.as_str())
            .filter(|id| active.iter().any(|g| g.clues.iter().any(|c| c == id)))
            .collect();

        let mut kinds = Rng::stream(seed, "ghost-kinds");
        let mut ghost_clues = Rng::stream(seed, "ghost-clues");
        let mut human_clues = Rng::stream(seed, "human-clues");

        let mut customers = Vec::new();
        for _ in 0..rules.ghosts {
            let ghost = active[kinds.index(active.len())];
            customers.push(Customer {
                nature: Nature::Ghost(ghost.id.clone()),
                clues: pick_ghost_clues(ghost, &mut ghost_clues),
            });
        }
        for i in 0..rules.humans {
            let clues = if i < rules.humans_with_clue {
                vec![human_pool[human_clues.index(human_pool.len())].to_string()]
            } else {
                Vec::new()
            };
            customers.push(Customer {
                nature: Nature::Human,
                clues,
            });
        }
        Rng::stream(seed, "order").shuffle(&mut customers);
        Self { seed, customers }
    }
}

/// Memilih merata dari semua kombinasi yang berisi minimal `MIN_GHOST_CLUES` petunjuk.
fn pick_ghost_clues(ghost: &Ghost, rng: &mut Rng) -> Vec<String> {
    let options: Vec<u32> = (0..1u32 << ghost.clues.len())
        .filter(|mask| mask.count_ones() as usize >= MIN_GHOST_CLUES)
        .collect();
    let mask = options[rng.index(options.len())];
    ghost
        .clues
        .iter()
        .enumerate()
        .filter(|(i, _)| mask & (1 << i) != 0)
        .map(|(_, id)| id.clone())
        .collect()
}
