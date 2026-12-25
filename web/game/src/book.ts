// Isi Buku Utang: halaman tiap hantu, tanda temuan, dan coretan pemain.
import { ICONS, SKETCHES } from './icons';
import type { GuideGhost } from './protocol/GuideGhost';
import type { Snapshot } from './protocol/Snapshot';

export function drawing(source: string, className: string): HTMLElement {
  const holder = document.createElement('span');
  holder.className = className;
  // Hanya gambar tetap dari icons.ts, tidak pernah teks dari luar.
  holder.innerHTML = source;
  return holder;
}

function element(tag: string, text = '', className = ''): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  if (className) e.className = className;
  return e;
}

export function createBook(ghosts: GuideGhost[], onMark: () => void) {
  const crossed = new Set<string>();
  const pages = ghosts.map((ghost) => {
    const page = element('section', '', 'ghost');
    const title = element('h3', ghost.name);
    const list = element('ul');
    const rows = ghost.clues.map((clue) => {
      const row = element('li');
      const note = element('span', '', 'note');
      row.append(element('span', clue.observation, 'clue'), note);
      list.append(row);
      return { clue, row, note };
    });
    const tool = element('p', '', 'tool');
    tool.append(drawing(ICONS[ghost.tool] ?? '', 'icon'), element('span', `Usir dengan ${ghost.toolName.toLowerCase()}`));
    const words = element('div', '', 'words');
    words.append(title, list, tool);
    page.append(drawing(SKETCHES[ghost.name] ?? '', 'portrait'), words);
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => {
      if (!crossed.delete(ghost.name)) crossed.add(ghost.name);
      renderCross();
      onMark();
    });
    words.append(button);
    return { ghost, page, rows, button };
  });

  function renderCross() {
    for (const { ghost, page, button } of pages) {
      const out = crossed.has(ghost.name);
      page.dataset.crossed = String(out);
      button.textContent = out ? `Hapus coretan ${ghost.name}` : `Coret ${ghost.name}`;
    }
  }
  renderCross();

  return {
    pages: pages.map((p) => p.page),
    /** Malam ini hanya halaman hantu yang dikabarkan datang. `null` menampilkan semuanya. */
    limit(names: string[] | null) {
      for (const { ghost, page } of pages) page.hidden = names !== null && !names.includes(ghost.name);
    },
    /** Pembeli baru: coretan lama tidak berlaku lagi. */
    clear() {
      crossed.clear();
      renderCross();
    },
    /** Menandai petunjuk dari temuan pemain sendiri. Tidak menyimpulkan apa pun. */
    update(s: Snapshot) {
      for (const { rows } of pages) {
        for (const { clue, row, note } of rows) {
          const finding = s.findings.find((f) => f.check === clue.check);
          const state = !finding ? '' : finding.clue === clue.id ? 'found' : 'absent';
          if (row.dataset.state === state) continue;
          row.dataset.state = state;
          note.textContent = state === 'found' ? 'ditemukan' : state === 'absent' ? 'tidak ada' : '';
        }
      }
    },
  };
}
