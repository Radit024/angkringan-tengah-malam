// Pembeli berjalan datang, duduk, minum, menyentuh piring, lalu pergi.
// Badannya dipahat dalam pose duduk (lihat web/graybox/people.mjs). Lengannya digerakkan dengan enam tulang di atas pose itu.
// Semua pembeli memakai gerakan yang sama. Perbedaannya hanya boleh berasal dari nomor pembeli atau dari yang sudah diketahui pemain.
import * as THREE from 'three';
import { bones, headMove } from './motion.js';

const { sin, cos, min, max, PI, atan2, sqrt } = Math;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x) => min(1, max(0, x));
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const chance = (n) => { const s = sin(n * 91.7 + 4.1) * 43758.5453; return s - Math.floor(s); };

/** Seperti `ease`, tetapi mulai dan berhentinya lebih lembut. Untuk gerakan besar badan dan tangan. */
const glide = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10); };
const lerp = (a, b, t) => a + (b - a) * t;

/** Urutan detik saat datang. Totalnya harus lebih pendek dari arrival_seconds di content/balance.toml. */
const WALK = 2.85, SIT = [2.5, 3.55], HANDS = { l: [2.55, 3.45], r: [2.8, 3.8] };
export const ARRIVE = 3.85, LEAVE = 4.1;
const STAND = 0.35;
/** Pusat badan saat duduk, dan titik pinggul tempat badan menegak. */
const PIVOT = v3(0, 0.55, -0.85);
const LEAN = -0.2;
const GLASS = v3(0, 0.9, -0.22);
const RIM = v3(0, 0.128, -0.036);

// ---------- Tulang lengan ----------
const REST = {
  r: { S: v3(0.176, 1.086, -0.75), E: v3(0.29, 0.945, -0.53), W: v3(0.15, 0.96, -0.302) },
  l: { S: v3(-0.176, 1.086, -0.75), E: v3(-0.295, 0.945, -0.515), W: v3(-0.172, 0.942, -0.285) },
};
function skeleton(up) {
  const arm = {};
  for (const s of ['r', 'l']) {
    const { E, W } = REST[s], S = REST[s].S.clone();
    S.y += up;
    const upper = E.clone().sub(S), fore = W.clone().sub(E);
    arm[s] = { S, E, W, la: upper.length(), lf: fore.length(), du: upper.normalize(), df: fore.normalize() };
    const line = W.clone().sub(S).normalize();
    arm[s].pole = E.clone().sub(S).addScaledVector(line, -E.clone().sub(S).dot(line)).normalize();
  }
  return arm;
}
/** Bobot tiap titik: lengan atas, lengan bawah, tangan, dan sisi (0 kanan gambar, 1 kiri gambar). Sisanya ikut badan. */
export function bindArms(geometry, name, up) {
  const arms = skeleton(up), p = geometry.attributes.position, out = new Float32Array(p.count * 4), q = v3(), a = v3();
  const isHand = name.startsWith('tangan');
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i);
    const side = isHand ? (name[6] === 'R' ? 'r' : 'l') : q.x > 0 ? 'r' : 'l', { S, E, W, du, df, la, lf } = arms[side];
    const along = a.copy(q).sub(E).dot(df), reach = a.copy(q).sub(S).dot(du);
    const hand = isHand ? ease(lf - 0.03, lf + 0.012, along) : 0;
    let arm = 1;
    if (!isHand) {
      const near = (from, dir, len, t) => a.copy(from).addScaledVector(dir, min(len, max(0, t))).distanceTo(q);
      const off = min(near(S, du, la, reach) - 0.058, near(E, df, lf, along) - 0.05);
      arm = (1 - ease(0.012, 0.042, off)) * ease(-0.015, 0.085, reach);
    }
    const bend = du.clone().add(df).normalize(), low = ease(-0.04, 0.04, a.copy(q).sub(E).dot(bend));
    out.set([arm * (1 - low), arm * low * (1 - hand), arm * low * hand, side === 'r' ? 0 : 1], i * 4);
  }
  geometry.setAttribute('aBone', new THREE.BufferAttribute(out, 4));
}
const turnTo = new THREE.Quaternion(), move = new THREE.Matrix4(), one = v3(1, 1, 1);
function put(index, from, to, q) {
  bones.value[index].compose(to, q, one).multiply(move.makeTranslation(-from.x, -from.y, -from.z));
}
/** Menempatkan satu lengan supaya pergelangannya di `wrist`. Tanpa `hand`, telapak searah lengan bawah. */
function solve(arm, first, wrist, pole, hand) {
  const { S, E, W, la, lf, du, df } = arm;
  const dir = wrist.clone().sub(S), len = min(dir.length(), la + lf - 0.002);
  dir.normalize();
  const a = (la * la - lf * lf + len * len) / (2 * len), h = sqrt(max(0, la * la - a * a));
  const out = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const elbow = S.clone().addScaledVector(dir, a).addScaledVector(out, h), end = S.clone().addScaledVector(dir, len);
  put(first, S, S, turnTo.setFromUnitVectors(du, elbow.clone().sub(S).normalize()));
  turnTo.setFromUnitVectors(df, end.clone().sub(elbow).normalize());
  put(first + 1, E, elbow, turnTo);
  if (hand) turnTo.slerp(hand.q, hand.k);
  put(first + 2, W, end, turnTo);
}

