// Memahat pembeli dari fungsi jarak, lalu menyimpannya sebagai mesh di baked/.
// Jalankan: node web/graybox/people.mjs [bagian ...]
// Satuan meter, posisi dunia dengan tengah badan di x = 0. Gelas berada di (0, 0.9, -0.22).
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { min, max, abs, sin, cos, hypot, sqrt, atan2, exp, floor, PI } = Math;
const clamp = (x) => min(1, max(0, x));
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
function hash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z);
  let u = x - i, v = y - j, w = z - k;
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
function ell(x, y, z, cx, cy, cz, a, b, c) {
  const X = (x - cx) / a, Y = (y - cy) / b, Z = (z - cz) / c;
  const k0 = hypot(X, Y, Z), k1 = hypot(X / a, Y / b, Z / c);
  return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
}
let along = 0;
/** Kapsul meruncing. `along` menyimpan posisi 0..1 pada batangnya. */
function cap(x, y, z, a, b, ra, rb = ra) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  along = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz));
  return hypot(x - a[0] - dx * along, y - a[1] - dy * along, z - a[2] - dz * along) - ra - (rb - ra) * along;
}

/**
 * Sepuluh pembeli. `up` tinggi badan, `skin` nomor warna kulit, `collar` kerah berdiri,
 * `wide` dan `belly` bentuk badan, `jaw`, `nose`, dan `beard` bentuk wajah.
 * Nomor 1-3 adalah acuan gaya yang sudah disetujui, jadi jangan diubah.
 */
export const LOOKS = {
  1: { up: 0, skin: 1, beard: 0.42 },
  2: { up: 0.09, skin: 2, beard: 0.42, collar: true },
  3: { up: -0.08, skin: 3 },
  4: { up: 0.02, skin: 1, collar: true, belly: 0.035, jaw: 1.08, nose: 1.12, beard: 0.3 }, // bapak berpeci dan berkacamata
  5: { up: 0.05, skin: 3, wide: 0.94, jaw: 0.92, nose: 0.92 }, // anak muda berjaket tudung
  6: { up: -0.1, skin: 1, wide: 0.95, belly: 0.015, jaw: 0.94, nose: 1.06, old: true }, // nenek bersanggul
  7: { up: 0.06, skin: 2, collar: true, wide: 1.05, beard: 0.2 }, // tukang ojek berhelm
  8: { up: -0.05, skin: 3, wide: 0.92, jaw: 0.9, nose: 0.88 }, // perempuan berambut panjang
  9: { up: 0.04, skin: 2, wide: 1.1, belly: 0.06, jaw: 1.16, nose: 1.2, beard: 0.55 }, // kuli bertubuh besar berhanduk
  10: { up: -0.02, skin: 2, jaw: 1.02, nose: 1.1, beard: 0.7, old: true }, // pemancing bertopi rimba
};
const UP = Object.fromEntries(Object.entries(LOOKS).map(([k, l]) => [k, l.up]));
const WRIST = { r: [0.15, 0.96, -0.302], l: [-0.172, 0.942, -0.285] };
const ELBOW = { r: [0.29, 0.945, -0.53], l: [-0.295, 0.945, -0.515] };

/** Baju: batang tubuh dan dua lengan, masing-masing dengan lipatannya sendiri. */
function shirt(kind) {
  const { up, collar, wide = 1, belly = 0 } = LOOKS[kind], sh = 1.1 + up;
  return (X0, y, z) => {
    const x = X0 / wide;
    let t = ell(x, y, z, 0, 0.62, -0.93, 0.17, 0.17, 0.13);
    t = smin(t, ell(x, y, z, 0, 0.8 + up * 0.4, -0.885, 0.168, 0.19, 0.122), 0.08);
    t = smin(t, ell(x, y, z, 0, 0.98 + up * 0.8, -0.81, 0.172, 0.17, 0.112), 0.08);
    if (belly) t = smin(t, ell(x, y, z, 0, 0.8 + up * 0.4, -0.83, 0.15, 0.15, 0.1 + belly), 0.08);
    t = smin(t, cap(x, y, z, [-0.145, sh - 0.012, -0.755], [0.145, sh - 0.012, -0.755], 0.058), 0.06);
    t = smin(t, cap(abs(x), y, z, [0.125, sh + 0.02, -0.755], [0.035, sh + 0.075, -0.745], 0.036), 0.05);
    if (abs(t) < 0.03) {
      const n = noise(x * 7 + 3, y * 7, z * 7), m = noise(x * 16, y * 11 + 5, z * 16);
      const front = step(-0.84, -0.74, z);
      // Lipatan jatuh dari bahu, lalu menumpuk mendatar di perut karena duduk membungkuk.
      t += 0.0052 * sin(abs(x) * 58 - (y - sh) * 26 + n * 9) * step(0.08, 0.2, sh - y) * step(0.76, 0.9, y) * (0.35 + m);
      t += 0.006 * sin(y * 78 + n * 10 + abs(x) * 14) * step(0.92, 0.8, y) * m * 1.4;
      t += (n - 0.5) * 0.012;
      const lap = x - 0.014 - 0.004 * sin(y * 21);
      t += front * (0.0032 * step(-0.002, 0.003, lap) - 0.0016 * exp(-((lap / 0.004) ** 2)));
    }
    // Kerah berdiri yang terbuka di depan. Pada pembeli lain tertutup sarung atau kerudung.
    if (collar) {
      const Y = y - sh - 0.092 + (z + 0.735) * 0.45, flare = 0.064 - Y * 0.16, a = atan2(x, z + 0.735);
      let k = smax(abs(hypot(x, (z + 0.735) * 0.95) - flare - 0.002) - 0.0068, abs(Y) - 0.026, 0.004);
      k = smax(k, (0.3 - abs(a)) * 0.05, 0.004);
      t = smin(t, k + 0.001 * sin(a * 5 + y * 40), 0.012);
    }
    let d = t;
    return sleeves(d, X0, y, z, sh);
  };
}
/** Lengan tidak ikut melebar, supaya tangannya tetap pas di gelas. */
function sleeves(d, x, y, z, sh) {
    for (const s of ['r', 'l']) {
      const sign = s === 'r' ? 1 : -1, S = [sign * 0.176, sh - 0.014, -0.75], E = ELBOW[s], W = WRIST[s];
      let a = cap(x, y, z, S, E, 0.06, 0.05);
      const ta = along;
      let f = cap(x, y, z, E, W, 0.05, 0.036);
      const tf = along;
      if (min(a, f) < 0.03) {
        const n = noise(x * 13, y * 13 + 9, z * 13), n2 = noise(x * 30, y * 30, z * 30 + 4);
        const round = atan2(y - 0.96, x - E[0]);
        a += 0.0052 * sin(ta * 27 + n * 7 + round * 1.2) * (0.25 + step(0.35, 0.95, ta)) + (n2 - 0.5) * 0.003;
        f += 0.0048 * sin(tf * 33 + n * 8 - round * 1.5) * (0.35 + step(0.5, 0, tf) + step(0.5, 0.74, tf) * 0.7) + (n2 - 0.5) * 0.003;
      }
      const dir = [W[0] - E[0], W[1] - E[1], W[2] - E[2]], len = hypot(...dir);
      const q = ((x - E[0]) * dir[0] + (y - E[1]) * dir[1] + (z - E[2]) * dir[2]) / len - len * 0.8;
      f -= 0.0025 * step(-0.022, -0.018, q); // manset
      f = smax(f, q, 0.005);
      d = smin(d, smin(a, f, 0.03), 0.035);
    }
    return smax(d, 0.9025 - y - (z < -0.385 ? 1 : 0), 0.006);
}

