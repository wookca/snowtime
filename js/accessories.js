import * as THREE from 'three';
import { enableOutline } from './outline.js';
import { TOON_STEPS } from './pixelstyle.js';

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
// 네트워크·저장용 코드: 부위 순서대로 항목 id 를 '.' 로 이음 (예: beanie.none.scarf_red.none)
// ─────────────────────────────────────────────

export const SLOTS = [
  { id: 'head', name: '머리' },
  { id: 'face', name: '얼굴' },
  { id: 'neck', name: '목' },
  { id: 'back', name: '등' },
];

// 로우폴리 + 픽셀 느낌 재질: 면마다 각지게, 빛은 3단계로 딱딱 끊어지게 (툰)
const matCache = new Map();
function mat(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: TOON_STEPS, ...opts }));
  }
  return matCache.get(key);
}
const COL = {
  red: 0xe23a3a, redDark: 0xb82828, white: 0xfdfbf6, green: 0x3fae5a, greenDark: 0x2c8a45,
  gold: 0xffc63a, goldDark: 0xe09a1c, yellow: 0xffd84a, pink: 0xff8fa8, black: 0x262a36,
  brown: 0x9a6236, brownDark: 0x74482a, navy: 0x2d3e73, lens: 0x7fd6ff, leaf: 0x7ccf4d, purple: 0x8b5cf6,
};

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
function beanie() {
  const g = new THREE.Group();
  const dome = new THREE.SphereGeometry(84, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  g.add(mesh(dome, mat(COL.red), 0, 352, 0));
  const band = new THREE.CylinderGeometry(88, 90, 24, 8);
  g.add(mesh(band, mat(COL.white), 0, 360, 0));
  const pom = new THREE.IcosahedronGeometry(24, 0);
  g.add(mesh(pom, mat(COL.white), 0, 444, 0));
  return g;
}
function santa() {
  const g = new THREE.Group();
  const cone = new THREE.ConeGeometry(82, 150, 8, 2);
  const c = mesh(cone, mat(COL.red), 0, 430, -14);
  c.rotation.x = -0.35;
  g.add(c);
  g.add(mesh(new THREE.CylinderGeometry(88, 90, 26, 8), mat(COL.white), 0, 360, 0));
  g.add(mesh(new THREE.IcosahedronGeometry(22, 0), mat(COL.white), 0, 492, -40));
  return g;
}
function crown() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(52, 56, 34, 8, 1, true), mat(COL.gold, { side: THREE.DoubleSide }), 0, 402, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spike = mesh(new THREE.ConeGeometry(14, 32, 4), mat(COL.gold), Math.sin(a) * 52, 434, Math.cos(a) * 52);
    g.add(spike);
  }
  g.add(mesh(new THREE.OctahedronGeometry(10, 0), mat(COL.red), 0, 402, 56));
  return g;
}
function sprout() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(4, 5, 34, 5), mat(COL.greenDark), 0, 412, 0));
  for (const s of [-1, 1]) {
    const leaf = new THREE.SphereGeometry(28, 6, 3);
    leaf.scale(1, 0.32, 0.6);
    const m = mesh(leaf, mat(COL.leaf), s * 26, 432, 0);
    m.rotation.z = s * 0.45;
    g.add(m);
  }
  return g;
}
function bow() {
  // 머리 위 앞쪽에 살짝 기울여 얹은 리본 (기울기는 리본 가운데를 축으로)
  const g = new THREE.Group();
  g.position.set(0, 392, 34);
  g.rotation.set(-0.5, 0, 0.25);
  for (const s of [-1, 1]) {
    const wing = new THREE.ConeGeometry(26, 48, 4);
    const m = mesh(wing, mat(COL.pink), s * 26, 0, 0);
    m.rotation.z = s * Math.PI / 2;
    g.add(m);
  }
  g.add(mesh(new THREE.IcosahedronGeometry(14, 0), mat(0xff6f8f), 0, 0, 0));
  const root = new THREE.Group();
  root.add(g);
  return root;
}

