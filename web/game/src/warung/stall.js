// Warung yang gayanya dikunci di ACUAN_VISUAL.md, disambungkan ke permainan.
// Satuan meter. Penjual di z positif, pembeli dan jalan di z negatif.
// Susunan ini berasal dari web/graybox/warung.js, tempat mencoba perubahan sebelum dipasang ke sini.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mat, useThree } from './materials.js';
import { characters } from './characters.js';
import { createClues } from './clues.js';
import { bindArms, createGuest, footsteps } from './guest.js';
import { createMenu } from './menu.js';
import { createStages } from './stages.js';
import { addSparks, addSteam, animateCoals, animatePart, createMotion, hangHat } from './motion.js';

const CAMERA = { at: [0.2, 1.6, 1.0], look: [0.2, 0.88, -1.1], fov: 54 };
const LAMP = [-0.46, 1.57, -0.08];
const CUSTOMER_X = 0.1;
useThree(THREE);

/** Ke mana penjual melihat saat memeriksa: geseran arah pandang, lalu seberapa maju kameranya. */
const FOCUS = {
  shadow: [0.42, 0.12, 0, 0.07],
  steps: [-0.5, -0.06, 0, 0.09],
  smell: [-0.04, 0.14, 0, 0.14],
  voice: [-0.05, 0.2, 0, 0.13],
  // Mendekat ke gelas sampai wajah pembeli terlihat di permukaan teh.
  reflection: [0, 0, 0, 0],
  story: [-0.12, 0.24, 0, 0.17],
  salt: [-0.1, -0.12, 0, 0.13],
  money: [0.06, -0.14, 0, 0.13],
};

/** Menunduk ke permukaan teh, pada sudut yang memantulkan wajah pembeli ke mata penjual. */
const PEER = { at: [0.105, 1.15, -0.015], look: [0.1, 1.015, -0.225] };

/** Titik di warung yang bisa diklik untuk memeriksa. Tetap sama untuk semua pembeli. */
export const SPOTS = {
  shadow: [0.98, 1.2, -1.98],
  steps: [-1.45, 0.02, -4.6],
  smell: [-0.03, 1.0, -0.62],
  voice: [0.29, 1.27, -0.56],
  reflection: [0.1, 1.02, -0.2],
  story: [-0.12, 1.29, -0.56],
  salt: [-0.03, 0.91, -0.02],
  money: [0.3, 0.91, -0.02],
  // Hanya dipakai di layar pembuka.
  lamp: [-0.46, 1.5, 0],
  kettle: [0, 0, 0],
  book: [-0.15, 0.94, 0.03],
  help: [0.17, 0.91, 0.05],
  sound: [0.33, 0.97, -0.17],
};
/** Layar pembuka: kamera bergeser ke kiri supaya judul di tembok tidak tertutup barang gantung. */
const HOME = { at: [-0.16, 1.55, 1.1], look: [0.36, 1.0, -1.1] };
/** Tempat nama tiap benda di layar pembuka: di tepi bendanya, supaya bendanya tetap terlihat. */
const NAMES = {
  lamp: [-0.46, 1.325, 0],
  kettle: null,
  book: [-0.15, 0.9, 0.2],
  help: [0.17, 0.9, 0.25],
  sound: [0.33, 1.07, -0.17],
};
/** Jarak benda dari titiknya yang masih terhitung menyentuh benda itu, dalam meter. */
const TOUCH = { lamp: 0.22, kettle: 0.13, book: 0.12, help: 0.11, sound: 0.12 };
/** Detik ke berapa dari gerakan datang sosok itu membeku: di jalan, di dekat bangku, lalu duduk. */
const HAUNTS = [1.2, 2.0, 3.84];

/**
 * `emit(nama, letak)` dipanggil saat sesuatu di warung seharusnya terdengar.
 * @param {HTMLCanvasElement} canvas
 * @param {(name: string, place?: number) => void} emit
 */