/** Titik dunia ke kerangka kepala, yang menunduk ke arah gelas. */
const TILT = 0.3;
function headFrame(up, x, y, z) {
  const Y = y - 1.335 - (up > 0 ? up - 0.04 : up), Z = z + 0.672;
  return [x, Y * cos(TILT) + Z * sin(TILT), Z * cos(TILT) - Y * sin(TILT)];
}
function head(kind) {
  const { up, jaw = 1, nose = 1, old } = LOOKS[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), s = abs(x);
    let d = ell(x, y, z, 0, 0.036, -0.014, 0.074, 0.088, 0.09);
    d = smin(d, ell(x, y, z, 0, -0.036, 0.016, 0.056 * jaw, 0.062, 0.058), 0.04);
    d = smin(d, ell(s, y, z, 0.038, -0.012, 0.046, 0.024, 0.022, 0.02), 0.03);
    d = smin(d, ell(x, y, z, 0, -0.086, 0.052, 0.022, 0.016, 0.016), 0.03);
    d = smin(d, cap(s, y, z, [0.008, 0.03, 0.072], [0.042, 0.032, 0.056], 0.01), 0.018);
    d = smax(d, -ell(s, y, z, 0.03, 0.01, 0.084, 0.017, 0.012, 0.014), 0.014);
    d = smin(d, ell(s, y, z, 0.031, 0.008, 0.058, 0.0155, 0.0125, 0.0135), 0.004);
    d = smin(d, cap(x, y, z, [0, 0.022, 0.071], [0, -0.019, 0.088 + 0.002 * nose], 0.007 * nose, 0.0108 * nose), 0.014);
    d = smin(d, ell(s, y, z, 0.0125 * nose, -0.023, 0.08, 0.0085 * nose, 0.0075, 0.01), 0.007);
    d = smin(d, ell(x, y, z, 0, -0.0465, 0.07, 0.023, 0.0055, 0.01), 0.008);
    d = smin(d, ell(x, y, z, 0, -0.057, 0.068, 0.019, 0.0065, 0.0105), 0.007);
    d = smax(d, -cap(x, y, z, [-0.021, -0.0525, 0.076], [0.021, -0.0525, 0.076], 0.0022), 0.004);
    d = smin(d, ell(s, y, z, 0.078, 0.002, -0.012, 0.009, 0.031, 0.018), 0.008);
    d = smin(d, cap(wx, wy, wz, [0, 1.1 + up, -0.76], [0, 1.27 + up, -0.715], 0.055, 0.05), 0.03);
    if (old && abs(d) < 0.01) {
      // Kerut dari hidung ke sudut mulut, dan di sudut mata.
      d += 0.0016 * exp(-(((s - 0.02 - (-0.02 - y) * 0.42) / 0.0028) ** 2)) * step(-0.066, -0.05, y) * step(-0.016, -0.026, y) * step(0.02, 0.05, z);
      d += 0.0007 * sin(y * 900 + s * 300) * step(0.046, 0.054, s) * step(0.03, 0.012, abs(y - 0.004)) * step(0, 0.03, z);
    }
    return d + (noise(wx * 260, wy * 260, wz * 260) - 0.5) * 0.0005;
  };
}
function topi(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz);
    const n = noise(wx * 30, wy * 30, wz * 30);
    let crown = ell(x, y, z, 0, 0.036, -0.014, 0.0865, 0.094, 0.1) + (n - 0.5) * 0.005;
    const seam = abs(((atan2(x, z + 0.014) / PI) * 3 + 60.5) % 1 - 0.5) * hypot(x, z + 0.014);
    crown += 0.0014 * exp(-((seam / 0.0022) ** 2));
    crown = smax(crown, 0.016 - y, 0.006);
    crown = smin(crown, ell(x, y, z, 0, 0.131, -0.014, 0.009, 0.005, 0.009), 0.003);
    const lip = y - 0.029 + x * x * 5.5 + max(0, z - 0.06) * 0.3;
    let brim = smax(abs(lip) - 0.003, (hypot(x / 0.074, (z - 0.055) / 0.092) - 1) * 0.074, 0.003);
    brim = max(brim, 0.04 - z);
    brim += 0.0007 * sin(hypot(x, z - 0.05) * 900) * step(0.004, 0, abs(lip));
    return smin(crown, brim, 0.006);
  };
}
/** Sarung yang dililit di leher sampai menutupi mulut, dengan dua ujung menjuntai. */
function lilit(kind) {
  const up = UP[kind];
  return (x, y, z) => {
    const ring = (cy, cz, rx, rz, tube, tall, tilt) => {
      const yy = y - cy - up - (z - cz) * tilt, k = hypot(x / rx, (z - cz) / rz);
      return hypot((k - 1) * min(rx, rz), yy / tall) - tube;
    };
    const a = atan2(x, z + 0.72), n = noise(x * 18, y * 18, z * 18);
    let low = ring(1.185, -0.722, 0.092, 0.088, 0.032, 1.25, -0.25);
    let high = ring(1.258, -0.69, 0.077, 0.083, 0.024, 1.75, -0.12);
    low += 0.0048 * sin((y - up) * 260 + a * 3 + n * 6);
    high += 0.0042 * sin((y - up) * 290 - a * 2.4 + n * 6);
    let d = smin(low, high, 0.012);
    for (const [cx, bottom, lean] of [[-0.062, 0.93, 0.1], [0.05, 1.0, -0.16]]) {
      const top = 1.18 + up, X = x - cx - (y - top) * lean, face = -0.672 - max(0, top - y) * 0.16 - X * X * 3;
      let e = max(abs(X) - 0.04 - 0.05 * (top - y), abs(y - (top + bottom + up) / 2) - (top - bottom - up) / 2 - 0.03);
      e = smax(e, abs(z - face + 0.006 * sin(X * 170 + n * 5)) - 0.0065, 0.008);
      d = smin(d, e, 0.012);
    }
    return d;
  };
}
/** Kerudung: tudung yang maju di dahi, lalu jatuh ke bahu dan dada. */
function kerudung() {
  const up = UP[3];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), n = noise(wx * 12, wy * 12, wz * 12);
    let hood = ell(x, y, z, 0, 0.024, -0.004, 0.098, 0.118, 0.112);
    const a = atan2(wx, wz + 0.755), Y = wy - up;
    const t = clamp((1.27 - Y) / 0.27);
    const rx = 0.082 + 0.138 * t ** 0.8, rz = 0.088 + 0.05 * t;
    let drape = (hypot(wx / rx, (wz + 0.725 + 0.05 * t) / rz) - 1) * min(rx, rz);
    drape += (0.001 + 0.0065 * t) * sin(a * 15 + n * 5 + Y * 9) + 0.0035 * sin(Y * 85 + abs(wx) * 60 + n * 7) * step(0.75, 0.2, t);
    drape = smax(drape, 0.985 + 0.02 * sin(a * 3 + 1) - Y, 0.01);
    drape = smax(drape, Y - 1.29, 0.02);
    const rim = hypot(x / 0.054, (y + 0.018) / 0.07);
    hood += (n - 0.5) * 0.008 + 0.0026 * sin(rim * 13 + n * 5 + x * 20) * step(1, 1.25, rim) * step(-0.05, 0.03, z) + 0.002 * sin(y * 95 + z * 60 + n * 8) * step(0.02, -0.05, z);
    let d = smin(hood, drape, 0.04);
    const hole = ell(x, y, z, 0, -0.018, 0.105, 0.054, 0.07, 0.075);
    d = smax(d, -hole, 0.012);
    return d - 0.0022 * exp(-(((hole - 0.007) / 0.004) ** 2));
  };
}
function masker(kind) {
  const up = UP[kind], face = head(kind);
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz);
    let d = smin(face(wx, wy, wz), ell(x, y, z, 0, -0.04, 0.045, 0.05, 0.048, 0.052), 0.03) - 0.0035;
    d += 0.0013 * sin(y * 420) * step(0.05, 0.03, abs(x));
    d = smax(d, y + 0.012 + abs(x) * 0.25, 0.004);
    d = smax(d, -0.09 - y, 0.004);
    return smax(d, 0.012 - z, 0.004);
  };
}

