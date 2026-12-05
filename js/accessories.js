import * as THREE from 'three';
import { enableOutline } from './outline.js';
import { TOON_STEPS, charLight } from './pixelstyle.js';

// ─────────────────────────────────────────────
// 악세사리 (꾸미기)
// 캐릭터는 눈새 하나, 선택창에서는 부위(slot)마다 악세사리를 하나씩 고름
//
// 좌표: 새 모델(models/bird.glb) 안의 단위 그대로 (cm, 발바닥 y=0, 키 400, 부리 +Z, 옆 ±X)
//   머리 꼭대기 y≈400, 머리 가운데 (0, 300, 0) 반지름 ≈95, 눈(옆 볼록) x=±75~95 / y 245~355
//   부리 끝 (0, 269, 149), 목 y≈220 반지름 ≈60, 날개 끝 x=±131 / y≈120
//
// 나중에 직접 모델링한 악세사리로 바꾸려면: 그 항목에 file: 'models/acc_이름.glb' 를 넣으면
// build() 대신 그 파일을 불러서 같은 자리(새 모델 좌표)에 붙임
//
// 아이템 색은 아이템마다 정해 둔 기본색(def, PALETTE 번호). 눈새 몸·눈 색은 js/birdcolors.js
// 네트워크·저장용 코드: '몸색~눈색~입색' 다음 부위 순서대로 아이템 id 를 '.' 로 이음 (예: 0~0~0.beanie.scarf.none)
// ─────────────────────────────────────────────

export const SLOTS = [
  { id: 'head', name: '머리' },
  { id: 'neck', name: '목' },
  { id: 'back', name: '등' },
];

// 로우폴리 + 픽셀 느낌 재질: 면마다 각지게, 빛은 3단계로 딱딱 끊어지게 (툰)
const matCache = new Map();
function mat(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (!matCache.has(key)) {
    matCache.set(key, charLight(new THREE.MeshToonMaterial({ color, gradientMap: TOON_STEPS, ...opts }))); // 캐릭터처럼 푸른 밤빛 덜 물들게
  }
  return matCache.get(key);
}
const COL = {
  red: 0xe23a3a, redDark: 0xb82828, white: 0xfdfbf6, green: 0x3fae5a, greenDark: 0x2c8a45,
  gold: 0xffc63a, goldDark: 0xe09a1c, yellow: 0xffd84a, pink: 0xff8fa8, black: 0x262a36,
  brown: 0x9a6236, brownDark: 0x74482a, navy: 0x2d3e73, lens: 0x7fd6ff, leaf: 0x7ccf4d, purple: 0x8b5cf6,
};

// 고를 수 있는 색 (순서가 저장 코드의 색 번호)
export const PALETTE = [
  { name: '빨강', hex: 0xe23a3a }, { name: '주황', hex: 0xff8a2a }, { name: '노랑', hex: 0xffcf3a },
  { name: '연두', hex: 0x8ed14f }, { name: '초록', hex: 0x2f9e55 }, { name: '하늘', hex: 0x5cc0f2 },
  { name: '파랑', hex: 0x3d6fd6 }, { name: '보라', hex: 0x8b5cf6 }, { name: '분홍', hex: 0xff8fa8 },
  { name: '갈색', hex: 0x9a6236 }, { name: '흰색', hex: 0xfdfbf6 }, { name: '검정', hex: 0x34384a },
];
const P = Object.fromEntries(PALETTE.map((c, i) => [c.name, i]));
// 대표 색을 어둡게/밝게 (그늘진 부분, 테두리 등)
function shade(hex, k) {
  const c = new THREE.Color(hex);
  if (k < 1) c.multiplyScalar(k); else c.lerp(new THREE.Color(0xffffff), k - 1);
  return c.getHex();
}
// 흰색 위에 올리는 장식(털모자 띠 등)은 대표색이 흰색이면 회색 대신 연한 하늘색으로 구분
const trimFor = (c) => (c === 0xfdfbf6 ? 0xcfe3f5 : COL.white);

function mesh(geo, m, x = 0, y = 0, z = 0) {
  // 면마다 법선을 따로 → 각진 로우폴리 면이 그대로 보임
  if (geo.index) geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}

