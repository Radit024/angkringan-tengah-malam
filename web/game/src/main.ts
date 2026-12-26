import { act, guide, newGame, poll, resume } from './bridge';
import { createBook, drawing } from './book';
import { ICONS, SKETCHES } from './icons';
import type { Command } from './protocol/Command';
import type { GuideGhost } from './protocol/GuideGhost';
import type { JournalEntry } from './protocol/JournalEntry';
import type { Snapshot } from './protocol/Snapshot';
import { createScene, voiceOf, type Reaction } from './scene';
import { createSound } from './sound';
import { changes, decision, rupiah, seconds, toolName, verdict, who } from './text';

const POLL_MS = 100;
const ALMOST_LEAVING_MS = 15_000;
/** Lama reaksi pembeli terlihat sebelum hasil keputusan dibuka. */
const REACTION_MS: Record<Reaction, number> = { drink: 2000, drinkGhost: 2500, leave: 2100, vanish: 1500 };

function get<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`elemen #${id} tidak ada`);
  return element as T;
}

function make(tag: string, text = '', children: Node[] = []): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = text;
  element.append(...children);
  return element;
}

/** Kartu pembuka: tempat malam ini dan hantu yang dikabarkan datang. Jam baru berjalan setelah kartunya ditutup. */
function openIntro(s: Snapshot) {
  get('intro-title').textContent = s.stage.name;
  get('intro-text').textContent = s.stage.intro;
  get('intro-rule').textContent = s.stage.rule;
  get('book-rule').textContent = `${s.stage.name}: ${s.stage.rule}`;
  get('intro-ghosts').replaceChildren(...s.rumors.map((name) => make('li', '', [drawing(SKETCHES[name] ?? '', 'portrait'), make('span', name)])));
  scene?.stage(s.stage.id);
  sound.place(s.stage.id);
  notebook?.limit(s.rumors);
  intro.showModal();
}
function closeIntro() {
  if (!intro.open) return;
  intro.close();
  sound.play('page');
  void request(resume);
}

/** Hanya menulis jika berubah, supaya pembaca layar tidak mengulang teks yang sama. */
function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

const startForm = get<HTMLFormElement>('start-form');
const seedInput = get<HTMLInputElement>('seed');
const startError = get('start-error');
const seedBox = get<HTMLDialogElement>('seed-box');
const seedError = get('seed-error');
const help = get<HTMLDialogElement>('help');
const patience = get<HTMLProgressElement>('patience');
const status = get('status');
const book = get<HTMLDialogElement>('book');
const outcome = get<HTMLDialogElement>('outcome');
const next = get<HTMLButtonElement>('next');
const intro = get<HTMLDialogElement>('intro');

const sound = createSound();
const mute = get<HTMLButtonElement>('mute');
let scene: Awaited<ReturnType<typeof createScene>> | null = null;
let view: Snapshot | null = null;
let failure = '';
let sent = 0;
let applied = 0;
let opening = 0;
let beatAt = Infinity;
let notebook: ReturnType<typeof createBook> | null = null;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

type Screen = 'start' | 'night' | 'result';

function showScreen(screen: Screen) {
  if (document.body.dataset.screen === screen) return;
  document.body.dataset.screen = screen;
  get('start').hidden = screen !== 'start';
  get('hud').hidden = screen !== 'night';
  get('night').hidden = screen !== 'night';
  get('result').hidden = screen !== 'result';
  if (screen !== 'night') book.close();
  scene?.home(screen === 'start');
  if (screen === 'start') renderHome(HINT, true);
  if (screen === 'start') notebook?.limit(null);
  get('book-rule').hidden = screen === 'start';
  if (screen !== 'night') scene?.blow(false);
  point(null);
  coverScene();
}