// ---------- Jalur dan langkah ----------
// Kurva dari jalan ke bangku. Ujungnya lurus ke meja, jadi badan sudah menghadap penjual sebelum duduk.
const PATH = [v3(-1.95, 0, -3.35), v3(-1.0, 0, -2.45), v3(0, 0, -1.75), v3(0, 0, 0)];
const SAMPLES = 160;
const track = (() => {
  const list = [];
  let length = 0, before = null;
  for (let i = 0; i <= SAMPLES; i++) {
    const q = i / SAMPLES, p = 1 - q, w = [p * p * p, 3 * p * p * q, 3 * p * q * q, q * q * q], d = [3 * p * p, 6 * p * q, 3 * q * q];
    const x = PATH.reduce((s, c, k) => s + c.x * w[k], 0), z = PATH.reduce((s, c, k) => s + c.z * w[k], 0);
    const dx = d.reduce((s, c, k) => s + (PATH[k + 1].x - PATH[k].x) * c, 0), dz = d.reduce((s, c, k) => s + (PATH[k + 1].z - PATH[k].z) * c, 0);
    if (before) length += Math.hypot(x - before.x, z - before.z);
    before = { x, z, s: length, yaw: atan2(dx, dz) };
    list.push(before);
  }
  return { list, length };
})();
/** Letak dan arah setelah menempuh `s` meter. */
function onTrack(s) {
  const { list } = track;
  let low = 0, high = list.length - 1;
  while (high - low > 1) { const mid = (low + high) >> 1; if (list[mid].s <= s) low = mid; else high = mid; }
  const a = list[low], b = list[high], k = clamp((s - a.s) / (b.s - a.s || 1));
  return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), yaw: lerp(a.yaw, b.yaw, k) };
}
const STEP = 0.56, HIP = 0.09;
/**
 * Merencanakan satu perjalanan: `at(t)` memberi letak dan arah badan pada detik itu.
 * Tiap telapak ditaruh di satu titik tanah lalu diam sampai diangkat lagi, jadi kaki tidak pernah meluncur.
 */