/** Peci: tabung rendah beludru, sedikit melebar ke atas. */
function peci(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), Y = y + (z + 0.014) * 0.12;
    const wide = 1 + (Y - 0.05) * 0.25, r = hypot(x / (0.0835 * wide), (z + 0.014) / (0.1 * wide));
    let d = (r - 1) * 0.0835;
    d = smax(d, Y - 0.136 + 0.004 * r, 0.007);
    d = smax(d, 0.042 - Y, 0.005);
    d += 0.0014 * exp(-(((Y - 0.058) / 0.0016) ** 2)) + 0.0012 * exp(-((x / 0.002) ** 2)) * step(0.12, 0.13, Y);
    return d + (noise(wx * 30, wy * 30, wz * 30) - 0.5) * 0.002;
  };
}
/** Kacamata tebal. Lensanya gelap mengilap, jadi yang terlihat hanya pantulan lampu. */
function kacamata(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), s = abs(x), curve = 0.0905 - s * s * 5.5;
    const a = (s - 0.0335) / 0.0245, b = (y - 0.005) / 0.0195, r = (a ** 4 + b ** 4) ** 0.25;
    const rim = hypot((r - 1) * 0.0195, z - curve) - 0.0027;
    const lens = max((r - 1) * 0.0195, abs(z - curve + 0.0005 - 0.0012 * (1 - r * r)) - 0.0011);
    let d = smin(rim, lens, 0.0012);
    d = smin(d, cap(s, y, z, [0, 0.011, 0.0935], [0.0105, 0.009, 0.0905], 0.0022), 0.002);
    return smin(d, cap(s, y, z, [0.058, 0.01, 0.0715], [0.0835, 0.01, -0.012], 0.0024), 0.002);
  };
}
/** Kumis tebal menyatu dengan bibir atas. */
function kumis(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), s = abs(x);
    let d = cap(s, y, z, [0.004, -0.0365, 0.0835], [0.034, -0.047, 0.065], 0.0072, 0.0032);
    d += 0.0009 * sin(s * 900 + y * 500 + noise(wx * 90, wy * 90, wz * 90) * 7);
    return d;
  };
}
/** Tudung jaket yang dipakai, jatuh rendah di dahi. */
function tudung(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), n = noise(wx * 12, wy * 12, wz * 12), Y = wy - up;
    let hood = ell(x, y, z, 0, 0.03, -0.006, 0.102, 0.12, 0.122);
    hood = smin(hood, ell(x, y, z, 0, 0.07, -0.075, 0.05, 0.06, 0.06), 0.06);
    const t = clamp((1.26 - Y) / 0.14);
    let neck = (hypot(wx / (0.086 + 0.05 * t), (wz + 0.732) / (0.09 + 0.028 * t)) - 1) * 0.088;
    neck += 0.004 * sin(Y * 120 + n * 9);
    neck = smax(neck, abs(Y - 1.19) - 0.075, 0.02);
    let d = smin(hood, neck, 0.045) + (n - 0.5) * 0.012 + 0.0022 * sin(y * 80 + abs(x) * 70 + n * 8) * step(0.02, -0.06, z);
    // Lubang wajah: tepi atasnya di bawah alis, jadi mata tenggelam dalam bayangan.
    const hole = ell(x, y, z, 0, -0.034, 0.112, 0.05, 0.062, 0.084);
    d = smax(d, -hole, 0.012);
    d -= 0.005 * exp(-(((hole - 0.008) / 0.006) ** 2));
    for (const e of [-1, 1]) d = smin(d, cap(wx, wy, wz, [e * 0.028, 1.155 + up, -0.632], [e * 0.034, 1.02 + up, -0.655], 0.0032, 0.004), 0.002);
    return d;
  };
}
/** Rambut: alur searah jatuhnya. `strand` menghitung alur dari sudut mengelilingi kepala. */
const strand = (a, y, n) => 0.0013 * sin(a * 58 + n * 9 + y * 14);
/** Rambut perak yang disanggul rendah di belakang. */
function sanggul(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), n = noise(wx * 24, wy * 24, wz * 24);
    let d = ell(x, y, z, 0, 0.04, -0.02, 0.0815, 0.09, 0.095);
    // Garis rambut: tinggi di dahi, turun di pelipis sampai telinga.
    d = smax(d, 0.066 - y - step(0.045, 0.085, abs(x)) * 0.055 - step(0.045, -0.02, z) * 0.13, 0.008);
    d += strand(atan2(x, y - 0.02), z * 5, n) * 0.5;
    let bun = ell(x, y, z, 0, 0.012, -0.128, 0.05, 0.044, 0.036);
    bun += 0.0022 * sin(atan2(x, y - 0.012) * 3 + hypot(x, y - 0.012) * 320 + n * 3);
    return smin(d, bun, 0.012);
  };
}
/** Rambut panjang yang menutupi separuh wajah. */
function rambut(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), n = noise(wx * 16, wy * 16, wz * 16), Y = wy - up;
    let d = ell(x, y, z, 0, 0.036, -0.016, 0.086, 0.096, 0.099);
    const a = atan2(wx, wz + 0.755), t = clamp((1.33 - Y) / 0.36);
    const rx = 0.088 + 0.034 * t - 0.012 * t * t, rz = 0.094 + 0.022 * t;
    let fall = (hypot(wx / rx, (wz + 0.728) / rz) - 1) * 0.09;
    fall = smax(fall, Y - 1.35, 0.03);
    fall = smax(fall, 0.985 + 0.014 * sin(a * 9 + n * 4) - Y, 0.012);
    d = smin(d, fall, 0.04);
    // Belahan: sisi kiri gambar tertutup, sisi kanan hanya terbuka selebar satu mata dan mulut.
    const open = ell(x, y, z, 0.034, -0.035, 0.105, 0.04 + 0.006 * sin(y * 60), 0.09, 0.075);
    d = smax(d, -open, 0.01);
    // Di bawah dagu rambutnya terbelah dan jatuh di kedua sisi leher.
    const part = max(abs(wx - 0.014) - 0.05 - 0.02 * t + 0.006 * sin(Y * 45 + n * 5), Y - 1.2, -0.7 - wz);
    d = smax(d, -part, 0.016);
    return d + strand(atan2(wx, wz + 0.75), Y, n) * 1.6 + (n - 0.5) * 0.006;
  };
}
/** Helm setengah muka: batok mengilap, kaca gelap yang diangkat sedikit, dan tali dagu. */
function helm(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), s = abs(x);
    let d = ell(x, y, z, 0, 0.034, -0.012, 0.117, 0.124, 0.132);
    d = smax(d, -ell(x, y, z, 0, 0.03, -0.012, 0.098, 0.104, 0.112), 0.004);
    d = smax(d, 0.036 - y - step(0.05, 0.0, z) * 0.115, 0.007);
    d += 0.0018 * exp(-(((y - 0.062 + z * 0.12) / 0.0018) ** 2));
    d = smin(d, cap(s, y, z, [0.099, -0.02, 0.006], [0.028, -0.094, 0.034], 0.0042), 0.004);
    return smin(d, cap(x, y, z, [-0.03, -0.095, 0.034], [0.03, -0.095, 0.034], 0.0045), 0.004);
  };
}
function kaca(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz);
    let d = abs(ell(x, y, z, 0, 0.026, 0.004, 0.121, 0.105, 0.139)) - 0.0016;
    d = smax(d, -0.004 - y, 0.004);
    d = smax(d, y - 0.075, 0.003);
    return smax(d, 0.03 - z, 0.004);
  };
}
/** Handuk yang disampirkan di kepala, kedua ujungnya jatuh di dada. */
function handuk(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), n = noise(wx * 14, wy * 14, wz * 14), Y = wy - up, s = abs(wx);
    let top = ell(x, y, z, 0, 0.034, 0.004, 0.097, 0.104, 0.116) + 0.0045 * sin(x * 60 + n * 5) * step(0.02, 0.1, abs(x)) + (n - 0.5) * 0.012;
    top = smax(top, 0.02 - y - step(0.03, 0.075, abs(x)) * 0.1, 0.012);
    top = smax(top, -0.105 - z, 0.01);
    const out = 0.088 + 0.05 * step(1.24, 1.05, Y), Z = -0.69 + 0.028 * step(1.2, 1.0, Y) - 0.02 * step(1.1, 0.95, Y);
    let side = smax(abs(s - out + 0.004 * sin(wz * 130 + n * 6)) - 0.008, abs(wz - Z) - 0.05 - 0.006 * sin(Y * 40), 0.008);
    const chest = smax(abs(wz + 0.655 + max(0, 1.12 - Y) * 0.14 + s * s * 2 + 0.005 * sin(s * 150 + n * 6)) - 0.008, abs(s - 0.1) - 0.045, 0.008);
    side = smin(smax(side, 1.06 - Y, 0.02), smax(chest, Y - 1.17, 0.02), 0.05);
    side = smax(smax(side, Y - 1.34, 0.02), 0.94 + 0.012 * sin(s * 90) - Y, 0.006);
    return smin(top, side, 0.025) + (noise(wx * 220, wy * 220, wz * 220) - 0.5) * 0.0022;
  };
}
/** Topi rimba: tepinya lebar, lentur, dan turun menutupi mata. */
function rimba(kind) {
  const up = UP[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), n = noise(wx * 26, wy * 26, wz * 26);
    let crown = ell(x, y, z, 0, 0.044, -0.014, 0.094, 0.112, 0.106);
    crown = smax(crown, y - 0.142, 0.022) + (n - 0.5) * 0.006;
    crown = smax(crown, 0.03 - y, 0.006);
    crown -= 0.0022 * step(0.054, 0.05, y);
    const r = hypot(x, z + 0.01), a = atan2(x, z + 0.01), drop = 0.034 - max(0, r - 0.085) * (0.62 + 0.14 * sin(a * 2 + 0.6)) + 0.005 * sin(a * 5 + 1);
    let brim = smax(abs(y - drop) - 0.0028, r - 0.152 - 0.004 * sin(a * 3), 0.003);
    brim = max(brim, 0.075 - r) + 0.0007 * sin(r * 1100) * step(0.004, 0, abs(y - drop) - 0.0028);
    return smin(crown, brim, 0.007);
  };
}
/** Janggut pendek di rahang dan dagu. */
function janggut(kind) {
  const up = UP[kind], face = head(kind);
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), s = abs(x), n = noise(wx * 60, wy * 60, wz * 60);
    let d = smin(face(wx, wy, wz) - 0.006, ell(x, y, z, 0, -0.095, 0.05, 0.028, 0.03, 0.02), 0.025);
    d = smax(d, y + 0.034 + 0.024 * step(0.03, 0.012, s) * step(0.05, 0.065, z) - 0.03 * step(0.045, 0.07, s), 0.006);
    const mouth = ell(x, y, z, 0, -0.052, 0.08, 0.026, 0.013, 0.03);
    d = smax(smax(d, -mouth, 0.004), 0.0 - z, 0.01);
    d = smin(d, kumis(kind)(wx, wy, wz) + 0.0015, 0.004);
    // Habis di bawah dagu, jadi lehernya tidak ikut berjanggut.
    d = smax(d, 0.045 * step(-0.075, -0.105, y) - z, 0.008);
    d = smax(d, -0.128 - y, 0.012);
    return d + 0.0009 * sin(x * 620 + y * 120 + n * 8) + (n - 0.5) * 0.003;
  };
}

