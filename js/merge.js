import * as THREE from 'three';
import { charLight } from './pixelstyle.js';
import { OUTLINE_LAYER } from './outline.js';

// ─────────────────────────────────────────────
// 눈새 한 마리(몸 + 악세사리)를 메시 1개로 합치기
//   예전: 몸·날개·꼬리·발 + 모자·목도리… 조각마다 따로 그림 → 한 마리에 그리기 명령 약 20번
//   지금: 한 덩어리 → 본 그림·그림자·외곽선 합쳐 약 3번 (사람이 많아도 가볍게)
// 움직임은 몸 전체를 통째로 움직이는 방식(js/anim.js)이라 합쳐도 똑같이 움직임
// 색: 몸은 4×4 팔레트 텍스처(js/birdcolors.js), 악세사리는 꼭짓점 색 + 팔레트의 흰 칸
// 부위 번호(partId)는 그대로 → 몸과 악세사리 경계 외곽선도 그대로
// ─────────────────────────────────────────────
const WHITE_UV = [1.5 / 4, 0.5 / 4]; // 팔레트 (1,0) 흰 칸 가운데

export function mergeModel(model) {
  model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const meshes = [];
  model.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
  if (meshes.length <= 1) return model;

  const birdMat = meshes.find((o) => o.material && o.material.map)?.material;
  const pos = [], nor = [], uv = [], col = [], part = [];
  const m = new THREE.Matrix4(), nm = new THREE.Matrix3();
  const p = new THREE.Vector3(), n = new THREE.Vector3();

  for (const o of meshes) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    m.multiplyMatrices(inv, o.matrixWorld);
    nm.getNormalMatrix(m);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, ID = g.attributes.partId;
    const isBird = !!mat.map;
    // 악세사리 색: 재질 색 (+ 살짝 빛나는 재질은 그만큼 밝게)
    const c = isBird ? new THREE.Color(1, 1, 1) : mat.color.clone();
    if (!isBird && mat.emissive && mat.emissiveIntensity) {
      c.r = Math.min(1, c.r + mat.emissive.r * mat.emissiveIntensity);
      c.g = Math.min(1, c.g + mat.emissive.g * mat.emissiveIntensity);
      c.b = Math.min(1, c.b + mat.emissive.b * mat.emissiveIntensity);
    }
    const sides = mat.side === THREE.DoubleSide ? [1, -1] : [1]; // 양면 재질은 뒷면을 따로 만들어 붙임
    for (const s of sides) {
      for (let t = 0; t < P.count; t += 3) {
        const order = s > 0 ? [0, 1, 2] : [0, 2, 1];
        for (const k of order) {
          const i = t + k;
          p.fromBufferAttribute(P, i).applyMatrix4(m);
          pos.push(p.x, p.y, p.z);
          if (N) n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().multiplyScalar(s);
          else n.set(0, 1, 0);
          nor.push(n.x, n.y, n.z);
          if (isBird && U) uv.push(U.getX(i), U.getY(i)); else uv.push(WHITE_UV[0], WHITE_UV[1]);
          col.push(c.r, c.g, c.b);
          part.push(ID ? ID.getX(i) : 1);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('partId', new THREE.Float32BufferAttribute(part, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();

  const material = charLight(birdMat ? birdMat.clone() : new THREE.MeshToonMaterial({ color: 0xffffff })); // 복사하면 색 보정이 빠지므로 다시 붙임
  material.vertexColors = true;
  material.side = THREE.FrontSide;

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'MergedBird';
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.layers.enable(OUTLINE_LAYER);

  const out = new THREE.Group();
  out.name = model.name;
  out.userData = { ...model.userData, merged: true };
  out.visible = model.visible;
  out.position.copy(model.position); out.quaternion.copy(model.quaternion); out.scale.copy(model.scale);
  out.add(mesh);
  return out;
}
