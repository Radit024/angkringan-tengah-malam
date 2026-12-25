// Susunan warung dari kotak abu-abu, kamera A. Terpisah dari prototipe di web/game.
// Satuan meter. Penjual di z positif, pembeli dan jalan di z negatif.
// ?panel menandai area yang tertutup panel game. ?orang=2 atau ?orang=3 mengganti bentuk pembeli.
import * as THREE from 'three';

const CAMERA = { at: [0.2, 1.6, 1.0], look: [0.2, 0.88, -1.1], fov: 54 };
const LAMP = [-0.46, 1.57, -0.08];
const CUSTOMER_X = 0.1;
const query = new URLSearchParams(location.search);

const scene = new THREE.Scene();
const NIGHT = 0x14253a;
const MIST = 0x35536f;
scene.background = new THREE.Color(NIGHT);
scene.fog = new THREE.FogExp2(0x1f344d, 0.055);

const gray = (v) => new THREE.MeshStandardMaterial({ color: new THREE.Color(v, v, v), roughness: 0.9, side: THREE.DoubleSide });
function add(geometry, v, x, y, z, rot = [0, 0, 0], parent = scene) {
  const mesh = new THREE.Mesh(geometry, gray(v));
  mesh.position.set(x, y, z);
  mesh.rotation.set(...rot);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 24);
/** Batang dari satu titik ke titik lain, untuk anggota badan, bambu, dan kabel. */
function limb(from, to, radius, v) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const mesh = add(new THREE.CapsuleGeometry(radius, a.distanceTo(b), 6, 14), v, 0, 0, 0);
  mesh.position.copy(a).lerp(b, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return mesh;
}
/** Kain dari fungsi (u, v) ke titik, dengan u dan v dari 0 sampai 1. */
function cloth(v, at) {
  const geometry = new THREE.PlaneGeometry(1, 1, 48, 24);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...at(p.getX(i) + 0.5, p.getY(i) + 0.5));
  geometry.computeVertexNormals();
  return add(geometry, v, 0, 0, 0);
}

// Gerobak: meja 2,2 x 0,75 m, tinggi 0,9 m.
add(box(2.2, 0.05, 0.75), 0.3, 0, 0.875, 0);
add(box(2.0, 0.6, 0.6), 0.2, 0, 0.55, 0);
for (const x of [-1.05, 1.05]) for (const z of [-0.33, 0.33]) add(box(0.06, 1.2, 0.06), 0.25, x, 1.5, z);
for (const z of [-0.33, 0.33]) add(box(2.16, 0.14, 0.03), 0.22, 0, 2.03, z);

// Terpal: atap melorot di antara ikatan bambu, dan tirai kusut di sisi kiri.
const sag = (u) => 0.1 * Math.abs(Math.sin(u * Math.PI * 3)) + 0.015 * Math.sin(u * 40);
cloth(0.2, (u, v) => [-1.6 + u * 3.3, 2.2 - 0.36 * (1 - v) - sag(u) * (1 - v), -1.45 + v * 2.1]);
limb([-1.65, 1.86, -1.44], [1.75, 1.84, -1.44], 0.02, 0.3);
for (const x of [-1.55, 1.65]) limb([x, 0, -1.5], [x, 1.9, -1.44], 0.022, 0.3);
cloth(0.17, (u, v) => [-1.5 + 0.05 * Math.sin(u * 22) * (1.2 - v), 0.55 + v * 1.4, -1.42 + u * 1.15]);