function planWalk(length, at) {
  const frames = Array.from({ length: 121 }, (_, i) => ({ ...at((i / 120) * length), phase: 0 }));
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1], b = frames[i];
    // Berputar di tempat juga memerlukan langkah.
    b.phase = a.phase + max(Math.hypot(b.x - a.x, b.z - a.z) / STEP, Math.abs(b.yaw - a.yaw) / 1.05);
  }
  const total = Math.round(frames[120].phase), stretch = total / frames[120].phase;
  for (const f of frames) f.phase *= stretch;
  /** Badan pada fase tertentu. */
  const poseAt = (phase) => {
    let i = 1;
    while (i < 120 && frames[i].phase < phase) i++;
    const a = frames[i - 1], b = frames[i], k = clamp((phase - a.phase) / (b.phase - a.phase || 1));
    return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), yaw: lerp(a.yaw, b.yaw, k) };
  };
  /** Jejak ke-n mendarat setengah langkah di depan badan. */
  const plant = (n) => {
    // Dua jejak terakhir berhenti sejajar di bawah badan, begitu juga dua jejak pertama.
    const p = poseAt(n >= total - 1 ? total : n <= 0 ? 0 : n + 0.5), side = (n & 1 ? 1 : -1) * HIP;
    return { x: p.x + cos(p.yaw) * side, z: p.z - sin(p.yaw) * side, yaw: p.yaw };
  };
  const last = Math.floor(total);
  return {
    at,
    phase(t) {
      const f = clamp(t / length) * 120, i = min(119, Math.floor(f));
      return lerp(frames[i].phase, frames[i + 1].phase, f - i);
    },
    /** Letak telapak `side` (0 atau 1) pada fase itu, dan seberapa tinggi ia terangkat. */
    foot(side, phase) {
      const n = Math.floor(phase), k = phase - n, swinging = ((n + 1) & 1) === side;
      const from = plant(swinging ? n - 1 : n);
      if (!swinging) return { ...from, lift: 0, pitch: 0.32 * ease(0.8, 1, k) };
      const to = plant(min(n + 1, last + 2)), u = glide(0.02, 0.96, k);
      return { x: lerp(from.x, to.x, u), z: lerp(from.z, to.z, u), yaw: lerp(from.yaw, to.yaw, u), lift: sin(PI * u) ** 1.2, pitch: 0.32 * (1 - ease(0, 0.35, k)) - 0.2 * sin(PI * ease(0.55, 1, k)) };
    },
  };
}
/** Datang: melaju tetap, lalu melambat halus sampai di bangku. */
const COMING = planWalk(WALK, (t) => {
  const w = clamp(t / WALK), slow = 0.42, far = w < 1 - slow ? w : 1 - slow + slow * (((w - 1 + slow) / slow) - ((w - 1 + slow) / slow) ** 3 / 3);
  return onTrack((track.length * far) / (1 - slow / 3));
});
/** Pergi: berputar di tempat lewat dua langkah kecil, lalu berjalan makin cepat. */
const TURN = [0.55, 1.75];
const GOING = planWalk(LEAVE, (t) => {
  const go = max(0, t - 1.1), far = go < 0.8 ? (go * go) / 1.6 : go - 0.4, p = onTrack(max(0, track.length - far * 1.45));
  return { ...p, yaw: (p.yaw - PI) * glide(...TURN, t) };
});
/** Jejak basah di aspal menuju titik datang. Diletakkan di celah antara petromaks dan pembeli, supaya terlihat penjual. */
export function footsteps() {
  return Array.from({ length: 9 }, (_, i) => {
    const q = i / 8, turn = 0.24, side = (i % 2 ? 1 : -1) * 0.12;
    return { x: -2.5 + q * 0.95 + cos(turn) * side, z: -7.7 + q * 3.75 - sin(turn) * side, turn };
  });
}
/** Tinggi tanah: aspal, lalu naik sebentar di atas trotoar. */
const ground = (z) => 0.12 * ease(-3.95, -3.7, z) * (1 - ease(-3.45, -3.2, z)) + 0.016 * (1 - ease(-3.7, -3.5, z));

/**
 * `parts`: person (akar), lean (badan dan kepala), legs (kaki duduk), skirt dan feet (berdiri).
 * `setGlass(position, tilt, level)` memindahkan gelas; `emit(nama)` memberi tahu suara.
 */
