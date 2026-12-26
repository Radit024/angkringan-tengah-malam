// Menerjemahkan nomor pembeli menjadi penampilan. Adegan hanya menerima nomor, seed, dan temuan pemain,
// jadi penampilan dan gerakan tidak mungkin membocorkan siapa pembelinya.
import type { Finding } from './protocol/Finding';
import { createStall, SPOTS } from './warung/stall.js';

type Tint = [number, number, number];
type Look = { kind: number; seed: number; cloth: Tint; scarf: Tint; skin: Tint };

const CLOTH: Tint[] = [[1, 1, 1], [1.35, 0.95, 0.7], [0.75, 1.05, 0.85], [0.8, 0.95, 1.35], [1.3, 0.8, 0.8], [0.65, 0.65, 0.7]];
const SCARF: Tint[] = [[1, 1, 1], [0.7, 0.95, 1.2], [0.8, 1.1, 0.8], [1.25, 1.05, 0.75]];
const SKIN: Tint[] = [[1, 1, 1], [0.86, 0.82, 0.8], [0.7, 0.65, 0.62]];

/** Banyaknya bentuk di warung/characters.js. */
const KINDS = 10;

/** Angka tetap dari seed dan nomor pembeli. */
function lookNumber(seed: string, customer: number) {
  let hash = 2166136261;
  for (const char of `${seed}/${customer}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  return (hash ^ (hash >>> 12)) >>> 0;
}

function look(seed: string, customer: number): Look {
  // Sepuluh bentuk dikocok sekali per malam, jadi tidak ada orang yang datang dua kali dalam delapan pembeli.
  const order = Array.from({ length: KINDS }, (_, i) => i);
  for (let i = KINDS - 1; i > 0; i--) {
    const j = lookNumber(`${seed}#bentuk`, i) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const kind = order[(customer - 1) % KINDS];
  const n = lookNumber(seed, customer);
  return {
    kind,
    seed: n % 997,
    cloth: CLOTH[(n >>> 3) % CLOTH.length],
    scarf: SCARF[(n >>> 9) % SCARF.length],
    skin: SKIN[(n >>> 15) % SKIN.length],
  };
}

export type Reaction = 'drink' | 'drinkGhost' | 'leave' | 'vanish';

export async function createScene(canvas: HTMLCanvasElement, emit: (name: string, place?: number) => void) {
  const stall = await createStall(canvas, emit);
  let current = '';
  let revealed = 0;
  return {
    /** Menampilkan pembeli bernomor ini. `null` mengosongkan bangku. Mengembalikan benar jika pembelinya baru. */
    showCustomer(seed: string, customer: number | null) {
      const id = customer === null ? '' : `${seed}/${customer}`;
      if (current === id) return false;
      current = id;
      revealed = 0;
      stall.show(customer === null ? null : look(seed, customer));
      return customer !== null;
    },
    /** Hanya menerima temuan pemain, jadi petunjuk tidak mungkin terlihat sebelum diperiksa. */
    showFindings(inspecting: string | null, findings: Finding[]) {
      stall.look(inspecting);
      for (const f of findings.slice(revealed)) stall.reveal(f.check, f.clue);
      revealed = findings.length;
    },
    react: (kind: Reaction) => stall.react(kind),
    stage: (id: string) => stall.stage(id),
    /** Petromaks padam karena angin, atau menyala lagi. */
    blow: (out: boolean) => stall.blow(out),
    /** Sosok samar pembeli berikutnya di dalam kabut. Bentuknya sama untuk semua orang. */
    queue: (waiting: boolean) => stall.queue(waiting),
    home: (on: boolean) => stall.home(on),
    switchLamp: () => stall.switchLamp(),
    boil: () => stall.boil(),
    placeName: (id: string) => stall.placeName(id),
    peering: () => stall.peering(),
    settle: () => stall.settle(),
    hover: (id: string | null) => stall.hover(id),
    radio: (on: boolean) => stall.radio(on),
    touch: (x: number, y: number): string | null => stall.touch(x, y),
    cover: (width: number) => stall.cover(width),
    point: (x: number, y: number) => stall.point(x, y),
    /** Letak benda untuk pemeriksaan ini di layar, atau null jika tidak ada bendanya. */
    place: (check: string) => (check === 'lamp' ? stall.placeName(check) : check in SPOTS ? stall.place(check as keyof typeof SPOTS) : null),
  };
}

/** Angka warna suara, dari sumber yang sama dengan penampilan. */
export const voiceOf = (seed: string, customer: number) => lookNumber(seed, customer) % 997;