// Tungku dan tiga ceret, maju ke arah pemain di kiri.
add(box(0.78, 0.1, 0.66), 0.14, -0.62, 0.95, 0.02);
for (const [x, z, s, turn] of [[-0.44, 0.2, 1.15, -0.7], [-0.68, -0.16, 1, 0.2], [-0.3, -0.2, 0.72, 0.15]]) {
  const kettle = new THREE.Group();
  kettle.position.set(x, 1, z);
  kettle.rotation.y = turn;
  kettle.scale.setScalar(s);
  scene.add(kettle);
  add(cyl(0.1, 0.13, 0.17), 0.42, 0, 0.085, 0, [0, 0, 0], kettle);
  add(new THREE.SphereGeometry(0.1, 20, 10, 0, 6.3, 0, 1.5), 0.48, 0, 0.165, 0, [0, 0, 0], kettle).scale.y = 0.45;
  add(new THREE.SphereGeometry(0.016, 12, 8), 0.2, 0, 0.22, 0, [0, 0, 0], kettle);
  add(new THREE.TorusGeometry(0.1, 0.007, 8, 24, Math.PI), 0.5, 0, 0.19, 0, [0, 0, 0], kettle);
  add(cyl(0.012, 0.022, 0.15), 0.42, 0.15, 0.12, 0, [0, 0, -0.8], kettle);
}

// Makanan di kanan: dua nampan, bungkusan nasi miring-miring, dan toples kerupuk.
add(box(0.36, 0.03, 0.26), 0.4, 0.62, 0.915, -0.2, [0, 0.08, 0]);
add(box(0.32, 0.03, 0.24), 0.35, 0.67, 0.915, 0.1, [0, -0.1, 0]);
for (const [x, z, lean, turn] of [[0.5, -0.25, 0.1, 0.2], [0.6, -0.27, -0.15, 1], [0.71, -0.23, 0.2, 2.1], [0.55, -0.15, -0.1, 0.6], [0.67, -0.13, 0.12, 1.5]]) {
  add(new THREE.ConeGeometry(0.055, 0.1, 4), 0.55, x, 0.975, z, [lean, turn, lean / 2]);
}
for (let i = 0; i < 7; i++) limb([0.56 + i * 0.03, 0.945, 0.04], [0.55 + i * 0.035, 0.945, 0.2], 0.008, 0.5);
add(cyl(0.08, 0.08, 0.22), 0.4, 0.93, 1.01, -0.16);
add(cyl(0.082, 0.082, 0.03), 0.25, 0.93, 1.135, -0.16);

// Gantungan di tiang kanan: renceng saset, plastik kerupuk, dan serbet.
for (const [x, z, n] of [[0.98, -0.36, 7], [1.1, -0.36, 5]]) {
  for (let i = 0; i < n; i++) add(box(0.075, 0.075, 0.012), 0.34 + (i % 2) * 0.08, x, 1.9 - i * 0.085, z, [0, 0.1 * (i % 3), 0]);
}
add(new THREE.SphereGeometry(0.11, 18, 14), 0.42, 0.86, 1.68, -0.36).scale.set(0.85, 1.25, 0.6);
cloth(0.45, (u, v) => [1.0 + u * 0.13, 1.0 + v * 0.28, -0.29 + 0.012 * Math.sin(u * 14)]);

// Petromaks bertudung, menggantung rendah di atas meja.
const lamp = new THREE.Group();
lamp.position.set(...LAMP);
scene.add(lamp);
add(cyl(0.004, 0.004, 0.4), 0.3, 0, 0.32, 0, [0, 0, 0], lamp);
add(cyl(0.035, 0.05, 0.08), 0.35, 0, 0.13, 0, [0, 0, 0], lamp);
add(cyl(0.05, 0.16, 0.045), 0.3, 0, 0.075, 0, [0, 0, 0], lamp);
add(cyl(0.05, 0.075, 0.1), 0.35, 0, -0.11, 0, [0, 0, 0], lamp).material.side = THREE.FrontSide;
lamp.add(new THREE.Mesh(cyl(0.042, 0.042, 0.12), new THREE.MeshBasicMaterial({ color: 0xfff0d2 })));
lamp.traverse((m) => (m.castShadow = false));