// Tangan. Tiap jari: pangkal, ruas tengah, ruas ujung, ujung.
const FINGERS = { r: [], l: [] }, NAILS = { r: [], l: [] };
[0, 1, 2, 3].forEach((i) => {
  const y = 0.987 - i * 0.0185, k = [1, 1.03, 0.98, 0.84][i];
  FINGERS.r.push({ k, p: [[0.13, y, -0.252], [0.121 - i * 0.002, y - 0.001, -0.2], [0.09, y - 0.002, -0.187], [0.063, y - 0.002, -0.202]] });
  const off = [0.029, 0.0095, -0.01, -0.028][i], len = [0.041, 0.046, 0.042, 0.033][i], turn = [0.12, 0.02, -0.07, -0.2][i];
  const D = [sin(0.52 + turn), cos(0.52 + turn)], M = [-0.103 + 0.86 * off, -0.208 - 0.5 * off];
  const at = (s, h) => [M[0] + D[0] * s, h, M[1] + D[1] * s];
  FINGERS.l.push({ k, p: [at(0, 0.94), at(len, 0.944), at(len * 1.58, 0.93), at(len * 1.95, 0.914)] });
  NAILS.l.push([at(len * 1.99, 0.9195), D]);
});
const THUMB = {
  r: [[0.137, 0.985, -0.29], [0.106, 1.008, -0.254], [0.073, 1.0145, -0.226]],
  l: [[-0.128, 0.932, -0.268], [-0.096, 0.93, -0.262], [-0.07, 0.916, -0.243]],
};
function hand(s) {
  const W = WRIST[s], E = ELBOW[s], arm = mix(W, E, 0.45);
  return (x, y, z) => {
    let palm = cap(x, y, z, arm, W, 0.03, 0.024);
    if (palm > 0.25) return palm;
    let fingers = 1;
    for (const { k, p } of FINGERS[s]) {
      palm = smin(palm, cap(x, y, z, mix(W, p[0], 0.25), p[0], 0.0175, 0.0118 * k), 0.016);
      let f = cap(x, y, z, p[0], p[1], 0.0106 * k, 0.0096 * k);
      f = smin(f, cap(x, y, z, p[1], p[2], 0.0098 * k, 0.0086 * k), 0.004);
      f = smin(f, cap(x, y, z, p[2], p[3], 0.0087 * k, 0.0074 * k), 0.004);
      fingers = smin(fingers, f, 0.0025);
    }
    const T = THUMB[s];
    let th = cap(x, y, z, mix(W, T[0], 0.5), T[0], 0.02, 0.016);
    th = smin(th, cap(x, y, z, T[0], T[1], 0.0145, 0.0112), 0.012);
    th = smin(th, cap(x, y, z, T[1], T[2], 0.0112, 0.0092), 0.004);
    let d = smin(smin(palm, th, 0.014), fingers, 0.009);
    if (abs(d) < 0.01) {
      for (const [c, D] of NAILS[s]) {
        const u = (x - c[0]) * D[0] + (z - c[2]) * D[1], v = (x - c[0]) * D[1] - (z - c[2]) * D[0];
        d += 0.0007 * exp(-(((hypot(u / 0.0058, v / 0.0048) - 1) / 0.22) ** 2)) * step(-0.004, 0, y - c[1]);
      }
      d += (noise(x * 240, y * 240, z * 240) - 0.5) * 0.0005;
    }
    return smax(d, 0.9022 - y, 0.003);
  };
}