export async function createStall(canvas, emit) {

  const scene = new THREE.Scene();
  const NIGHT = 0x14253a;
  scene.background = new THREE.Color(NIGHT);
  scene.fog = new THREE.FogExp2(0x1f344d, 0.055);

  const plain = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  function add(geometry, mat, x = 0, y = 0, z = 0, rot = [0, 0, 0], parent = scene) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(...rot);
    mesh.castShadow = mesh.receiveShadow = !mat.transparent;
    parent.add(mesh);
    return mesh;
  }
  const cyl = (a, b, h, seg = 48, open = false) => new THREE.CylinderGeometry(a, b, h, seg, 1, open);
  /** Bidang putar dari daftar [jari-jari, tinggi]. v mengikuti tinggi, bukan urutan titik. */
  function lathe(points, seg = 72) {
    const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const ys = points.map((p) => p[1]), low = Math.min(...ys), high = Math.max(...ys);
    for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setY(i, ((g.attributes.position.getY(i) - low) / (high - low)) * 0.98 + 0.01);
    return g;
  }
  let cut = 0;
  /** Papan bersudut tumpul. Serat mengikuti sisi terpanjang, dan tiap papan memakai bagian tekstur berbeda. */
  function plank(w, h, d, round = 0.006, scale = 1) {
    const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2.1, h / 2.1, d / 2.1));
    const size = [w, h, d], along = size.indexOf(Math.max(...size));
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    const du = (cut * 0.37) % 1, dv = (cut++ * 0.61) % 1;
    for (let i = 0; i < p.count; i++) {
      const q = [p.getX(i), p.getY(i), p.getZ(i)], m = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs);
      const face = m.indexOf(Math.max(...m)), rest = [0, 1, 2].filter((a) => a !== face);
      const a = rest.includes(along) ? along : rest[0], b = rest.find((r) => r !== a);
      uv.setXY(i, q[a] * scale + du, q[b] * 2 * scale + dv);
    }
    return g;
  }
  function limb(from, to, radius, mat, end = radius) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const mesh = add(radius === end ? new THREE.CapsuleGeometry(radius, a.distanceTo(b), 10, 28) : cyl(end, radius, a.distanceTo(b), 28), mat);
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    return mesh;
  }
  function cloth(mat, at, ru = 1, rv = 1) {
    const g = new THREE.PlaneGeometry(1, 1, 120, 60), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...at(p.getX(i) + 0.5, p.getY(i) + 0.5));
    for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
    g.computeVertexNormals();
    return add(g, mat);
  }
  /** Menggeser titik sedikit supaya benda buatan tangan tidak sempurna. */
  function dent(g, amount, freq = 18, phase = 0) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = amount * (Math.sin(x * freq + phase * 2.1) + Math.sin(y * freq * 1.3 + phase) + Math.sin(z * freq * 0.9 + phase * 3.7));
      p.setXYZ(i, x + k, y + k * 0.6, z - k);
    }
    g.computeVertexNormals();
    return g;
  }

  // Material.
  const tableWood = mat('tableWood');
  const cartWood = mat('cartWood');
  const charWood = mat('charWood');
  const tarpMat = mat('tarpMat');
  const wallMat = mat('wallMat');
  const sarong = mat('sarong');
  const bamboo = mat('bamboo');
  // Kaca hanya menambahkan pantulan di atas benda di belakangnya, jadi tidak tampak seperti selaput susu.
  const reflective = [];
  function glassy(strength = 1, extra = {}) {
    const m = plain(0x000000, 0.05, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: strength, side: THREE.DoubleSide, ...extra });
    reflective.push(m);
    return m;
  }

  // Gerobak: empat papan meja yang tidak seragam, tiang, dan palang.
  for (let i = 0; i < 4; i++) {
    const mat = tableWood.clone();
    mat.color.setScalar([0.92, 1.08, 0.82, 1][i]);
    add(plank(2.2, 0.05, 0.185, 0.007), mat, 0, 0.875 + [0, 0.002, -0.0015, 0.001][i], -0.281 + i * 0.1875);
  }
  add(plank(2.2, 0.09, 0.03), cartWood, 0, 0.82, -0.385);
  add(plank(2, 0.6, 0.6), cartWood, 0, 0.55, 0);
  for (const x of [-1.05, 1.05]) for (const z of [-0.33, 0.33]) add(plank(0.06, 1.2, 0.06), cartWood, x, 1.5, z);
  for (const z of [-0.33, 0.33]) add(plank(2.16, 0.14, 0.03), cartWood, 0, 2.03, z);

  // Terpal: tertarik di empat ikatan, melorot di antaranya, dengan kerutan yang menyebar dari tiap ikatan.
  function tarpAt(u, v) {
    const span = u * 3, gap = Math.abs(span - Math.round(span)), loose = 1 - v;
    let y = 2.2 - 0.36 * loose - 0.1 * Math.sin(gap * Math.PI) ** 1.3 * loose;
    y += 0.02 * Math.sin((gap * 34) / (0.35 + loose * 0.3)) * Math.exp(-gap * 7) * loose;
    y += 0.012 * Math.sin(u * 23 + v * 9) * Math.sin(v * 7 + u * 5) + 0.004 * Math.sin(u * 61 - v * 33);
    return [-1.6 + u * 3.3, y, -1.45 + v * 2.1];
  }
  cloth(mat('tarpMat'), tarpAt, 2, 1.3);
  // Keliman tepi, mata ayam, dan tali ke bambu.
  const hem = [];
  for (let i = 0; i <= 90; i++) hem.push(new THREE.Vector3(...tarpAt(i / 90, 0)));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hem), 180, 0.007, 8), plain(0x3f6488, 0.6));
  for (let i = 0; i <= 3; i++) {
    const [x, y, z] = tarpAt(Math.min(0.985, Math.max(0.015, i / 3)), 0.02);
    add(new THREE.TorusGeometry(0.012, 0.0035, 8, 20), plain(0xb0aca0, 0.35, { metalness: 1 }), x, y, z + 0.004);
    for (const k of [-1, 1]) limb([x, y, z], [x + k * 0.012, 1.85, -1.44 + k * 0.012], 0.0028, plain(0x9a8f78, 0.95));
  }
  limb([-1.65, 1.86, -1.44], [1.75, 1.84, -1.44], 0.02, bamboo);
  for (const x of [-1.55, 1.65]) limb([x, 0, -1.5], [x, 1.9, -1.44], 0.022, bamboo);
  cloth(tarpMat, (u, v) => {
    const drop = 1.05 - v, pleat = Math.sin(u * 19 + 0.7 * Math.sin(v * 4)) + 0.4 * Math.sin(u * 43 + v * 3);
    return [-1.5 + 0.045 * pleat * drop, 0.55 + v * 1.4, -1.42 + u * 1.15 + 0.012 * pleat * drop];
  }, 1, 1.2);

  // Tungku: papan gosong, bara, dan abu.
  for (let i = 0; i < 3; i++) add(plank(0.78, 0.1, 0.215, 0.008), charWood, -0.62, 0.95, -0.2 + i * 0.22);
  const coalMat = mat('coalMat');
  const clay = mat('clay');
  const spots = [[-0.44, 0.2, 1.15, -0.7], [-0.68, -0.16, 1, 0.2], [-0.3, -0.2, 0.72, 0.15]];
  for (const [x, z, r] of [[-0.42, 0.18, 0.16], [-0.66, -0.17, 0.142]]) {
    add(dent(new THREE.CircleGeometry(r, 48), 0.002, 60), coalMat, x, 1.004, z, [-Math.PI / 2, 0, 0]);
    add(new THREE.TorusGeometry(r + 0.008, 0.013, 14, 64), clay, x, 1.003, z, [Math.PI / 2, 0, 0]);
  }
  const ash = plain(0x8f8a84, 1);
  const chance = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < 140; i++) {
    const a = chance(i) * 6.28, d = 0.17 + chance(i + 500) ** 2 * 0.2, s = 0.0015 + chance(i + 900) * 0.0035;
    const x = -0.42 + Math.cos(a) * d, z = 0.12 + Math.sin(a) * d;
    if (x > -0.25 || z > 0.33) continue;
    add(new THREE.IcosahedronGeometry(s, 1), i % 4 ? ash : charWood, x, 1.001, z).scale.y = 0.5;
  }

  // Ceret: badan tegak, bahu miring, tutup, gagang tinggi, dan corong.
  const body = [[0, 0.002], [0.122, 0], [0.13, 0.004], [0.132, 0.012], [0.1305, 0.06], [0.129, 0.108], [0.1275, 0.114], [0.122, 0.119], [0.092, 0.147], [0.076, 0.158], [0.074, 0.163], [0.0755, 0.168], [0.078, 0.17], [0.0775, 0.175], [0.07, 0.179], [0.045, 0.191], [0.018, 0.197], [0, 0.198]];
  const spouts = [];
  spots.forEach(([x, z, s, turn], i) => {
    const kettle = new THREE.Group();
    kettle.position.set(x, 1.012, z);
    kettle.rotation.y = turn;
    kettle.scale.setScalar(s);
    scene.add(kettle);
    kettle.updateMatrixWorld();
    const metal = mat(`kettle${i}`);
    const bare = metal.clone();
    bare.map = bare.roughnessMap = bare.metalnessMap = null;
    bare.color.set(0x8c8a86);
    bare.metalness = 0.9;
    bare.roughness = 0.42;
    add(dent(lathe(body, 96), 0.0011, 26, i), metal, 0, 0, 0, [0, i * 1.7, 0], kettle);
    add(new THREE.SphereGeometry(0.014, 24, 16), plain(0x15120f, 0.45), 0, 0.212, 0, [0, 0, 0], kettle);
    add(cyl(0.006, 0.009, 0.012), bare, 0, 0.199, 0, [0, 0, 0], kettle);
    const arch = new THREE.CatmullRomCurve3([[-0.1, 0.13], [-0.112, 0.19], [-0.085, 0.265], [0, 0.297], [0.085, 0.265], [0.112, 0.19], [0.1, 0.13]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
    add(new THREE.TubeGeometry(arch, 72, 0.0055, 12), bare, 0, 0, 0, [0, 0, 0], kettle);
    for (const e of [-1, 1]) add(plank(0.012, 0.045, 0.026, 0.003), bare, e * 0.106, 0.14, 0, [0, 0, e * 0.35], kettle);
    const spout = new THREE.CatmullRomCurve3([[0.115, 0.05], [0.155, 0.075], [0.19, 0.125], [0.222, 0.172]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
    const tube = new THREE.TubeGeometry(spout, 40, 1, 28), q = tube.attributes.position, center = new THREE.Vector3();
    for (let k = 0; k < q.count; k++) {
      const t = Math.floor(k / 29) / 40;
      spout.getPointAt(t, center);
      const r = 0.027 - 0.0155 * t;
      q.setXYZ(k, center.x + (q.getX(k) - center.x) * r, center.y + (q.getY(k) - center.y) * r, center.z + (q.getZ(k) - center.z) * r);
    }
    const spoutMat = metal.clone();
    spoutMat.side = THREE.DoubleSide;
    for (let k = 0; k < q.count; k++) tube.attributes.uv.setXY(k, tube.attributes.uv.getY(k) * 0.3, 0.2 + (q.getY(k) - 0.03) * 4);
    tube.computeVertexNormals();
    add(tube, spoutMat, 0, 0, 0, [0, 0, 0], kettle);
    spouts.push(kettle.localToWorld(new THREE.Vector3(0.224, 0.176, 0)));
  });

  // Nampan plastik kusam, nasi bungkus, dan sate.
  function trayAt(mat, x, z, w, d, turn) {
    const g = new THREE.Group();
    g.position.set(x, 0.905, z);
    g.rotation.y = turn;
    scene.add(g);
    add(plank(w, 0.012, d, 0.005), mat, 0, 0.004, 0, [0, 0, 0], g);
    for (const s of [-1, 1]) {
      add(plank(w, 0.036, 0.009, 0.004), mat, 0, 0.018, (s * d) / 2, [s * 0.22, 0, 0], g);
      add(plank(0.009, 0.036, d, 0.004), mat, (s * w) / 2, 0.018, 0, [0, 0, -s * 0.22], g);
    }
  }
  trayAt(mat('trayRed'), 0.62, -0.2, 0.36, 0.26, 0.08);
  trayAt(mat('trayBlue'), 0.67, 0.1, 0.32, 0.24, -0.1);
  const wraps = mat('wraps');
  [[0.5, -0.25, 0.1, 0.2], [0.6, -0.27, -0.15, 1], [0.71, -0.23, 0.2, 2.1], [0.55, -0.15, -0.1, 0.6], [0.67, -0.13, 0.12, 1.5]].forEach(([x, z, lean, turn], i) => {
    const g = new THREE.ConeGeometry(0.056, 0.1 + (i % 3) * 0.008, 4, 10);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.8 + i * 0.23, uv.getY(k) * 0.35 + i * 0.31);
    add(dent(g.toNonIndexed(), 0.0022, 75, i), wraps, x, 0.965, z, [lean, turn, lean / 2]);
  });
  const meat = mat('meat');
  for (let i = 0; i < 7; i++) {
    const a = [0.56 + i * 0.03, 0.925, 0.0], b = [0.55 + i * 0.035, 0.94, 0.2];
    limb(a, b, 0.0022, bamboo);
    for (let k = 0; k < 4; k++) {
      const t = 0.08 + k * 0.16;
      add(dent(new THREE.SphereGeometry(0.0125, 20, 14), 0.0012, 160, i * 4 + k), meat, a[0] + (b[0] - a[0]) * t, 0.928 + 0.015 * t, 0.2 * t, [i, k, 0]).scale.set(1, 0.8, 1.15);
    }
  }

  // Toples kaca dan plastik gantung berisi kerupuk.
  const cracker = plain(0xb98f56, 0.8);
  function crackers(cx, cy, cz, rx, ry, n, size) {
    for (let i = 0; i < n; i++) {
      const a = chance(i + cx * 90) * 6.28, r = Math.sqrt(chance(i + 40)) * rx, h = (chance(i + 80) * 2 - 1) * ry;
      const m = add(dent(new THREE.TorusGeometry(size, size * 0.45, 10, 20), size * 0.16, 90, i), cracker, cx + Math.cos(a) * r, cy + h, cz + Math.sin(a) * r * 0.8, [i, i * 2.1, 0]);
      m.scale.z = 0.8;
    }
  }
  crackers(0.93, 0.98, -0.16, 0.052, 0.062, 34, 0.017);
  add(lathe([[0, 0.902], [0.074, 0.9], [0.081, 0.908], [0.082, 1.09], [0.074, 1.112], [0.072, 1.12]]), glassy(1.6), 0.93, 0, -0.16);
  add(lathe([[0.077, 1.112], [0.08, 1.115], [0.08, 1.138], [0.075, 1.144], [0, 1.146]]), mat('jarLid'), 0.93, 0, -0.16);
  crackers(0.86, 1.66, -0.36, 0.06, 0.09, 30, 0.019);
  add(dent(new THREE.SphereGeometry(0.11, 48, 36), 0.004, 48, 2), glassy(1.3, { roughness: 0.2 }), 0.86, 1.68, -0.36).scale.set(0.85, 1.25, 0.6);

  // Renceng saset tanpa merek, dan serbet.
  const packs = [mat('sachet0'), mat('sachet1')];
  [[0.965, 7, 0], [1.1, 5, 1]].forEach(([x, n, kind]) => {
    for (let i = 0; i < n; i++) {
      const w = 0.066, h = 0.088, g = new THREE.PlaneGeometry(w, h, 24, 32), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const u = p.getX(k) / w, v = p.getY(k) / h, puff = Math.max(0, 1 - (Math.abs(u) / 0.48) ** 3) * Math.max(0, 1 - (Math.abs(v) / 0.4) ** 4);
        const pinch = Math.exp(-(((Math.abs(v) - 0.38) / 0.09) ** 2)) * Math.sin(u * 26 + i * 2 + v * 5) * 0.0022;
        p.setXYZ(k, p.getX(k) * (1 - puff * 0.05), p.getY(k), 0.013 * Math.sqrt(puff) + pinch);
      }
      g.computeVertexNormals();
      // Tiap saset menggantung dari segel saset di atasnya, sedikit terpuntir.
      add(g, packs[kind], x + 0.005 * Math.sin(i * 1.9 + kind), 1.9 - i * 0.0865, -0.352 + 0.004 * Math.sin(i * 2.3), [0.05 * Math.sin(i * 1.3), -0.12 + 0.2 * Math.sin(i * 1.7 + kind), 0.035 * Math.sin(i * 2.9)]);
    }
  });
  cloth(mat('towel'), (u, v) => [1.0 + u * 0.13, 1.0 + v * 0.28, -0.285 + (0.012 + 0.01 * (1 - v)) * Math.sin(u * 14 + v)], 0.5, 1);

  // Petromaks: tudung enamel terkelupas, kaca, kaus lampu, dan tangki berkarat.
  const lamp = new THREE.Group();
  lamp.position.set(...LAMP);
  scene.add(lamp);
  const enamel = mat('enamel', { side: THREE.DoubleSide });
  const nickel = mat('nickel');
  const inLamp = (g, m, x = 0, y = 0, z = 0, r) => add(g, m, x, y, z, r, lamp);
  inLamp(cyl(0.003, 0.003, 0.4), nickel, 0, 0.42);
  inLamp(lathe([[0.046, 0.094], [0.06, 0.092], [0.11, 0.076], [0.158, 0.056], [0.163, 0.053], [0.164, 0.05], [0.161, 0.049]]), enamel);
  inLamp(lathe([[0.046, 0.09], [0.11, 0.072], [0.16, 0.05]]), new THREE.MeshBasicMaterial({ color: 0xe8c79a, side: THREE.DoubleSide }));
  inLamp(lathe([[0.046, 0.094], [0.046, 0.118], [0.05, 0.122], [0.05, 0.128], [0.036, 0.142], [0.034, 0.166], [0.052, 0.17], [0.054, 0.175], [0.046, 0.192], [0.025, 0.204], [0, 0.207]]), nickel);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    inLamp(new THREE.CapsuleGeometry(0.0028, 0.009, 4, 10), plain(0x080706, 1), Math.sin(a) * 0.0465, 0.107, Math.cos(a) * 0.0465);
    inLamp(new THREE.CircleGeometry(0.0032, 14), plain(0x1a0d06, 1), Math.sin(a) * 0.0532, -0.069, Math.cos(a) * 0.0532, [0, a, 0]);
  }
  for (let i = 0; i < 4; i++) {
    const a = 0.4 + (i / 4) * Math.PI * 2;
    inLamp(cyl(0.0022, 0.0022, 0.155, 12), nickel, Math.sin(a) * 0.053, 0.015, Math.cos(a) * 0.053);
  }
  inLamp(new THREE.SphereGeometry(0.02, 32, 24), new THREE.MeshBasicMaterial({ color: 0xfffaf0 }), 0, 0.005).scale.y = 1.6;
  inLamp(cyl(0.007, 0.009, 0.05), nickel, 0, 0.06);
  inLamp(cyl(0.043, 0.043, 0.13, 64, true), new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }), 0, 0.012);
  inLamp(lathe([[0.043, -0.053], [0.055, -0.054], [0.0565, -0.058], [0.053, -0.062], [0.053, -0.078], [0.036, -0.084], [0.035, -0.108], [0.05, -0.114], [0.069, -0.126], [0.079, -0.145], [0.081, -0.168], [0.084, -0.174], [0.083, -0.18], [0.07, -0.184], [0, -0.185]]), nickel);
  const front = 0.35;
  inLamp(cyl(0.007, 0.007, 0.03, 24), nickel, Math.sin(front) * 0.086, -0.137, Math.cos(front) * 0.086, [Math.PI / 2, 0, -front]);
  inLamp(cyl(0.013, 0.013, 0.008, 32), plain(0x8e1f16, 0.45), Math.sin(front) * 0.103, -0.137, Math.cos(front) * 0.103, [Math.PI / 2, 0, -front]);
  inLamp(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.053, 0.05], [-0.075, 0.13], [-0.045, 0.23], [0, 0.25], [0.045, 0.23], [0.075, 0.13], [0.053, 0.05]].map(([a, b]) => new THREE.Vector3(a, b, 0))), 64, 0.002, 10), nickel, 0, 0, 0, [0, 0.5, 0]);
  lamp.traverse((m) => (m.castShadow = false));

  // Bangku dan pembeli. Bentuk badan dibuat people.mjs dan dimuat dari baked/.
  add(plank(1.9, 0.05, 0.26), cartWood, 0.05, 0.5, -0.98);
  for (const x of [-0.75, 0.85]) add(plank(0.05, 0.48, 0.22), cartWood, x, 0.24, -0.98);
  const c = CUSTOMER_X;
  const person = new THREE.Group();
  // Akar di pusat badan, supaya ia bisa berputar dan menegakkan badan saat berdiri.
  person.position.set(c, 0, -0.85);
  scene.add(person);
  const lean = new THREE.Group(), figure = new THREE.Group(), legs = new THREE.Group();
  lean.position.y = 0.55;
  figure.position.set(0, -0.55, 0.85);
  legs.position.set(0, 0.6, -0.08);
  person.add(lean, legs);
  lean.add(figure);
  const skirt = add(dent(lathe([[0.15, 0.99], [0.17, 0.96], [0.184, 0.86], [0.186, 0.7], [0.176, 0.4], [0.18, 0.12], [0.176, 0.105], [0.165, 0.11]], 96), 0.004, 22), sarong, 0, 0, -0.06, [0, 0, 0], person);
  skirt.geometry.scale(1, 1, 0.8);
  const feet = [0, 1].map(() => {
    const foot = new THREE.Group();
    person.add(foot);
    add(dent(new THREE.SphereGeometry(0.05, 32, 20), 0.001, 60), plain(0x5a4334, 0.7), 0, 0.012, 0.02, [0, 0, 0], foot).scale.set(0.8, 0.6, 2.1);
    add(plank(0.095, 0.018, 0.25, 0.008), plain(0x1a1c1f, 0.8), 0, -0.022, 0.02, [0, 0, 0], foot);
    add(cyl(0.036, 0.03, 0.2, 24), plain(0x5a4334, 0.7), 0, 0.1, -0.05, [0, 0, 0], foot);
    return foot;
  });
  person.updateMatrixWorld(true);
  for (const s of [-1, 1]) {
    legs.attach(limb([c + s * 0.08, 0.6, -0.95], [c + s * 0.13, 0.56, -0.6], 0.07, sarong));
    legs.attach(limb([c + s * 0.13, 0.54, -0.58], [c + s * 0.13, 0.08, -0.62], 0.05, sarong));
  }
  const shapes = new Map();
  /** Membaca satu bentuk. Bentuk yang dipakai beberapa pembeli hanya dimuat sekali. */
  function shape(name) {
    if (!shapes.has(name)) shapes.set(name, (async () => {
      const reply = await fetch(`/warung/${name}.bin`);
      if (!reply.ok) throw new Error(`bentuk ${name} tidak ditemukan`);
      const data = await reply.arrayBuffer(), size = 11;
      const [points, corners] = new Uint32Array(data, 0, 2);
      const low = new Float32Array(data, 8, size), span = new Float32Array(data, 52, size), small = new Uint16Array(data, 96, points * size);
      const values = new THREE.InterleavedBuffer(Float32Array.from(small, (v, i) => low[i % size] + (v / 65535) * span[i % size]), size);
      const attributes = [['position', 3, 0], ['normal', 3, 3], ['color', 3, 6], ['uv', 2, 9]].map(([n, count, at]) => [n, new THREE.InterleavedBufferAttribute(values, count, at)]);
      return { attributes, index: new THREE.BufferAttribute(new Uint16Array(data, 96 + points * size * 2, corners), 1) };
    })());
    return shapes.get(name);
  }
  async function part(kind, name, role, material) {
    const { attributes, index } = await shape(name), g = new THREE.BufferGeometry();
    for (const [n, a] of attributes) g.setAttribute(n, a);
    g.setIndex(index);
    const mesh = add(g, material, 0, 0, 0, [0, 0, 0], kind.group);
    mesh.frustumCulled = false;
    if (name.startsWith('baju') || name.startsWith('tangan')) bindArms(g, name, kind.up);
    animatePart(mesh, name);
    if (role) kind.dyed.push({ role, material: mesh.material });
  }
  // Kulit: sedikit kilap minyak di bawah lampu, dan rona merah halus di tepi bayangan.
  const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.58, sheen: 0.18, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x8a3a22) });
  // Semua bentuk dimuat di awal, supaya pergantian pembeli tidak tersendat.
  const kinds = characters().map(({ up, skin: tone, caping, parts }, i) => ({
    up, caping, hat: null, group: new THREE.Group(), dyed: [],
    parts: [...parts, [`wajah${i + 1}`, 'skin', skin], [`tanganR${tone}`, 'skin', skin], [`tanganL${tone}`, 'skin', skin]],
  }));
  for (const k of kinds) figure.add(k.group);
  for (const kind of kinds.filter((k) => k.caping)) {
    const brim = lathe([[0.215, -0.004], [0.212, 0], [0.15, 0.037], [0.08, 0.082], [0.035, 0.115], [0.012, 0.13], [0, 0.133]], 96), uv = brim.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 1.2);
    const hat = new THREE.Group(), { up, group } = kind;
    hat.position.set(0, 1.345 + up, -0.672);
    hat.rotation.x = 0.24;
    add(dent(brim, 0.0012, 30), mat('caping'), 0, 0, 0, [0, 0, 0], hat);
    add(new THREE.TorusGeometry(0.214, 0.0045, 10, 96), bamboo, 0, -0.003, 0, [Math.PI / 2, 0, 0], hat);
    for (const r of [[0.15, 0.039], [0.08, 0.084]]) add(new THREE.TorusGeometry(r[0], 0.0022, 8, 80), bamboo, 0, r[1], 0, [Math.PI / 2, 0, 0], hat);
    kind.hat = hangHat(group, hat, up);
  }
  const loading = Promise.all(kinds.flatMap((k) => k.parts.map((p) => part(k, ...p))));

  // Gelas kaca tebal bergagang. Permukaan tehnya cermin sungguhan: wajah pembeli terlihat di sana.
  const glass = new THREE.Group();
  glass.position.set(c, 0.9, -0.22);
  scene.add(glass);
  const TEA = 0.106;
  const tea = add(cyl(0.0362, 0.0335, TEA - 0.012, 64, true), plain(0x2a1204, 0.12, { emissive: 0x7a3a08, emissiveIntensity: 0.12 }), 0, (TEA + 0.012) / 2, 0, [0, 0, 0], glass);
  const mirror = new Reflector(new THREE.CircleGeometry(0.0362, 64), {
    textureWidth: 512, textureHeight: 512, clipBias: 0.001, multisample: 2,
    shader: {
      name: 'PermukaanTeh',
      uniforms: { uTwin: { value: 0 }, uPeer: { value: 0 }, color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 p; void main(){ vUv = textureMatrix * vec4(position, 1.); p = position.xy / .0362; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTwin, uPeer; varying vec4 vUv; varying vec2 p;
        void main(){
          float r = length(p);
          vec2 ripple = .004 * vec2(sin(p.y * 9. + p.x * 3.), cos(p.x * 8.)) + p * smoothstep(.75, 1., r) * .05;
          vec3 seen = texture2D(tDiffuse, vUv.xy / vUv.w + ripple).rgb;
          // Petunjuk Pantulan: wajahnya berbayang ganda dan melar. Baru muncul setelah diperiksa.
          vec2 split = vec2(.07 + .008 * sin(p.y * 5.), .012) * uTwin, at = vUv.xy / vUv.w + ripple;
          seen = mix(seen, .55 * (texture2D(tDiffuse, at + split).rgb + texture2D(tDiffuse, at - split).rgb), uTwin);
          vec3 brew = mix(vec3(.035, .012, .003), vec3(.16, .055, .012), smoothstep(.55, 1., r));
          gl_FragColor = vec4(brew * (1. - .5 * uPeer) + seen * (.5 + 1.1 * uPeer), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  // Cermin hanya menggambar yang bisa terlihat di teh: pembeli, lampu, terpal, dan latar. Sisanya dilewati agar ringan.
  const skipped = [];
  const reflect = mirror.onBeforeRender;
  let turn = 0;
  mirror.onBeforeRender = (...args) => {
    const hidden = skipped.filter((o) => o.visible);
    for (const o of hidden) o.visible = false;
    if (turn++ % 2 === 0) reflect.apply(mirror, args); // pantulan cukup diperbarui tiap dua gambar
    for (const o of hidden) o.visible = true;
  };
  mirror.position.y = TEA;
  mirror.rotation.x = -Math.PI / 2;
  glass.add(mirror);
  const cup = glassy(2.2);
  add(lathe([[0.0375, 0], [0.0405, 0.004], [0.041, 0.125], [0.0402, 0.1285], [0.0385, 0.1285], [0.0375, 0.125], [0.0364, 0.012]], 96), cup, 0, 0, 0, [0, 0, 0], glass);
  add(lathe([[0, 0.001], [0.036, 0.001], [0.039, 0.004], [0.0365, 0.011], [0, 0.0115]], 64), plain(0x33291e, 0.1), 0, 0, 0, [0, 0, 0], glass);
  const grip = new THREE.CatmullRomCurve3([[0.0395, 0.102], [0.062, 0.104], [0.0775, 0.09], [0.079, 0.06], [0.066, 0.031], [0.0395, 0.027]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
  add(new THREE.TubeGeometry(grip, 64, 0.0052, 16), cup, 0, 0, 0, [0, 0, 0], glass);

  // Tembok rendah di belakang bangku menangkap bayangan pembeli supaya tegak dan terbaca.
  // Bayangan adalah petunjuk, jadi area tembok ini tidak boleh ditutupi benda lain.
  add(plank(4.6, 1.6, 0.12, 0.01, 0.42), wallMat, 2.86, 0.8, -2.05);
  add(plank(4.7, 0.06, 0.2, 0.012, 0.42), wallMat, 2.86, 1.63, -2.05);
  add(plank(0.2, 1.74, 0.2, 0.014, 0.42), wallMat, 0.6, 0.87, -2.05);

  // Jalan.
  const tile = (g, u, v) => {
    for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setXY(i, g.attributes.uv.getX(i) * u, g.attributes.uv.getY(i) * v);
    return g;
  };
  add(tile(new THREE.PlaneGeometry(60, 60), 24, 24), mat('dirtRoad'), 0, 0, 0, [-Math.PI / 2, 0, 0]).castShadow = false;
  add(plank(60, 0.12, 0.18, 0.01), wallMat, 0, 0.06, -3.6);
  add(tile(new THREE.PlaneGeometry(60, 5), 18, 1.6), mat('asphalt'), 0, 0.016, -6.3, [-Math.PI / 2, 0, 0]);
  // Cahaya. Hangat hanya dari warung, dingin dari luar.
  /** Tekstur bulat yang memudar ke tepi, untuk pendar lampu dan kabut. */
  function softDot() {
    const c2 = document.createElement('canvas');
    c2.width = c2.height = 128;
    const g = c2.getContext('2d');
    const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.35, 'rgba(255,255,255,.35)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c2);
  }
  const dot = softDot();
  function haze(color, opacity, x, y, z, w, h, blending = THREE.NormalBlending) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, opacity, blending, transparent: true, depthWrite: false, fog: false }));
    sprite.material.depthTest = blending === THREE.NormalBlending;
    sprite.position.set(x, y, z);
    sprite.scale.set(w, h, 1);
    scene.add(sprite);
    return sprite.material;
  }

  // Dingin: langit malam, bulan dari belakang untuk tepi siluet, dan lampu jalan jauh di balik kabut.
  const sky = new THREE.HemisphereLight(0x7fa6cc, 0x1a2632, 0.55);
  scene.add(sky);
  const moon = new THREE.DirectionalLight(0x9cc4ec, 1.5);
  moon.position.set(-3, 4.5, -6);
  scene.add(moon);
  const street = new THREE.PointLight(0xa8cbe8, 30, 14);
  street.position.set(-2.4, 3.2, -11);
  scene.add(street);
  const stages = createStages({ scene, add, plank, cyl, limb, dent, plain, dot, wallMat, bark: mat('bark'), bamboo, sky, moon, street, hem });

  // Hangat: inti petromaks hampir putih, pantulannya jingga.
  const key = new THREE.SpotLight(0xffbe88, 6.2, 12, 1.2, 0.35, 1.35);
  key.position.set(...LAMP);
  key.target.position.set(0.5, 0.4, -1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.15;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  scene.add(key, key.target);
  // Pengisi lemah untuk ceret dan bagian dalam terpal, tanpa bayangan.
  const fill = new THREE.PointLight(0xffb070, 0.4, 3.5);
  fill.position.set(LAMP[0] + 0.12, LAMP[1] - 0.05, LAMP[2] + 0.42);
  scene.add(fill);
  const halo = haze(0xffa860, 0.42, LAMP[0], LAMP[1] - 0.01, LAMP[2], 0.8, 0.7, THREE.AdditiveBlending);

  // Bara tungku: titik hangat kedua, lebih merah dan jauh lebih kecil.
  const ember = new THREE.PointLight(0xff5a20, 0.16, 0.9);
  ember.position.set(-0.47, 1.05, -0.02);
  scene.add(ember);

  // Pantulan hangat dari meja mengenai sisi bawah lampu dan depan ceret.
  const bounce = new THREE.PointLight(0xffb880, 0.22, 2.2);
  bounce.position.set(0.15, 1.12, 0.25);
  scene.add(bounce);

  // Uap dari dua ceret di atas bara dan dari teh. Uap teh dibuat tipis supaya tidak menutupi pembeli dan pantulannya.
  const lampAt = LAMP;
  addSteam(scene, { at: spouts[0], width: 0.42, height: 0.5, strength: 1.7, speed: 0.95, jet: 0.05, seed: 3.1, lamp: lampAt });
  const boil = addSteam(scene, { at: spouts[1], width: 0.4, height: 0.46, strength: 2.1, speed: 1.05, jet: 0.09, seed: 8.4, lamp: lampAt });
  SPOTS.kettle = [spouts[1].x - 0.17, spouts[1].y - 0.05, spouts[1].z];
  const teaSteam = addSteam(scene, { at: new THREE.Vector3(c, 1.01, -0.225), width: 0.16, height: 0.24, strength: 1.1, speed: 0.6, seed: 14.7, lamp: lampAt });
  animateCoals(coalMat);
  addSparks(scene, [-0.42, 1.01, 0.18], 0.155);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  // Lingkungan pantulan kecil untuk logam dan kaca: biru gelap dengan satu sumber hangat.
  const around = new THREE.Scene();
  around.background = new THREE.Color(0x0d1a28);
  for (const [color, r, x, y, z] of [[0xffb066, 0.5, -1.6, 1.2, -0.6], [0x6d93b8, 1.6, -2, 1.5, -6], [0x7a4a26, 2.4, 0, -3.4, 0]]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(color === 0xffb066 ? 9 : 1) }));
    ball.position.set(x, y, z);
    around.add(ball);
  }
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(around, 0.03).texture;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.05, 60);
  camera.position.set(...CAMERA.at);
  camera.lookAt(...CAMERA.look);

  const menu = createMenu(scene);
  menu.hide();

  const glows = [halo];
  lamp.traverse((m) => m.material?.isMeshBasicMaterial && glows.push(m.material));
  const motion = createMotion({ camera, lights: [key, fill, bounce], glows, ember });
  const clues = createClues({ add, lathe, dent, scene, customerX: c, footsteps: footsteps(), lamp: LAMP, emit });
  skipped.push(...clues.onTable, ...stages.groups);
  const guests = createGuest({
    person, lean, legs, skirt, feet, x: c, emit,
    setPlate: clues.setPlate,
    setGlass(at, tilt, level) {
      glass.position.set(c + at.x, at.y, at.z);
      glass.rotation.x = -tilt;
      const high = (TEA - 0.012) * level;
      tea.scale.y = level;
      tea.position.y = 0.012 + high / 2;
      mirror.position.y = 0.012 + high;
      teaSteam.position.set(c + at.x, at.y + 0.11, at.z - 0.005);
      teaSteam.visible = tilt < 0.05 && level > 0.3;
    },
  });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** Petromaks meredup, bangku berganti isi saat gelap, lalu terang lagi. */
  const FADE_OUT = 0.35, FADE_IN = 0.7;
  let coming, changedAt = -10, wrong = 0, wrongGoal = 0, last = 0, clock = 0, still = 1, blinkAt = -10;
  let looking = null, twinGoal = 0;
  const twin = mirror.material.uniforms.uTwin;
  let atHome = false, homeward = 0, hovered = null, soundOn = true, lit = true, light = 1, haunt = null, visits = 0, steamUp = 0;
  const pointer = new THREE.Vector2(), sway = new THREE.Vector2(), spot = new THREE.Vector3();
  let peer = 0, peerUntil = 0, blownOut = false, flame = 1;
  const gaze = new THREE.Vector4(0, 0, 0, 0), wish = new THREE.Vector4(), from = new THREE.Vector3(), target = new THREE.Vector3();

  function seat(next, walk = !calm.matches) {
    kinds.forEach((k, i) => (k.group.visible = next?.kind === i));
    if (next) for (const { role, material } of kinds[next.kind].dyed) material.color.setRGB(...next[role]);
    guests.seat(next && { ...next, up: kinds[next.kind].up, hat: kinds[next.kind].hat }, last, walk);
    clues.reset();
    wrong = wrongGoal = twin.value = twinGoal = 0;
  }
  function aim(dt) {
    wish.set(...(FOCUS[looking] ?? [0, 0, 0, 0]));
    if (atHome) wish.set(0, 0, 0, 0);
    if (calm.matches) wish.set(0, 0, 0, 0);
    homeward += ((atHome ? 1 : 0) - homeward) * (calm.matches ? 1 : Math.min(1, dt * 2));
    const reach = atHome ? 2.6 : 1;
    gaze.lerp(wish, Math.min(1, dt * 2.6));
    const between = (i, night, start) => night[i] + (start[i] - night[i]) * homeward;
    target.set(between(0, CAMERA.look, HOME.look) + gaze.x, between(1, CAMERA.look, HOME.look) + gaze.y, CAMERA.look[2] + gaze.z);
    from.set(between(0, CAMERA.at, HOME.at), between(1, CAMERA.at, HOME.at), between(2, CAMERA.at, HOME.at));
    // Kepala penjual ikut bergeser sedikit mengikuti mouse.
    if (!calm.matches) sway.lerp(pointer, Math.min(1, dt * 3));
    camera.position.copy(from).lerp(target, gaze.w);
    peer += (((looking === 'reflection' || last < peerUntil) && !atHome && !calm.matches ? 1 : 0) - peer) * Math.min(1, dt * 2.6);
    mirror.material.uniforms.uPeer.value = peer;
    if (camera.zoom !== 1 + 1.1 * peer) {
      camera.zoom = peer < 0.001 ? 1 : 1 + 1.1 * peer;
      camera.updateProjectionMatrix();
    }
    camera.position.lerp(spot.set(...PEER.at), peer);
    target.lerp(spot.set(...PEER.look), peer);
    camera.position.x += sway.x * 0.045 * reach * (1 - peer);
    camera.position.y -= sway.y * 0.025 * reach;
    camera.lookAt(target);
  }
  function frame(ms) {
    const dt = Math.min(0.1, Math.max(0, ms / 1000 - last));
    last = ms / 1000;
    if (!calm.matches) clock += dt;
    let dim = 1;
    if (coming !== undefined) {
      dim = 1 - (last - changedAt) / FADE_OUT;
      if (dim <= 0) {
        seat(coming);
        coming = undefined;
        changedAt = last;
        dim = 0;
      }
    } else dim = Math.min(1, (last - changedAt) / FADE_IN);
    // Petromaks tersedak sekali, misalnya setelah hantu dilayani.
    const blink = last - blinkAt;
    if (blink > 0 && blink < 1.1) dim *= 1 - 0.85 * Math.sin(Math.min(1, blink / 1.1) * Math.PI);
    if (coming === undefined) wrong += (wrongGoal - wrong) * Math.min(1, dt * 1.8);
    light += ((lit ? 1 : 0) - light) * Math.min(1, dt * (lit ? 3.2 : 8));
    // Sosok baru muncul setelah lampunya benar-benar padam.
    if (haunt && haunt.at === null && light < 0.12) {
      seat(haunt.look, true);
      haunt.at = last + HAUNTS[haunt.stage];
      emit('beat');
    }
    steamUp *= Math.exp(-dt * 0.9);
    boil.material.uniforms.uStrength.value = 2.1 * (1 + 2.2 * steamUp);
    guests.update(haunt?.at ?? last, looking !== null || calm.matches);
    clues.update(last, dt, looking);
    stages.update(clock, dt);
    flame += ((blownOut ? 0 : 1) - flame) * Math.min(1, dt * (blownOut ? 7 : 3.2));
    twin.value += (twinGoal - twin.value) * Math.min(1, dt * 1.8);
    still += ((guests.still ? 1 : 0) - still) * Math.min(1, dt * 5);
    aim(dt);
    menu.update(homeward, light, hovered, soundOn, dt, calm.matches);
    motion(clock, guests.guest, (0.05 + 0.95 * dim * dim * (3 - 2 * dim)) * (0.03 + 0.97 * light) * (0.07 + 0.93 * flame), wrong, still);
    renderer.render(scene, camera);
  }

  const MAX_PIXELS = 1920 * 1080;
  let covered = 0;
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    if (covered) camera.setViewOffset(innerWidth, innerHeight, -covered / 2, 0, innerWidth, innerHeight);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    // Layar rapat digambar paling banyak setara 1080p, supaya tetap ringan saat streaming.
    renderer.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(MAX_PIXELS / (innerWidth * innerHeight))));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  addEventListener('resize', resize);
  // Gambar baru dibuat setelah tekstur dan badan pembeli termuat, karena pantulan kaca diambil dari adegan jadi.
  const textures = new Promise((done, fail) => {
    THREE.DefaultLoadingManager.onLoad = done;
    THREE.DefaultLoadingManager.onError = (url) => fail(new Error(`gambar ${url} tidak ditemukan`));
  });
  await Promise.all([loading, textures]);
  const probe = new THREE.CubeCamera(0.03, 30, new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
  probe.position.set(c, 1.0, -0.22);
  // Gabungkan benda diam yang materialnya sama, supaya ratusan benda kecil digambar dalam beberapa panggilan saja.
  // Benda di atas meja atau di sisi pemain tidak pernah masuk ke pantulan teh, jadi digabung terpisah dan dilewati cermin.
  scene.updateMatrixWorld(true);
  const batches = new Map(), bounds = new THREE.Box3();
  for (const top of [...scene.children]) {
    if (top === person || top === lamp || top === glass || top.userData.live || top.isLight || top.isSprite) continue;
    if (top.material?.isShaderMaterial) { skipped.push(top); continue; }
    bounds.setFromObject(top);
    const unseen = bounds.max.y < 1.33 && bounds.min.z > -0.9;
    top.traverse((m) => {
      if (!m.isMesh || m.material.transparent) { if (m.isMesh && unseen) skipped.push(m); return; }
      const id = [m.material.uuid, m.castShadow, m.receiveShadow, unseen].join();
      if (!batches.has(id)) batches.set(id, { unseen, list: [] });
      batches.get(id).list.push(m);
    });
  }
  for (const { unseen, list } of batches.values()) {
    const baked = list.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      return g.applyMatrix4(m.matrixWorld);
    });
    const whole = new THREE.Mesh(mergeGeometries(baked), list[0].material);
    whole.castShadow = list[0].castShadow;
    whole.receiveShadow = list[0].receiveShadow;
    scene.add(whole);
    if (unseen) skipped.push(whole);
    for (const m of list) m.removeFromParent();
  }
  glass.visible = false;
  scene.add(probe);
  // Pantulan di kaca dipotret tanpa pembeli, supaya tidak pernah menampilkan orang yang salah.
  person.visible = false;
  motion(0, null, 1, 0);
  probe.update(renderer, scene);
  glass.visible = true;
  const seen = new THREE.PMREMGenerator(renderer).fromCubemap(probe.renderTarget.texture).texture;
  for (const m of reflective) Object.assign(m, { envMap: seen, needsUpdate: true });
  resize();
  // Susun semua shader sekarang, bukan saat pembeli pertama datang.
  person.visible = true;
  clues.reveal();
  stages.reveal();
  await renderer.compileAsync(scene, camera);
  for (const k of kinds) {
    for (const other of kinds) other.group.visible = other === k;
    renderer.render(scene, camera);
  }
  stages.set('jalan');
  seat(null);
  // Shader benda menu juga disusun sekarang.
  menu.update(1, 1, null, true, 0);
  renderer.render(scene, camera);
  last = performance.now() / 1000;
  renderer.setAnimationLoop(frame);

  return {
    /** Mengganti tempat dan cuaca. */
    stage(id) {
      stages.set(id);
      blownOut = false;
      flame = 1;
    },
    /** Angin memadamkan petromaks. Sisa cahayanya cukup untuk melihat sosok pembeli, tetapi bukan bayangannya. */
    blow(out) {
      blownOut = out;
    },
    queue: (on) => stages.queue(on),
    /** Masuk atau keluar dari layar pembuka. Keluar selalu menyalakan lampu dan mengosongkan bangku. */
    home(on) {
      if (atHome === on) return;
      atHome = on;
      hovered = null;
      if (on) return;
      lit = true;
      if (haunt) seat(null);
      haunt = null;
      visits = 0;
    },
    /** Menyalakan atau mematikan petromaks di layar pembuka. */
    switchLamp() {
      lit = !lit;
      if (lit) {
        if (haunt) seat(null);
        haunt = null;
      } else {
        const stage = visits % HAUNTS.length, plainLook = [1, 1, 1];
        haunt = { stage, at: null, look: { kind: (visits * 7) % kinds.length, seed: 17 + visits * 7, cloth: plainLook, scarf: plainLook, skin: plainLook } };
        visits++;
      }
      return { lit, stage: haunt?.stage ?? null };
    },
    /** Lompat langsung ke sudut layar pembuka, untuk pertama kali dibuka. */
    settle() {
      homeward = atHome ? 1 : 0;
    },
    /** Benda menu yang sedang disorot, atau null. */
    hover(id) {
      hovered = id;
    },
    /** Radio menyala mengikuti suara permainan. */
    radio(on) {
      soundOn = on;
    },
    /** Benda menu di bawah titik layar ini, atau null. */
    touch(x, y) {
      let best = null, least = 1;
      for (const id of Object.keys(TOUCH)) {
        const at = this.place(id), away = camera.position.distanceTo(spot.set(...SPOTS[id]));
        const radius = (TOUCH[id] / away) * (innerHeight / 2 / Math.tan((CAMERA.fov * Math.PI) / 360));
        const d = Math.hypot(at.x - x, at.y - y) / radius;
        if (d < least) [best, least] = [id, d];
      }
      return best;
    },
    /** Benar selama penjual menunduk ke gelas. */
    peering: () => peer > 0.03,
    /** Ceret mendidih sebentar. */
    boil() {
      steamUp = 1;
    },
    /** Lebar halaman yang menutupi sisi kiri, dalam piksel. Warung digeser ke bagian yang terlihat. */
    cover(width) {
      covered = width;
      resize();
    },
    /** Letak mouse, -1 sampai 1. */
    point: (x, y) => pointer.set(x, y),
    /** Letak benda yang bisa diperiksa, dalam piksel layar. */
    place(check) {
      return this.onScreen(SPOTS[check]);
    },
    /** Letak nama benda di layar pembuka. */
    placeName(id) {
      return this.onScreen(NAMES[id] ?? SPOTS[id]);
    },
    onScreen(at) {
      spot.set(...at).project(camera);
      return { x: (spot.x * 0.5 + 0.5) * innerWidth, y: (0.5 - spot.y * 0.5) * innerHeight };
    },
    /** Memanggil pembeli berikutnya, atau mengosongkan bangku dengan `null`. */
    show(next) {
      if (coming === undefined && !guests.guest) {
        seat(next);
        return;
      }
      if (coming === undefined) changedAt = last;
      coming = next;
    },
    /** Pemeriksaan yang sedang dilihat pemain, atau null. */
    look(check) {
      if (check === 'salt' && looking !== 'salt') clues.offerPlate();
      looking = check;
      if (check) peerUntil = 0;
    },
    /** Hasil pemeriksaan yang sudah diketahui pemain. */
    reveal(check, clue) {
      if (check === 'shadow') wrongGoal = clue ? 1 : 0;
      else clues.show(check, clue);
      if (check === 'reflection') {
        twinGoal = clue ? 1 : 0;
        peerUntil = last + 2.4;
      }
      if (check === 'story' && !calm.matches) guests.tell(clue !== null);
      if (check === 'salt' && !calm.matches) guests.taste(clue === null);
      if (check === 'salt' && calm.matches) clues.setPlate(clue === null ? 'taken' : 'full', clue === null ? 0 : 1);
    },
    /** Akibat keputusan. Dipanggil setelah pemain memutuskan, jadi boleh berbeda untuk hantu. */
    react(kind) {
      looking = null;
      peerUntil = 0;
      if (kind === 'vanish' || (calm.matches && kind === 'leave')) this.show(null);
      else if (kind === 'leave') guests.leave();
      else {
        if (!calm.matches) guests.drinkUp();
        if (kind === 'drinkGhost') blinkAt = last + 1.1;
      }
    },
  };
}
