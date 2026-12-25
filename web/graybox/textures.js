// Pembuat tekstur dari derau. Hanya menghitung piksel; bake.mjs menyimpannya sebagai PNG.
// Hasilnya selalu sama karena seed tetap.

export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Derau halus yang menyambung di tepi, dengan px kali py sel. */
function noise(px, py, seed) {
  const next = random(seed);
  const grid = Float32Array.from({ length: px * py }, next);
  return (u, v) => {
    const x = (u - Math.floor(u)) * px, y = (v - Math.floor(v)) * py;
    const x0 = Math.floor(x) % px, y0 = Math.floor(y) % py;
    let fx = x - Math.floor(x), fy = y - Math.floor(y);
    fx *= fx * (3 - 2 * fx);
    fy *= fy * (3 - 2 * fy);
    const x1 = (x0 + 1) % px, y1 = ((y0 + 1) % py) * px, y2 = y0 * px;
    const a = grid[y2 + x0], b = grid[y1 + x0];
    return a + (grid[y2 + x1] - a) * fx + (b + (grid[y1 + x1] - b) * fx - a - (grid[y2 + x1] - a) * fx) * fy;
  };
}
export function fbm(px, py, octaves, seed) {
  const layers = Array.from({ length: octaves }, (_, i) => noise(px << i, py << i, seed + i * 101));
  const total = 2 - 2 ** (1 - octaves);
  return (u, v) => layers.reduce((sum, f, i) => sum + f(u, v) / 2 ** i, 0) / total;
}
export const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