const linear = (c) => c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const SKIN = { 1: [118, 92, 74], 2: [100, 77, 62], 3: [142, 113, 94] };
function skinBase(tone, x, y, z) {
  const n = noise(x * 38, y * 38, z * 38), m = noise(x * 150, y * 150, z * 150);
  return mix(tone, [tone[0] * 1.05, tone[1] * 0.88, tone[2] * 0.84], n * 0.5).map((c) => c * (0.9 + m * 0.2));
}
function faceColor(kind) {
  const { up, skin, beard, old } = LOOKS[kind];
  return (wx, wy, wz) => {
    const [x, y, z] = headFrame(up, wx, wy, wz), s = abs(x);
    let c = skinBase(SKIN[skin], wx, wy, wz);
    c = mix(c, [150, 74, 58], 0.4 * exp(-((hypot(s - 0.036, y + 0.014) / 0.02) ** 2)) + 0.35 * exp(-((hypot(x, y + 0.02) / 0.014) ** 2)) * step(0.075, 0.085, z));
    if (z > 0.05) {
      c = mix(c, [118, 58, 50], 0.7 * step(1.15, 0.85, hypot(x / 0.024, (y + 0.0515) / 0.0115)));
      c = mix(c, [34, 20, 16], step(0.004, 0.0015, abs(y + 0.0525)) * step(0.024, 0.019, s) * 0.8);
      const lash = y - 0.0005 - ((s - 0.031) / 0.017) ** 2 * 0.004;
      c = mix(c, [22, 15, 12], step(0.0026, 0.0008, abs(lash)) * step(0.0165, 0.014, abs(s - 0.031)));
      const brow = y - 0.031 - 0.004 * cos((s - 0.03) * 70);
      c = mix(c, old ? [120, 116, 110] : [26, 19, 16], step(0.0055, 0.002, abs(brow)) * step(0.012, 0.018, s) * step(0.054, 0.044, s) * (0.5 + 0.5 * noise(x * 600, y * 300, 1)));
    }
    if (beard) c = mix(c, [48, 40, 36], beard * step(-0.022, -0.045, y) * step(-0.01, 0.02, z) * (0.5 + noise(wx * 420, wy * 420, wz * 420)));
    return c;
  };
}
function handColor(s, kind) {
  return (x, y, z) => {
    let c = skinBase(SKIN[kind], x, y, z);
    for (const { p } of FINGERS[s]) {
      for (const [k, r] of [[1, 0.0105], [2, 0.009]]) c = mix(c, [112, 58, 44], 0.36 * exp(-((max(0, hypot(x - p[k][0], y - p[k][1], z - p[k][2]) - r) / 0.0035) ** 2)));
      c = mix(c, [150, 82, 62], 0.3 * exp(-((hypot(x - p[3][0], y - p[3][1], z - p[3][2]) / 0.012) ** 2)));
    }
    for (const [n, D] of NAILS[s]) {
      const u = (x - n[0]) * D[0] + (z - n[2]) * D[1], v = (x - n[0]) * D[1] - (z - n[2]) * D[0], r = hypot(u / 0.0056, v / 0.0046);
      if (y > n[1] - 0.004) c = mix(mix(c, [176, 128, 108], step(1.05, 0.92, r)), [70, 44, 34], 0.55 * exp(-(((r - 1) / 0.14) ** 2)));
    }
    return c;
  };
}
/** Kain memakai warna dari tekstur; di sini hanya pudar dan kusamnya. */
const cloth = (x, y, z) => { const n = noise(x * 11, y * 11, z * 11); return [205 + n * 50, 203 + n * 48, 200 + n * 46]; };

