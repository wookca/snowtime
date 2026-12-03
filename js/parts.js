import * as THREE from 'three';

// ─────────────────────────────────────────────
// 부위 번호(partId) 매기기: 메시를 떨어진 덩어리별로 나눠 번호를 붙임
// → 화면 외곽선(js/outline.js)이 부위 경계(날개·발·꼬리와 몸 사이)에 선을 그림
// ─────────────────────────────────────────────

// 삼각형(비인덱스 지오메트리)을 서로 붙어 있는 조각끼리 묶는다
function findComponents(geo) {
  const pos = geo.attributes.position;
  const triCount = pos.count / 3;
  // 같은 위치의 정점을 하나로 취급 (FBXLoader는 정점을 삼각형마다 복제함)
  const key = (i) => `${Math.round(pos.getX(i) * 100)},${Math.round(pos.getY(i) * 100)},${Math.round(pos.getZ(i) * 100)}`;
  const vid = new Map();
  const welded = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    let id = vid.get(k);
    if (id === undefined) { id = vid.size; vid.set(k, id); }
    welded[i] = id;
  }
  const parent = new Int32Array(vid.size);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let t = 0; t < triCount; t++) {
    const a = find(welded[t * 3]);
    parent[find(welded[t * 3 + 1])] = a;
    parent[find(welded[t * 3 + 2])] = a;
  }
  // 조각별 삼각형 목록 + 범위
  const comps = new Map();
  for (let t = 0; t < triCount; t++) {
    const r = find(welded[t * 3]);
    let c = comps.get(r);
    if (!c) { c = { tris: [], box: new THREE.Box3() }; comps.set(r, c); }
    c.tris.push(t);
    for (let j = 0; j < 3; j++) c.box.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, t * 3 + j));
  }
  return [...comps.values()];
}

// 조각마다 부위 번호(partId)를 매긴다 → 화면 외곽선이 부위 경계에 선을 그림
// 작은 자투리 조각은 가장 가까운 큰 조각과 같은 번호로 합친다
function assignPartIds(geo, comps) {
  // 큰 조각 기준: 전체 삼각형의 0.3% 이상 (경량 모델도 팔·발이 따로 잡히도록)
  const MIN_PART_TRIS = Math.max(20, (geo.attributes.position.count / 3) * 0.003);
  const ids = new Float32Array(geo.attributes.position.count);
  const big = comps.filter((c) => c.tris.length >= MIN_PART_TRIS);
  big.forEach((c, i) => { c.partId = i + 1; c.center = c.box.getCenter(new THREE.Vector3()); });
  geo.userData.partCount = Math.max(1, big.length);
  for (const c of comps) {
    if (c.partId) continue;
    const ctr = c.box.getCenter(new THREE.Vector3());
    let best = big[0], bd = Infinity;
    for (const b of big) {
      // 상자 사이 거리로 비교 (가까이 붙어 있는 큰 조각)
      const d = b.box.distanceToPoint(ctr);
      if (d < bd) { bd = d; best = b; }
    }
    c.partId = best ? best.partId : 1;
  }
  for (const c of comps) for (const t of c.tris) ids[t * 3] = ids[t * 3 + 1] = ids[t * 3 + 2] = c.partId;
  geo.setAttribute('partId', new THREE.BufferAttribute(ids, 1));
}

// 모델 메시에 부위 번호를 매김 (외곽선 경계용)
export function labelParts(mesh, idOffset = 0) {
  let geo = mesh.geometry;
  if (geo.index) { geo = geo.toNonIndexed(); mesh.geometry = geo; }
  assignPartIds(geo, findComponents(geo));
  if (idOffset) { const a = geo.attributes.partId.array; for (let i = 0; i < a.length; i++) a[i] += idOffset; }
  return geo.userData.partCount; // 이 메시가 쓴 부위 번호 개수
}
