// Gerakan: napas, kepala, dan jari pembeli; uap; bara; petromaks.
// Semuanya fungsi dari waktu t (detik) dan seed, tanpa keadaan tersimpan, jadi detik yang sama selalu memberi gambar yang sama.
// Seed berasal dari nomor urut pembeli. Jangan pernah menurunkannya dari jati diri pembeli: gerakan tidak boleh membocorkan hantu.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const { sin, floor, max, min } = Math;
const ease = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const chance = (n) => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - floor(s); };
/** Derau halus satu dimensi, -1 sampai 1. */
function drift(x, seed) {
  const i = floor(x), f = x - i, a = chance(i + seed * 57), b = chance(i + 1 + seed * 57);
  return (a + (b - a) * f * f * (3 - 2 * f)) * 2 - 1;
}

// ---------- Pembeli ----------
const DEFORM = `
uniform float uBreath, uUp, uWrong, uVeil; uniform vec3 uHead; uniform vec2 uTap;
#ifdef ARMS
attribute vec4 aBone; uniform mat4 uBones[6];
vec4 rig(vec4 p) {
  int s = int(aBone.w + .5) * 3;
  return p * (1. - aBone.x - aBone.y - aBone.z) + aBone.x * (uBones[s] * p) + aBone.y * (uBones[s + 1] * p) + aBone.z * (uBones[s + 2] * p);
}
#endif
mat3 headTurn(float k) {
  vec3 a = uHead * k; vec3 s = sin(a), c = cos(a);
  return mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.) * mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y) * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x);
}
float headWeight(vec3 p) { return smoothstep(1.13, 1.28, p.y - uUp); }
vec3 alive(vec3 p) {
  // Dada mengembang ke depan, bahu naik. Siku dan tangan tetap bertumpu di meja.
  float y = p.y - uUp;
  float trunk = max(smoothstep(-.56, -.72, p.z), smoothstep(1.06, 1.15, y));
  float rise = smoothstep(.74, 1.1, y) * trunk;
  float chest = smoothstep(.72, .92, y) * smoothstep(1.16, 1.0, y) * smoothstep(-.86, -.72, p.z) * trunk * smoothstep(.2, .12, abs(p.x));
  p += uBreath * vec3(0., .0075 * rise, .0085 * chest - .002 * rise);
#ifdef VEIL
  // Masker dan lilitan sarung diturunkan ke dagu saat minum.
  float loose = uVeil * smoothstep(1.17, 1.21, y);
  p += loose * vec3(0., -.05, .012);
#endif
  float k = headWeight(p);
  vec3 pivot = vec3(0., 1.17 + uUp, -.745);
  p = mix(p, pivot + headTurn(1.) * (p - pivot), k);
#ifdef FINGERS
  vec2 q = p.xz - vec2(-.103, -.208), D = vec2(.4969, .8678);
  float s = dot(q, D), u = dot(q, vec2(.8678, -.4969));
  float first = smoothstep(-.0015, .0015, u - (.019 + .07 * s));
  float second = smoothstep(-.0015, .0015, u + .0002 + .025 * s) * (1. - first);
  p.y += max(0., s) * step(-.03, u) * (first * uTap.x + second * uTap.y);
#endif
#ifdef ARMS
  p = rig(vec4(p, 1.)).xyz;
#endif
#ifdef SHADOW
  // Petunjuk Bayangan: kepala bergeser ke sisi lain, hanya di bayangan. Tetap di tembok supaya tidak tertutup panel.
  p += uWrong * vec3(-.15, .05, 0.) * smoothstep(1.08, 1.34, y);
#endif
  return p;
}`;
/** Enam tulang lengan (atas, bawah, tangan; kanan lalu kiri), diisi guest.js. */
export const bones = { value: Array.from({ length: 6 }, () => new THREE.Matrix4()) };
/** Tambahan gerak kepala dari guest.js: xyz putaran, w seberapa jauh penutup mulut turun. */
export const headMove = new THREE.Vector4();
const person = { uBones: bones, uVeil: { value: 0 }, uBreath: { value: 0 }, uUp: { value: 0 }, uHead: { value: new THREE.Vector3() }, uTap: { value: new THREE.Vector2() }, uWrong: { value: 0 } };

