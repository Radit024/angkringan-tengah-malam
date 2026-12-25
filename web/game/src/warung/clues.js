// Wujud hasil pemeriksaan di warung: jejak, asap bau, napas saat bicara, piring asin, dan uang.
// Semuanya baru muncul setelah pemain memeriksa. Manusia dan hantu dengan petunjuk yang sama terlihat persis sama.
import * as THREE from 'three';
import { addSteam } from './motion.js';

const chance = (n) => { const s = Math.sin(n * 53.3 + 2.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

function drawing(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
/** Uang rekaan: tanpa gambar tokoh, tanpa nama bank, supaya tidak meniru uang asli. */
const note = (paper, ink) => drawing(512, 224, (g, w, h) => {
  g.fillStyle = paper;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = ink;
  g.globalAlpha = 0.5;
  for (let k = 0; k < 13; k++) {
    g.beginPath();
    for (let x = 0; x <= w; x += 4) g.lineTo(x, h / 2 + Math.sin(x * 0.035 + k * 0.5) * (18 + k * 6));
    g.stroke();
  }
  g.globalAlpha = 0.85;
  g.lineWidth = 5;
  g.strokeRect(14, 14, w - 28, h - 28);
  g.beginPath();
  g.ellipse(w * 0.72, h / 2, 62, 74, 0, 0, 7);
  g.stroke();
  g.globalAlpha = 0.16;
  g.fillStyle = '#2a1c10';
  for (let i = 0; i < 70; i++) g.fillRect(chance(i) * w, chance(i + 99) * h, 3 + chance(i + 7) * 60, 1.5);
});
const sole = () => drawing(64, 128, (g) => {
  g.fillStyle = '#fff';
  g.filter = 'blur(3px)';
  g.beginPath();
  g.ellipse(32, 40, 17, 28, 0, 0, 7);
  g.ellipse(32, 98, 13, 18, 0, 0, 7);
  g.fill();
  g.fillRect(23, 58, 18, 30);
});

export function createClues({ add, lathe, dent, scene, customerX, footsteps, lamp, emit }) {
  const group = (x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.userData.live = true;
    scene.add(g);
    return g;
  };
  const plain = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  // Piring kecil berisi telur asin belah dua.
  const PLATE = [-0.01, 0.901, -0.05];
  const plate = group(...PLATE);
  add(lathe([[0, 0.004], [0.036, 0.004], [0.046, 0.007], [0.064, 0.016], [0.066, 0.018], [0.064, 0.0145], [0.044, 0.002], [0, 0]]), plain(0xb9bcb4, 0.3), 0, 0, 0, [0, 0, 0], plate);
  add(new THREE.TorusGeometry(0.0635, 0.0011, 8, 72), plain(0x35556e, 0.35), 0, 0.0172, 0, [Math.PI / 2, 0, 0], plate);
  const shell = plain(0x86a29c, 0.55), white = plain(0xd9d3c4, 0.4), yolk = plain(0xb8541a, 0.5);
  const halves = [[-0.021, 0.004, 0.5], [0.021, -0.006, -0.7]].map(([x, z, turn]) => {
    const half = new THREE.Group();
    half.position.set(x, 0.021, z);
    half.rotation.set(0.14, turn, 0.1);
    plate.add(half);
    add(new THREE.SphereGeometry(0.0172, 40, 20, 0, 7, Math.PI / 2, Math.PI / 2), shell, 0, 0, 0, [0, 0, 0], half).scale.set(1, 0.95, 1.32);
    add(new THREE.CircleGeometry(0.0168, 40), white, 0, 0.0002, 0, [-Math.PI / 2, 0, 0], half).scale.y = 1.32;
    add(dent(new THREE.SphereGeometry(0.0098, 28, 14, 0, 7, 0, Math.PI / 2), 0.0005, 260), yolk, 0, 0, 0.001, [0, 0, 0], half).scale.y = 0.28;
    return half;
  });
  const salt = plain(0xe4e2dc, 0.6);
  for (let i = 0; i < 46; i++) {
    const a = chance(i) * 6.28, r = 0.012 + chance(i + 60) * 0.036;
    add(new THREE.BoxGeometry(0.0013, 0.001, 0.0012), salt, Math.cos(a) * r, 0.0055 + Math.max(0, r - 0.038) * 0.35, Math.sin(a) * r, [i, i * 2, 0], plate);
  }
  let offered = -1, push = 0;

  // Uang: dua lembar kusut dan dua koin. Daunnya hanya ada jika petunjuknya ditemukan.
  const money = group(0.3, 0.901, -0.03);
  function paper(material, w, h, x, y, z, turn, curl) {
    const g = new THREE.PlaneGeometry(w, h, 40, 16), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, curl * (p.getX(i) / w) ** 2 * 4 + 0.0011 * Math.sin(p.getX(i) * 95 + p.getY(i) * 60) + 0.0014);
    g.computeVertexNormals();
    return add(g, material, x, y, z, [-Math.PI / 2, 0, turn], money);
  }
  const sheet = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide });
  paper(sheet(note('#7d8a72', '#24402f')), 0.128, 0.056, 0, 0.0005, 0.012, 0.22, 0.006);
  paper(sheet(note('#94795f', '#4a2a1c')), 0.122, 0.054, 0.012, 0.0065, -0.004, -0.2, 0.01);
  for (const [x, z, y] of [[-0.05, 0.055, 0.0015], [-0.028, 0.063, 0.003]]) add(new THREE.CylinderGeometry(0.0118, 0.0118, 0.0018, 48), plain(0xb0a27c, 0.35, { metalness: 0.9 }), x, y, z, [0.03, 0, 0.05], money);
  money.scale.setScalar(1.3);
  const leaves = new THREE.Group();
  money.add(leaves);
  const leafy = [plain(0x4c5c26, 0.6, { side: THREE.DoubleSide }), plain(0x7a5a24, 0.75, { side: THREE.DoubleSide })];
  [[0.052, 0.018, 0.018, 0.8, 0], [-0.03, 0.017, -0.018, 2.4, 1], [0.01, 0.019, 0.032, -0.5, 0]].forEach(([x, y, z, turn, kind]) => {
    const g = new THREE.PlaneGeometry(0.074, 0.034, 40, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.074 + 0.5, side = p.getY(i) / 0.034, wide = Math.max(0, Math.sin(Math.PI * Math.max(0, u) ** 0.8)) ** 0.8;
      p.setXYZ(i, p.getX(i), side * 0.034 * wide, 0.012 * (u - 0.4) ** 2 + 0.16 * Math.abs(side * 0.034 * wide) + 0.0005 * Math.sin(u * 60 + Math.abs(side) * 14));
    }
    g.computeVertexNormals();
    add(g, leafy[kind], x, y, z, [-Math.PI / 2, 0, turn], leaves);
    add(new THREE.CylinderGeometry(0.0007, 0.0011, 0.088, 8), leafy[1], x, y + 0.0014, z, [Math.PI / 2, 0, -turn + Math.PI / 2], leaves).rotation.set(0, turn, Math.PI / 2);
  });

  // Jejak basah dari jalan sampai bangku.
  const stamp = sole(), wet = new THREE.MeshStandardMaterial({ color: 0xa9bccb, roughness: 0.6, alphaMap: stamp, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const prints = footsteps.map(({ x, z, turn }) => {
    const m = add(new THREE.PlaneGeometry(0.21, 0.5), wet.clone(), x, 0.02, z, [-Math.PI / 2, 0, turn + Math.PI]);
    m.userData.live = true;
    m.receiveShadow = true;
    return m;
  });
  /** Lampu senter penjual ke arah jalan. Menyala untuk pemeriksaan langkah, apa pun hasilnya. */
  const torch = new THREE.SpotLight(0xd6e6f5, 0, 14, 0.3, 0.8, 1);
  torch.position.set(-0.3, 2.4, -1.6);
  torch.target.position.set(-1.95, 0, -5.4);
  scene.add(torch, torch.target);

  // Bau: asap tipis berwarna dari arah pembeli, dan benda kecil yang jatuh di meja.
  const smoke = (at, width, height, seed, tint, jet = 0, speed = 0.4) => {
    const m = addSteam(scene, { at: new THREE.Vector3(...at), width, height, strength: 0, speed, jet, seed, lamp, tint });
    m.userData.live = true;
    m.userData.goal = 0;
    return m;
  };
  const scents = {
    T3: [smoke([customerX + 0.26, 0.98, -0.5], 0.8, 0.62, 21.3, [1.25, 1.3, 1.1], -0.12), smoke([customerX - 0.2, 0.96, -0.46], 0.7, 0.5, 25.1, [1.25, 1.3, 1.1], 0.1)],
    T4: [smoke([customerX + 0.26, 0.95, -0.5], 0.95, 0.5, 31.7, [0.62, 0.66, 0.3], -0.12, 0.28), smoke([customerX - 0.2, 0.93, -0.46], 0.8, 0.42, 35.9, [0.62, 0.66, 0.3], 0.1, 0.28)],
  };
  const jasmine = group(), soil = group();
  const petal = new THREE.MeshStandardMaterial({ color: 0xe9e6d8, roughness: 0.55, side: THREE.DoubleSide });
  function flower(x, z, turn, size) {
    const f = new THREE.Group();
    f.position.set(x, 0.904, z);
    f.rotation.set(0.12, turn, 0.1);
    jasmine.add(f);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.CircleGeometry(size, 18), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * 0.5, p.getY(k) + size * 1.05, (p.getY(k) / size + 1) ** 2 * size * 0.16);
      g.computeVertexNormals();
      const m = add(g, petal, 0, 0.001, 0, [0, 0, 0], f);
      m.rotation.set(-Math.PI / 2, 0, (i / 5) * Math.PI * 2, 'YXZ');
    }
    add(new THREE.SphereGeometry(size * 0.28, 12, 8), plain(0xb9a65a, 0.7), 0, size * 0.2, 0, [0, 0, 0], f);
  }
  [[-0.13, -0.27, 0.3, 0.0085], [0.2, -0.05, 1.2, 0.0095], [0.245, -0.3, 2.1, 0.008], [-0.17, -0.14, 0.9, 0.009], [0.33, -0.27, 2.8, 0.0085], [0.09, 0.02, 1.7, 0.0085]].forEach((f) => flower(...f));
  const earth = plain(0x1c130c, 0.95), drop = plain(0x0a0d10, 0.05, { transparent: true, opacity: 0.55, depthWrite: false });
  for (let i = 0; i < 90; i++) {
    const near = i % 3, x = [-0.13, 0.22, 0.29][near] + (chance(i) - 0.5) * 0.12, z = [-0.24, -0.07, -0.28][near] + (chance(i + 70) - 0.5) * 0.1, s = 0.002 + chance(i + 140) ** 3 * 0.0085;
    add(dent(new THREE.IcosahedronGeometry(s, 2), s * 0.12, 900, i), earth, x, 0.9 + s * 0.5, z, [i, i, 0], soil).scale.y = 0.65;
  }
  for (let i = 0; i < 9; i++) add(new THREE.SphereGeometry(0.006 + chance(i + 5) * 0.008, 24, 12), drop, -0.16 + chance(i + 30) * 0.5, 0.9005, -0.31 + chance(i + 50) * 0.26, [0, 0, 0], soil).scale.y = 0.16;

  // Suara: embun napas keluar di dekat mulut, atau justru dari ujung jalan.
  const breath = { near: smoke([customerX + 0.03, 1.17, -0.52], 0.42, 0.24, 41.3, [0.95, 1.05, 1.15], 0.3, 0.9), far: smoke([-1.15, 1.25, -3.5], 1.3, 0.8, 47.9, [2.4, 2.9, 3.4], 0.25, 0.7) };

  let found = new Map(), now = 0;
  const shown = new Map();
  function reset() {
    found = new Map();
    shown.clear();
    offered = -1;
    push = 0;
    for (const g of [plate, money, jasmine, soil, ...prints]) g.visible = false;
    for (const s of steams) s.userData.goal = 0;
    for (const h of halves) h.visible = true;
  }
  const steams = [...scents.T3, ...scents.T4, breath.near, breath.far];

  return {
    reset,
    /** Untuk menyusun shader di awal: semua tampil sekali. */
    reveal() { for (const g of [plate, money, jasmine, soil, ...prints, ...steams]) g.visible = true; },
    /** Benda di meja, yang tidak pernah terlihat di pantulan teh. */
    onTable: [plate, money, jasmine, soil, ...prints, ...steams, torch],
    offerPlate() { if (offered < 0) { offered = now; plate.visible = true; emit('plate'); } },
    setPlate(kind, pushed) {
      halves[1].visible = kind === 'full';
      push = pushed;
    },
    /** `clue` adalah ID petunjuk, atau null jika tidak ada yang aneh. */
    show(check, clue) {
      if (found.has(check)) return;
      found.set(check, clue);
      shown.set(check, now);
      if (check === 'money') {
        money.visible = true;
        leaves.visible = clue !== null;
        emit('money');
      }
      if (check === 'smell' && clue) (clue === 'T3' ? jasmine : soil).visible = true;
      if (check === 'voice') emit(clue ? 'voiceFar' : 'voiceNear');
      if (check === 'story') emit(clue ? 'storyOdd' : 'storyClear');
    },
    update(t, dt, inspecting) {
      now = t;
      const since = (check) => (shown.has(check) ? t - shown.get(check) : -1);
      if (offered >= 0) {
        const k = smooth((t - offered) / 0.6);
        plate.position.set(PLATE[0], PLATE[1] + 0.02 * Math.sin(k * Math.PI), PLATE[2] + (1 - k) * 0.55 + push * 0.085);
      }
      const paid = since('money');
      if (paid >= 0) {
        const k = smooth(paid / 0.55);
        money.position.set(0.3 - (1 - k) * 0.08, 0.901 + 0.05 * Math.sin(k * Math.PI), -0.03 - (1 - k) * 0.3);
        leaves.scale.setScalar(Math.max(0.01, smooth((paid - 0.35) / 0.35)));
      }
      const smelled = since('smell'), scent = found.get('smell');
      for (const g of [jasmine, soil]) if (g.visible) g.children.forEach((m, i) => m.scale.lengthSq() && (m.visible = smelled > i * (g === soil ? 0.012 : 0.16)));
      for (const id of ['T3', 'T4']) for (const s of scents[id]) s.userData.goal = scent === id ? 4.5 : 0;
      const spoken = since('voice'), told = since('story');
      breath.near.userData.goal = (found.get('voice') === null && spoken < 3) || (told >= 0 && told < 3.4) ? 3.2 : 0;
      breath.far.userData.goal = found.get('voice') && spoken < 4 ? 4 : 0;
      for (const s of steams) {
        const u = s.material.uniforms.uStrength;
        u.value += (s.userData.goal - u.value) * Math.min(1, dt * 1.6);
        s.visible = u.value > 0.01;
      }
      const walked = since('steps');
      const lit = inspecting === 'steps' || (walked >= 0 && walked < 5);
      torch.intensity += ((lit ? 34 : walked >= 0 ? 7 : 0) - torch.intensity) * Math.min(1, dt * 3);
      if (walked >= 0 && found.get('steps') === null) {
        prints.forEach((m, i) => {
          const age = walked - 0.15 - i * 0.3;
          if (age > 0 && !m.visible) {
            m.visible = true;
            emit('step', i / prints.length);
          }
          m.material.opacity = 0.75 * smooth(age / 0.25);
        });
      }
    },
  };
}
