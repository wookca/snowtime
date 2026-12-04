import * as THREE from 'three';

// ─────────────────────────────────────────────
// 밤하늘: 남색 하늘 + 보름달 + 도트 별
// 카메라가 내려다보는 각도라 하늘은 화면 위쪽에만 조금 보임 →
// 달과 별은 '화면 위쪽 띠'에 오도록 카메라 기울기에 맞춰 높이를 정하고,
// 방위(동서남북)는 세상에 고정 → 카메라를 돌리면 달도 옆으로 흘러감
// ─────────────────────────────────────────────
export const NIGHT = {
  sky: 0x161d3d,          // 하늘(화면 위쪽) = 안개 색과 같게 → 먼 눈밭이 하늘로 자연스럽게 녹아듦
  moonLight: 0xfff0c8,    // 달빛: 은은한 노란기 도는 흰색
  moonAzimuth: null,      // 달 방향 (라디안, 세상 기준). null 이면 처음 카메라가 보는 방향에서 살짝 오른쪽
};

const DIST = 150;                       // 카메라에서 달·별까지 거리 (카메라 far 200 안)
const MOON_SIZE = 9.5;                   // 달 지름 (세상 단위) → 화면에서 약 4°
const BAND_FROM_TOP = THREE.MathUtils.degToRad(5); // 화면 위 끝에서 달 중심까지

function moonTexture() {
  // 32×32 도트 보름달: 은은한 흰노랑 + 옅은 무늬, 바깥에 두 겹 달무리
  const S = 32, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const R = 9.5, cx = S / 2, cy = S / 2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    let col = null;
    if (d <= R) {
      col = '#fff4d2';
      const spots = [[-3, -2, 2.6], [3, 2, 2.2], [-1, 4, 1.6], [4, -4, 1.3]]; // 달 무늬
      for (const [sx, sy, sr] of spots) if (Math.hypot(x + 0.5 - cx - sx, y + 0.5 - cy - sy) < sr) col = '#eee0b4';
      if (d > R - 1) col = '#f3e6bd';
    } else if (d <= R + 2.5 && (x + y) % 2 === 0) col = '#5a6288';   // 달무리: 도트 바둑판 무늬 두 겹
    else if (d <= R + 5.5 && (x % 2 === 0 && y % 2 === 0)) col = '#353e6a';
    if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createNightSky(scene) {
  const moon = new THREE.Mesh(
    new THREE.PlaneGeometry(MOON_SIZE * 32 / 19, MOON_SIZE * 32 / 19),
    new THREE.MeshBasicMaterial({ map: moonTexture(), alphaTest: 0.5, fog: false, depthTest: false, depthWrite: false, toneMapped: false }),
  );
  moon.renderOrder = -10; // 바닥(-20) 다음, 나무·캐릭터보다 먼저 → 먼 눈밭(안개) 위, 나무 뒤에 보임
  moon.frustumCulled = false;
  scene.add(moon);

  // 별: 하늘 띠에 흩뿌림 (방위·높이는 고정 무작위). 크기는 화면 픽셀 1~2칸
  const N = 70;
  const az = new Float32Array(N), el = new Float32Array(N);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { az[i] = rnd() * Math.PI * 2; el[i] = THREE.MathUtils.degToRad(-3 + rnd() * 26); }
  const pos = new Float32Array(N * 3);
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1, sizeAttenuation: false, fog: false, depthTest: false, depthWrite: false, toneMapped: false }));
  stars.renderOrder = -11;
  stars.frustumCulled = false;
  scene.add(stars);

  const dir = new THREE.Vector3();
  return {
    update(camera, pixelSize = 1) {
      // 화면 위쪽 띠의 높이(카메라 기준 올려본 각)
      camera.getWorldDirection(dir);
      const pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
      const topEdge = pitch + THREE.MathUtils.degToRad(camera.fov / 2);
      const base = topEdge - BAND_FROM_TOP;
      const p = camera.position;
      if (NIGHT.moonAzimuth === null) { // 처음 보는 방향에서 화면 폭의 1/3쯤 오른쪽 (세로 폰 화면에서도 보이게)
        const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
        NIGHT.moonAzimuth = Math.atan2(dir.x, dir.z) - hfov * 0.3;
      }
      const set = (v, a, e) => v.set(p.x + Math.cos(e) * Math.sin(a) * DIST, p.y + Math.sin(e) * DIST, p.z + Math.cos(e) * Math.cos(a) * DIST);
      set(moon.position, NIGHT.moonAzimuth, base);
      moon.quaternion.copy(camera.quaternion);
      for (let i = 0; i < N; i++) {
        const e = base + el[i];
        pos[i * 3] = p.x + Math.cos(e) * Math.sin(az[i]) * DIST;
        pos[i * 3 + 1] = p.y + Math.sin(e) * DIST;
        pos[i * 3 + 2] = p.z + Math.cos(e) * Math.cos(az[i]) * DIST;
      }
      starGeo.attributes.position.needsUpdate = true;
      stars.material.size = pixelSize;
    },
  };
}