function patch(material, flags, shadow = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, person);
    shader.vertexShader = flags.map((f) => `#define ${f}\n`).join('') + (shadow ? '#define SHADOW\n' : '') + shader.vertexShader
      .replace('#include <common>', `#include <common>\n${DEFORM}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, headTurn(1.) * objectNormal, headWeight(position)));\n#ifdef ARMS\nobjectNormal = normalize(rig(vec4(objectNormal, 0.)).xyz);\n#endif')
      .replace('#include <begin_vertex>', 'vec3 transformed = alive(position);');
  };
  material.customProgramCacheKey = () => `pembeli-${flags.join()}-${shadow}`;
  return material;
}
/** Memasang gerakan ke satu bagian badan. Bayangannya memakai rumus yang sama, jadi cocok dengan tubuh kecuali petunjuknya sudah ditemukan. */
export function animatePart(mesh, name) {
  const flags = [];
  if (name.startsWith('tanganL')) flags.push('FINGERS');
  if (name.startsWith('tangan') || name.startsWith('baju')) flags.push('ARMS');
  if (name.startsWith('masker') || name.startsWith('lilit')) flags.push('VEIL');
  mesh.material = patch(mesh.material.clone(), flags);
  mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), flags, true);
}
/** Caping adalah benda kaku: ikut berputar di leher. */
export function hangHat(parent, hat, up) {
  const pivot = new THREE.Group();
  pivot.position.set(0, 1.17 + up, -0.745);
  hat.position.sub(pivot.position);
  parent.add(pivot);
  pivot.add(hat);
  pivot.userData.base = pivot.position.clone();
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.uWrong = person.uWrong;
    shader.vertexShader = `uniform float uWrong;\n${shader.vertexShader}`
      .replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition = viewMatrix * (modelMatrix * vec4(transformed, 1.) + vec4(uWrong * vec3(-.15, .05, 0.), 0.));\ngl_Position = projectionMatrix * mvPosition;');
  };
  hat.traverse((o) => o.isMesh && (o.customDepthMaterial = depth));
  return pivot;
}
function pose(t, seed, up, hat, still) {
  // Tarik napas lebih cepat daripada buang napas, lalu jeda sebentar. Panjang tiap napas sedikit berbeda.
  const pace = 0.235 + 0.03 * chance(seed), beat = t * pace + 0.16 * drift(t * 0.11, seed) + chance(seed + 3), f = beat - floor(beat);
  const breath = f < 0.38 ? ease(0, 0.38, f) : 1 - ease(0.4, 0.88, f);
  person.uBreath.value = breath * (0.85 + 0.3 * chance(floor(beat) + seed));
  person.uUp.value = up;
  // Kepala: goyangan kecil terus-menerus, dan sesekali melirik lalu kembali menunduk.
  const span = 7.5, n = floor(t / span + chance(seed + 5)), p = (t / span + chance(seed + 5) - n) * span;
  const glance = chance(n + seed * 3) < 0.6 ? still * ease(1, 1.9, p) * (1 - ease(3.6, 4.9, p)) : 0, side = chance(n * 2 + seed) < 0.5 ? -1 : 1;
  person.uHead.value.set(
    headMove.x - 0.012 * breath + 0.014 * drift(t * 0.33, seed + 1) - glance * 0.05,
    headMove.y + 0.03 * drift(t * 0.21, seed + 2) + glance * side * (0.13 + 0.07 * chance(n + 9)),
    0.012 * drift(t * 0.27, seed + 4) + glance * side * 0.02,
  );
  if (hat) {
    hat.position.copy(hat.userData.base);
    hat.position.y += person.uBreath.value * 0.0075;
    hat.position.z -= person.uBreath.value * 0.002;
    hat.rotation.set(...person.uHead.value.toArray(), 'ZYX');
  }
  // Jari telunjuk dan tengah mengetuk meja: beberapa ketukan, lalu diam cukup lama.
  const cycle = 11, m = floor(t / cycle + chance(seed + 8)), q = (t / cycle + chance(seed + 8) - m) * cycle - 4, taps = 2 + floor(chance(m + seed) * 3);
  const tap = (d) => { const x = (q - d) / 0.36, i = floor(x), r = x - i; return i < 0 || i >= taps ? 0 : ease(0, 0.5, r) * (1 - ease(0.58, 0.82, r)) * (0.75 + 0.25 * chance(i + m)); };
  person.uTap.value.set(tap(0) * 0.2 * still, tap(0.09) * 0.14 * still);
  person.uVeil.value = min(1, headMove.w * 1.6);
}

// ---------- Uap ----------
const NOISE = `
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ return .5 * n2(p) + .27 * n2(p * 2.03 + 7.1) + .15 * n2(p * 4.1 + 3.7) + .08 * n2(p * 8.3); }`;
const steams = [];
/** Satu kolom uap. `jet` adalah dorongan awal ke samping dalam ruang kamera, `lamp` posisi lampu yang meneranginya. */
export function addSteam(scene, { at, width, height, strength, speed, jet = 0, seed, lamp, tint = [1, 1, 1] }) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uGlow: { value: 1 }, uSeed: { value: seed }, uStrength: { value: strength }, uSpeed: { value: speed }, uJet: { value: jet }, uLamp: { value: new THREE.Vector3(...lamp) }, uTint: { value: new THREE.Vector3(...tint) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vWorld; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uGlow, uSeed, uStrength, uSpeed, uJet; uniform vec3 uLamp, uTint; varying vec2 vUv; varying vec3 vWorld; ${NOISE}
      void main(){
        float v = vUv.y, T = uTime * uSpeed;
        // Poros uap: terdorong dari corong, lalu melayang mengikuti udara.
        float sway = (n2(vec2(v * 1.7 - T * .55, uSeed)) - .5) * .42 * v + (n2(vec2(v * 4. - T * 1.1, uSeed + 5.)) - .5) * .14 * v;
        float x = vUv.x - .5 - uJet * (1. - exp(-v * 7.)) - sway;
        float w = .022 + .2 * pow(v, .8);
        float body = exp(-x * x / (w * w)) * smoothstep(.5, .42, abs(vUv.x - .5));
        if (body < .012 || v > .995) discard; // sebagian besar bidang kosong, jangan dihitung
        // Gumpalan ikut naik dan melebar; dilipat derau supaya bergulung, bukan sekadar bergeser.
        vec2 p = vec2(x / (w * 2.4), v * 3.2 / (.55 + v) - T * 1.25);
        vec2 curl = vec2(n2(p * 1.6 + uSeed), n2(p * 1.6 + uSeed + 9.2)) * .7 - .35;
        float puff = smoothstep(.3, .72, fbm(p * 1.5 + curl * 1.7 + uSeed * 3.));
        puff = mix(.62, puff, smoothstep(.02, .32, v)); // rapat di corong, baru pecah di atas
        float pulse = .72 + .28 * n2(vec2(uTime * .6 - v * 1.2, uSeed + 2.));
        float a = body * puff * pulse * smoothstep(0., .05, v) * pow(1. - v, 1.3) * uStrength;
        // Uap nyaris tak terlihat kecuali diterangi: hangat di dekat lampu, biru tipis di luarnya.
        float near = 1. / (1. + 5. * dot(vWorld - uLamp, vWorld - uLamp));
        vec3 light = vec3(1., .76, .5) * near * 1.5 * uGlow + vec3(.07, .11, .15);
        gl_FragColor = vec4(light * uTint, min(.5, a * (.3 + .7 * near)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0), material);
  mesh.position.copy(at);
  mesh.renderOrder = 5;
  scene.add(mesh);
  steams.push(mesh);
  return mesh;
}

// ---------- Bara ----------
const heat = { uTime: { value: 0 }, uHeat: { value: 1 } };
/** Nyala merambat pelan di sela arang; tiap daerah punya iramanya sendiri. */
export function animateCoals(material) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, heat);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uHeat; ${NOISE}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float glow = fbm(vEmissiveMapUv * 5. + vec2(uTime * .13, -uTime * .09)) + .5 * (n2(vEmissiveMapUv * 9. + uTime * .35) - .5);
        totalEmissiveRadiance *= uHeat * (.25 + 2.3 * smoothstep(.25, .75, glow));`);
  };
  material.needsUpdate = true;
}
const SPARKS = 7;
let sparks;
export function addSparks(scene, [x, y, z], radius) {
  sparks = Array.from({ length: SPARKS }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.0011, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffa050, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.userData = { i, x, y, z, radius };
    scene.add(m);
    return m;
  });
}
function rise(t) {
  for (const m of sparks) {
    const { i, x, y, z, radius } = m.userData, period = 5 + chance(i) * 6, k = t / period + chance(i + 20), n = floor(k), age = (k - n) * period, life = 0.7 + chance(n + i * 7) * 0.8;
    m.visible = age < life;
    if (!m.visible) continue;
    const a = chance(n * 3 + i) * TAU, u = age / life;
    m.position.set(x + Math.cos(a) * radius + 0.02 * sin(age * 9 + i) * u, y + 0.24 * (1 - (1 - u) ** 2), z + sin(a) * radius + 0.015 * sin(age * 7 + i * 2) * u);
    m.material.opacity = (1 - u) ** 1.5;
  }
}