export function createGuest({ person, lean, legs, skirt, feet, x: homeX, setGlass, setPlate, emit }) {
  let guest = null, arms = skeleton(0), state = 'empty', since = 0, now = 0;
  let sip = null, level = 1, nextSip = 0, sips = 0, reach = null;
  let released = null, dropped = null;
  const toHome = new THREE.Matrix4(), toBody = new THREE.Matrix4(), turnBody = new THREE.Quaternion(), shift = new THREE.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z);
  const fired = new Set();
  const once = (name, when) => { if (when && !fired.has(name)) { fired.add(name); emit(name.replace(/\d+$/, '')); } };
  person.position.set(homeX, 0, PIVOT.z);

  function enter(next, at) {
    state = next;
    since = at;
    fired.clear();
  }
  const cloth = skirt.geometry.attributes.position, rest = Float32Array.from(cloth.array);
  /** Kain sarung tertarik oleh kedua kaki: bagian bawahnya melebar ke depan dan ke belakang mengikuti langkah. */
  function drape(left, right) {
    const front = max(0, left, right), back = min(0, left, right);
    for (let i = 0; i < cloth.count; i++) {
      const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2], low = clamp((0.92 - y) / 0.8), side = clamp(x / 0.36 + 0.5);
      const own = lerp(left, right, side), pull = z > 0 ? lerp(front, max(0, own), 0.35) : lerp(back, min(0, own), 0.35);
      cloth.setZ(i, z + low * pull * min(1, Math.abs(z) / 0.1));
    }
    cloth.needsUpdate = true;
  }
  /**
   * Pose badan. `seated` 0 berdiri dan 1 duduk, `pace` 0 diam dan 1 berjalan penuh, `bow` membungkuk ke meja.
   * `plan` dan `phase` menentukan letak telapak; tanpa itu kakinya diam di depan bangku.
   */
  function body(seated, place, pace, bow, plan, phase) {
    const { x, z, yaw } = place, raise = STAND * (1 - seated), beat = PI * phase;
    // Badan terangkat saat satu kaki menumpu, dan condong ke kaki itu.
    const bob = pace * 0.02 * (sin(beat) ** 2 - 0.5), sway = -pace * 0.02 * sin(beat), idle = seated * (1 - pace);
    person.position.set(homeX + x, ground(PIVOT.z + z), PIVOT.z + z);
    person.rotation.y = yaw;
    lean.position.set(sway, PIVOT.y + raise + bob, 0);
    lean.rotation.set(
      LEAN * (1 - seated) + pace * 0.05 + bow + idle * 0.012 * sin(now * 0.43 + guest.seed),
      pace * 0.07 * cos(beat),
      -sway * 0.9 + idle * 0.009 * sin(now * 0.31 + guest.seed * 2),
    );
    const c = cos(yaw), s = sin(yaw);
    let spread = 0;
    feet.forEach((foot, i) => {
      const f = plan ? plan.foot(i ? 1 : 0, phase) : { x: x + (i ? 1 : -1) * HIP * c, z: z - (i ? 1 : -1) * HIP * s, yaw, lift: 0, pitch: 0 };
      const dx = f.x - x, dz = f.z - z;
      foot.position.set(dx * c - dz * s, 0.035 + 0.075 * f.lift, dx * s + dz * c + 0.2 * seated);
      foot.rotation.set(f.pitch, f.yaw - yaw, 0);
      spread += (i ? 1 : -1) * foot.position.z;
    });
    skirt.position.x = sway * 0.7;
    skirt.scale.set(1, (0.62 + raise + bob) / 0.97, 1);
    skirt.rotation.set(0, -0.2 * spread * pace, 0);
    drape((feet[0].position.z + 0.05) * (1 - seated), (feet[1].position.z + 0.05) * (1 - seated));
    legs.visible = seated > 0.02;
    legs.scale.setScalar(max(0.05, seated));
    // Meja dan gelas diam, jadi letaknya dihitung ke kerangka badan yang sedang bergerak.
    toHome.compose(v3(x, person.position.y, z).add(v3(0, 0, PIVOT.z)), turnTo.setFromEuler(person.rotation), one)
      .multiply(move.compose(lean.position, turnTo.setFromEuler(lean.rotation), one))
      .multiply(shift);
    toBody.copy(toHome).invert();
    turnBody.setFromRotationMatrix(toBody);
  }
  const hang = (side, swing) => {
    const { S, la, lf } = arms[side], a = 0.2 - swing;
    return S.clone().add(v3((side === 'r' ? 1 : -1) * 0.075, -cos(a), -sin(a)).normalize().multiplyScalar((la + lf) * (0.965 - 0.05 * clamp(swing * 2.2))));
  };

  function drink(t) {
    // Gelas yang dilepas di tengah jalan diturunkan pelan ke meja, tidak melompat.
    const rest = released ? { k: released.k * (1 - glide(0, 0.75, t - released.at)), tilt: released.tilt * (1 - ease(0, 0.4, t - released.at)) } : null;
    if (rest && t - released.at > 0.75) { released = null; setGlass(GLASS, 0, level); }
    // Seruput dibawa ke bibir lalu kembali; minum habis ditahan lebih lama dan lebih miring.
    const x = sip ? t - sip.at : -1, long = sip?.deep ? 1.5 : 0;
    if (!sip || x > 3.1 + long) {
      if (sip) { sip = null; setGlass(GLASS, 0, level); }
      return rest ?? { k: 0, tilt: 0 };
    }
    once(`sip${sip.id}`, x > 1.15);
    once(`put${sip.id}`, x > 2.85 + long);
    if (x > 1.05 && x < 1.95 + long) level = sip.from + (sip.to - sip.from) * ease(1.1, 1.9 + long, x);
    const k = glide(0, 1.05, x) * (1 - glide(1.9 + long, 3.05 + long, x));
    return { k: max(k, rest?.k ?? 0), tilt: ease(0.7, 1.25 + long * 0.5, x) * (1 - ease(1.7 + long, 2.3 + long, x)) * (sip.deep ? 1.05 : 0.6) };
  }

  const HERE = { x: 0, z: 0, yaw: 0 };
  function update(t, busy) {
    now = t;
    if (!guest || state === 'empty') return;
    const age = t - since;
    let tableL = 1, tableR = 1, pace = 0, phase = 0;
    if (state === 'arriving') {
      const w = age / WALK, seated = glide(...SIT, age), place = COMING.at(age);
      phase = COMING.phase(age);
      pace = ease(0, 0.35, age) * (1 - ease(0.72, 1, w));
      tableL = glide(...HANDS.l, age);
      tableR = glide(...HANDS.r, age);
      // Membungkuk mencari bangku, lalu menegak lagi begitu duduk.
      body(seated, place, pace, 0.2 * sin(PI * clamp((age - SIT[0] - 0.05) / 1.15)) ** 1.5, COMING, phase);
      once('sit', age > SIT[1] - 0.22);
      if (age > ARRIVE) {
        enter('seated', t);
        nextSip = t + 5 + chance(guest.seed) * 6;
      }
    } else if (state === 'leaving') {
      const own = max(0, age), place = GOING.at(own), seated = 1 - glide(0.05, 0.95, own);
      phase = GOING.phase(own);
      pace = ease(1.1, 1.8, own);
      tableR = 1 - glide(0.1, 0.85, own);
      tableL = 1 - glide(0.3, 1.0, own);
      body(seated, place, pace, 0.2 * sin(PI * clamp(own / 1.0)) ** 1.5, GOING, phase);
      once('rise', own > 0.25);
      if (own > LEAVE) {
        person.visible = false;
        guest = null;
        enter('empty', t);
        return;
      }
    } else {
      body(1, HERE, 0, 0, null, 0);
      if (!sip && !reach && !released && !busy && t > nextSip && level > 0.5) startSip(false);
    }
    pose(t, tableL, tableR, phase, pace);
  }
  function startSip(deep) {
    sip = { at: now, deep, id: sips++, from: level, to: deep ? 0.12 : level - 0.13 };
    nextSip = now + 13 + chance(guest.seed + sips) * 8;
  }

  const hand = { q: new THREE.Quaternion(), k: 1 }, tiltQ = new THREE.Quaternion(), X = v3(1, 0, 0), flat = new THREE.Quaternion();
  let holding = { k: 0, tilt: 0 };
  function pose(t, tableL, tableR, phase, pace) {
    // Lengan berayun sedikit di belakang irama kaki, dan siku ikut menekuk saat maju.
    const swing = pace * 0.4 * cos(PI * phase - 0.25);
    holding = drink(t);
    const { k, tilt } = holding;
    // Kepala: menahan ayunan badan supaya pandangan tetap ke warung, dan mendongak saat minum.
    const [nod, away] = telling(t), up = 1 - min(tableL, tableR);
    headMove.set(-tilt * 0.3 - k * 0.04 - up * (0.6 * lean.rotation.x + 0.05) + nod, -lean.rotation.y * 0.8 + away, 0);
    headMove.w = k;
    const mouth = v3(0, 1.263 + guest.headUp - (1.17 + guest.up), -0.598 + 0.745).applyAxisAngle(X, headMove.x).add(v3(0, 1.17 + guest.up, -0.745)).applyMatrix4(toHome);
    // Bibir gelas berhenti tepat di mulut, lalu gelas berputar di titik itu.
    const rim = GLASS.clone().add(RIM).lerp(mouth, k);
    rim.z += 0.05 * sin(k * PI);
    rim.y += 0.02 * sin(k * PI);
    tiltQ.setFromAxisAngle(X, -tilt);
    const base = rim.clone().sub(RIM.clone().applyQuaternion(tiltQ));
    if (sip || released) setGlass(base, tilt, level);
    // Tangan kanan gambar memegang gelas, jadi bergerak kaku bersamanya.
    {
      const { W, pole } = arms.r, held = W.clone().sub(GLASS).applyQuaternion(tiltQ).add(base).applyMatrix4(toBody);
      const elbow = pole.clone().lerp(v3(0.75, -0.55, 0.1), k).lerp(v3(0.5, 0.1, -1), 1 - tableR);
      hand.q.copy(turnBody).multiply(tiltQ);
      hand.k = tableR;
      solve(arms.r, 0, tableR < 1 ? viaTable(hang('r', swing), held, tableR) : held, elbow, hand);
    }
    {
      const { W, pole } = arms.l, goal = W.clone();
      let bend = pole;
      hand.q.copy(flat);
      if (reach) bend = taste(t, goal, pole);
      if (dropped) {
        const left = 1 - glide(0, 0.7, t - dropped.at);
        goal.addScaledVector(dropped.from, left);
        hand.q.slerp(dropped.q, left);
        if (left <= 0) dropped = null;
      }
      lastLeft.copy(goal).sub(W);
      lastTurn.copy(hand.q);
      hand.q.premultiply(turnBody);
      hand.k = tableL;
      goal.applyMatrix4(toBody);
      solve(arms.l, 3, tableL < 1 ? viaTable(hang('l', -swing), goal, tableL) : goal, bend.clone().lerp(v3(-0.5, 0.1, -1), 1 - tableL), hand);
    }
  }
  let talk = null;
  /** Gerak kepala saat bercerita: mengangguk pelan, atau berpaling lalu menggeleng jika ceritanya janggal. */
  function telling(t) {
    const x = talk ? t - talk.at : 9;
    if (x > 3.6) { talk = null; return [0, 0]; }
    const on = ease(0, 0.4, x) * (1 - ease(2.9, 3.6, x));
    return talk.odd ? [0.02, on * (0.3 * ease(0.9, 1.5, x) + 0.05 * sin(x * 7) * ease(1.5, 1.9, x))] : [on * 0.05 * sin(x * 4.4), 0];
  }
  const lastLeft = v3(), lastTurn = new THREE.Quaternion();
  /** Dari menggantung ke meja lewat atas tepi meja, supaya tangan tidak menembus papan. */
  function viaTable(from, to, k) {
    const over = to.clone().lerp(from, 0.45);
    over.y = max(1.1, to.y + 0.14);
    over.z = min(over.z, -0.44);
    return from.multiplyScalar((1 - k) ** 2).addScaledVector(over, 2 * k * (1 - k)).addScaledVector(to, k * k);
  }

  // ---------- Piring bergaram ----------
  const fingers = v3(0.72, -0.12, 0.68).normalize(), toMouth = new THREE.Quaternion().setFromUnitVectors(fingers, v3(0.62, 0.42, -0.66).normalize());
  /** Tangan kiri gambar mengambil telur lalu memakannya, atau mendorong piringnya menjauh. */
  function taste(t, goal, pole) {
    const x = t - reach.at, plate = v3(-0.225, 0.975, -0.215);
    if (reach.eat) {
      const go = glide(0, 0.65, x), lift = glide(0.7, 1.55, x) * (1 - glide(2.0, 2.95, x)), back = glide(2.0, 3.05, x);
      const lips = v3(-0.1, 1.2 + guest.up, -0.5).applyMatrix4(toHome);
      goal.lerp(plate, go * (1 - back)).lerp(lips, lift);
      hand.q.copy(flat).slerp(toMouth, lift);
      setPlate(x > 0.75 ? 'taken' : 'full', 0);
      once('bite', x > 1.5);
      if (x > 3.05) reach = null;
      return pole.clone().lerp(v3(-0.75, -0.55, 0.1), lift);
    }
    const go = glide(0, 0.6, x), push = glide(0.6, 1.35, x), back = glide(1.45, 2.25, x);
    goal.lerp(plate.add(v3(0.0, 0.0, -0.015 + 0.085 * push)), go * (1 - back));
    setPlate('full', push);
    once('push', x > 0.62);
    if (x > 2.25) reach = null;
    return pole;
  }

  return {
    get state() { return state; },
    get guest() { return guest; },
    /** Benar saat kedua tangan diam di meja. */
    get still() { return state === 'seated' && !sip && !reach && !released && !dropped; },
    /** Memasang pembeli. `walk` memulai dari jalan; tanpa itu ia langsung duduk. */
    seat(next, t, walk) {
      guest = next && { ...next, headUp: next.up > 0 ? next.up - 0.04 : next.up };
      now = t;
      sip = reach = released = dropped = talk = null;
      level = 1;
      sips = 0;
      setGlass(GLASS, 0, 1);
      headMove.set(0, 0, 0, 0);
      person.visible = guest !== null;
      if (!guest) return enter('empty', t);
      arms = skeleton(guest.up);
      enter(walk ? 'arriving' : 'seated', t);
      nextSip = t + 5 + chance(guest.seed) * 6;
      update(t, true);
    },
    update,
    leave() { if (guest && state !== 'leaving') { stopHands(); enter('leaving', now + (released ? 0.6 * released.k : 0)); } },
    /** Bercerita setelah ditanya. `odd` hanya benar jika pemain sudah menemukan kejanggalannya. */
    tell(odd) { if (guest) talk = { at: now, odd }; },
    drinkUp() { if (guest) { stopHands(); if (level < 0.3) level = 0.3; startSip(true);  } },
    /** Setelah pemain menawarkan makanan bergaram. */
    taste(eat) { if (guest) { putDown(); reach = { at: now, eat }; fired.delete('bite'); fired.delete('push'); } },
  };
  /** Melepas gelas dari mana pun ia berada, lalu menurunkannya pelan. */
  function putDown() {
    if (sip) released = { at: now, k: holding.k, tilt: holding.tilt };
    sip = null;
  }
  function stopHands() {
    if (reach) {
      setPlate(reach.eat ? 'taken' : 'full', reach.eat ? 0 : 1);
      dropped = { at: now, from: lastLeft.clone(), q: lastTurn.clone() };
    }
    reach = null;
    putDown();
  }
}
