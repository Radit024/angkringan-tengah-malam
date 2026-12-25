// Sepuluh bentuk pembeli. Badan, wajah, dan penutup kepalanya dipahat web/graybox/people.mjs dengan nomor yang sama.
// Bentuk dipilih dari seed dan nomor pembeli (scene.ts), tidak pernah dari jati dirinya.
import * as THREE from 'three';
import { worn } from './materials.js';

const painted = (roughness, extra = {}) => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness, vertexColors: true, ...extra });
const hair = () => painted(0.46);

/**
 * `up` harus sama dengan LOOKS di people.mjs. `skin` memilih warna tangan yang cocok dengan wajahnya.
 * Tiap bagian: [nama, peran warna, material]. Peran `cloth` dan `scarf` diwarnai per pembeli.
 */
export const characters = () => [
  { name: 'topi', up: 0, skin: 1, parts: [['baju1', 'cloth', worn('shirt')], ['topi1', null, worn('headwear')], ['lilit1', 'scarf', worn('sarong')]] },
  { name: 'caping', up: 0.09, skin: 2, caping: true, parts: [['baju2', 'cloth', worn('shirt2')]] },
  { name: 'kerudung', up: -0.08, skin: 3, parts: [['baju3', 'cloth', worn('shirt3')], ['kerudung3', 'scarf', worn('veil')], ['masker3', null, painted(0.9)]] },
  { name: 'peci', up: 0.02, skin: 1, parts: [['baju4', 'cloth', worn('koko')], ['peci4', null, worn('headwear')], ['kacamata4', null, painted(0.08, { envMapIntensity: 2.4 })], ['kumis4', null, hair()]] },
  { name: 'tudung', up: 0.05, skin: 3, parts: [['baju5', 'cloth', worn('hoodie')], ['tudung5', 'cloth', worn('hoodie')]] },
  { name: 'nenek', up: -0.1, skin: 1, parts: [['baju6', 'cloth', worn('lurik')], ['sanggul6', null, hair()], ['lilit6', 'scarf', worn('veil')]] },
  { name: 'ojek', up: 0.06, skin: 2, parts: [['baju7', 'cloth', worn('jacket')], ['helm7', null, painted(0.24, { envMapIntensity: 1.5 })], ['kaca7', null, painted(0.05, { transparent: true, opacity: 0.62, envMapIntensity: 2 })], ['masker7', null, painted(0.95)]] },
  { name: 'rambut', up: -0.05, skin: 3, parts: [['baju8', 'cloth', worn('shirt3')], ['rambut8', null, hair()]] },
  { name: 'handuk', up: 0.04, skin: 2, parts: [['baju9', 'cloth', worn('shirt')], ['handuk9', 'scarf', worn('towel')]] },
  { name: 'rimba', up: -0.02, skin: 2, parts: [['baju10', 'cloth', worn('flannel')], ['rimba10', 'scarf', worn('headwear')], ['janggut10', null, painted(0.8)]] },
];
