// Benda yang menjadi menu di layar pembuka: judul cat di tembok, Buku Utang, kertas cara bermain, dan radio.
// Saat malam dimulai, benda di meja ditarik ke arah penjual supaya mejanya kosong untuk pembeli.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat } from './materials.js';

/** Angka acak tetap, supaya noda selalu sama. */
const chance = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

function canvas(width, height, draw) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  draw(c.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Cat tangan yang sudah lama: tepi goyah, mengelupas, dan sedikit meleleh. */
const painted = () =>
  canvas(2048, 1280, (pen, w, h) => {
    pen.font = "bold 372px Georgia, 'Times New Roman', serif";
    pen.textBaseline = 'alphabetic';
    pen.lineJoin = 'round';
    ['Angkringan', 'Tengah', 'Malam'].forEach((word, i) => {
      const y = 350 + i * 385;
      const wide = pen.measureText(word).width, fit = Math.min(1, (w - 60) / wide);
      pen.save();
      pen.translate(30, y);
      pen.scale(fit, 1);
      pen.rotate(-0.012 + i * 0.006);
      pen.fillStyle = '#efe3cb';
      pen.fillText(word, 0, 0);
      pen.restore();
    });
    // Lelehan pendek di bawah beberapa huruf.
    pen.fillStyle = '#efe3cb';
    for (const [x, y, l] of [[212, 346, 70], [905, 348, 46], [1410, 350, 88], [330, 735, 60], [760, 1118, 74]]) {
      pen.beginPath();
      pen.roundRect(x, y - 12, 9, l, 5);
      pen.fill();
    }
    pen.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 5200; i++) {
      const r = 0.8 + chance(i + 900) ** 5 * 13;
      pen.globalAlpha = 0.35 + 0.65 * chance(i + 300);
      pen.beginPath();
      pen.ellipse(chance(i) * w, chance(i + 5000) * h, r * (1 + chance(i + 40)), r * 0.7, chance(i + 77) * 3, 0, 7);
      pen.fill();
    }
    // Sapuan kuas yang tipis.
    for (let i = 0; i < 260; i++) {
      pen.globalAlpha = 0.1 + 0.16 * chance(i + 60);
      pen.fillRect(chance(i + 1) * w - 200, chance(i + 2000) * h, 120 + chance(i + 3) * 420, 1.5 + chance(i + 4) * 2.5);
    }
  });

function stain(pen, w, h, count, color) {
  for (let i = 0; i < count; i++) {
    pen.fillStyle = `rgb(${color} / ${0.03 + chance(i + 9) * 0.07})`;
    pen.fillRect(chance(i) * w, chance(i + 400) * h, 2 + chance(i + 7) * 12, 1 + chance(i + 8) * 5);
  }
}

const sheetFace = () =>
  canvas(768, 1056, (pen, w, h) => {
    pen.fillStyle = '#d3c6a8';
    pen.fillRect(0, 0, w, h);
    stain(pen, w, h, 1400, '92 66 36');
    pen.strokeStyle = 'rgb(70 90 120 / 35%)';
    pen.lineWidth = 3;
    for (let y = 250; y < h - 40; y += 92) {
      pen.beginPath();
      pen.moveTo(30, y);
      pen.lineTo(w - 30, y);
      pen.stroke();
    }
    pen.fillStyle = '#241a13';
    pen.font = "bold 108px 'Segoe Print', Georgia, serif";
    pen.fillText('Cara', 60, 150);
    pen.font = "bold 84px 'Segoe Print', Georgia, serif";
    ['bermain', '1 periksa', '2 cocokkan', '3 putuskan'].forEach((line, i) => pen.fillText(line, 60, 262 + i * 184));
    // Bekas gelas teh.
    pen.strokeStyle = 'rgb(110 62 22 / 38%)';
    pen.lineWidth = 13;
    pen.beginPath();
    pen.arc(590, 900, 118, 0.4, 5.6);
    pen.stroke();
  });