// ── 머리 ──
function beanie(c) {
  const g = new THREE.Group();
  const dome = new THREE.SphereGeometry(84, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  g.add(mesh(dome, mat(c), 0, 352, 0));
  const band = new THREE.CylinderGeometry(88, 90, 24, 8);
  g.add(mesh(band, mat(trimFor(c)), 0, 360, 0));
  const pom = new THREE.IcosahedronGeometry(24, 0);
  g.add(mesh(pom, mat(trimFor(c)), 0, 444, 0));
  return g;
}
function santa(c) {
  const g = new THREE.Group();
  const cone = new THREE.ConeGeometry(82, 150, 8, 2);
  const cone3 = mesh(cone, mat(c), 0, 430, -14);
  cone3.rotation.x = -0.35;
  g.add(cone3);
  g.add(mesh(new THREE.CylinderGeometry(88, 90, 26, 8), mat(trimFor(c)), 0, 360, 0));
  g.add(mesh(new THREE.IcosahedronGeometry(22, 0), mat(trimFor(c)), 0, 492, -40));
  return g;
}
function crown(c) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(52, 56, 34, 8, 1, true), mat(c, { side: THREE.DoubleSide }), 0, 402, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spike = mesh(new THREE.ConeGeometry(14, 32, 4), mat(c), Math.sin(a) * 52, 434, Math.cos(a) * 52);
    g.add(spike);
  }
  g.add(mesh(new THREE.OctahedronGeometry(10, 0), mat(c === PALETTE[P['빨강']].hex ? COL.white : COL.red), 0, 402, 56));
  return g;
}
function sprout(c) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(4, 5, 34, 5), mat(shade(c, 0.7)), 0, 412, 0));
  for (const s of [-1, 1]) {
    const leaf = new THREE.SphereGeometry(28, 6, 3);
    leaf.scale(1, 0.32, 0.6);
    const m = mesh(leaf, mat(c), s * 26, 432, 0);
    m.rotation.z = s * 0.45;
    g.add(m);
  }
  return g;
}
function bow(c) {
  // 머리 위 앞쪽에 살짝 기울여 얹은 리본 (기울기는 리본 가운데를 축으로)
  const g = new THREE.Group();
  g.position.set(0, 392, 34);
  g.rotation.set(-0.5, 0, 0.25);
  for (const s of [-1, 1]) {
    const wing = new THREE.ConeGeometry(26, 48, 4);
    const m = mesh(wing, mat(c), s * 26, 0, 0);
    m.rotation.z = s * Math.PI / 2;
    g.add(m);
  }
  g.add(mesh(new THREE.IcosahedronGeometry(14, 0), mat(shade(c, 0.82)), 0, 0, 0));
  const root = new THREE.Group();
  root.add(g);
  return root;
}

// ── 목 ──
function scarf(main) {
  const stripe = trimFor(main);
  {
    const g = new THREE.Group();
    const ring = new THREE.TorusGeometry(64, 17, 5, 10);
    const r = mesh(ring, mat(main), 0, 222, 0);
    r.rotation.x = Math.PI / 2;
    g.add(r);
    // 앞쪽 옆으로 늘어진 끝자락 2개 + 줄무늬
    for (const [x, rot, len] of [[34, 0.18, 86], [54, -0.05, 70]]) {
      const tail = mesh(new THREE.BoxGeometry(30, len, 10), mat(main), x, 222 - len / 2, 58);
      tail.rotation.z = rot;
      g.add(tail);
      const st = mesh(new THREE.BoxGeometry(31, 8, 11), mat(stripe), x + Math.sin(rot) * (len / 2 - 14), 222 - len + 14, 58);
      st.rotation.z = rot;
      g.add(st);
    }
    return g;
  }
}
function bowtie(c) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const w = mesh(new THREE.ConeGeometry(22, 40, 4), mat(c), s * 20, 214, 62);
    w.rotation.z = s * Math.PI / 2;
    g.add(w);
  }
  g.add(mesh(new THREE.BoxGeometry(14, 14, 12), mat(shade(c, 0.78)), 0, 214, 64));
  return g;
}
function bell(c) {
  const g = new THREE.Group();
  const collar = mesh(new THREE.TorusGeometry(62, 8, 4, 12), mat(c), 0, 220, 0);
  collar.rotation.x = Math.PI / 2;
  g.add(collar);
  g.add(mesh(new THREE.IcosahedronGeometry(17, 0), mat(COL.gold), 0, 200, 68));
  g.add(mesh(new THREE.BoxGeometry(14, 3, 6), mat(COL.goldDark), 0, 196, 84));
  return g;
}

