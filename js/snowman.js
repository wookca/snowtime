import * as THREE from 'three';
import { enableOutline, SOFT_PART, OUTLINE_LAYER } from './outline.js';
import { TOON_STEPS } from './pixelstyle.js';

// ─────────────────────────────────────────────
// 눈사람 과녁: 채널 1(숲) 맵 한가운데 (0, 0)
// 혼자 할 때도 맞힐 곳이 있게 (모델 파일 없이 코드로 만든 로우폴리 눈사람)
// 눈덩이에 맞으면 살짝 흔들림. 새는 눈사람을 뚫고 지나갈 수 없음 (둘레를 따라 돌아감)
// 눈더미는 맵 가운데 3m 안에는 생기지 않으므로 겹치지 않음
// 환경물이라 검은 선 대신 눈더미처럼 연한 회색 선
// ─────────────────────────────────────────────
export const SNOWMAN_CHANNELS = [1]; // 눈사람이 있는 채널
export const SNOWMAN_POS = { x: -8, z: -4 }; // 맵 한가운데는 모닥불 자리라 왼쪽 앞으로 비켜 섬 (2026-12-05)
const BODY_R = 0.66;                  // 몸통(맨 아래 눈덩이) 반지름
export const SNOWMAN_BLOCK_R = BODY_R + 0.42; // 새 발 위치가 이 안으로는 못 들어옴 (몸통 + 새 두께)
const BALL_R = BODY_R + 0.08, BALL_H = 2.15;  // 눈덩이가 맞는 범위 (원통)

// 흰 눈 재질 (그늘진 쪽도 흰 눈처럼 밝게 살짝 발광)
const SNOW_MAT = new THREE.MeshToonMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.3, gradientMap: TOON_STEPS });
const COAL = new THREE.MeshToonMaterial({ color: 0x2a2d36, gradientMap: TOON_STEPS });
const CARROT = new THREE.MeshToonMaterial({ color: 0xff8a2a, gradientMap: TOON_STEPS });
const STICK = new THREE.MeshToonMaterial({ color: 0x8a5a33, gradientMap: TOON_STEPS });

function part(geo, mat, x, y, z, id) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = false;
  if (m.geometry.index) m.geometry = m.geometry.toNonIndexed();
  m.geometry.computeVertexNormals(); // 각진 면
  m.geometry.setAttribute('partId', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(SOFT_PART + id), 1));
  return m;
}

export class Snowman {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.wob = 0; this.t = 0;
    this.faceYaw = 0; this.faceTarget = 0; // 대화할 때 말 건 눈새 쪽으로 몸을 돌림
    this._ray = new THREE.Raycaster();
    const body = new THREE.Group();
    this.body = body;
    // 눈덩이 3개 (아래부터)
    body.add(part(new THREE.IcosahedronGeometry(0.66, 1), SNOW_MAT, 0, 0.6, 0, 0));
    body.add(part(new THREE.IcosahedronGeometry(0.47, 1), SNOW_MAT, 0, 1.38, 0, 0));
    body.add(part(new THREE.IcosahedronGeometry(0.34, 1), SNOW_MAT, 0, 1.92, 0, 0));
    // 눈·코·단추
    for (const s of [-1, 1]) body.add(part(new THREE.IcosahedronGeometry(0.045, 0), COAL, s * 0.12, 2.0, 0.3, 1));
    const nose = part(new THREE.ConeGeometry(0.06, 0.32, 5), CARROT, 0, 1.92, 0.44, 2);
    nose.rotation.x = Math.PI / 2;
    body.add(nose);
    for (const [y, z] of [[1.5, 0.45], [1.32, 0.47], [1.14, 0.43]]) body.add(part(new THREE.IcosahedronGeometry(0.045, 0), COAL, 0, y, z, 1));
    // 나뭇가지 팔
    for (const s of [-1, 1]) {
      const arm = part(new THREE.CylinderGeometry(0.025, 0.035, 0.75, 4), STICK, s * 0.72, 1.55, 0, 3);
      arm.rotation.z = s * -1.05;
      body.add(arm);
    }
    this.group.add(body);
    this.group.position.set(SNOWMAN_POS.x, 0, SNOWMAN_POS.z);
    enableOutline(this.group, SOFT_PART);
    // 눈·단추(작은 숯)는 외곽선 없이: 멀리서 작게 보이면 선 때문에 덕지덕지해 보임
    this.group.traverse((o) => { if (o.isMesh && o.material === COAL) o.layers.disable(OUTLINE_LAYER); });
    scene.add(this.group);
  }

  setVisible(v) { this.group.visible = v; }
  get active() { return this.group.visible; }

  // 이 자리(p)를 바라보게 (천천히 돌아섬)
  faceTo(p) { this.faceTarget = Math.atan2(p.x - SNOWMAN_POS.x, p.z - SNOWMAN_POS.z); }

  // 화면 클릭 위치(ndc)가 눈사람 몸 위인지
  pick(ndc, camera) {
    if (!this.group.visible) return false;
    this._ray.setFromCamera(ndc, camera);
    return this._ray.intersectObject(this.body, true).length > 0;
  }

  // 맞으면 살짝 흔들흔들
  update(dt) {
    let d = this.faceTarget - this.faceYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.faceYaw += d * Math.min(1, dt * 4);
    this.group.rotation.y = this.faceYaw;
    if (this.wob <= 0.001) { this.body.rotation.set(0, 0, 0); return; }
    this.t += dt;
    this.wob *= Math.exp(-dt * 3.5);
    this.body.rotation.z = Math.sin(this.t * 18) * 0.08 * this.wob;
    this.body.rotation.x = Math.cos(this.t * 15) * 0.05 * this.wob;
  }

  // 새 발 위치를 눈사람 바깥으로 밀어냄
  pushOut(v) {
    if (!this.group.visible) return v;
    const dx = v.x - SNOWMAN_POS.x, dz = v.z - SNOWMAN_POS.z;
    const d = Math.hypot(dx, dz);
    if (d >= SNOWMAN_BLOCK_R) return v;
    if (d < 1e-4) { v.z = SNOWMAN_POS.z + SNOWMAN_BLOCK_R; return v; }
    v.x = SNOWMAN_POS.x + dx * SNOWMAN_BLOCK_R / d; v.z = SNOWMAN_POS.z + dz * SNOWMAN_BLOCK_R / d;
    return v;
  }

  // 이 자리가 눈사람 둘레(반지름 r) 안인지 (눈무더기를 눈사람에 겹쳐 놓지 않게)
  near(p, r = 1.5) {
    return this.group.visible && Math.hypot(p.x - SNOWMAN_POS.x, p.z - SNOWMAN_POS.z) < r;
  }

  // 눈덩이가 눈사람에 닿았는지 (닿으면 흔들림 시작)
  hitsBall(pos) {
    const hit = this.group.visible && pos.y < BALL_H && Math.hypot(pos.x - SNOWMAN_POS.x, pos.z - SNOWMAN_POS.z) < BALL_R;
    if (hit) { this.wob = 1; this.t = 0; }
    return hit;
  }
}
