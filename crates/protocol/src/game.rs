//! Satu permainan yang sedang berjalan, beserta jamnya.

use crate::{Command, Snapshot};
use sim::content::Content;
use sim::session::{Action, ActionError, Session};
use std::time::Duration;

/// Waktu terbanyak yang dihitung dalam satu langkah. Jika tampilan macet atau
/// komputer tertidur, pembeli tidak langsung kehabisan kesabaran.
pub const MAX_STEP: Duration = Duration::from_secs(1);

pub struct Game {
    session: Session,
    /// Waktu yang belum genap satu milidetik.
    leftover: Duration,
    /// Sisa waktu pembeli berjalan ke bangku. Selama itu kesabarannya belum berkurang.
    arrival_ms: u32,
}

impl Game {
    pub fn new(content: Content, seed: u64) -> Self {
        let arrival_ms = content.balance.night.arrival_seconds * 1000;
        Self {
            session: Session::new(content, seed),
            leftover: Duration::ZERO,
            arrival_ms,
        }
    }

    pub fn snapshot(&self) -> Snapshot {
        Snapshot::of(&self.session, self.arrival_ms)
    }

    /// Memajukan jam sebanyak waktu yang berlalu sejak panggilan sebelumnya.
    pub fn advance(&mut self, elapsed: Duration) {
        let total = elapsed.min(MAX_STEP) + self.leftover;
        let ms = total.as_millis() as u32;
        self.leftover = total - Duration::from_millis(u64::from(ms));
        let walked = ms.min(self.arrival_ms);
        self.arrival_ms -= walked;
        // Tick tidak pernah ditolak.
        let _ = self.session.apply(&Action::Tick { ms: ms - walked });
    }

    pub fn act(&mut self, command: Command) -> Result<(), ActionError> {
        if self.arrival_ms > 0 {
            return Err(ActionError::NotNow);
        }
        let before = self.session.customer_index();
        self.session.apply(&command.into())?;
        if self.session.customer_index() != before {
            self.arrival_ms = self.session.content().balance.night.arrival_seconds * 1000;
        }
        Ok(())
    }
}