const labelFace = () =>
  canvas(512, 256, (pen, w, h) => {
    pen.fillStyle = '#cdbd9c';
    pen.fillRect(0, 0, w, h);
    stain(pen, w, h, 700, '84 58 30');
    pen.fillStyle = '#2a1d14';
    pen.font = "italic 92px 'Segoe Print', Georgia, serif";
    pen.textAlign = 'center';
    pen.fillText('Buku', 256, 108);
    pen.fillText('Utang', 256, 212);
  });

/** Kisi pengeras suara dari anyaman kain, dengan debu di sela-selanya. */
const grilleFace = () =>
  canvas(512, 384, (pen, w, h) => {
    pen.fillStyle = '#4c3b28';
    pen.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8)
      for (let x = 0; x < w; x += 8) {
        const v = 70 + chance(x * 3 + y) * 50 + ((x + y) % 16 ? 0 : 42);
        pen.fillStyle = `rgb(${v} ${v * 0.8} ${v * 0.52})`;
        pen.fillRect(x + 1, y + 1, 6, 6);
      }
    stain(pen, w, h, 500, '20 14 8');
  });

const dialFace = () =>
  canvas(512, 128, (pen, w, h) => {
    pen.fillStyle = '#e8cf98';
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = '#2a1c10';
    pen.font = 'bold 40px Georgia, serif';
    ['88', '94', '100', '106'].forEach((n, i) => pen.fillText(n, 24 + i * 122, 56));
    for (let x = 20; x < w - 10; x += 15) pen.fillRect(x, 74, 3, x % 4 ? 18 : 32);
    pen.fillStyle = '#a02a14';
    pen.fillRect(318, 10, 7, 108);
  });