// Bangku panjang dan pembeli yang membungkuk ke meja, bertopi dan bersarung di bahu.
add(box(1.9, 0.05, 0.26), 0.3, 0.05, 0.5, -0.98);
for (const x of [-0.75, 0.85]) add(box(0.05, 0.48, 0.22), 0.25, x, 0.24, -0.98);
const c = CUSTOMER_X;
// Tiga bentuk hanya untuk menguji bayangan: bertopi, tinggi bercaping, pendek berkerudung.
const kind = query.get('orang') ?? '1';
const up = { 1: 0, 2: 0.09, 3: -0.08 }[kind] ?? 0;
const torso = add(new THREE.SphereGeometry(0.2, 28, 20), 0.5, c, 0.9 + up / 2, -0.9, [0.28, 0, 0]);
torso.scale.set(1, 1.7 + up, 0.72);
limb([c - 0.17, 1.12 + up, -0.83], [c + 0.17, 1.12 + up, -0.83], 0.075, 0.5);
limb([c, 1.12 + up, -0.82], [c, 1.28 + up, -0.76], 0.052, 0.6);
add(new THREE.SphereGeometry(0.1, 24, 18), 0.6, c, 1.34 + up, -0.74, [0.2, 0, 0]).scale.set(0.9, 1.2, 1);
if (kind === '2') {
  add(new THREE.ConeGeometry(0.23, 0.13, 32, 1, true), 0.35, c, 1.43 + up, -0.74, [0.16, 0, 0]);
} else if (kind === '3') {
  add(new THREE.SphereGeometry(0.122, 28, 20), 0.35, c, 1.35 + up, -0.765, [0.2, 0, 0]).scale.set(0.95, 1.2, 1);
  add(cyl(0.1, 0.23, 0.26), 0.35, c, 1.17 + up, -0.79);
} else {
  add(new THREE.SphereGeometry(0.108, 24, 12, 0, 6.3, 0, 1.5), 0.25, c, 1.375, -0.75, [0.2, 0, 0]);
  add(cyl(0.095, 0.095, 0.012), 0.25, c, 1.36, -0.67, [0.35, 0, 0]);
}
for (const s of [-1, 1]) {
  limb([c + s * 0.2, 1.1 + up, -0.82], [c + s * 0.25, 0.95, -0.42], 0.048, 0.5);
  limb([c + s * 0.08, 0.6, -0.95], [c + s * 0.13, 0.56, -0.6], 0.07, 0.3);
  limb([c + s * 0.13, 0.54, -0.58], [c + s * 0.13, 0.08, -0.62], 0.05, 0.3);
}
limb([c + 0.25, 0.95, -0.42], [c + 0.08, 0.98, -0.24], 0.036, 0.6);
limb([c - 0.25, 0.95, -0.42], [c - 0.12, 0.93, -0.24], 0.036, 0.6);
add(cyl(0.042, 0.038, 0.13), 0.75, c, 0.965, -0.22);

// Tembok rendah di belakang bangku menangkap bayangan pembeli supaya tegak dan terbaca.
// Bayangan adalah petunjuk, jadi area tembok ini tidak boleh ditutupi benda lain.
add(box(4.6, 1.6, 0.12), 0.36, 2.86, 0.8, -2.05);
add(box(4.7, 0.06, 0.2), 0.3, 2.86, 1.63, -2.05);
add(box(0.2, 1.74, 0.2), 0.34, 0.6, 0.87, -2.05);

// Jalan sepi: kanstin, aspal, dan pagar di seberang.
const ground = add(new THREE.PlaneGeometry(60, 60), 0.2, 0, 0, 0, [-Math.PI / 2, 0, 0]);
ground.castShadow = false;
add(box(60, 0.12, 0.18), 0.32, 0, 0.06, -3.6);
add(box(60, 0.02, 5), 0.12, 0, 0.005, -6.3);
add(box(16, 1.0, 0.15), 0.17, -9.6, 0.5, -10);
add(box(6, 0.9, 0.15), 0.17, 6.6, 0.45, -10);