const box = (a, b) => ({ a, b });
const TORSO = (u) => box([-0.37, 0.5, -1.08], [0.37, 1.22 + u, -0.3]);
const HEAD = (u) => box([-0.105, 1.12 + u, -0.84], [0.105, 1.5 + u, -0.51]);
const PARTS = {};
for (const k of Object.keys(LOOKS).map(Number)) {
  const { up } = LOOKS[k];
  PARTS[`baju${k}`] = { kind: k, sdf: shirt(k), size: k < 4 ? 0.0056 : 0.0062, box: TORSO(up), color: cloth };
  PARTS[`wajah${k}`] = { kind: k, sdf: head(k), size: k < 4 ? 0.0027 : 0.003, box: HEAD(up), color: faceColor(k) };
}
// Tangan dibedakan warna kulitnya saja; pembeli lain memakai tangan nomor 1-3 (lihat characters.js).
for (const k of [1, 2, 3]) {
  PARTS[`tanganR${k}`] = { kind: k, sdf: hand('r'), size: 0.002, box: box([0.045, 0.895, -0.42], [0.255, 1.03, -0.17]), color: handColor('r', k) };
  PARTS[`tanganL${k}`] = { kind: k, sdf: hand('l'), size: 0.002, box: box([-0.265, 0.895, -0.42], [-0.02, 0.985, -0.1]), color: handColor('l', k) };
}
/** Kotak yang batasnya ditulis untuk badan setinggi 0, lalu ikut naik turun. */
const lift = (k, a, b) => box([a[0], a[1] + UP[k], a[2]], [b[0], b[1] + UP[k], b[2]]);
const hairTone = (dark, light) => (x, y, z) => mix(dark, light, noise(x * 70, y * 9, z * 70) * 0.6 + noise(x * 300, y * 30, z * 300) * 0.4);
const black = hairTone([15, 12, 12], [40, 33, 30]), silver = hairTone([92, 90, 88], [178, 174, 168]), grey = hairTone([44, 41, 39], [128, 124, 118]);
const flat = (...c) => () => c;
PARTS.topi1 = { kind: 1, sdf: topi(1), size: 0.0028, box: box([-0.1, 1.31, -0.82], [0.1, 1.5, -0.49]), color: cloth };
PARTS.lilit1 = { kind: 1, sdf: lilit(1), size: 0.0036, box: box([-0.15, 0.86, -0.86], [0.15, 1.33, -0.56]), color: cloth };
PARTS.kerudung3 = { kind: 3, sdf: kerudung(), size: 0.004, box: box([-0.26, 0.86, -0.94], [0.26, 1.42, -0.52]), color: cloth };
PARTS.masker3 = { kind: 3, sdf: masker(3), size: 0.0022, box: box([-0.08, 1.13, -0.7], [0.08, 1.29, -0.5]), color: () => [168, 176, 172] };
PARTS.peci4 = { kind: 4, sdf: peci(4), size: 0.0032, box: lift(4, [-0.115, 1.3, -0.84], [0.115, 1.53, -0.51]), color: cloth };
PARTS.kacamata4 = { kind: 4, sdf: kacamata(4), size: 0.0014, box: lift(4, [-0.095, 1.28, -0.72], [0.095, 1.38, -0.54]), color: flat(26, 24, 24) };
PARTS.kumis4 = { kind: 4, sdf: kumis(4), size: 0.0016, box: lift(4, [-0.045, 1.22, -0.65], [0.045, 1.32, -0.55]), color: black };
PARTS.tudung5 = { kind: 5, sdf: tudung(5), size: 0.0036, box: lift(5, [-0.17, 0.99, -0.93], [0.17, 1.52, -0.52]), color: cloth };
PARTS.sanggul6 = { kind: 6, sdf: sanggul(6), size: 0.0028, box: lift(6, [-0.1, 1.17, -0.9], [0.1, 1.52, -0.54]), color: silver };
PARTS.lilit6 = { kind: 6, sdf: lilit(6), size: 0.0038, box: lift(6, [-0.15, 0.86, -0.86], [0.15, 1.33, -0.56]), color: cloth };
PARTS.helm7 = { kind: 7, sdf: helm(7), size: 0.0034, box: lift(7, [-0.135, 1.18, -0.88], [0.135, 1.56, -0.49]), color: (x, y, z) => { const [, Y, Z] = headFrame(UP[7], x, y, z), band = Y - 0.082 + Z * 0.12; return mix(mix([30, 30, 32], [62, 24, 22], step(-0.034, -0.028, Y)), [150, 144, 128], step(-0.002, 0.003, band) * step(0.018, 0.013, band)); } };
PARTS.kaca7 = { kind: 7, sdf: kaca(7), size: 0.0024, box: lift(7, [-0.13, 1.24, -0.7], [0.13, 1.46, -0.49]), color: flat(12, 14, 17) };
PARTS.masker7 = { kind: 7, sdf: masker(7), size: 0.0026, box: lift(7, [-0.08, 1.2, -0.7], [0.08, 1.37, -0.5]), color: flat(44, 48, 54) };
PARTS.rambut8 = { kind: 8, sdf: rambut(8), size: 0.0046, box: lift(8, [-0.16, 0.95, -0.9], [0.16, 1.5, -0.54]), color: black };
PARTS.handuk9 = { kind: 9, sdf: handuk(9), size: 0.0036, box: lift(9, [-0.17, 0.91, -0.8], [0.17, 1.49, -0.53]), color: cloth };
PARTS.rimba10 = { kind: 10, sdf: rimba(10), size: 0.0032, box: lift(10, [-0.17, 1.2, -0.87], [0.17, 1.5, -0.47]), color: cloth };
PARTS.janggut10 = { kind: 10, sdf: janggut(10), size: 0.0024, box: lift(10, [-0.085, 1.1, -0.7], [0.085, 1.34, -0.53]), color: grey };

