// Mengecilkan isi baked/ untuk dipakai game. Jalankan setelah bake.mjs atau people.mjs: node web/graybox/pack.mjs
// Tekstur menjadi WebP. Bentuk badan menjadi bilangan 16-bit: [titik, sudut], lalu batas bawah dan rentang 11 saluran, nilai, indeks.
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { promisify } from 'node:util';

const run = promisify(execFile);
const from = new URL('./baked/', import.meta.url), to = new URL('../game/public/warung/', import.meta.url);
const path = (dir, name) => decodeURIComponent(new URL(name, dir).pathname.slice(1));
const CHANNELS = 11;
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });

function pack(name) {
  const data = readFileSync(new URL(name, from)), buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.length);
  const [points, corners] = new Uint32Array(buffer, 0, 2);
  if (points > 65536) throw new Error(`${name}: ${points} titik, terlalu banyak untuk indeks 16-bit`);
  const values = new Float32Array(buffer, 8, points * CHANNELS), low = new Float32Array(CHANNELS).fill(Infinity), high = new Float32Array(CHANNELS).fill(-Infinity);
  values.forEach((v, i) => { const c = i % CHANNELS; low[c] = Math.min(low[c], v); high[c] = Math.max(high[c], v); });
  const span = high.map((v, c) => v - low[c] || 1);
  const small = Uint16Array.from(values, (v, i) => Math.round(((v - low[i % CHANNELS]) / span[i % CHANNELS]) * 65535));
  const index = Uint16Array.from(new Uint32Array(buffer, 8 + points * CHANNELS * 4, corners));
  writeFileSync(new URL(name, to), Buffer.concat([new Uint32Array([points, corners]), low, span, small, index].map((a) => Buffer.from(a.buffer))));
}

const files = readdirSync(from), pictures = files.filter((f) => f.endsWith('.png'));
files.filter((f) => f.endsWith('.bin')).forEach(pack);
await Promise.all(Array.from({ length: Math.min(6, cpus().length) }, async () => {
  for (let f = pictures.pop(); f; f = pictures.pop()) {
    const quality = f.endsWith('-normal.png') ? '94' : '90';
    await run('ffmpeg', ['-v', 'error', '-y', '-i', path(from, f), '-c:v', 'libwebp', '-quality', quality, '-compression_level', '5', path(to, f.replace('.png', '.webp'))]);
  }
}));
const total = readdirSync(to).reduce((sum, f) => sum + statSync(new URL(f, to)).size, 0);
console.log(`${readdirSync(to).length} berkas, ${(total / 1e6).toFixed(1)} MB`);