export function createMenu(scene) {
  const desk = new THREE.Group();
  desk.userData.live = true;
  /** Bahan tiap benda, supaya bendanya ikut terang saat disorot. */
  const parts = { book: [], help: [], sound: [] };
  let owner = 'book';
  function own(material) {
    if (material.map) Object.assign(material, { emissiveMap: material.map });
    material.emissive = new THREE.Color(0xffc890);
    material.emissiveIntensity = 0;
    parts[owner].push(material);
    return material;
  }
  const dyed = (name, color) => {
    const m = mat(name).clone();
    m.color.set(color);
    return own(m);
  };
  const face = (map, extra) => own(new THREE.MeshStandardMaterial({ map, roughness: 0.95, ...extra }));
  function put(parent, geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const items = {};
  const item = (x, z, turn) => {
    const g = new THREE.Group();
    g.position.set(x, 0.901, z);
    g.rotation.y = turn;
    desk.add(g);
    items[owner] = g;
    return g;
  };

  // Buku Utang
  const book = item(-0.15, 0.03, 0.2), binding = dyed('sarong', 0x9a8a86), pages = dyed('wraps', 0xd8cdb8);
  put(book, new RoundedBoxGeometry(0.17, 0.006, 0.23, 3, 0.0025), binding, 0, 0.003, 0);
  put(book, new RoundedBoxGeometry(0.16, 0.022, 0.22, 3, 0.002), pages, 0.003, 0.017, 0);
  put(book, new RoundedBoxGeometry(0.17, 0.006, 0.23, 3, 0.0025), binding, 0, 0.031, 0, 0, 0, 0.012);
  put(book, new THREE.PlaneGeometry(0.115, 0.058), face(labelFace()), 0, 0.0352, -0.035, -Math.PI / 2);

  // Kertas cara bermain, ujungnya sedikit melengkung.
  owner = 'help';
  const sheet = new THREE.PlaneGeometry(0.16, 0.22, 24, 32), p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 0.08, y = p.getY(i) / 0.11;
    p.setZ(i, 0.0015 + 0.02 * Math.max(0, x * 0.6 + y * 0.6 - 0.45) ** 2 + 0.012 * Math.max(0, -x * 0.7 - y * 0.7 - 0.6) ** 2 + 0.0008 * Math.sin(x * 5 + y * 3));
  }
  sheet.computeVertexNormals();
  put(item(0.17, 0.05, -0.12), sheet, face(sheetFace(), { side: THREE.DoubleSide }), 0, 0.007, 0, -Math.PI / 2);

  // Radio tua
  owner = 'sound';
  const radio = item(0.33, -0.2, -0.16), shell = dyed('cartWood', 0xc79a72), metal = dyed('nickel', 0xffffff);
  put(radio, new RoundedBoxGeometry(0.2, 0.125, 0.07, 4, 0.012), shell, 0, 0.0665, 0);
  put(radio, new RoundedBoxGeometry(0.104, 0.092, 0.006, 3, 0.003), metal, -0.04, 0.068, 0.0345);
  put(radio, new THREE.PlaneGeometry(0.094, 0.082), face(grilleFace()), -0.04, 0.068, 0.0379);
  put(radio, new RoundedBoxGeometry(0.076, 0.026, 0.006, 3, 0.003), metal, 0.054, 0.098, 0.0345);
  const dial = new THREE.MeshStandardMaterial({ map: dialFace(), roughness: 0.4, emissive: new THREE.Color(0xffa650) });
  dial.emissiveMap = dial.map;
  put(radio, new THREE.PlaneGeometry(0.068, 0.019), dial, 0.054, 0.098, 0.0379);
  for (const x of [0.034, 0.074]) {
    put(radio, new THREE.CylinderGeometry(0.0125, 0.0135, 0.012, 36), metal, x, 0.052, 0.04, Math.PI / 2);
    put(radio, new RoundedBoxGeometry(0.002, 0.011, 0.002, 2, 0.0008), pages, x, 0.054, 0.0465);
  }
  const rod = put(radio, new THREE.CylinderGeometry(0.0011, 0.0019, 0.26, 12), metal, 0.045, 0.245, -0.022, 0, 0, 0.42);
  rod.position.x = 0.03;
  for (const x of [-0.07, 0.07]) put(radio, new THREE.CylinderGeometry(0.008, 0.009, 0.006, 20), metal, x, 0.003, 0);
  scene.add(desk);

  // Judul di tembok menerima cahaya petromaks. Saat padam ia hanya memantulkan biru malam.
  const paint = new THREE.MeshStandardMaterial({ map: painted(), transparent: true, roughness: 0.92, emissive: new THREE.Color(0x8fb8dc), polygonOffset: true, polygonOffsetFactor: -2 });
  paint.emissiveMap = paint.map;
  const title = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.75), paint);
  title.position.set(1.36, 1.2, -1.982);
  title.receiveShadow = true;
  title.userData.live = true;
  scene.add(title);

  const glow = { book: 0, help: 0, sound: 0 };
  return {
    /** Benda yang disorot terangkat dan sedikit miring ke arah pemain, sedangkan kamera tetap diam.
     *  `mix` 1 di layar pembuka dan 0 saat malam; `light` terang petromaks. */
    update(mix, light, hovered, soundOn, dt, still) {
      desk.visible = title.visible = mix > 0.01;
      // Di layar sempit judulnya berupa tulisan biasa (style.css).
      title.visible &&= innerWidth > 760;
      if (!desk.visible) return;
      desk.position.z = (1 - mix) * 0.8;
      paint.opacity = mix;
      paint.emissiveIntensity = 0.42 * (1 - light) + 0.12;
      for (const id of Object.keys(glow)) {
        glow[id] += ((hovered === id ? 1 : 0) - glow[id]) * Math.min(1, dt * 9);
        const raise = still ? 0 : glow[id];
        items[id].position.y = 0.901 + raise * (id === 'sound' ? 0.008 : 0.035);
        items[id].rotation.x = raise * (id === 'sound' ? 0 : 0.2);
        for (const m of parts[id]) m.emissiveIntensity = 0.3 * glow[id];
      }
      dial.emissiveIntensity = soundOn ? 1.1 : 0;
    },
    hide() {
      desk.visible = title.visible = false;
    },
  };
}
