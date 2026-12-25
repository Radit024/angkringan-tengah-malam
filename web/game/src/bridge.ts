// Satu-satunya jalan dari tampilan ke simulasi di Rust.
import { invoke } from '@tauri-apps/api/core';
import type { Command } from './protocol/Command';
import type { GuideGhost } from './protocol/GuideGhost';
import type { Snapshot } from './protocol/Snapshot';

/** Seed kosong berarti dipilih acak. */
export const newGame = (seed?: string) => invoke<Snapshot>('new_game', { seed });

/** Melanjutkan jam setelah kartu pembuka malam ditutup. Waktu membacanya tidak dihitung. */
export const resume = () => invoke<Snapshot>('resume');

/** Panggil berkala selama bermain, karena ini juga yang menjalankan jam. */
export const poll = () => invoke<Snapshot>('poll');

export const act = (command: Command) => invoke<Snapshot>('act', { command });

export const guide = () => invoke<GuideGhost[]>('guide');