// ── 등 ──
function backpack(c) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(96, 104, 46), mat(c), 0, 150, -98));
  g.add(mesh(new THREE.BoxGeometry(98, 36, 50), mat(shade(c, 0.76)), 0, 190, -98));
  g.add(mesh(new THREE.BoxGeometry(14, 14, 6), mat(COL.gold), 0, 172, -124));
  for (const s of [-1, 1]) {
    const strap = mesh(new THREE.TorusGeometry(60, 5, 3, 8, Math.PI), mat(shade(c, 0.76)), s * 30, 162, -40);
    strap.rotation.y = Math.PI / 2;
    g.add(strap);
  }
  return g;
}
function cape(c) {
  const g = new THREE.Group();
  // 뒤쪽(-Z)만 덮는 원통 조각 (앞은 열려 있음)
  const shape = new THREE.CylinderGeometry(70, 118, 190, 8, 1, true, Math.PI * 0.55, Math.PI * 0.9);
  const cloth = mesh(shape, mat(c, { side: THREE.DoubleSide }), 0, 122, -6);
  g.add(cloth);
  const clasp = mesh(new THREE.OctahedronGeometry(11, 0), mat(COL.gold), 0, 214, 60);
  g.add(clasp);
  return g;
}
function wingsAngel(c) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const w = new THREE.SphereGeometry(52, 6, 3);
    w.scale(1.2, 0.5, 0.22);
    const o = mesh(w, mat(c, { emissive: c, emissiveIntensity: 0.15 }), s * 54, 220, -96);
    o.rotation.z = s * 0.55;
    o.rotation.y = s * -0.35;
    g.add(o);
  }
  return g;
}

// def: 처음 색 (PALETTE 번호)
export const ITEMS = [
  { id: 'none', slot: 'head', name: '없음' },
  { id: 'beanie', slot: 'head', name: '털모자', build: beanie, def: P['빨강'] },
  { id: 'santa', slot: 'head', name: '산타 모자', build: santa, def: P['빨강'] },
  { id: 'crown', slot: 'head', name: '왕관', build: crown, def: P['노랑'] },
  { id: 'sprout', slot: 'head', name: '새싹', build: sprout, def: P['연두'] },
  { id: 'bow', slot: 'head', name: '리본', build: bow, def: P['분홍'] },

  { id: 'none', slot: 'neck', name: '없음' },
  { id: 'scarf', slot: 'neck', name: '목도리', build: scarf, def: P['빨강'] },
  { id: 'bowtie', slot: 'neck', name: '나비넥타이', build: bowtie, def: P['빨강'] },
  { id: 'bell', slot: 'neck', name: '방울', build: bell, def: P['빨강'] },

  { id: 'none', slot: 'back', name: '없음' },
  { id: 'backpack', slot: 'back', name: '가방', build: backpack, def: P['갈색'] },
  { id: 'cape', slot: 'back', name: '망토', build: cape, def: P['보라'] },
  { id: 'angel', slot: 'back', name: '천사 날개', build: wingsAngel, def: P['흰색'] },
];

export const itemsOf = (slot) => ITEMS.filter((i) => i.slot === slot);
export const findItem = (slot, id) => ITEMS.find((i) => i.slot === slot && i.id === id);
export const hasItem = (slot, id) => { const it = findItem(slot, id); return !!(it && (it.build || it.file)); };
export const defaultColor = (slot, id) => findItem(slot, id)?.def ?? 0;

// 꾸미기(look): { body: 0, eye: 0, mouth: 0, head: 'beanie', neck: 'scarf', back: 'none' } — body·eye·mouth 는 js/birdcolors.js 색 번호
export const DEFAULT_LOOK = { body: 0, eye: 0, mouth: 0, head: 'none', neck: 'none', back: 'none' }; // 처음엔 악세사리 없음

