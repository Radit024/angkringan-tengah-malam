// Mengubah data dari Rust menjadi kalimat untuk pemain.
import type { JournalEntry } from './protocol/JournalEntry';
import type { Snapshot } from './protocol/Snapshot';
import type { Stats } from './protocol/Stats';

const number = new Intl.NumberFormat('id-ID');

export const rupiah = (value: number) => `Rp${number.format(value)}`;

export const seconds = (ms: number) => `${Math.ceil(ms / 1000)} detik`;

const signed = (value: number, text: string) => `${value < 0 ? '-' : '+'}${text}`;

export function changes(change: Stats): string {
  const parts = [];
  if (change.money) parts.push(`Uang ${signed(change.money, rupiah(Math.abs(change.money)))}`);
  if (change.nerve) parts.push(`Nyali ${signed(change.nerve, String(Math.abs(change.nerve)))}`);
  if (change.reputation) {
    parts.push(`Reputasi ${signed(change.reputation, String(Math.abs(change.reputation)))}`);
  }
  return parts.join(', ') || 'Tidak ada perubahan';
}

export const who = (entry: JournalEntry) => entry.ghost ?? 'Manusia';

export function toolName(snapshot: Snapshot, id: string): string {
  return snapshot.tools.find((tool) => tool.id === id)?.name ?? id;
}

export function decision(snapshot: Snapshot, entry: JournalEntry): string {
  switch (entry.decision.kind) {
    case 'serve':
      return 'Dilayani';
    case 'refuse':
      return 'Ditolak';
    case 'timedOut':
      return 'Pergi karena terlalu lama menunggu';
    case 'expel':
      return `Diusir dengan ${toolName(snapshot, entry.decision.tool).toLowerCase()}`;
  }
}

export function verdict(entry: JournalEntry): string {
  if (entry.ghost === null) {
    if (entry.correct) return 'Tepat. Ia memang hanya ingin makan.';
    return 'Keliru. Ia tidak berbahaya.';
  }
  if (entry.decision.kind === 'serve') return 'Keliru. Anda melayani hantu.';
  if (entry.decision.kind === 'timedOut') return 'Terlambat. Ia pergi sebelum Anda memutuskan.';
  if (entry.decision.kind === 'refuse') return 'Aman, tetapi ia belum benar-benar pergi.';
  return entry.correct ? 'Tepat. Ia tidak akan kembali.' : 'Keliru. Alat ini tidak mempan padanya.';
}