// ── 얼굴 ──
function cheeks() {
  // 눈 앞아래 볼에 분홍 동그라미 (머리 표면 방향으로 붙임)
  const g = new THREE.Group();
  const center = new THREE.Vector3(0, 300, 0);
  for (const s of [-1, 1]) {
    const n = new THREE.Vector3(s * 0.52, -0.42, 0.74).normalize();
    const d = mesh(new THREE.CylinderGeometry(17, 17, 5, 8), mat(COL.pink), 0, 0, 0);
    d.position.copy(center).addScaledVector(n, 99);
    d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    g.add(d);
  }
  return g;
}
function goggles() {
  // 머리를 두르는 끈 + 이마 앞 고글 두 알
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(97, 97, 16, 10, 1, true), mat(COL.navy, { side: THREE.DoubleSide }), 0, 340, 0));
  for (const s of [-1, 1]) {
    const frame = mesh(new THREE.CylinderGeometry(27, 27, 16, 8), mat(COL.navy), s * 30, 346, 86);
    frame.rotation.set(Math.PI / 2 - 0.25, 0, -s * 0.3);
    g.add(frame);
    const lens = mesh(new THREE.CylinderGeometry(20, 20, 6, 8), mat(COL.lens, { emissive: 0x2a6f99, emissiveIntensity: 0.25 }), s * 32, 348, 94);
    lens.rotation.set(Math.PI / 2 - 0.25, 0, -s * 0.3);
    g.add(lens);
  }
  return g;
}
function mustache() {
  // 부리 바로 아래 양쪽으로 말린 수염
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const m = new THREE.SphereGeometry(24, 6, 3);
    m.scale(1.5, 0.5, 0.6);
    const o = mesh(m, mat(COL.brownDark), s * 30, 238, 82);
    o.rotation.set(0, -s * 0.5, -s * 0.3);
    g.add(o);
  }
  return g;
}

// ── 목 ──
function scarf(main, stripe) {
  return () => {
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
  };
}
function bowtie() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const w = mesh(new THREE.ConeGeometry(22, 40, 4), mat(COL.red), s * 20, 214, 62);
    w.rotation.z = s * Math.PI / 2;
    g.add(w);
  }
  g.add(mesh(new THREE.BoxGeometry(14, 14, 12), mat(COL.redDark), 0, 214, 64));
  return g;
}
function bell() {
  const g = new THREE.Group();
  const collar = mesh(new THREE.TorusGeometry(62, 8, 4, 12), mat(COL.red), 0, 220, 0);
  collar.rotation.x = Math.PI / 2;
  g.add(collar);
  g.add(mesh(new THREE.IcosahedronGeometry(17, 0), mat(COL.gold), 0, 200, 68));
  g.add(mesh(new THREE.BoxGeometry(14, 3, 6), mat(COL.goldDark), 0, 196, 84));
  return g;
}

// ── 등 ──
function backpack() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(96, 104, 46), mat(COL.brown), 0, 150, -98));
  g.add(mesh(new THREE.BoxGeometry(98, 36, 50), mat(COL.brownDark), 0, 190, -98));
  g.add(mesh(new THREE.BoxGeometry(14, 14, 6), mat(COL.gold), 0, 172, -124));
  for (const s of [-1, 1]) {
    const strap = mesh(new THREE.TorusGeometry(60, 5, 3, 8, Math.PI), mat(COL.brownDark), s * 30, 162, -40);
    strap.rotation.y = Math.PI / 2;
    g.add(strap);
  }
  return g;
}
function cape() {
  const g = new THREE.Group();
  // 뒤쪽(-Z)만 덮는 원통 조각 (앞은 열려 있음)
  const shape = new THREE.CylinderGeometry(70, 118, 190, 8, 1, true, Math.PI * 0.55, Math.PI * 0.9);
  const c = mesh(shape, mat(COL.purple, { side: THREE.DoubleSide }), 0, 122, -6);
  g.add(c);
  const clasp = mesh(new THREE.OctahedronGeometry(11, 0), mat(COL.gold), 0, 214, 60);
  g.add(clasp);
  return g;
}
function wingsAngel() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const w = new THREE.SphereGeometry(52, 6, 3);
    w.scale(1.2, 0.5, 0.22);
    const o = mesh(w, mat(COL.white, { emissive: 0xffffff, emissiveIntensity: 0.15 }), s * 54, 220, -96);
    o.rotation.z = s * 0.55;
    o.rotation.y = s * -0.35;
    g.add(o);
  }
  return g;
}