/** Halaman hasil menutupi sisi kiri, jadi warungnya digeser supaya tetap terlihat. */
function coverScene() {
  const screen = document.body.dataset.screen;
  document.body.dataset.flat = String(flat());
  const width = screen === 'result' ? get('result').offsetWidth : 0;
  scene?.cover(width < innerWidth ? width : 0);
}

/** Balasan bisa datang tidak berurutan, jadi balasan yang lebih lama diabaikan. */
async function request(send: () => Promise<Snapshot>): Promise<string | null> {
  const id = ++sent;
  try {
    const snapshot = await send();
    if (id > applied) {
      applied = id;
      failure = '';
      render(snapshot);
    }
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

async function perform(command: Command) {
  const error = await request(() => act(command));
  if (error) {
    failure = `Tidak bisa: ${error}.`;
    if (view) renderStatus(view);
  }
}

async function begin(seed: string) {
  startError.textContent = seedError.textContent = '';
  const error = await request(() => newGame(seed));
  if (!error) {
    seedBox.close();
    return;
  }
  const place = seedBox.open ? seedError : startError;
  place.textContent = `Warung belum bisa dibuka: ${error}.`;
  showScreen('start');
  if (seedBox.open) seedInput.focus();
}

function renderGuide(ghosts: GuideGhost[]) {
  notebook = createBook(ghosts, () => sound.play('scribble'));
  document.querySelector('#page-ghosts .guide')?.replaceChildren(...notebook.pages);
}

/** Isi tombol: ikon, nama, lalu catatan kecil. Tombol pintas digambar lewat CSS. */
function fillButton(button: HTMLElement, icon: string, text: string, key = '') {
  button.replaceChildren(drawing(ICONS[icon] ?? '', 'icon'), make('span', text), make('small'));
  if (key) button.dataset.key = key;
}

const inspect = (check: string) => () => void perform({ kind: 'inspect', check });
const relight = () => void perform({ kind: 'relight' });

/** Titik di warung untuk mouse. Letaknya sama untuk semua pembeli, jadi tidak membocorkan apa pun. */
const markers = new Map<string, HTMLButtonElement>();
function syncMarkers(s: Snapshot) {
  const holder = get('markers');
  const items = s.checks.map(({ id, label, enabled }) => ({ id, label, enabled, run: inspect(id) }));
  if (s.lamp) items.push({ id: 'lamp', label: 'Nyalakan', enabled: s.lamp.enabled, run: relight });
  for (const check of items) {
    let marker = markers.get(check.id);
    if (!marker) {
      if (!scene?.place(check.id)) continue;
      marker = document.createElement('button');
      marker.type = 'button';
      marker.tabIndex = -1;
      marker.dataset.check = check.id;
      marker.append(drawing(ICONS[check.id] ?? '', 'icon'), make('span', check.label, []));
      marker.addEventListener('click', check.run);
      marker.addEventListener('pointerenter', () => sound.play('hover'));
      markers.set(check.id, marker);
      holder.append(marker);
    }
    marker.hidden = !check.enabled;
  }
  // Pemeriksaan yang tidak berguna malam ini tidak punya titik.
  for (const [id, marker] of markers) if (!items.some((item) => item.id === id)) marker.hidden = true;
}

/** Menyorot pasangan titik dan tombolnya, supaya hubungan keduanya terlihat. */
function link(check: string | undefined) {
  for (const element of document.querySelectorAll<HTMLElement>('#markers button, #checks button')) {
    element.classList.toggle('linked', (element.dataset.check ?? element.dataset.id) === check);
  }
}
const checkUnder = (event: Event) => {
  const element = (event.target as Element).closest?.<HTMLElement>('#markers button, #checks button');
  return element?.dataset.check ?? element?.dataset.id;
};
document.addEventListener('pointerover', (event) => link(checkUnder(event)));
document.addEventListener('focusin', (event) => link(checkUnder(event)));

function placeMarkers() {
  requestAnimationFrame(placeMarkers);
  if (!scene) return;
  const screen = document.body.dataset.screen;
  if (screen === 'result') return;
  // Saat menunduk ke gelas, titiknya tidak lagi menempel pada benda apa pun.
  get('markers').style.visibility = screen === 'night' && scene.peering() ? 'hidden' : '';
  for (const [check, marker] of screen === 'night' ? markers : props) {
    const spot = marker.hidden ? null : screen === 'night' ? scene.place(check) : scene.placeName(check);
    if (spot) marker.style.translate = `${spot.x.toFixed(1)}px ${spot.y.toFixed(1)}px`;
  }
}

/** Menu di layar pembuka. Tiap tombol menempel pada bendanya, dan bendanya sendiri juga bisa diklik. */
const props = new Map<string, HTMLButtonElement>();
const HAUNTED = ['Gelap. Ada yang berdiri di jalan.', 'Ia sudah lebih dekat.', 'Ia sudah duduk di bangku Anda.'];
const HINT = 'Coba klik petromaksnya.';

function renderHome(note: string, lit: boolean) {
  setText(get('home-note'), note);
  document.body.dataset.lamp = lit ? 'lit' : 'out';
  props.get('lamp')?.setAttribute('aria-pressed', String(lit));
}

function switchLamp() {
  if (!scene) return;
  const { lit, stage } = scene.switchLamp();
  sound.play(lit ? 'lampOn' : 'lampOff');
  renderHome(lit ? 'Terang lagi. Tidak ada siapa-siapa.' : HAUNTED[stage ?? 0], lit);
}

function openBook() {
  if (document.body.dataset.screen === 'start') openTab(tabs[0]);
  else sound.play('page');
  book.showModal();
}

function openHelp() {
  sound.play('page');
  help.showModal();
}

function toggleSound() {
  sound.toggle();
  sound.play('tap');
  renderMute();
}

/** Menyorot satu benda: tombolnya menyala dan bendanya terangkat. */
let pointed: string | null = null;
function point(id: string | null) {
  if (pointed === id) return;
  pointed = id;
  scene?.hover(id);
  document.body.dataset.pointing = String(id !== null);
  for (const [name, button] of props) button.classList.toggle('linked', name === id);
  if (id) sound.play('hover');
}

function fillProps() {
  const items: [string, string, string, () => void][] = [
    ['lamp', 'Petromaks', '', switchLamp],
    ['kettle', 'Ceret', '', () => {
      scene?.boil();
      sound.play('whistle');
      setText(get('home-note'), 'Airnya mendidih. Tehnya siap.');
    }],
    ['book', 'Buku Utang', 'B', openBook],
    ['help', 'Cara bermain', '', openHelp],
    ['sound', '', 'M', toggleSound],
  ];
  for (const [id, name, key, run] of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.prop = id;
    fillButton(button, id, name, key);
    button.addEventListener('click', run);
    props.set(id, button);
  }
  get('props').append(...props.values());
}

const start = get('start');
start.addEventListener('pointermove', (event) => {
  const button = (event.target as Element).closest<HTMLElement>('#props button');
  const free = event.target === start || event.target === get('props');
  point(button?.dataset.prop ?? (free && !flat() ? (scene?.touch(event.clientX, event.clientY) ?? null) : null));
});
start.addEventListener('pointerleave', () => point(null));
start.addEventListener('click', (event) => {
  if ((event.target !== start && event.target !== get('props')) || flat()) return;
  const id = scene?.touch(event.clientX, event.clientY);
  if (id) props.get(id)?.click();
});
start.addEventListener('focusin', (event) => {
  const button = (event.target as Element).closest<HTMLElement>('#props button');
  if (!button || button.matches(':focus-visible')) point(button?.dataset.prop ?? null);
});

/** Tanpa adegan 3D atau di layar sempit, menu menjadi deretan tombol biasa. */
const flat = () => !scene || innerWidth <= 760;

/** Menampilkan perubahan angka di samping angkanya selama dua detik. */
function showChange(id: string, change: number, text: string) {
  const value = get(id);
  value.parentElement?.querySelector('.delta')?.remove();
  if (!change) return;
  const delta = make('span', `${change > 0 ? '+' : '-'}${text}`);
  delta.className = 'delta';
  delta.dataset.down = String(change < 0);
  delta.ariaHidden = 'true';
  value.after(delta);
  window.setTimeout(() => delta.remove(), 2200);
}

/** Tombol dibuat sekali per malam, lalu hanya diperbarui, supaya fokus keyboard tidak hilang. */
function syncButtons(container: HTMLElement, items: { id: string; text: string; note?: string; key?: string; progress?: number; enabled: boolean; run: () => void }[]) {
  const ids = items.map((item) => item.id).join();
  if (container.dataset.ids !== ids) {
    container.dataset.ids = ids;
    container.replaceChildren(
      ...items.map((item) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.id = item.id;
        fillButton(button, item.id, item.text, item.key);
        button.addEventListener('click', item.run);
        return button;
      }),
    );
  }
  items.forEach((item, i) => {
    const button = container.children[i] as HTMLButtonElement;
    setText(button.children[1] as HTMLElement, item.text);
    setText(button.children[2] as HTMLElement, item.note ?? '');
    button.dataset.odd = String(item.note === 'janggal');
    button.dataset.running = String(item.progress !== undefined);
    button.style.setProperty('--progress', String(item.progress ?? 0));
    button.disabled = !item.enabled;
  });
}

function renderStatus(s: Snapshot) {
  let text = 'Periksa pembeli, atau langsung putuskan.';
  if (s.phase.kind === 'arriving') {
    const seen = s.findings.at(-1);
    text = seen ? `Pembeli datang. Dari kabut sudah terbaca: ${seen.text}` : 'Pembeli datang.';
  } else if (s.phase.kind === 'showingOutcome') {
    const entry = s.journal.at(-1);
    if (entry) text = `${decision(s, entry)}.`;
  } else if (s.phase.kind === 'inspecting') {
    const check = s.phase.check;
    const label = s.checks.find((c) => c.id === check)?.label.toLowerCase();
    text = `Memeriksa ${label}...`;
  } else if (s.phase.kind === 'relighting') {
    text = 'Menyalakan petromaks...';
  } else if (s.phase.kind === 'showingFinding') {
    text = `${s.findings.at(-1)?.text} Waktu berhenti sampai Anda bertindak.`;
  } else if (s.lamp?.out) {
    text = 'Angin memadamkan petromaks. Nyalakan lagi, atau periksa yang tidak butuh cahaya.';
  } else if (s.patienceMs <= ALMOST_LEAVING_MS) {
    text = 'Pembeli hampir pergi.';
  } else if (markers.size && innerWidth > 760) {
    text = 'Klik titik di warung untuk memeriksa, atau langsung putuskan.';
  }
  setText(status, failure || text);
}

function renderNight(s: Snapshot) {
  const choosing = s.phase.kind === 'waiting' || s.phase.kind === 'showingFinding';
  setText(get('money'), rupiah(s.stats.money));
  setText(get('nerve'), String(s.stats.nerve));
  setText(get('reputation'), String(s.stats.reputation));
  setText(get('stage'), s.stage.name);
  setText(get('customer'), `Pembeli ${s.customerNumber} dari ${s.customerCount}`);
  setText(get('clock'), `Sabar ${seconds(s.patienceMs)}`);
  patience.max = s.patienceTotalMs;
  patience.value = s.patienceMs;
  const incense = get('incense');
  incense.style.setProperty('--left', String(s.patienceMs / s.patienceTotalMs));
  incense.dataset.low = String(s.patienceMs <= ALMOST_LEAVING_MS);
  setText(get('book-clock'), choosing && s.phase.kind === 'showingFinding' ? 'Waktu berhenti' : `Sabar ${seconds(s.patienceMs)}`);

  const phase = s.phase;
  const checks: Parameters<typeof syncButtons>[1] = s.checks.map((check, i) => {
      const running = phase.kind === 'inspecting' && phase.check === check.id;
      const done = s.findings.find((f) => f.check === check.id);
      return {
        id: check.id,
        text: check.label,
        note: done ? (done.clue ? 'janggal' : 'biasa') : seconds(running ? phase.remainingMs : check.durationMs),
        key: String(i + 1),
        progress: running ? 1 - phase.remainingMs / check.durationMs : undefined,
        enabled: check.enabled,
        run: inspect(check.id),
      };
    });
  if (s.lamp) {
    const running = phase.kind === 'relighting';
    checks.push({
      id: 'lamp',
      text: 'Petromaks',
      note: running ? seconds(phase.remainingMs) : s.lamp.out ? seconds(s.lamp.relightMs) : 'menyala',
      key: 'P',
      progress: running ? 1 - phase.remainingMs / s.lamp.relightMs : undefined,
      enabled: s.lamp.enabled,
      run: relight,
    });
  }
  syncButtons(get('checks'), checks);
  syncButtons(
    get('tools'),
    s.tools.map((tool) => ({
      id: tool.id,
      text: tool.name,
      note: tool.broken ? 'rusak' : '',
      enabled: choosing && !tool.broken,
      run: () => void perform({ kind: 'expel', tool: tool.id }),
    })),
  );
  get<HTMLButtonElement>('serve').disabled = !choosing;
  get<HTMLButtonElement>('refuse').disabled = !choosing;

  syncMarkers(s);
  notebook?.update(s);

  get('findings-panel').hidden = s.findings.length === 0;
  const findings = get('findings');
  if (findings.childElementCount !== s.findings.length) {
    findings.replaceChildren(
      ...s.findings.map((f) => {
        const label = s.checks.find((c) => c.id === f.check)?.label ?? f.check;
        const note = f.clue ? 'janggal' : 'biasa';
        const row = make('li', '', [drawing(ICONS[f.check] ?? '', 'icon'), make('strong', `${label}: ${note}`), make('span', f.text)]);
        row.dataset.odd = String(f.clue !== null);
        return row;
      }),
    );
  }
  renderStatus(s);
}

/** Reaksi ditampilkan setelah keputusan, jadi di sini jati diri pembeli boleh dipakai. */
function reactionTo(entry: JournalEntry): Reaction {
  if (entry.decision.kind === 'serve') return entry.ghost ? 'drinkGhost' : 'drink';
  return entry.decision.kind === 'expel' && entry.correct ? 'vanish' : 'leave';
}

function openOutcome(s: Snapshot) {
  opening = 0;
  renderOutcome(s);
  book.close();
  outcome.showModal();
  sound.play('stamp');
  next.focus();
}

function react(s: Snapshot) {
  const entry = s.journal.at(-1);
  if (!entry) return;
  showChange('money', entry.change.money, rupiah(Math.abs(entry.change.money)));
  showChange('nerve', entry.change.nerve, String(Math.abs(entry.change.nerve)));
  showChange('reputation', entry.change.reputation, String(Math.abs(entry.change.reputation)));
  const kind = reactionTo(entry);
  scene?.react(kind);
  if (kind === 'leave' || kind === 'vanish') sound.play(kind);
  if (kind === 'drinkGhost') sound.play('dread');
  const quick = !scene || calm.matches;
  opening = window.setTimeout(() => openOutcome(s), quick ? 400 : REACTION_MS[kind]);
}

/** Detak jantung menemani detik-detik terakhir kesabaran pembeli. */
function heartbeat(s: Snapshot) {
  const counting = s.phase.kind === 'waiting' || s.phase.kind === 'inspecting' || s.phase.kind === 'relighting';
  if (!counting || s.patienceMs > ALMOST_LEAVING_MS) {
    beatAt = Infinity;
    return;
  }
  if (s.patienceMs > beatAt) return;
  sound.play('beat');
  beatAt = s.patienceMs - (s.patienceMs > 6000 ? 1200 : 800);
}

function clueLines(entry: JournalEntry): HTMLElement[] {
  return entry.clues.map((clue) => {
    const found = clue.found ? '' : ' (tidak sempat Anda temukan)';
    const reason = clue.humanReason ? ` ${clue.humanReason}` : '';
    return make('li', `${clue.observation}${reason}${found}`);
  });
}

function notes(s: Snapshot, entry: JournalEntry): string[] {
  const lines = [];
  if (entry.brokenTool) lines.push(`${toolName(s, entry.brokenTool)} rusak.`);
  if (entry.grudge) lines.push('Ia menyimpan dendam.');
  return lines;
}

function renderOutcome(s: Snapshot) {
  const entry = s.journal.at(-1);
  if (!entry) return;
  const last = s.journal.length === s.customerCount || s.stats.nerve === 0;
  get('outcome-title').textContent = entry.ghost ? `Ia ${entry.ghost}` : 'Ia manusia';
  const judgement = verdict(entry);
  get('outcome-verdict').textContent = judgement;
  const stamp = get('stamp');
  stamp.textContent = judgement.split(/[.,]/)[0];
  stamp.dataset.good = String(entry.correct);
  const portrait = get('outcome-portrait');
  portrait.hidden = !entry.ghost;
  portrait.replaceChildren(drawing(SKETCHES[entry.ghost ?? ''] ?? '', 'portrait'));
  const clues = clueLines(entry);
  get('outcome-body').replaceChildren(
    make('p', `${decision(s, entry)}. ${changes(entry.change)}.`),
    ...notes(s, entry).map((line) => make('p', line)),
    clues.length ? make('ul', '', clues) : make('p', 'Tidak ada yang janggal padanya.'),
  );
  next.textContent = last ? 'Lihat hasil malam' : 'Panggil pembeli berikutnya';
}

function renderJournal(s: Snapshot) {
  get('journal-empty').hidden = s.journal.length > 0;
  get('journal').replaceChildren(
    ...s.journal.map((entry) =>
      make('li', `${who(entry)}. ${decision(s, entry)}. ${changes(entry.change)}.`, [
        make('ul', '', clueLines(entry)),
      ]),
    ),
  );
}

function renderResult(s: Snapshot) {
  if (s.phase.kind !== 'finished') return;
  const correct = s.journal.filter((e) => e.correct).length;
  const servedGhosts = s.journal.filter((e) => e.ghost && e.decision.kind === 'serve').length;
  const lostNerve = s.journal.reduce((sum, e) => sum - e.change.nerve, 0);
  const grudges = s.journal.filter((e) => e.grudge).length;
  const title = get('result-title');
  title.textContent = s.phase.ending === 'nerveGone' ? 'Nyali Anda habis' : 'Warung tutup';
  get('result-summary').textContent = servedGhosts
    ? `Anda melayani ${servedGhosts} hantu dan kehilangan ${lostNerve} Nyali.`
    : lostNerve
      ? `Tidak ada hantu yang Anda layani, tetapi Anda kehilangan ${lostNerve} Nyali.`
      : 'Tidak ada hantu yang Anda layani, dan Nyali Anda utuh.';
  const stat = (name: string, value: string) => make('div', '', [make('dt', name), make('dd', value)]);
  get('result-stats').replaceChildren(
    stat('Nyali', `${s.stats.nerve}`),
    stat('Keputusan tepat', `${correct} dari ${s.journal.length}`),
    stat('Uang', rupiah(s.stats.money)),
    stat('Reputasi', `${s.stats.reputation}`),
    stat('Hantu yang mendendam', `${grudges}`),
  );
  get('result-rows').replaceChildren(
    ...s.journal.map((entry, i) => {
      const found = entry.clues.filter((c) => c.found).length;
      const row = make('tr', '', [
        make('td', String(i + 1)),
        make('td', who(entry)),
        make('td', decision(s, entry)),
        make('td', `${found} dari ${entry.clues.length}`),
        make('td', [changes(entry.change), ...notes(s, entry)].join('. ').replace(/\.$/, '')),
        make('td', entry.correct ? 'Tepat' : 'Keliru'),
      ]);
      row.dataset.good = String(entry.correct);
      return row;
    }),
  );
  get('result-seed').textContent = s.seed;
}

function render(s: Snapshot) {
  const before = view;
  view = s;
  const phaseChanged = before?.phase.kind !== s.phase.kind;
  const customerChanged = before?.seed !== s.seed || before.customerNumber !== s.customerNumber;

  if (s.phase.kind === 'finished') {
    if (!phaseChanged) return;
    outcome.close();
    scene?.showCustomer(s.seed, null);
    sound.hush(false);
    renderResult(s);
    showScreen('result');
    get('result').scrollTop = 0;
    get('result-title').focus();
    return;
  }

  const hadFocus = document.activeElement !== document.body && document.activeElement !== null;
  const opened = document.body.dataset.screen !== 'night';
  showScreen('night');
  if (opened) openIntro(s);
  if (customerChanged || opened) notebook?.clear();
  if (customerChanged || opened) sound.setSpeaker(voiceOf(s.seed, s.customerNumber));
  scene?.showCustomer(s.seed, intro.open ? null : s.customerNumber);
  const looking = s.phase.kind === 'inspecting' ? s.phase.check : s.phase.kind === 'showingFinding' ? (s.findings.at(-1)?.check ?? null) : null;
  // Petunjuk yang terbaca dari kabut baru terlihat di warung setelah pembelinya duduk.
  scene?.showFindings(looking, s.phase.kind === 'arriving' ? [] : s.findings);
  if (opened || customerChanged) scene?.queue(s.stage.id === 'kabut' && s.customerNumber < s.customerCount);
  const dark = s.lamp?.out ?? false, lampChanged = dark !== (before?.lamp?.out ?? false);
  if (opened || lampChanged) scene?.blow(dark);
  if (lampChanged && !customerChanged) sound.play(dark ? 'gust' : 'lampOn');
  if (phaseChanged) sound.hush(s.phase.kind === 'arriving');
  heartbeat(s);
  renderNight(s);
  if (before?.journal.length !== s.journal.length) renderJournal(s);

  if (s.phase.kind === 'showingOutcome') {
    if (!outcome.open && !opening) react(s);
  } else {
    if (outcome.open) outcome.close();
    // Tombol yang baru ditekan bisa menjadi nonaktif, jadi fokus dipindah ke pilihan berikutnya.
    const lostFocus = !hadFocus || (document.activeElement as HTMLButtonElement | null)?.disabled;
    if (!book.open && !intro.open && (opened || customerChanged || ((phaseChanged || lampChanged) && lostFocus))) {
      document.querySelector<HTMLButtonElement>('#checks button:enabled, #serve:enabled')?.focus();
    }
  }
}

let polling = false;
async function tick() {
  const running = ['arriving', 'waiting', 'inspecting', 'relighting'].includes(view?.phase.kind ?? '');
  if (polling || !running || intro.open) return;
  polling = true;
  const error = await request(poll);
  if (error && view) {
    failure = `Permainan terputus: ${error}. Tutup lalu buka lagi aplikasinya.`;
    renderStatus(view);
  }
  polling = false;
}

startForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void begin('');
});
get('seed-form').addEventListener('submit', (event) => {
  event.preventDefault();
  void begin(seedInput.value);
});
get('pick-seed').addEventListener('click', () => {
  seedError.textContent = '';
  seedBox.showModal();
  seedInput.focus();
});
get('close-seed').addEventListener('click', () => seedBox.close());
fillButton(get('serve'), 'serve', 'Layani', 'L');
fillButton(get('refuse'), 'refuse', 'Tolak', 'T');
get('serve').addEventListener('click', () => void perform({ kind: 'serve' }));
get('refuse').addEventListener('click', () => void perform({ kind: 'refuse' }));
next.addEventListener('click', () => void perform({ kind: 'continue' }));
outcome.addEventListener('cancel', (event) => {
  event.preventDefault();
  void perform({ kind: 'continue' });
});
function renderMute() {
  scene?.radio(sound.on);
  for (const button of [mute, props.get('sound')]) if (button) fillButton(button, sound.on ? 'soundOn' : 'soundOff', sound.on ? 'Suara: nyala' : 'Suara: mati', 'M');
}
fillProps();
mute.addEventListener('click', toggleSound);
renderMute();
fillButton(get('open-book'), 'book', 'Buku Utang', 'B');
get('open-book').addEventListener('click', openBook);
get('start-night').addEventListener('click', closeIntro);
intro.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeIntro();
});
get('close-help').addEventListener('click', () => help.close());