// ── 잠금: 처음 온 사람은 색만 고를 수 있고, 악세사리는 보상 등으로 하나씩 열림 ──
// 여는 조건은 아이템마다 unlock 에 적을 예정 (지금은 비어 있음 → '아직 잠겨 있어요')
// 열린 목록은 이 브라우저에 저장 (서버가 생기면 서버로 옮김)
const UNLOCK_KEY = 'snowtimeUnlocked';
let unlocked = new Set();
try { unlocked = new Set(JSON.parse(localStorage.getItem(UNLOCK_KEY) || '[]')); } catch {}
const ukey = (slot, id) => `${slot}:${id}`;
export function isUnlocked(slot, id) { return id === 'none' || unlocked.has('*') || unlocked.has(ukey(slot, id)); }
export function unlockItem(slot, id) {
  unlocked.add(slot === '*' ? '*' : ukey(slot, id));
  try { localStorage.setItem(UNLOCK_KEY, JSON.stringify([...unlocked])); } catch {}
}
export function lockAll() { unlocked = new Set(); try { localStorage.removeItem(UNLOCK_KEY); } catch {} }
// 내 꾸미기에서 잠긴 아이템은 '없음'으로 (다른 사람 코드는 그대로 보여줌)
export function onlyUnlocked(look) {
  const out = { ...look };
  for (const s of SLOTS) if (!isUnlocked(s.id, out[s.id])) out[s.id] = 'none';
  return out;
}
const okIdx = (v, n) => Number.isInteger(v) && v >= 0 && v < n;

export function encodeLook(look) {
  const items = SLOTS.map((s) => (hasItem(s.id, look[s.id]) ? look[s.id] : 'none'));
  return [`${look.body | 0}~${look.eye | 0}~${look.mouth | 0}`, ...items].join('.');
}
export function decodeLook(code, nBody = 99, nEye = 99, nMouth = 99) {
  const parts = String(code || '').split('.');
  const [b, e, m] = String(parts[0] || '').split('~').map(Number);
  const look = { body: okIdx(b, nBody) ? b : 0, eye: okIdx(e, nEye) ? e : 0, mouth: okIdx(m, nMouth) ? m : 0 };
  SLOTS.forEach((s, i) => { const id = parts[i + 1]; look[s.id] = findItem(s.id, id) ? id : 'none'; });
  return look;
}
// 랜덤은 색(몸·눈·입)만 바꿈. 악세사리는 그대로
export function randomColors(look, nBody, nEye, nMouth) {
  const r = (n) => Math.floor(Math.random() * n);
  return { ...look, body: r(nBody), eye: r(nEye), mouth: Math.random() < 0.6 ? 0 : r(nMouth) }; // 입은 기본 주황이 자주
}

// 악세사리 하나 만들기 (부위 번호를 따로 줘서 몸과의 경계에 외곽선이 생기게)
const PART_BASE = 120;
const builtCache = new Map(); // 같은 아이템·색은 한 번 만든 걸 복제 (지오메트리·재질 공유)
const gltfCache = new Map();
export function buildItem(slot, id, gltfLoader, colorIdx) {
  const item = findItem(slot, id);
  if (!item || (!item.build && !item.file)) return Promise.resolve(null);
  const ci = Number.isInteger(colorIdx) && PALETTE[colorIdx] ? colorIdx : (item.def ?? 0);
  const key = `${slot}:${id}:${ci}`;
  if (builtCache.has(key)) return builtCache.get(key).then((o) => o && o.clone(true));
  const p = (async () => {
    let obj;
    if (item.file && gltfLoader) {
      // 직접 만든 모델은 색을 바꾸지 않음 (모델 파일 색 그대로)
      if (!gltfCache.has(item.file)) gltfCache.set(item.file, gltfLoader.loadAsync(encodeURI(item.file)));
      obj = (await gltfCache.get(item.file)).scene.clone(true);
    } else obj = item.build(PALETTE[ci].hex);
    obj.name = `acc_${slot}_${id}`;
    obj.traverse((o) => { o.userData.isAccessory = true; });
    const slotIdx = SLOTS.findIndex((s) => s.id === slot);
    enableOutline(obj, PART_BASE + slotIdx);
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    return obj;
  })();
  builtCache.set(key, p);
  return p.then((o) => o && o.clone(true));
}

// 모델(복제본)에 꾸미기를 입힘: 모델 안 'AccMount' 그룹(새 모델 좌표)에 붙임
export async function dressModel(model, look, gltfLoader) {
  let mount = null;
  model.traverse((o) => { if (o.name === 'AccMount') mount = o; });
  if (!mount) return model;
  mount.clear();
  const objs = await Promise.all(SLOTS.map((s) => buildItem(s.id, look[s.id], gltfLoader)));
  for (const o of objs) if (o) mount.add(o);
  return model;
}