export const ITEMS = [
  { id: 'none', slot: 'head', name: '없음' },
  { id: 'beanie', slot: 'head', name: '털모자', build: beanie },
  { id: 'santa', slot: 'head', name: '산타 모자', build: santa },
  { id: 'crown', slot: 'head', name: '왕관', build: crown },
  { id: 'sprout', slot: 'head', name: '새싹', build: sprout },
  { id: 'bow', slot: 'head', name: '리본', build: bow },

  { id: 'none', slot: 'face', name: '없음' },
  { id: 'cheeks', slot: 'face', name: '볼터치', build: cheeks },
  { id: 'goggles', slot: 'face', name: '스키 고글', build: goggles },
  { id: 'mustache', slot: 'face', name: '콧수염', build: mustache },

  { id: 'none', slot: 'neck', name: '없음' },
  { id: 'scarf_red', slot: 'neck', name: '빨간 목도리', build: scarf(COL.red, COL.white) },
  { id: 'scarf_green', slot: 'neck', name: '초록 목도리', build: scarf(COL.green, COL.yellow) },
  { id: 'bowtie', slot: 'neck', name: '나비넥타이', build: bowtie },
  { id: 'bell', slot: 'neck', name: '방울', build: bell },

  { id: 'none', slot: 'back', name: '없음' },
  { id: 'backpack', slot: 'back', name: '가방', build: backpack },
  { id: 'cape', slot: 'back', name: '망토', build: cape },
  { id: 'angel', slot: 'back', name: '천사 날개', build: wingsAngel },
];

export const itemsOf = (slot) => ITEMS.filter((i) => i.slot === slot);
const findItem = (slot, id) => ITEMS.find((i) => i.slot === slot && i.id === id);

// 기본 모습: 처음 온 사람에게 보여줄 꾸미기
export const DEFAULT_LOOK = { head: 'beanie', face: 'none', neck: 'scarf_red', back: 'none' };

export function encodeLook(look) {
  return SLOTS.map((s) => (findItem(s.id, look[s.id]) ? look[s.id] : 'none')).join('.');
}
export function decodeLook(code) {
  const parts = String(code || '').split('.');
  const look = {};
  SLOTS.forEach((s, i) => { look[s.id] = findItem(s.id, parts[i]) ? parts[i] : 'none'; });
  return look;
}
export function randomLook() {
  const look = {};
  for (const s of SLOTS) {
    const list = itemsOf(s.id);
    // '없음'이 너무 자주 나오지 않게: 머리·목은 꼭 하나, 얼굴·등은 반반
    const pool = s.id === 'head' || s.id === 'neck' ? list.filter((i) => i.build) : list;
    look[s.id] = pool[Math.floor(Math.random() * pool.length)].id;
  }
  return look;
}

// 악세사리 하나 만들기 (부위 번호를 따로 줘서 몸과의 경계에 외곽선이 생기게)
const PART_BASE = 120;
const builtCache = new Map(); // 같은 악세사리는 한 번 만든 걸 복제 (지오메트리·재질 공유)
const gltfCache = new Map();
export function buildItem(slot, id, gltfLoader) {
  const item = findItem(slot, id);
  if (!item || (!item.build && !item.file)) return Promise.resolve(null);
  const key = `${slot}:${id}`;
  if (builtCache.has(key)) return builtCache.get(key).then((o) => o && o.clone(true));
  const p = (async () => {
    let obj;
    if (item.file && gltfLoader) {
      if (!gltfCache.has(item.file)) gltfCache.set(item.file, gltfLoader.loadAsync(encodeURI(item.file)));
      obj = (await gltfCache.get(item.file)).scene.clone(true);
    } else obj = item.build();
    obj.name = `acc_${slot}_${id}`;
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