const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role=tab]')];
function openTab(tab: HTMLButtonElement) {
  for (const other of tabs) {
    const chosen = other === tab;
    other.ariaSelected = String(chosen);
    other.tabIndex = chosen ? 0 : -1;
    get(other.getAttribute('aria-controls') ?? '').hidden = !chosen;
  }
  sound.play('page');
}
for (const [i, tab] of tabs.entries()) {
  tab.addEventListener('click', () => openTab(tab));
  tab.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const target = tabs[(i + 1) % tabs.length];
    openTab(target);
    target.focus();
  });
}

// Suara baru boleh menyala setelah pemain menyentuh sesuatu.
for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, () => sound.start(), { once: true });

// Bunyi ketuk untuk semua tombol, kecuali yang sudah punya bunyi sendiri.
document.addEventListener('click', (event) => {
  const button = (event.target as Element).closest('button');
  if (button && !button.closest('.guide, [role=tablist], #props') && !['open-book', 'mute'].includes(button.id)) sound.play('tap');
});

// Pintasan menekan tombol yang terlihat, jadi tombol nonaktif tetap tidak bisa dipakai.
document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  if (document.body.dataset.screen === 'result' || outcome.open || help.open || intro.open || seedBox.open) return;
  const key = event.key.toUpperCase();
  if (book.open) {
    if (key === 'B') book.close();
    return;
  }
  document.querySelector<HTMLButtonElement>(`:is(#hud, #actions, #props):not([hidden] *, [hidden]) button[data-key="${CSS.escape(key)}"]`)?.click();
});
document.addEventListener('pointermove', (event) => {
  scene?.point((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
});
placeMarkers();
get('close-book').addEventListener('click', () => book.close());
get('replay').addEventListener('click', () => void begin(view?.seed ?? ''));
get('new-night').addEventListener('click', () => {
  showScreen('start');
  open.focus();
});

// Malam tidak bisa dimulai sebelum warung siap, supaya waktu pembeli tidak berjalan di layar kosong.
const open = get<HTMLButtonElement>('open-stall');
createScene(get<HTMLCanvasElement>('scene'), sound.play)
  .then(
    (ready) => {
      scene = ready;
      scene.home(true);
      scene.settle();
      scene.radio(sound.on);
      renderHome(HINT, true);
      coverScene();
    },
    (error) => {
      startError.textContent = `Gambar 3D tidak bisa ditampilkan, tetapi permainan tetap jalan: ${error}`;
    },
  )
  .finally(() => {
    open.disabled = false;
    open.textContent = 'Buka warung';
  });
guide().then(renderGuide, (error) => {
  startError.textContent = `Buku Utang gagal dibaca: ${error}. Tutup lalu buka lagi aplikasinya.`;
});
window.addEventListener('resize', coverScene);
setInterval(() => void tick(), POLL_MS);
