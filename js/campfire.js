import * as THREE from 'three';
import { enableOutline, SOFT_PART, FLAME_PART, BURIED_PART, WOOD_PART, FIRE_LAYER } from './outline.js';

// ─────────────────────────────────────────────
// 모닥불: 모든 맵 한가운데 (0, 0)
// 돌 테두리 + 장작 + 위로 떠오르며 작아져 사라지는 불 큐브들 + 바닥에 번지는 주황빛
// 눈새는 불 속으로 들어갈 수 없음 (가장자리를 따라 미끄러지듯 돌아감)
// 날아온 눈덩이는 불에 닿으면 부서짐
// ─────────────────────────────────────────────
const SIZE = 1.35;                // 모닥불 전체 크기 배율
export const FIRE_BLOCK_R = 1.6;  // 눈새 발 위치가 이 반지름 안으로는 못 들어옴 (돌 테두리 + 몸 두께)
const STONE_R = 0.82;             // 돌 테두리 반지름
const DIRT_R = 2.45;              // 눈이 녹아 땅이 드러난 곳 반지름
const SLUSH_W = 1.2;              // 그 바깥 녹다 만 회색 눈 띠 폭 (2026-11-20 3배로 넓힘)
export const MELT_R = DIRT_R + SLUSH_W; // 이 안(땅 + 녹다 만 눈)에서는 손에 든 눈덩이가 녹고, 눈을 모을 수 없음
const BALL_BLOCK_R = 0.95 * SIZE, BALL_BLOCK_H = 1.3 * SIZE; // 눈덩이가 부서지는 불 크기
const FIRE_CUBES = 52;            // 불 조각(8각형 구슬) 개수 (한 번에 그림)

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// 바닥 불빛: 가운데가 진하고 바깥으로 사라지는 동그라미
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 눈 녹은 땅: 정원이 아니라 울퉁불퉁한 모양 (반지름이 각도마다 조금씩 다름)
function blobGeometry(radius, wobble, seed, seg = 56) {
  const rand = rng(seed);
  const waves = [2, 3, 5, 7].map((k) => ({ k, a: (rand() - 0.3) * wobble / k * 2, p: rand() * Math.PI * 2 }));
  const shape = new THREE.Shape();
  const radii = []; // 각도별 실제 가장자리 반지름 (바닥 모양 그대로 판정할 때 씀)
  for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * Math.PI * 2;
    let r = 1;
    for (const w of waves) r += w.a * Math.sin(w.k * t + w.p);
    r *= radius * (1 + (rand() - 0.5) * wobble * 0.25);
    if (i === seg) { shape.closePath(); break; }
    radii.push(r);
    const x = Math.cos(t) * r, y = Math.sin(t) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  g.userData.radii = radii;
  return g;
}

// 울퉁불퉁한 바닥 모양 안인지: 각도에 맞는 가장자리 반지름과 비교 (화면에 보이는 경계 그대로)
// 바닥은 x,y 평면에서 만든 뒤 눕혔으므로 월드 z = -y
function insideBlob(radii, x, z) {
  const n = radii.length;
  let t = Math.atan2(-z, x) / (Math.PI * 2) * n;
  if (t < 0) t += n;
  const i = Math.floor(t) % n, f = t - Math.floor(t);
  const edge = radii[i] * (1 - f) + radii[(i + 1) % n] * f;
  return Math.hypot(x, z) < edge;
}

