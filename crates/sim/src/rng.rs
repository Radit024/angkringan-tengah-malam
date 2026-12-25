//! Pengacak SplitMix64 milik sendiri, supaya seed yang sama tetap memberi
//! hasil yang sama setelah pustaka atau compiler diperbarui.

const GOLDEN_GAMMA: u64 = 0x9E37_79B9_7F4A_7C15;

#[derive(Debug, Clone)]
pub struct Rng {
    state: u64,
}

impl Rng {
    pub fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    /// Aliran acak terpisah per keperluan. Menambah undian pada satu aliran
    /// tidak menggeser hasil aliran lain.
    pub fn stream(seed: u64, purpose: &str) -> Self {
        // FNV-1a, karena hash bawaan Rust tidak dijamin sama antarversi.
        let label = purpose.bytes().fold(0xCBF2_9CE4_8422_2325_u64, |h, b| {
            (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01B3)
        });
        Self::new(Self::new(seed).next_u64() ^ label)
    }

    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(GOLDEN_GAMMA);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// Indeks acak merata pada `0..len`. `len` harus lebih dari 0.
    pub fn index(&mut self, len: usize) -> usize {
        assert!(len > 0, "tidak bisa memilih dari daftar kosong");
        let n = len as u64;
        // Buang sisa di ujung rentang agar tidak ada indeks yang lebih sering terpilih.
        let limit = u64::MAX - (u64::MAX % n + 1) % n;
        loop {
            let x = self.next_u64();
            if x <= limit {
                return (x % n) as usize;
            }
        }
    }

    pub fn shuffle<T>(&mut self, items: &mut [T]) {
        for i in (1..items.len()).rev() {
            items.swap(i, self.index(i + 1));
        }
    }
}
