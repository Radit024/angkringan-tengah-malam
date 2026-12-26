// Lima stage: tempat dan cuaca di luar warung. Idnya sama dengan content/stages.toml.
// Meja, petromaks, dan tembok penangkap bayangan tidak pernah berubah, supaya semua petunjuk tetap terbaca di setiap stage.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math;
const chance = (n) => { const s = sin(n * 91.3 + 5.9) * 43758.5453; return s - Math.floor(s); };
const between = (n, a, b) => a + (b - a) * chance(n);

/** Warna langit dan kabut, kerapatan kabut, lalu kuat cahaya langit, bulan, dan lampu jalan. */
const MOODS = {
  jalan: { sky: 0x14253a, fog: 0x1f344d, density: 0.055, dome: 0.55, moon: 1.5, street: 30 },
  hujan: { sky: 0x152536, fog: 0x21374b, density: 0.075, dome: 0.6, moon: 0.7, street: 42 },
  kabut: { sky: 0x2b435a, fog: 0x2f4a63, density: 0.21, dome: 0.8, moon: 0.4, street: 70 },
  makam: { sky: 0x12233a, fog: 0x1b3049, density: 0.04, dome: 0.6, moon: 2.6, street: 0 },
  bambu: { sky: 0x15293c, fog: 0x1c3449, density: 0.05, dome: 0.6, moon: 2.3, street: 10 },
};
const MIST = 0x35536f;