/** Semua bagian satu pembeli, meja, dan gelas: untuk menggelapkan celah. */
function whole(kind) {
  const parts = Object.values(PARTS).filter((p) => p.kind === kind);
  return (x, y, z) => {
    let d = z > -0.38 ? y - 0.9 : 1;
    if (y < 1.04) d = min(d, hypot(x, z + 0.22) - 0.041);
    for (const { sdf, box: { a, b } } of parts) {
      if (x < a[0] - 0.05 || y < a[1] - 0.05 || z < a[2] - 0.05 || x > b[0] + 0.05 || y > b[1] + 0.05 || z > b[2] + 0.05) continue;
      d = min(d, sdf(x, y, z));
    }
    return d;
  };
}

function mesh({ kind, sdf, size, box: { a, b }, color }) {
  const N = [0, 1, 2].map((i) => Math.ceil((b[i] - a[i]) / size) + 1), [nx, ny, nz] = N, slab = nx * ny;
  const grid = new Float32Array(slab * nz).fill(1), B = 6, reach = size * B * 1.8 + 0.022;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const mid = sdf(a[0] + (i + B / 2) * size, a[1] + (j + B / 2) * size, a[2] + (k + B / 2) * size), far = abs(mid) > reach;
    for (let K = k; K < min(k + B, nz); K++) for (let J = j; J < min(j + B, ny); J++) for (let I = i; I < min(i + B, nx); I++)
      grid[K * slab + J * nx + I] = far ? mid : sdf(a[0] + I * size, a[1] + J * size, a[2] + K * size);
  }
  // Surface nets: satu titik per sel yang dilewati permukaan.
  const cell = new Int32Array(grid.length).fill(-1), pos = [], tris = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = k * slab + j * nx + i;
    let sx = 0, sy = 0, sz = 0, n = 0;
    const edge = (p, q, x, y, z, ax) => {
      const u = grid[p], v = grid[q];
      if (u < 0 === v < 0) return;
      const t = u / (u - v);
      sx += x + (ax === 0 ? t : 0); sy += y + (ax === 1 ? t : 0); sz += z + (ax === 2 ? t : 0); n++;
    };
    for (let e = 0; e < 4; e++) {
      const p = e & 1, q = e >> 1;
      edge(o + p * nx + q * slab, o + p * nx + q * slab + 1, 0, p, q, 0);
      edge(o + p + q * slab, o + p + q * slab + nx, p, 0, q, 1);
      edge(o + p + q * nx, o + p + q * nx + slab, p, q, 0, 2);
    }
    if (!n) continue;
    cell[o] = pos.length / 3;
    pos.push(a[0] + (i + sx / n) * size, a[1] + (j + sy / n) * size, a[2] + (k + sz / n) * size);
  }
  const quad = (p, q, r, s, flip) => { if (min(p, q, r, s) < 0) return; flip ? tris.push(p, r, q, p, s, r) : tris.push(p, q, r, p, r, s); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = k * slab + j * nx + i, inside = grid[o] < 0;
    if (inside !== grid[o + 1] < 0) quad(cell[o - nx - slab], cell[o - slab], cell[o], cell[o - nx], !inside);
    if (inside !== grid[o + nx] < 0) quad(cell[o - 1 - slab], cell[o - 1], cell[o], cell[o - slab], !inside);
    if (inside !== grid[o + slab] < 0) quad(cell[o - 1 - nx], cell[o - nx], cell[o], cell[o - 1], !inside);
  }
  const count = pos.length / 3, normal = new Float32Array(pos.length), tint = new Float32Array(pos.length), all = whole(kind), e = size * 0.35;
  for (let i = 0; i < count; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], gx, gy, gz, l;
    for (let r = 0; r < 2; r++) {
      gx = sdf(x + e, y, z) - sdf(x - e, y, z); gy = sdf(x, y + e, z) - sdf(x, y - e, z); gz = sdf(x, y, z + e) - sdf(x, y, z - e);
      l = hypot(gx, gy, gz) || 1;
      if (r === 0) {
        const move = max(-size * 0.5, min(size * 0.5, (sdf(x, y, z) * 2 * e) / l));
        x -= (gx / l) * move; y -= (gy / l) * move; z -= (gz / l) * move;
      }
    }
    gx /= l; gy /= l; gz /= l;
    let shade = 0;
    for (const [h, w] of [[0.004, 0.3], [0.01, 0.28], [0.022, 0.24], [0.045, 0.18]]) shade += w * clamp(1 - all(x + gx * h, y + gy * h, z + gz * h) / h);
    const c = linear(color(x, y, z)), light = max(0.12, 1 - shade * 0.95);
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    normal.set([gx, gy, gz], i * 3);
    tint.set(c.map((v) => v * light), i * 3);
  }
  // UV diproyeksikan dari sumbu terdekat; titik digandakan di perbatasannya.
  const key = new Map(), out = [], index = [];
  for (let t = 0; t < tris.length; t += 3) {
    const v = [tris[t], tris[t + 1], tris[t + 2]], s = [0, 1, 2].map((c) => abs(v.reduce((q, i) => q + normal[i * 3 + c], 0)));
    const axis = s[0] > s[1] && s[0] > s[2] ? 0 : s[1] > s[2] ? 1 : 2;
    for (const i of v) {
      const id = i * 3 + axis;
      if (!key.has(id)) {
        key.set(id, out.length / 11);
        const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], uv = axis === 0 ? [z, y] : axis === 1 ? [x, z] : [x, y];
        out.push(x, y, z, ...normal.subarray(i * 3, i * 3 + 3), ...tint.subarray(i * 3, i * 3 + 3), uv[0] * 2.6, uv[1] * 2.6);
      }
      index.push(key.get(id));
    }
  }
  return Buffer.concat([Buffer.from(Uint32Array.of(out.length / 11, index.length).buffer), Buffer.from(Float32Array.from(out).buffer), Buffer.from(Uint32Array.from(index).buffer)]);
}

const out = new URL('./baked/', import.meta.url);
if (!isMainThread) {
  for (const name of workerData) {
    const t = Date.now(), data = mesh(PARTS[name]);
    writeFileSync(new URL(`${name}.bin`, out), data);
    console.log(name, (data.readUInt32LE(4) / 3) | 0, 'segitiga', ((Date.now() - t) / 1000).toFixed(1) + 's');
  }
} else {
  mkdirSync(out, { recursive: true });
  const asked = process.argv.slice(2), names = Object.keys(PARTS).filter((n) => !asked.length || asked.some((a) => (a[0] === '#' ? PARTS[n].kind === Number(a.slice(1)) : n.startsWith(a))));
  names.sort((p, q) => q.startsWith('baju') - p.startsWith('baju'));
  const groups = Array.from({ length: min(5, names.length) }, (_, i) => names.filter((_, k) => k % 5 === i));
  await Promise.all(groups.map((g) => new Promise((ok, bad) => new Worker(fileURLToPath(import.meta.url), { workerData: g }).on('error', bad).on('exit', ok))));
}