export class Campfire {
  constructor(scene) {
    const rand = rng(20261120);
    this.group = new THREE.Group();
    this.group.visible = false;
    this.group.scale.setScalar(SIZE);
    scene.add(this.group);
    this.time = 0;

    // 돌 테두리
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8e98a4, roughness: 1, flatShading: true });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    const STONES = 11;
    for (let i = 0; i < STONES; i++) {
      const a = (i / STONES) * Math.PI * 2 + rand() * 0.2;
      const s = 0.15 + rand() * 0.06;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), stoneMat);
      stone.scale.set(s * 1.25, s * 0.8, s);
      stone.position.set(Math.cos(a) * STONE_R, s * 0.35, Math.sin(a) * STONE_R);
      stone.rotation.set(rand() * 0.6, -a + rand(), rand() * 0.4);
      stone.castShadow = true;
      enableOutline(stone, BURIED_PART); // 환경물 연한 선 + 땅에 박힌 아랫부분은 선 없음 (outline.js)
      this.group.add(stone);
      if (i % 3 === 0) { // 몇 개는 위에 눈이 살짝 쌓임
        const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
        cap.scale.set(s * 0.95, s * 0.32, s * 0.8);
        cap.position.set(stone.position.x, s * 0.35 + s * 0.55, stone.position.z);
        cap.rotation.y = -a;
        enableOutline(cap, SOFT_PART);
        this.group.add(cap);
      }
    }

    // 장작: 세운 장작 5개(원뿔 모양) + 그 사이사이 바닥에 방사형으로 깔린 5개
    //  통나무끼리 뚫고 들어가지 않게: 세운 장작은 위끝을 반지름 TOP_R 원 위에 하나씩 따로 둠 → 위에서 보면 나이테 면 5개
    //  깔린 장작은 세운 장작 사이 각도, 가운데는 비워 둠
    //  색: 불빛을 받은 주황 갈색으로 통일 — 바탕색은 낮추고 스스로 빛나는 색(emissive)으로 채워 방향에 따라 시커메지지 않게
    const logMat = new THREE.MeshStandardMaterial({ color: 0x4a2412, emissive: 0xb84a19, emissiveIntensity: 0.8, roughness: 1, flatShading: true });
    const endMat = new THREE.MeshStandardMaterial({ color: 0x3a2414, emissive: 0xc98a50, emissiveIntensity: 0.8, roughness: 1, flatShading: true }); // 나이테 면: 밝은 나무색 (흰색 아님)
    const LOGS = 5;
    const W = 0.75;                                   // 장작 전체 크기 (불이 장작 밖으로 크게 넘실대게 작게)
    const BOT_R = 0.55 * W, TOP_R = 0.15 * W, TOP_H = 0.86 * W;   // 아래끝 반지름, 위끝 반지름, 위끝 높이
    const len = Math.hypot(BOT_R - TOP_R, TOP_H);
    const lean = Math.atan2(BOT_R - TOP_R, TOP_H);
    const logGeo = new THREE.CylinderGeometry(0.075 * W, 0.095 * W, len, 6);
    for (let i = 0; i < LOGS; i++) {
      const a = (i / LOGS) * Math.PI * 2 + 0.3;
      const log = new THREE.Mesh(logGeo, [logMat, endMat, endMat]);
      const mr = (BOT_R + TOP_R) / 2;
      log.position.set(Math.cos(a) * mr, TOP_H / 2 + 0.015, Math.sin(a) * mr);
      log.rotation.order = 'YXZ';
      log.rotation.y = -a + Math.PI / 2;
      log.rotation.x = -lean;
      log.castShadow = true;
      enableOutline(log, WOOD_PART);
      this.group.add(log);
    }
    const lyingGeo = new THREE.CylinderGeometry(0.075 * W, 0.075 * W, 0.46 * W, 6);
    lyingGeo.rotateZ(Math.PI / 2); // 길이 방향을 x축으로 눕힘
    for (let i = 0; i < LOGS; i++) {
      const a = ((i + 0.5) / LOGS) * Math.PI * 2 + 0.3; // 세운 장작 사이
      const log = new THREE.Mesh(lyingGeo, [logMat, endMat, endMat]);
      log.position.set(Math.cos(a) * 0.4 * W, 0.07 * W, Math.sin(a) * 0.4 * W);
      log.rotation.y = -a;
      log.castShadow = true;
      enableOutline(log, WOOD_PART);
      this.group.add(log);
    }

    // 불: 작은 큐브들이 장작 가운데서 생겨 흔들리며 위로 떠오르고, 점점 작아지며 사라짐 (픽셀 느낌)
    //  색은 올라갈수록 노랑 → 주황 → 빨강 → 검붉은색으로 딱딱 끊어서 바뀜. 빛을 받지 않아 늘 밝음
    //  한 번에 그리기(InstancedMesh). 외곽선은 없지만, 앞에 선 눈새 선은 불 위에도 그대로 보이게
    //  선은 불 없이 먼저 구하고 불이 더 앞인 곳만 선을 덮음 (outline.js FIRE_LAYER)
    // 모양: 8각형 구슬 — 가로 8칸·세로 4칸 로우폴리 구라서 옆에서도 위에서도 테두리가 8각형 (삼각형 48개)
    //  작은 화면 픽셀에선 8각형이 가로·세로·대각선 변만 있어 각진 동그라미로 또렷함. 부피가 큐브(한 변 1)와 비슷하게 반지름 0.62
    const cubeGeo = new THREE.SphereGeometry(0.62, 8, 4);
    cubeGeo.setAttribute('partId', new THREE.BufferAttribute(new Float32Array(cubeGeo.attributes.position.count).fill(FLAME_PART), 1));
    this.fireMesh = new THREE.InstancedMesh(cubeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), FIRE_CUBES);
    this.fireMesh.frustumCulled = false;
    this.fireMesh.layers.enable(FIRE_LAYER); // 선 계산엔 안 넣고, 선을 덮을지 판단할 때만 씀
    this.group.add(this.fireMesh);
    this.cubes = [];
    for (let i = 0; i < FIRE_CUBES; i++) { const c = { rand }; this.resetCube(c, true); this.cubes.push(c); }
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler();
    this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color();

    // 눈 녹은 땅: 겨울의 차가운 회색빛 언 땅 + 가장자리는 녹다 만 회색 눈 (둘 다 울퉁불퉁한 모양, 선 없음)
    //  겹침 보정(polygonOffset)은 쓰지 않음: 그 보정은 카메라 각도에 따라 흙을 당기는 양이 달라져서
    //  낮은 시점에선 흙이 돌·장작 아랫부분을 땅보다 높이 덮고(→ 선 계산과 어긋나 선이 땅을 뚫고 보임),
    //  위에서 보면 자갈이 드러나는 식으로 시점마다 바닥이 달라 보였음. 대신 실제 높이로 층을 나눔:
    //  눈 바닥 0 < 그림자판 0.003 < 녹다 만 눈 0.004 < 흙 0.005 < 발자국 0.006 (월드 높이)
    const flat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1 });
    const slush = new THREE.Mesh(blobGeometry(MELT_R, 0.16, 77), flat(0xd5dde6));
    const dirt = new THREE.Mesh(blobGeometry(DIRT_R, 0.28, 31), flat(0xd6c6ae));
    this.dirtRadii = dirt.geometry.userData.radii;
    for (const [m, y] of [[slush, 0.004], [dirt, 0.005]]) {
      m.scale.setScalar(1 / SIZE);   // 모양은 실제 크기(m)로 만들었으니 모닥불 배율을 되돌림
      m.position.y = y / SIZE;
      m.receiveShadow = true;
      this.group.add(m);
    }
    // 흙 위 작은 자갈 몇 개
    const pebbleMat = new THREE.MeshStandardMaterial({ color: 0xa09284, roughness: 1, flatShading: true });
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2, d = (1.7 + rand() * 0.6) / SIZE;
      const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035 + rand() * 0.03, 0), pebbleMat);
      p.position.set(Math.cos(a) * d, 0.01, Math.sin(a) * d);
      p.scale.y = 0.5;
      this.group.add(p);
    }

    // 바닥에 번지는 따뜻한 빛 (흰 눈 위라서 더하기 대신 살짝 물들이는 방식)
    this.glow = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 48),
      new THREE.MeshBasicMaterial({ color: 0xffa24a, map: glowTexture(), transparent: true, opacity: 0.42, depthWrite: false, fog: false })
    );
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.position.y = 0.008;
    this.glow.renderOrder = 1;
    this.group.add(this.glow);

    // 가까이 온 눈새를 주황빛으로 비추는 불빛 (꺼진 맵에서도 빛 개수는 그대로 두어 화면이 멈칫하지 않게)
    this.light = new THREE.PointLight(0xff8a3a, 0, 7, 1.6);
    this.light.position.set(0, 0.9 * SIZE, 0);
    scene.add(this.light);
    this.lightBase = 9;
  }

  resetCube(c, first) {
    const r = c.rand;
    const big = r() < 0.35;                         // 일부는 크게 → 아래쪽이 넓은 불 모양
    c.life = big ? 0.75 + r() * 0.35 : 0.95 + r() * 0.75;
    c.t = first ? r() * c.life : 0;
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (big ? 0.2 : 0.3);
    c.x = Math.cos(a) * d; c.z = Math.sin(a) * d;
    c.vy = big ? 0.6 + r() * 0.3 : 0.9 + r() * 0.6;  // 위로 떠오르는 빠르기
    c.vx = (r() - 0.5) * 0.18; c.vz = (r() - 0.5) * 0.18;
    c.size = big ? 0.38 + r() * 0.1 : 0.2 + r() * 0.08; // 처음부터 큼직하게 → 귀여운 느낌
    c.ph = r() * 10; c.spin = (r() - 0.5) * 5;
    c.rx = r() * 3; c.ry = r() * 3;
  }

  setVisible(v) {
    this.group.visible = v;
    if (!v) this.light.intensity = 0;
  }
  get active() { return this.group.visible; }

  update(dt) {
    if (!this.group.visible) return;
    this.time += dt;
    const t = this.time;
    const m = this._m, q = this._q, e = this._e, p = this._p, sc = this._s, col = this._c;
    this.cubes.forEach((c, i) => {
      c.t += dt;
      if (c.t >= c.life) this.resetCube(c, false);
      const k = c.t / c.life;                         // 0 생김 ~ 1 사라짐
      const sway = Math.sin(t * 3.1 + c.ph) * 0.05 * k;
      p.set(c.x + c.vx * c.t + sway, 0.2 + c.vy * c.t, c.z + c.vz * c.t);
      const s0 = c.size * (k < 0.05 ? 0.6 + k / 0.05 * 0.4 : 1 - (k - 0.05) / 0.95 * 0.92); // 툭 큰 채로 생겨서 점점 작아짐
      sc.setScalar(Math.max(0.001, s0));
      e.set(c.rx + c.spin * c.t, c.ry + c.spin * 0.7 * c.t, 0);
      q.setFromEuler(e);
      this.fireMesh.setMatrixAt(i, m.compose(p, q, sc));
      col.setHex(k < 0.18 ? 0xffe14d : k < 0.42 ? 0xff9a1f : k < 0.72 ? 0xf0442a : 0xa8231c);
      this.fireMesh.setColorAt(i, col);
    });
    this.fireMesh.instanceMatrix.needsUpdate = true;
    if (this.fireMesh.instanceColor) this.fireMesh.instanceColor.needsUpdate = true;
    const flick = 1 + 0.12 * Math.sin(t * 11.3) + 0.08 * Math.sin(t * 17.9 + 1.3);
    this.light.intensity = this.lightBase * flick;
    this.glow.material.opacity = 0.42 * (0.94 + 0.06 * flick);
    this.glow.scale.setScalar(0.97 + 0.03 * flick);
  }

  // 눈새 발 위치를 불 바깥으로 밀어냄 (안으로 들어가려 하면 둘레를 따라 미끄러짐)
  pushOut(v) {
    if (!this.group.visible) return v;
    const d = Math.hypot(v.x, v.z);
    if (d >= FIRE_BLOCK_R) return v;
    if (d < 1e-4) { v.x = FIRE_BLOCK_R; return v; }
    v.x *= FIRE_BLOCK_R / d; v.z *= FIRE_BLOCK_R / d;
    return v;
  }

  // 눈 녹은 땅 위인지 (손에 든 눈덩이가 녹고, 눈을 모을 수 없음)
  inMeltZone(v, extra = 0) {
    return this.group.visible && Math.hypot(v.x, v.z) < MELT_R + extra;
  }

  // 갈색 흙바닥 위인지: 여기 서 있는 눈새는 눈덩이에 안 맞음 (공이 그냥 지나감)
  inSafeZone(v) {
    return this.group.visible && insideBlob(this.dirtRadii, v.x, v.z);
  }

  // 눈덩이가 불에 닿았는지
  hitsBall(pos) {
    return this.group.visible && pos.y < BALL_BLOCK_H && Math.hypot(pos.x, pos.z) < BALL_BLOCK_R;
  }
}
