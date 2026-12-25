// Daftar material: [nama pembuat di textures.js, ...argumennya].
// Gambarnya dibuat web/graybox/bake.mjs, lalu dikecilkan pack.mjs ke public/warung.
export const RECIPES = {
  tableWood: ['wood', { dark: [40, 31, 24], light: [106, 86, 64], grease: 1, seed: 11 }],
  cartWood: ['wood', { dark: [46, 36, 28], light: [118, 96, 72], grease: 0.35, seed: 23 }],
  charWood: ['wood', { dark: [14, 11, 10], light: [58, 45, 36], grease: 0.6, seed: 37 }],
  tarpMat: ['tarp', [58, 92, 128], 41],
  wallMat: ['plaster', 53],
  shirt: ['fabric', [58, 62, 66], [84, 78, 70], 0, 61],
  sarong: ['fabric', [74, 42, 38], [122, 104, 80], 9, 67],
  headwear: ['fabric', [38, 40, 46], [60, 60, 62], 0, 71],
  bamboo: ['wood', { dark: [84, 68, 40], light: [150, 128, 84], grease: 0.2, seed: 79 }],
  coalMat: ['coals', 83],
  clay: ['chipped', { paint: [116, 66, 44], rough: 0.85, amount: 0.25, seed: 89 }],
  wraps: ['paper', 127],
  meat: ['chipped', { paint: [104, 54, 28], rough: 0.35, amount: 0.35, seed: 131 }],
  bark: ['wood', { dark: [24, 22, 19], light: [66, 60, 52], grease: 0.3, seed: 173 }],
  kettle0: ['sootyMetal', 97],
  kettle1: ['sootyMetal', 110],
  kettle2: ['sootyMetal', 123],
  trayRed: ['chipped', { paint: [112, 66, 64], rough: 0.42, amount: 0.02, seed: 112 }],
  trayBlue: ['chipped', { paint: [62, 92, 104], rough: 0.42, amount: 0.02, seed: 62 }],
  jarLid: ['chipped', { paint: [58, 84, 78], rough: 0.4, amount: 0.06, seed: 137 }],
  towel: ['fabric', [120, 112, 98], [96, 54, 48], 6, 149],
  enamel: ['chipped', { paint: [30, 48, 44], rough: 0.28, amount: 0.32, seed: 151 }],
  nickel: ['chipped', { paint: [156, 146, 130], metal: 1, rough: 0.26, amount: 0.52, seed: 157 }],
  dirtRoad: ['wetGround', [104, 100, 94], 163],
  asphalt: ['wetGround', [54, 56, 58], 167],
  sachet0: ['sachet', { paint: [150, 58, 44], band: [214, 198, 160], seed: 141 }],
  sachet1: ['sachet', { paint: [64, 104, 78], band: [206, 196, 150], seed: 143 }],
  shirt2: ['fabric', [52, 60, 74], [70, 78, 92], 0, 181],
  shirt3: ['fabric', [92, 78, 80], [112, 98, 96], 0, 183],
  koko: ['fabric', [142, 140, 130], [160, 156, 144], 0, 193],
  hoodie: ['fabric', [46, 58, 72], [62, 76, 90], 0, 197],
  lurik: ['fabric', [70, 48, 58], [132, 112, 92], 21, 199],
  jacket: ['fabric', [40, 62, 52], [54, 78, 64], 0, 211],
  flannel: ['fabric', [66, 52, 44], [112, 92, 66], 7, 223],
  caping: ['weave', 191],
  veil: ['fabric', [66, 72, 70], [86, 90, 84], 0, 187],
};

const DOUBLE = ['tarp', 'fabric', 'paper', 'sachet', 'weave'];
let three, loader;
/** Dipanggil sekali dari halaman; bake.mjs hanya memakai RECIPES. */
export function useThree(THREE) {
  three = THREE;
  loader = new THREE.TextureLoader();
}
function load(file, space) {
  const t = loader.load(`/warung/${file}.webp`);
  t.flipY = false;
  t.wrapS = t.wrapT = three.RepeatWrapping;
  t.anisotropy = 8;
  if (space) t.colorSpace = three.SRGBColorSpace;
  return t;
}
const made = {};
export function mat(name, extra = {}) {
  if (made[name]) return made[name];
  const kind = RECIPES[name][0], orm = load(`${name}-surface`);
  const m = new three.MeshStandardMaterial({
    map: load(`${name}-color`, true), roughnessMap: orm, metalnessMap: orm, normalMap: load(`${name}-normal`),
    roughness: 1, metalness: 1, side: DOUBLE.includes(kind) ? three.DoubleSide : three.FrontSide, ...extra,
  });
  if (kind === 'coals') Object.assign(m, { emissiveMap: m.map, emissive: new three.Color(0xff7a3a), emissiveIntensity: 0.9 });
  return (made[name] = m);
}
/** Material yang sama, tetapi diwarnai per titik oleh mesh hasil people.mjs. */
export function worn(name, extra = {}) {
  const m = mat(name).clone();
  m.vertexColors = true;
  return Object.assign(m, extra);
}