// ---------- Petromaks ----------
/** Petromaks bertekanan menyala mantap: gemetar halus dan cepat, dan sesekali meredup sebentar saat tekanannya turun. */
function pressure(t) {
  const hiss = 0.012 * drift(t * 9, 31) + 0.008 * drift(t * 17, 37), slow = 0.018 * drift(t * 0.7, 41);
  const n = floor(t / 13), p = t - n * 13 - 3 - chance(n + 50) * 6;
  return 1 + hiss + slow - 0.09 * ease(0, 0.35, p) * (1 - ease(0.4, 1.3, p));
}

/**
 * Menjalankan semuanya untuk satu waktu. `guest` berisi seed, tinggi, dan caping pembeli yang sedang duduk.
 * `still` 1 saat tangannya diam di meja, 0 saat ia bergerak.
 * `dim` meredupkan petromaks (0 padam, 1 menyala), `wrong` menyimpangkan bayangan (0 cocok, 1 menyimpang).
 */
export function createMotion({ camera, lights, glows, ember }) {
  const base = new Map(lights.map((l) => [l, l.intensity])), tint = new Map(glows.map((m) => [m, m.color.clone()])), emberBase = ember.intensity;
  return (t, guest, dim, wrong, still = 1) => {
    if (guest) pose(t, guest.seed, guest.up, guest.hat, still);
    person.uWrong.value = wrong;
    const p = pressure(t) * dim;
    for (const [l, v] of base) l.intensity = v * p;
    for (const [m, col] of tint) m.color.copy(col).multiplyScalar(dim * 0.4 + 0.6 * p);
    heat.uTime.value = t;
    heat.uHeat.value = 1 + 0.16 * drift(t * 0.8, 61) + 0.06 * drift(t * 3.1, 67);
    ember.intensity = emberBase * heat.uHeat.value;
    rise(t);
    for (const s of steams) {
      if (!s.visible) continue;
      s.material.uniforms.uTime.value = t;
      s.material.uniforms.uGlow.value = p;
      s.rotation.y = Math.atan2(camera.position.x - s.position.x, camera.position.z - s.position.z);
    }
  };
}