// Rumah gelap di kiri dan satu pohon besar di kanan.
add(box(4.4, 2.6, 3), 0.12, -6.4, 1.3, -13);
add(new THREE.ConeGeometry(3.7, 1.5, 4), 0.1, -6.4, 3.3, -13, [0, Math.PI / 4, 0]);
for (const [x, h, r] of [[3.7, 5, 0.42], [3.35, 4.4, 0.2], [4.15, 4.6, 0.24]]) add(cyl(r * 0.6, r, h), 0.12, x, h / 2, -9.4);
for (const [x, y, r] of [[3.6, 4.6, 1.9], [1.9, 4.1, 1.15], [5.3, 4.2, 1.4]]) add(new THREE.SphereGeometry(r, 20, 14), 0.11, x, y, -9.6);
for (let i = 0; i < 9; i++) limb([1.5 + i * 0.5, 4, -9.2], [1.5 + i * 0.5, 2.6 - (i % 3) * 0.4, -9.2], 0.02, 0.12);

// Tiang listrik dengan kabel melorot, menarik mata ke dalam jalan.
const poles = [[-3.1, -8.9], [-1.55, -15]];
for (const [x, z] of poles) {
  add(cyl(0.06, 0.09, 5), 0.13, x, 2.5, z);
  add(box(0.9, 0.07, 0.07), 0.13, x, 3.6, z);
}
for (const side of [-0.4, 0.4]) {
  let last = null;
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const point = [THREE.MathUtils.lerp(-7, -3.1, t) + side, 3.6 - 1.1 * 4 * t * (1 - t) * 0.5, THREE.MathUtils.lerp(-5, -8.9, t)];
    if (last) limb(last, point, 0.012, 0.1);
    last = point;
  }
}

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
}

// Dingin: langit malam, bulan dari belakang untuk tepi siluet, dan lampu jalan jauh di balik kabut.
scene.add(new THREE.HemisphereLight(0x7fa6cc, 0x1a2632, 0.55));
const moon = new THREE.DirectionalLight(0x9cc4ec, 1.5);
moon.position.set(-3, 4.5, -6);
scene.add(moon);
const street = new THREE.PointLight(0xa8cbe8, 30, 14);
street.position.set(-2.4, 3.2, -11);
scene.add(street);
haze(0x9fc3e0, 0.55, -2.2, 2.0, -11.5, 9, 6);
// Kabut berlapis: makin jauh makin tebal.
haze(MIST, 0.55, -3, 0.5, -12, 16, 3.4);
haze(MIST, 0.4, -1.5, 0.3, -8, 12, 1.8);
haze(MIST, 0.22, -2.4, 0.15, -4.6, 6, 0.9);

// Hangat: inti petromaks hampir putih, pantulannya jingga.
const key = new THREE.SpotLight(0xffa45c, 7, 12, 1.2, 0.35, 1.35);
key.position.set(...LAMP);
key.target.position.set(0.5, 0.4, -1.6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 0.15;
key.shadow.normalBias = 0.02;
key.shadow.radius = 3;
scene.add(key, key.target);
// Pengisi lemah untuk ceret dan bagian dalam terpal, tanpa bayangan.
const fill = new THREE.PointLight(0xff9a50, 0.45, 3.5);
fill.position.set(...LAMP);
scene.add(fill);
haze(0xffa860, 0.42, LAMP[0], LAMP[1] - 0.01, LAMP[2], 0.8, 0.7, THREE.AdditiveBlending);

// Bara tungku: titik hangat kedua, lebih merah dan jauh lebih kecil.
for (const [x, z, r] of [[-0.42, 0.18, 0.152], [-0.66, -0.17, 0.134]]) {
  const coals = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: 0xc23a0c }));
  coals.position.set(x, 1.002, z);
  coals.rotation.x = -Math.PI / 2;
  scene.add(coals);
}
const ember = new THREE.PointLight(0xff5a20, 0.16, 0.9);
ember.position.set(-0.47, 1.05, -0.02);
scene.add(ember);

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.05, 60);
camera.position.set(...CAMERA.at);
camera.lookAt(...CAMERA.look);

function draw() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.render(scene, camera);
}
document.body.classList.toggle('panel', query.has('panel'));
addEventListener('resize', draw);
draw();