export function createStages({ scene, add, plank, cyl, limb, dent, plain, dot, wallMat, bark, bamboo, sky, moon, street, hem }) {
  const time = { value: 0 }, wind = { value: 0 };
  const shade = plain(0x2a2c2c, 1);
  const groups = {}, drifting = [];
  let current = null, blown = [];

  /** Sebuah kelompok benda diam. Semua yang dibuat `fill` digabung per material. */
  function place(id, fill) {
    const g = (groups[id] ??= new THREE.Group());
    g.userData.live = true;
    if (!g.parent) scene.add(g);
    const before = new Set(scene.children);
    fill();
    const made = scene.children.filter((o) => !before.has(o)), batches = new Map();
    scene.updateMatrixWorld(true);
    for (const m of made) {
      if (m.isMesh && !m.material.transparent) {
        if (!batches.has(m.material)) batches.set(m.material, []);
        batches.get(m.material).push((m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld));
        m.removeFromParent();
      } else g.add(m);
    }
    for (const [material, list] of batches) {
      for (const geometry of list) for (const n of Object.keys(geometry.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geometry.deleteAttribute(n);
      const whole = new THREE.Mesh(mergeGeometries(list), material);
      whole.receiveShadow = true;
      g.add(whole);
    }
  }
  /** Gumpalan kabut lembut. `drift` meter ia bergeser bolak-balik dengan sangat pelan. */
  function haze(color, opacity, x, y, z, w, h, drift = 0) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, opacity, transparent: true, depthWrite: false, fog: false }));
    sprite.position.set(x, y, z);
    sprite.scale.set(w, h, 1);
    scene.add(sprite);
    if (drift) drifting.push({ sprite, x, drift, pace: 0.05 + 0.04 * chance(x + z) });
    return sprite;
  }
  const mist = (k = 1, drift = 0) => {
    haze(MIST, 0.55 * k, -3, 0.5, -12, 16, 3.4, drift);
    haze(MIST, 0.4 * k, -1.5, 0.3, -8, 12, 1.8, drift);
    haze(MIST, 0.22 * k, -2.4, 0.15, -4.6, 6, 0.9, drift);
  };
  /** Dahan bercabang. Tiap cabang lebih pendek dan lebih tipis dari induknya. */
  function branch(from, dir, length, radius, depth, seed, material, tips) {
    const to = from.clone().addScaledVector(dir, length);
    limb(from.toArray(), to.toArray(), radius, material, radius * 0.72);
    add(new THREE.SphereGeometry(radius * 0.74, 14, 10), material, to.x, to.y, to.z);
    if (!depth) { tips?.push(to); return; }
    const n = depth > 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const s = seed * 3.1 + i * 7.7 + depth, a = (i / n) * PI * 2 + chance(s) * 1.6, spread = between(s + 1, 0.55, 0.95);
      const next = dir.clone().add(new THREE.Vector3(cos(a) * spread, 0.18 + 0.2 * chance(s + 2), sin(a) * spread * 0.8)).normalize();
      branch(to, next, length * between(s + 3, 0.62, 0.82), radius * 0.68, depth - 1, s, material, tips);
    }
  }

  // ---------- Bangunan bersama ----------
  function walls() {
    add(plank(16, 1.0, 0.15, 0.01, 0.3), wallMat, -9.6, 0.5, -10);
    add(plank(6, 0.9, 0.15, 0.01, 0.3), wallMat, 6.6, 0.45, -10);
  }
  function house(x, z, turn = 0) {
    add(new THREE.BoxGeometry(4.4, 2.6, 3), shade, x, 1.3, z, [0, turn, 0]);
    add(new THREE.ConeGeometry(3.7, 1.5, 4), shade, x, 3.3, z, [0, PI / 4 + turn, 0]);
  }
  function poles(list) {
    for (const [x, z] of list) {
      add(cyl(0.06, 0.09, 5), shade, x, 2.5, z);
      add(new THREE.BoxGeometry(0.9, 0.07, 0.07), shade, x, 3.6, z);
    }
  }
  function banyan() {
    for (const [x, h, r] of [[3.7, 5, 0.42], [3.35, 4.4, 0.2], [4.15, 4.6, 0.24]]) add(cyl(r * 0.6, r, h), bark, x, h / 2, -9.4);
    for (const [x, y, r] of [[3.6, 4.6, 1.9], [1.9, 4.1, 1.15], [5.3, 4.2, 1.4]]) add(new THREE.SphereGeometry(r, 32, 24), shade, x, y, -9.6);
    for (let i = 0; i < 9; i++) limb([1.5 + i * 0.5, 4, -9.2], [1.5 + i * 0.5, 2.6 - (i % 3) * 0.4, -9.2], 0.02, shade);
  }

  // ---------- Jalan sepi ----------
  place('jalan', () => {
    walls();
    house(-6.4, -13);
    banyan();
    poles([[-3.1, -8.9], [-1.55, -15]]);
    haze(0x9fc3e0, 0.55, -2.2, 2.0, -11.5, 9, 6);
    mist();
  });

  // ---------- Hujan ----------
  const streaks = (count, spot, length, alpha) => {
    const base = new Float32Array(count * 6), data = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const { x, z, top, speed, gap } = spot(i);
      for (const e of [0, 1]) {
        base.set([x, 0, z], (i * 2 + e) * 3);
        data.set([e, top, speed + gap * 100], (i * 2 + e) * 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base, 3));
    g.setAttribute('drop', new THREE.BufferAttribute(data, 3));
    // Tiap titik jatuh dari `top` ke tanah, lalu mulai lagi. Ujung atasnya memudar.
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: time },
      vertexShader: `attribute vec3 drop; uniform float uTime; varying float vA; varying float vNear;
        void main(){
          float gap = floor(drop.z / 100.), speed = drop.z - gap * 100., span = drop.y + gap;
          float y = drop.y - mod(uTime * speed + fract(sin(dot(position.xz, vec2(12.98, 78.23))) * 43758.5) * span, span);
          vec3 p = vec3(position.x - .035 * (drop.y - y), max(0., y) + drop.x * ${length.toFixed(3)}, position.z);
          p.x -= drop.x * ${(length * 0.035).toFixed(4)};
          vA = (1. - drop.x) * step(0., y);
          vNear = 1. / (1. + .5 * dot(p - vec3(-.46, 1.57, -.08), p - vec3(-.46, 1.57, -.08)));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `varying float vA, vNear; void main(){ gl_FragColor = vec4(mix(vec3(.42, .55, .68), vec3(1., .82, .6), clamp(vNear * 1.6, 0., 1.)), vA * (${alpha.toFixed(2)} + .5 * vNear)); }`,
    });
    const lines = new THREE.LineSegments(g, m);
    lines.frustumCulled = false;
    scene.add(lines);
  };
  place('hujan', () => {
    walls();
    house(-6.8, -12.4, 0.2);
    house(-1.2, -16, -0.3);
    poles([[-3.6, -9]]);
    haze(0x9fc3e0, 0.6, -2.4, 2.2, -11, 10, 6);
    mist(1.25);
    streaks(2600, (i) => ({ x: between(i, -8, 6), z: -1.62 - 8.5 * chance(i + 4000) ** 1.5, top: between(i + 9000, 3.4, 4.6), speed: between(i + 2000, 7.5, 9.5), gap: 0 }), 0.24, 0.2);
    // Air menetes dari keliman terpal, lebih sering di bagian yang melorot.
    streaks(46, (i) => { const p = hem[Math.floor(chance(i + 77) * (hem.length - 1))]; return { x: p.x, z: p.z - 0.01, top: p.y - 0.01, speed: between(i + 60, 2.6, 3.4), gap: Math.round(between(i + 20, 1, 5)) }; }, 0.045, 0.5);
    // Percik dan riak di jalan.
    const rings = new THREE.Mesh(new THREE.PlaneGeometry(14, 7.4), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: time },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uTime; varying vec2 p;
        float h(vec2 v){ v = fract(v * vec2(123.34, 456.21)); v += dot(v, v + 45.32); return fract(v.x * v.y); }
        void main(){
          float a = 0.;
          for (int k = 0; k < 2; k++) {
            vec2 g = p * (3.2 + float(k) * 1.4) + float(k) * 7.3, i = floor(g);
            float beat = uTime * (1.1 + .5 * h(i + 3.)) + h(i) * 9., n = floor(beat), age = beat - n;
            vec2 c = vec2(h(i + n), h(i + n + 5.)) * .6 + .2;
            float r = length(g - i - c);
            a += exp(-pow((r - age * .34) / .035, 2.)) * (1. - age) * (1. - age) * step(r, .5);
          }
          float edge = smoothstep(7., 4., abs(p.x)) * smoothstep(3.7, 2.6, abs(p.y));
          gl_FragColor = vec4(.55, .7, .85, a * .3 * edge);
        }`,
    }));
    rings.position.set(-1.6, 0.035, -5.6);
    rings.rotation.x = -PI / 2;
    scene.add(rings);
  });

  // ---------- Kabut tebal ----------
  place('kabut', () => {
    walls();
    poles([[-2.7, -7.4]]);
    branch(new THREE.Vector3(-5, 0, -8.4), new THREE.Vector3(0.12, 1, 0).normalize(), 1.35, 0.17, 4, 3, bark);
    haze(0xa9c6dc, 0.5, -2.0, 1.7, -9.5, 8, 5);
    for (let i = 0; i < 9; i++) haze(i % 2 ? 0x54748f : 0x45647f, between(i, 0.45, 0.7), between(i + 9, -6.5, 1.5), between(i + 18, 0.2, 1.1), -2.7 - i * 0.75, between(i + 27, 5, 9), between(i + 36, 1.2, 2.6), 1.1);
  });

  // ---------- Dekat makam ----------
  const moss = wallMat.clone();
  moss.color.set(0x8d9c93);
  place('makam', () => {
    const outline = new THREE.Shape();
    outline.moveTo(-0.13, 0);
    outline.lineTo(-0.115, 0.4);
    outline.bezierCurveTo(-0.17, 0.46, -0.16, 0.56, -0.09, 0.6);
    outline.bezierCurveTo(-0.05, 0.62, -0.02, 0.67, 0, 0.74);
    outline.bezierCurveTo(0.02, 0.67, 0.05, 0.62, 0.09, 0.6);
    outline.bezierCurveTo(0.16, 0.56, 0.17, 0.46, 0.115, 0.4);
    outline.lineTo(0.13, 0);
    const stone = new THREE.ExtrudeGeometry(outline, { depth: 0.07, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -0.035);
    const rise = (z) => 0.12 + (-8.6 - z) * 0.17;
    // Tanah makam naik menjauh dari jalan, supaya nisan di belakang tetap terlihat.
    add(new THREE.PlaneGeometry(26, 7, 1, 1), plain(0x3a4238, 1), -3, rise(-12), -12, [-PI / 2 + 0.17, 0, 0]);
    for (let i = 0; i < 26; i++) {
      const row = i % 5, x = -8.2 + Math.floor(i / 5) * 1.75 + row * 0.42 + between(i, -0.2, 0.2), z = -9.3 - row * 1.05 + between(i + 30, -0.15, 0.15), y = rise(z);
      const size = between(i + 60, 0.8, 1.25), turn = between(i + 90, -0.18, 0.18), tilt = chance(i + 120) > 0.7 ? 0.24 : 0.07;
      add(plank(0.42 * size, 0.16, 0.95, 0.02, 0.6), moss, x, y + 0.05, z - 0.3, [0, turn, 0]);
      for (const [dz, k] of [[0.12, 1], [-0.72, 0.85]]) add(dent(stone.clone(), 0.0025, 30, i), moss, x, y + 0.02, z + dz, [between(i + 150, -tilt, tilt), turn, between(i + 180, -tilt, tilt)]).scale.setScalar(size * k);
    }
    // Pagar rendah dengan gapura terbuka tepat di seberang warung.
    for (const [x, w] of [[-8.2, 8.4], [3.2, 9]]) {
      add(plank(w, 0.5, 0.16, 0.012, 0.42), moss, x, 0.25, -8.7);
      add(plank(w, 0.05, 0.24, 0.012, 0.42), moss, x, 0.52, -8.7);
    }
    for (const x of [-3.75, -1.55]) {
      [[0.46, 0.24, 0.12], [0.36, 1.5, 0.99], [0.46, 0.09, 1.78], [0.38, 0.1, 1.88], [0.28, 0.1, 1.98], [0.16, 0.12, 2.09]].forEach(([w, h, y]) => add(plank(w, h, w, 0.012, 0.42), moss, x, y, -8.7));
    }
    const tips = [], flower = plain(0xb9bcae, 0.7, { side: THREE.DoubleSide });
    branch(new THREE.Vector3(-5.4, 0.3, -10.4), new THREE.Vector3(0.25, 1, 0.05).normalize(), 0.85, 0.15, 4, 11, bark, tips);
    branch(new THREE.Vector3(1.9, 0.3, -11.2), new THREE.Vector3(-0.35, 1, 0).normalize(), 1.0, 0.17, 4, 23, bark, tips);
    // Bunga kamboja di ujung dahan, sebagian sudah gugur.
    const bloom = (x, y, z, i) => { for (let k = 0; k < 5; k++) add(new THREE.CircleGeometry(0.045, 8), flower, x + cos(k * 1.257) * 0.04, y, z + sin(k * 1.257) * 0.04, [-1.1 + 0.3 * sin(i + k), k * 1.257, 0]).scale.y = 0.6; };
    tips.forEach((p, i) => i % 3 === 0 && bloom(p.x, p.y + 0.05, p.z, i));
    for (let i = 0; i < 16; i++) { const z = between(i + 200, -8.4, -7), x = between(i + 230, -6.5, 0.5); bloom(x, 0.03, z, i); }
    haze(0xb4cfe4, 0.4, -4.2, 3.4, -17, 11, 7);
    for (let i = 0; i < 6; i++) haze(0x4d6d88, 0.36, -7 + i * 1.7, 0.45 + 0.1 * (i % 2), -9 - (i % 3), 5, 0.9, 0.8);
    haze(MIST, 0.24, -2.4, 0.15, -4.8, 7, 0.8, 0.5);
  });

  // ---------- Kebun bambu ----------
  /** Batang dan daun condong mengikuti angin. Pangkalnya diam. */
  const windy = (material, flutter) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uTime: time, uWind: wind });
      shader.vertexShader = `uniform float uTime, uWind;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        float high = position.y * position.y * .035;
        transformed.x += uWind * high * (.55 + .45 * sin(uTime * .9 + position.x * .7 + position.z)) + ${flutter.toFixed(3)} * uWind * sin(uTime * 5.3 + position.x * 9. + position.y * 7.);
        transformed.z += uWind * high * .3 * sin(uTime * .7 + position.x);`);
    };
    material.customProgramCacheKey = () => `angin-${flutter}`;
    return material;
  };
  const cane = bamboo.clone();
  cane.color.set(0x7f9474);
  windy(cane, 0);
  const leaf = windy(plain(0x3f5540, 0.8, { side: THREE.DoubleSide }), 0.02);
  const leafShape = (() => {
    const g = new THREE.PlaneGeometry(0.34, 0.05, 6, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.34 + 0.5;
      p.setXYZ(i, p.getX(i) + 0.17, p.getY(i) * sin(PI * Math.max(0, Math.min(1, u)) ** 0.6) - 0.09 * u * u, Math.abs(p.getY(i)) * 0.4);
    }
    g.computeVertexNormals();
    return g;
  })();
  place('bambu', () => {
    const clumps = [[-6.6, -8.8, 15], [-4.3, -10.6, 15], [-3.2, -8.9, 12], [-1.1, -9.6, 14], [0.9, -9.0, 14], [3.0, -9.4, 14], [5.2, -8.9, 12], [-7.2, -6.2, 8]];
    let n = 0;
    for (const [cx, cz, count] of clumps) for (let i = 0; i < count; i++, n++) {
      const a = chance(n) * PI * 2, d = 0.08 + 0.5 * chance(n + 400), x = cx + cos(a) * d, z = cz + sin(a) * d, high = between(n + 800, 4.2, 6), out = between(n + 1200, 0.3, 1.3), r = between(n + 1600, 0.028, 0.048);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + cos(a) * out * 0.15, high * 0.6, z + sin(a) * out * 0.15), new THREE.Vector3(x + cos(a) * out, high, z + sin(a) * out));
      add(new THREE.TubeGeometry(curve, 14, r, 9), cane);
      for (let k = 1; k < 12; k++) {
        const p = curve.getPoint(k / 13);
        if (p.y > 3.6) break;
        add(cyl(r * 1.16, r * 1.16, 0.02, 9, true), cane, p.x, p.y, p.z);
      }
      for (let k = 0; k < 12; k++) {
        const p = curve.getPoint(between(n * 13 + k, 0.24, 0.8)), size = between(n * 17 + k, 0.7, 1.3);
        for (let j = 0; j < 2; j++) add(leafShape, leaf, p.x, p.y, p.z, [between(n + k * 3 + j, -0.5, 0.5), chance(n * 5 + k * 7 + j) * 6.28, between(n * 3 + k + j, -0.7, 0.3)]).scale.setScalar(size);
      }
    }
    // Daun kering di tanah.
    const dry = plain(0x6b5c3e, 0.9, { side: THREE.DoubleSide });
    for (let i = 0; i < 90; i++) add(leafShape, dry, between(i + 5000, -7, 2), 0.05, between(i + 5200, -8.6, -3), [-PI / 2 + between(i, -0.2, 0.2), 0, chance(i + 5400) * 6.28]).scale.setScalar(0.55);
    haze(0xb0cbe0, 0.42, -2.5, 2.8, -14, 10, 6);
    mist(0.8, 0.5);
  });
  {
    const m = plain(0x6f7a4c, 0.85, { side: THREE.DoubleSide });
    blown = Array.from({ length: 16 }, (_, i) => {
      const mesh = new THREE.Mesh(leafShape, m);
      mesh.scale.setScalar(0.45);
      mesh.userData.i = i;
      groups.bambu.add(mesh);
      return mesh;
    });
  }

  // Pembeli berikutnya menunggu di dalam kabut. Satu bentuk untuk semua orang, jadi tidak memberi petunjuk apa pun.
  const waiting = { goal: 0, shown: 0, since: 0 };
  const shroud = new THREE.MeshBasicMaterial({ color: 0x0f1c29, transparent: true, opacity: 0, fog: false });
  {
    const body = new THREE.LatheGeometry([[0, 0], [0.17, 0], [0.19, 0.3], [0.2, 0.75], [0.215, 1.05], [0.252, 1.3], [0.24, 1.38], [0.19, 1.44], [0.1, 1.48], [0.075, 1.51], [0.092, 1.56], [0.104, 1.62], [0.1, 1.7], [0.064, 1.76], [0, 1.78]].map(([r, y]) => new THREE.Vector2(r, y)), 48);
    const figure = new THREE.Mesh(body, shroud);
    figure.scale.z = 0.62;
    figure.position.set(-1.72, 0, -5.4);
    figure.renderOrder = 1;
    figure.userData.live = true;
    waiting.figure = figure;
    groups.kabut.add(figure);
  }

  function set(id) {
    const mood = MOODS[id];
    if (!mood) throw new Error(`stage ${id} belum punya wujud`);
    current = id;
    for (const [name, g] of Object.entries(groups)) g.visible = name === id;
    scene.background.set(mood.sky);
    scene.fog.color.set(mood.fog);
    scene.fog.density = mood.density;
    sky.intensity = mood.dome;
    moon.intensity = mood.moon;
    street.intensity = mood.street;
  }
  set('jalan');
  return {
    groups: Object.values(groups),
    set,
    /** Untuk menyusun shader di awal: semua tampil sekali. */
    reveal() { waiting.figure.visible = true; for (const g of Object.values(groups)) g.visible = true; },
    /** Ada pembeli lain yang menunggu di kabut. Sosoknya hilang saat ia datang, lalu yang berikutnya muncul. */
    queue(on) {
      waiting.goal = on ? 1 : 0;
      waiting.shown = 0;
      waiting.since = null;
    },
    update(t, dt) {
      time.value = t;
      waiting.since = (waiting.since ?? 0) + dt;
      if (waiting.since > 6) waiting.shown += (waiting.goal - waiting.shown) * Math.min(1, dt * 0.6);
      shroud.opacity = 0.5 * waiting.shown;
      waiting.figure.visible = waiting.shown > 0.01;
      waiting.figure.position.x = -1.72 + 0.015 * sin(t * 0.6);
      for (const { sprite, x, drift, pace } of drifting) sprite.position.x = x + drift * sin(t * pace + x);
      if (current !== 'bambu') return;
      // Embusan datang dan reda, tidak pernah berulang persis.
      wind.value = 0.55 + 0.3 * sin(t * 0.37) + 0.25 * sin(t * 0.83 + 1);
      for (const m of blown) {
        const { i } = m.userData, period = between(i, 6, 11), k = t / period + chance(i + 30), n = Math.floor(k), u = k - n, s = i * 31 + n;
        m.position.set(-6.5 + 9 * u, between(s, 1.2, 3.2) * (1 - u * u) + 0.05, between(s + 9, -7.5, -2.4) + 0.4 * sin(u * 9 + i));
        m.rotation.set(u * 14 + i, u * 9, u * 11);
      }
    },
  };
}
