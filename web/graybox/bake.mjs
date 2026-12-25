// Menghitung tekstur sekali lalu menyimpannya di baked/. Tanpa argumen: hanya yang resepnya berubah.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { deflateSync, crc32 } from 'node:zlib';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RECIPES } from './materials.js';

const here = new URL('./', import.meta.url), out = new URL('baked/', here), index = new URL('index.json', out);

function png(size, rgba) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0, k = 0; y < size; y++) {
    raw[k++] = 1; // saringan "Sub"
    for (let x = 0; x < size; x++) for (let c = 0; c < 3; c++) {
      const i = (y * size + x) * 4 + c;
      raw[k++] = rgba[i] - (x ? rgba[i - 4] : 0);
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), crc = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

if (!isMainThread) {
  const tex = await import('./textures.js');
  for (const name of workerData) {
    const [kind, ...args] = RECIPES[name];
    const { size, ...maps } = tex[kind](...args);
    for (const [map, data] of Object.entries(maps)) writeFileSync(new URL(`${name}-${map}.png`, out), png(size, data));
    parentPort.postMessage(name);
  }
} else {
  mkdirSync(out, { recursive: true });
  const code = readFileSync(new URL('textures.js', here), 'utf8');
  const shared = code.slice(0, code.indexOf('/** Kayu tua'));
  const body = (kind) => code.match(new RegExp(`export function ${kind}\\b[\\s\\S]*?\\n}\\n`))[0];
  const hash = (r) => createHash('sha1').update(shared + body(r[0]) + JSON.stringify(r)).digest('hex').slice(0, 12);
  const old = existsSync(index) ? JSON.parse(readFileSync(index)) : {};
  const now = Object.fromEntries(Object.entries(RECIPES).map(([n, r]) => [n, hash(r)]));
  const todo = Object.keys(now).filter((n) => now[n] !== old[n] || !existsSync(new URL(`${n}-normal.png`, out)));
  const groups = Array.from({ length: Math.min(5, todo.length) }, (_, i) => todo.filter((_, k) => k % 5 === i));
  await Promise.all(groups.map((names) => new Promise((ok, bad) => new Worker(fileURLToPath(import.meta.url), { workerData: names }).on('error', bad).on('exit', (c) => (c ? bad(new Error(`worker ${c}`)) : ok())))));
  writeFileSync(index, JSON.stringify(now, null, 1));
  console.log(`${todo.length} tekstur dibuat, ${Object.keys(now).length - todo.length} masih sama`);
}