/** `paint(u, v)` mengembalikan { color, rough, height, metal }. `bump` adalah kekuatan relief. */
function material(size, bump, paint) {
  const color = new Uint8Array(size * size * 4), surface = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const p = paint(x / size, y / size);
    color.set([...p.color.map((c) => Math.max(0, Math.min(255, c))), 255], i * 4);
    surface.set([0, p.rough * 255, (p.metal ?? 0) * 255, 255], i * 4);
    heights[i] = p.height ?? 0;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (a, b) => heights[((y + b + size) % size) * size + ((x + a + size) % size)];
    const nx = (at(-1, 0) - at(1, 0)) * bump, ny = (at(0, -1) - at(0, 1)) * bump;
    const k = 1 / Math.hypot(nx, ny, 1);
    normal.set([(nx * k * 0.5 + 0.5) * 255, (ny * k * 0.5 + 0.5) * 255, (k * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
  }
  return { size, color, surface, normal };
}

/** Kayu tua. Serat searah u. Satu ubin mewakili 1 x 0,5 meter. */
export function wood({ dark = [44, 27, 17], light = [122, 82, 50], grease = 0.5, seed = 1 }) {
  const warp = fbm(2, 5, 3, seed), grain = fbm(5, 70, 3, seed + 1), fine = fbm(5, 300, 2, seed + 2);
  const wear = fbm(4, 7, 4, seed + 3), oil = fbm(3, 3, 4, seed + 4), scratch = fbm(3, 160, 2, seed + 5);
  return material(1024, 1.7, (u, v) => {
    const w = v + (warp(u, v) - 0.5) * 0.16;
    const ring = 0.5 + 0.5 * Math.sin(w * Math.PI * 2 * 13);
    const g = grain(u, w);
    let color = mix(dark, light, 0.15 + g * 0.6 + ring * 0.22);
    const crack = step(0.3, 0.2, fine(u, w));
    const worn = step(0.52, 0.72, wear(u, v));
    const oily = step(0.5, 0.68, oil(u, v)) * grease;
    color = mix(color, [142, 118, 92], worn * 0.42);
    color = mix(color, [24, 15, 10], Math.min(1, crack * 0.42 + oily * 0.5));
    const line = step(0.74, 0.82, scratch(u, v)) * 0.28;
    color = mix(color, [168, 138, 104], line);
    return { color, rough: 0.84 + worn * 0.1 - oily * 0.26, height: g * 0.5 + ring * 0.22 - crack * 0.9 - line };
  });
}

/** Aluminium berjelaga. v = 0 di dasar ceret, v = 1 di tutup. */
export function sootyMetal(seed) {
  const blot = fbm(6, 5, 4, seed), streak = fbm(46, 2, 3, seed + 1), dent = fbm(5, 4, 2, seed + 2), speck = fbm(70, 60, 2, seed + 3), rub = fbm(4, 130, 2, seed + 4);
  return material(512, 2, (u, v) => {
    const soot = Math.min(1, step(0.8, 0.2, v + (blot(u, v) - 0.5) * 0.5 + (streak(u, v) - 0.5) * 0.4) + step(0.72, 0.86, speck(u, v)) * 0.3);
    const shine = 150 + (rub(u, v) - 0.5) * 46 + (blot(u, v) - 0.5) * 50;
    return {
      color: mix([shine, shine * 0.98, shine * 0.94], [27, 23, 21], soot),
      rough: 0.36 + blot(v, u) * 0.3 + soot * 0.4,
      metal: 1 - soot * 0.95,
      height: dent(u, v) * 5 + speck(u, v) * 0.35 * soot,
    };
  });
}

/** Cat atau logam yang terkelupas menjadi karat. `amount` 0 sampai 1. */
export function chipped({ paint, metal = 0, rough = 0.35, amount = 0.3, seed = 1 }) {
  const big = fbm(6, 6, 5, seed), small = fbm(44, 44, 2, seed + 1), tint = fbm(18, 18, 3, seed + 2);
  return material(512, 2.4, (u, v) => {
    const limit = 0.76 - amount * 0.34;
    const rust = step(limit - 0.04, limit + 0.03, big(u, v) * 0.55 + small(u, v) * 0.45);
    const shade = 0.85 + tint(u, v) * 0.3;
    return {
      color: mix(paint.map((c) => c * shade), mix([58, 30, 18], [128, 66, 32], tint(v, u)), rust),
      rough: rough + tint(u, v) * 0.2 + rust * 0.45,
      metal: metal * (1 - rust),
      height: -rust * 0.9 + rust * small(u, v) * 0.8,
    };
  });
}

/** Tembok plester lembap. Kontrasnya rendah supaya bayangan pembeli tetap terbaca. */
export function plaster(seed) {
  const tone = fbm(3, 3, 5, seed), drip = fbm(38, 1, 3, seed + 1), grit = fbm(120, 120, 2, seed + 2), peel = fbm(4, 4, 5, seed + 3), stain = fbm(5, 5, 5, seed + 4);
  return material(1024, 3, (u, v) => {
    const wet = step(0.42, 0.7, drip(u, v)) * Math.sin(v * Math.PI) * 0.7;
    const bare = step(0.66, 0.7, peel(u, v));
    let color = mix([112, 108, 98], [150, 144, 130], tone(u, v));
    color = mix(color, [74, 78, 66], Math.min(1, wet) * 0.5);
    color = mix(color, [118, 96, 78], bare * 0.7);
    color = mix(color, [62, 58, 50], step(0.5, 0.72, stain(u, v)) * 0.45);
    return { color: color.map((c) => c + (grit(u, v) - 0.5) * 22), rough: 0.95 - wet * 0.12, height: tone(u, v) * 2 + grit(u, v) * 0.35 - bare * 0.7 };
  });
}

/** Terpal plastik: anyaman pita, bekas lipatan lurus, dan kusut tipis. */
export function tarp(base, seed) {
  const crinkle = fbm(9, 9, 3, seed), dirt = fbm(3, 3, 5, seed + 1), wob = fbm(6, 6, 2, seed + 2), spot = fbm(30, 30, 3, seed + 3);
  return material(1024, 1.8, (u, v) => {
    const line = (x) => Math.exp(-(((x * 4 - Math.round(x * 4)) * 42) ** 2));
    const w = (wob(u, v) - 0.5) * 0.012;
    const fold = Math.max(line(u + w), line(v + w));
    const thin = step(0.035, 0, Math.abs(crinkle(u, v) - 0.5));
    const weave = Math.sin(u * Math.PI * 2 * 160) * Math.sin(v * Math.PI * 2 * 160);
    const grime = step(0.45, 0.75, dirt(u, v)) * 0.5 + step(0.62, 0.75, spot(u, v)) * 0.3;
    let color = mix(base, [92, 84, 72], Math.min(0.7, grime));
    color = mix(color, [150, 160, 168], fold * 0.28 + thin * 0.08);
    return { color, rough: 0.42 + dirt(u, v) * 0.35, height: fold * 0.7 + thin * 0.3 + weave * 0.1 };
  });
}

/** Satu saset: segel bergerigi di ujung, bidang warna, dan gambar cangkir. Tanpa merek. */
export function sachet({ paint, band, seed }) {
  const crease = fbm(5, 7, 4, seed), rub = fbm(20, 20, 3, seed + 1);
  return material(256, 2.2, (u, v) => {
    const seal = Math.max(step(0.1, 0.085, v), step(0.9, 0.915, v));
    const side = Math.max(step(0.03, 0.02, u), step(0.97, 0.98, u));
    let color = mix(paint, paint.map((c) => c * 0.55), v);
    const sweep = v - 0.32 - 0.16 * Math.sin(u * 3.4);
    color = mix(color, band, step(0.012, 0, Math.abs(sweep) - 0.055));
    const x = (u - 0.5) / 0.2, y = (v - 0.63) / 0.13;
    const cup = Math.abs(y) < 1 && Math.abs(x) < 0.72 + y * 0.22;
    const ring = Math.abs(Math.hypot((x - 1.02) / 0.38, y / 0.55) - 1) < 0.28 && x > 0.8;
    if (cup || ring) color = mix(band, [92, 48, 24], cup && y > 0.62 ? 1 : 0);
    color = mix(color, [176, 172, 164], Math.max(seal, side) * 0.55 + step(0.68, 0.76, rub(u, v)) * 0.4);
    const wrinkle = Math.abs(crease(u, v) - 0.5);
    return { color, rough: 0.24 + rub(u, v) * 0.22, metal: seal * 0.5, height: seal * Math.sin(u * Math.PI * 2 * 34) * 0.35 + step(0.1, 0, wrinkle) * 1.1 };
  });
}

/** Kain tenun kasar untuk baju, sarung, dan serbet. */
export function fabric(a, b, stripes, seed) {
  const fade = fbm(4, 4, 4, seed), slub = fbm(130, 6, 2, seed + 1);
  return material(512, 1.6, (u, v) => {
    const band = stripes ? step(0.62, 0.7, Math.abs(Math.sin(u * Math.PI * stripes))) * 0.6 + step(0.8, 0.86, Math.abs(Math.sin(v * Math.PI * stripes))) * 0.4 : 0;
    const thread = Math.sin(u * Math.PI * 2 * 128) * Math.sin(v * Math.PI * 2 * 128);
    return { color: mix(a, b, band).map((c) => c * (0.7 + fade(u, v) * 0.5 + slub(u, v) * 0.06)), rough: 0.95, height: thread * 0.1 + slub(u, v) * 0.25 + fade(u, v) * 7 };
  });
}

/** Anyaman bambu caping: bilah selang-seling. */
export function weave(seed) {
  const tone = fbm(24, 24, 2, seed), dirt = fbm(4, 4, 4, seed + 1), fiber = fbm(10, 200, 2, seed + 2);
  return material(512, 2.6, (u, v) => {
    const n = 16, a = u * n, b = v * n, over = (Math.floor(a) + Math.floor(b)) % 2 === 0;
    const across = (over ? b : a) % 1, len = (over ? a : b) % 1;
    const bulge = Math.sin(across * Math.PI) ** 0.4 * (0.55 + 0.45 * Math.sin(len * Math.PI));
    let color = mix([92, 70, 40], [164, 134, 84], tone(u, v) * 0.7 + (over ? fiber(u, v) : fiber(v, u)) * 0.3);
    color = mix(color, [52, 40, 28], step(0.5, 0.8, dirt(u, v)) * 0.5 + (1 - bulge) * 0.6);
    return { color, rough: 0.78, height: bulge * 3 };
  });
}

/** Kertas cokelat bernoda minyak. */
export function paper(seed) {
  const crumple = fbm(7, 7, 4, seed), stain = fbm(4, 4, 4, seed + 1);
  return material(512, 4, (u, v) => {
    const oil = step(0.55, 0.62, stain(u, v));
    return { color: mix([158, 124, 86], [92, 62, 36], oil * 0.75).map((c) => c * (0.84 + crumple(u, v) * 0.3)), rough: 0.9 - oil * 0.4, height: Math.abs(crumple(u, v) - 0.5) * 6 };
  });
}

/** Tanah semen dan aspal yang sebagian basah. */
export function wetGround(base, seed) {
  const tone = fbm(5, 5, 5, seed), grit = fbm(200, 200, 1, seed + 1), pool = fbm(3, 3, 4, seed + 2);
  return material(1024, 2.4, (u, v) => {
    const wet = step(0.5, 0.54, pool(u, v));
    return { color: base.map((c) => (c * (0.7 + tone(u, v) * 0.6) + (grit(u, v) - 0.5) * 30) * (1 - wet * 0.45)), rough: 0.92 - wet * 0.66, height: (grit(u, v) - 0.5) * 0.7 * (1 - wet) };
  });
}

/** Bara: arang gelap dengan nyala di sela-selanya. */
export function coals(seed) {
  const lump = fbm(7, 7, 2, seed), heat = fbm(3, 3, 3, seed + 1), ash = fbm(40, 40, 2, seed + 2);
  return material(256, 5, (u, v) => {
    const gap = step(0.09, 0, Math.abs(lump(u, v) - 0.5)) * step(0.3, 0.6, heat(u, v));
    const hot = mix([30, 24, 22], [255, 104, 26], gap);
    return { color: mix(hot, [128, 120, 112], step(0.6, 0.75, ash(u, v)) * 0.5 * (1 - gap)), rough: 1, height: -gap + lump(u, v) };
  });
}
