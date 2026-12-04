import * as THREE from 'three';

// ─────────────────────────────────────────────
// 밤하늘: 남색 하늘 + 지평선 빛 + 보름달 + 별 + 먼 산맥(록키산맥 느낌)
//  - 하늘 전체는 '아주 먼 배경'이라 카메라 위치를 따라다님 → 걸어가도 달·산이 멀리 그대로
//  - 방향(방위·높이)은 세상에 고정 → 카메라를 돌리거나 기울이면 실제 하늘처럼 달이 화면에서 움직임
//  - 그라데이션은 전부 '부드럽게 계산 → 화면 픽셀마다 4×4 바이어(Bayer) 무늬로 점 찍기'
//    (점 몇 개 → 엇갈린 점 → 체크무늬 → 거의 꽉 참 순서로 짙어지는 도트 질감)
//  - 맵 바깥 눈밭은 같은 도트 무늬로 구멍이 뚫리며 사라짐 → 뒤의 산맥·하늘이 드러남 (fadeOuter)
// ─────────────────────────────────────────────
const D = THREE.MathUtils.degToRad;
export const NIGHT = {
  sky: 0x161d3d,          // 하늘 위쪽 = 안개 색
  moonLight: 0xfff0c8,    // 달빛: 은은한 노란기 도는 흰색
  moonLightCast: 0xdde6ff, // 바닥·나무·눈새에 비치는 달빛: 푸른 흰색 (화이트밸런스를 푸르게, 2026-12-04)
  moonAz: Math.PI,        // 달 방위 (세상 기준, atan2(x, z)). π = -z 쪽. 입장하면 이쪽을 보며 시작 (main.js pickSpawn)
  moonEl: D(4.0),         // 달 높이 (수평선 위 각도)
  // 조명을 안 받는 색(발자국·선)은 밤 바닥 밝기에 맞춰 직접 어둡게.
  // 낮에 흰 바닥(≈#eef3fa) 대비 쓰던 비율을 밤 바닥(≈#7389af, 푸른 화이트밸런스, 스크린샷에서 측정)에 그대로 곱함
  footprint: 0x45639b,    // 발자국·넘어진 자국 (낮 #8fb0de)
  pileLine: 0x4e5f8a,     // 눈무더기 외곽선: 화면에 보이는 색 그대로 (외곽선 패스는 색 변환 없이 바로 그림, outline.js)
  edgeLine: 0x61799f,     // 맵 경계선 (낮 #c9d6e3)
};

const R = 160;              // 하늘 구 반지름 (카메라 far 200 안)
const MOON_R = D(1.7);      // 달 반지름 (각도)
const HALO = 2.3;           // 달무리 끝 = 달 반지름의 배수

// 4×4 바이어 무늬: 화면 픽셀마다 0~15/16 문턱값. 밝기가 문턱보다 크면 점을 찍음
const BAYER = /* glsl */`
  float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
  float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
  float dither() { return bayer4(gl_FragCoord.xy) + 0.5 / 16.0; }
  // 0~1 값을 (단계 수 n) 칸으로 나누고 칸 사이는 무늬로 섞음 → 0..n 정수
  float ditherLevel(float v, float n) { float x = clamp(v, 0.0, 1.0) * n; return floor(x) + step(dither(), fract(x)); }
`;
const skyMat = (vs, fs, uniforms = {}) => new THREE.ShaderMaterial({
  uniforms, vertexShader: vs, fragmentShader: fs,
  depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide,
});
const COLOR_OUT = '#include <colorspace_fragment>';

// ── 지평선 빛: 위쪽 하늘색 → 지평선 쪽 밝은 남색 (3단계 도트)
function makeGlow() {
  const rows = [-30, -4, 0, 4, 9, 15, 22, 32].map(D), seg = 64;
  const pos = [], el = [], idx = [];
  rows.forEach((e) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pos.push(Math.cos(e) * Math.sin(a) * R, Math.sin(e) * R, Math.cos(e) * Math.cos(a) * R); el.push(e); } });
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < seg; i++) {
    const a = r * (seg + 1) + i, b = a + seg + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('el', new THREE.Float32BufferAttribute(el, 1));
  g.setIndex(idx);
  const m = skyMat(/* glsl */`
    attribute float el; varying float vEl;
    void main() { vEl = el; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */`
    uniform vec3 c0, c1, c2, c3; varying float vEl;
    ${BAYER}
    void main() {
      float g = 1.0 - smoothstep(${D(-1).toFixed(4)}, ${D(26).toFixed(4)}, vEl); // 0 위 ~ 1 지평선
      float L = ditherLevel(pow(g, 1.3), 3.0);
      vec3 col = L < 0.5 ? c0 : L < 1.5 ? c1 : L < 2.5 ? c2 : c3;
      gl_FragColor = vec4(col, 1.0);
      ${COLOR_OUT}
    }`, {
    c0: { value: new THREE.Color(NIGHT.sky) }, c1: { value: new THREE.Color(0x1b2349) },
    c2: { value: new THREE.Color(0x212b56) }, c3: { value: new THREE.Color(0x283464) },
  });
  return new THREE.Mesh(g, m);
}

// ── 달: 화면 픽셀마다 계산 (원판·무늬는 또렷하게, 달무리는 3단계 도트)
function makeMoon() {
  const m = skyMat(/* glsl */`void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */`
    uniform vec2 uCenter; uniform float uR;
    uniform vec3 uMoon, uRim, uSpot, uH1, uH2, uH3;
    ${BAYER}
    float spot(vec2 p, vec2 c, float r) { return step(length(p - c), r); }
    void main() {
      vec2 q = floor(gl_FragCoord.xy - uCenter);
      vec2 p = (q + 0.5) / uR;                 // 달 반지름 = 1
      float d = length(p);
      vec3 col;
      if (d <= 1.0) {
        col = uMoon;
        float s = spot(p, vec2(-0.32, 0.22), 0.27) + spot(p, vec2(0.30, -0.20), 0.22)
                + spot(p, vec2(-0.08, -0.45), 0.16) + spot(p, vec2(0.45, 0.40), 0.13);
        if (s > 0.0) col = uSpot;
        if (d > 1.0 - 1.2 / uR) col = uRim;
      } else {
        float I = pow(clamp(1.0 - (d - 1.0) / ${(HALO - 1).toFixed(2)}, 0.0, 1.0), 1.5); // 부드러운 달무리 밝기
        float L = ditherLevel(I, 3.0);
        if (L < 0.5) discard;                  // 하늘이 비침
        col = L < 1.5 ? uH1 : L < 2.5 ? uH2 : uH3;
      }
      gl_FragColor = vec4(col, 1.0);
      ${COLOR_OUT}
    }`, {
    uCenter: { value: new THREE.Vector2() }, uR: { value: 10 },
    uMoon: { value: new THREE.Color(0xfff4d2) }, uRim: { value: new THREE.Color(0xf1e3b6) }, uSpot: { value: new THREE.Color(0xe9dbab) },
    uH1: { value: new THREE.Color(0x2e3866) }, uH2: { value: new THREE.Color(0x4f5679) }, uH3: { value: new THREE.Color(0x9c9886) },
  });
  const s = Math.tan(MOON_R * HALO) * R * 2.2;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s, s), m);
  const e = NIGHT.moonEl, a = NIGHT.moonAz;
  mesh.position.set(Math.cos(e) * Math.sin(a) * R, Math.sin(e) * R, Math.cos(e) * Math.cos(a) * R);
  return mesh;
}

// ── 산 아래 받침: 앞 산맥 밑동(-5.5°)부터 바로 아래(-89°)까지, 산맥 맨 아래 색 한 가지
function makeSkirt() {
  const rows = [-89, -60, -30, -12, -5.5].map(D), seg = 48, pos = [], idx = [];
  rows.forEach((e) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pos.push(Math.cos(e) * Math.sin(a) * R, Math.sin(e) * R, Math.cos(e) * Math.cos(a) * R); } });
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < seg; i++) {
    const a = r * (seg + 1) + i, b = a + seg + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return new THREE.Mesh(g, skyMat(/* glsl */`void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    /* glsl */`uniform vec3 uCol; void main() { gl_FragColor = vec4(uCol, 1.0); ${COLOR_OUT} }`,
    { uCol: { value: new THREE.Color(NIGHT.sky) } }));
}

// ── 별: 방위·높이 고정 무작위, 화면 픽셀 1칸
function makeStars(rnd) {
  const N = 160, pos = [];
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2, e = Math.asin(Math.sin(D(1)) + rnd() * (Math.sin(D(55)) - Math.sin(D(1))));
    pos.push(Math.cos(e) * Math.sin(a) * R, Math.sin(e) * R, Math.cos(e) * Math.cos(a) * R);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1, sizeAttenuation: false, fog: false, depthTest: false, depthWrite: false, toneMapped: false }));
}

// ── 산맥: 진짜 입체 산(높이 지도)을 멀리 둘러 세우고 면마다 빛을 받게 함
//    (레퍼런스처럼 큰 면 단위로 밝은 면/그늘 면이 나뉘고, 능선이 비스듬히 흘러내림)
//    - 높이: 끝이 뾰족한 '능선 노이즈'를 겹쳐 봉우리·능선을 만듦
//    - 색: 면의 기울기로 밝기 3단계(바이어 도트로 섞음), 높고 완만한 곳은 눈, 가파른 곳은 바위
//    - 멀수록 어둡고 대비가 적게: 색은 전부 밤 안개 쪽으로 눌러 둠
function hash3(i, j, k) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, period, seed) { // x 방향은 한 바퀴(period 칸)마다 이어짐
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (i) => ((i % period) + period) % period;
  const a = hash3(w(xi), yi, seed), b = hash3(w(xi + 1), yi, seed);
  const c = hash3(w(xi), yi + 1, seed), d = hash3(w(xi + 1), yi + 1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}
function ridged(u, v, cells, seed) { // 0~1, 날카로운 능선
  let sum = 0, amp = 1, norm = 0, prev = 1;
  for (let o = 0; o < 5; o++) {
    const f = 1 << o;
    const n = 1 - Math.abs(vnoise(u * cells * f, v * cells * f * 0.5, cells * f, seed + o) * 2 - 1);
    const r = n * n * (0.4 + 0.6 * prev); // 높은 곳에서만 잔 능선이 살아남음
    sum += r * amp; norm += amp; prev = r; amp *= 0.5;
  }
  return sum / norm;
}
function makeRange(o) {
  const NU = o.cols, NV = o.rows;
  const pos = [];
  const H = (iu, iv) => {
    const u = iu / NU, v = iv / NV;
    const az = u * Math.PI * 2;
    const r = ridged(u, v * o.depthCells, o.cells, o.seed);
    let f = Math.pow(Math.max(0, r - o.lo) / (o.hi - o.lo), o.sharp);
    f = f / (0.6 + 0.4 * f); // 꼭대기를 평평하게 자르지 않고 부드럽게 눌러서 뾰족함 유지
    f *= Math.pow(Math.sin(Math.PI * Math.min(1, v * 1.15)), 0.6); // 앞·뒤 가장자리는 낮게
    const da = Math.abs(Math.atan2(Math.sin(az - NIGHT.moonAz), Math.cos(az - NIGHT.moonAz)));
    f *= 1 - o.moonDip * Math.exp(-(da / D(8)) * (da / D(8))); // 달 바로 아래는 낮게
    return o.base + (o.top - o.base) * f;
  };
  const grid = [];
  for (let iv = 0; iv <= NV; iv++) {
    const d = o.near + (o.far - o.near) * iv / NV;
    for (let iu = 0; iu <= NU; iu++) {
      const az = iu / NU * Math.PI * 2;
      grid.push([Math.sin(az) * d, H(iu % NU, iv), Math.cos(az) * d]);
    }
  }
  const at = (iu, iv) => grid[iv * (NU + 1) + iu];
  for (let iv = 0; iv < NV; iv++) for (let iu = 0; iu < NU; iu++) {
    const a = at(iu, iv), b = at(iu + 1, iv), c = at(iu, iv + 1), e = at(iu + 1, iv + 1);
    pos.push(...a, ...c, ...b, ...b, ...c, ...e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals(); // 꼭짓점을 안 나눠 써서 면마다 평평한 빛
  const m = skyMat(/* glsl */`
    varying vec3 vN; varying vec3 vP;
    void main() { vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */`
    uniform vec3 uRock0, uRock1, uRock2, uSnow0, uSnow1, uSnow2, uHaze, uLight;
    uniform vec4 uP;   // x: 눈 시작 높이, y: 눈 경계 폭, z: 안개 시작(지평선 위 각), w: 안개 다 덮임(지평선 위 각)
    uniform vec3 uCam; uniform float uR1;  // 카메라 위치, 바닥이 다 사라지는 반지름
    varying vec3 vN; varying vec3 vP;
    ${BAYER}
    void main() {
      vec3 n = normalize(vN);
      if (n.y < 0.0) n = -n;
      float lit = clamp(dot(n, uLight) * 0.5 + 0.5, 0.0, 1.0);          // 0 그늘 ~ 1 밝은 면
      // 밝기 3단계: 면 하나는 거의 한 색으로, 단계 경계 근처의 면만 도트로 섞음 (레퍼런스처럼 면이 또렷하게)
      float x = clamp((lit - 0.2) / 0.7, 0.0, 0.999) * 3.0;
      float L = min(2.0, floor(x) + step(dither(), smoothstep(0.3, 0.7, fract(x))));
      // 눈: 높을수록, 완만할수록 (가파른 바위벽엔 눈이 안 붙음). 경계는 도트
      float snowV = (vP.y - uP.x) / uP.y + (n.y - 0.62) * 3.0;
      bool snow = step(dither(), clamp((snowV - 0.5) * 2.5 + 0.5, 0.0, 1.0)) > 0.5; // 경계만 살짝 도트
      vec3 col = snow ? (L < 0.5 ? uSnow0 : L < 1.5 ? uSnow1 : uSnow2)
                      : (L < 0.5 ? uRock0 : L < 1.5 ? uRock1 : uRock2);
      float el = atan(vP.y, length(vP.xz));
      // 이 방향에서 바닥이 산맥 밑동 색이 되어 사라지는 곳(지평선)의 각도 → 거기서 안개가 다 덮이게
      vec2 dir = normalize(vP.xz), p = uCam.xz;
      float b = dot(p, dir), c = dot(p, p) - uR1 * uR1;
      float hz = -atan(uCam.y, -b + sqrt(max(0.0, b * b - c)));
      float h = 1.0 - smoothstep(hz + uP.w, hz + uP.z, el);
      if (step(dither(), h) > 0.5) col = uHaze; // 아래쪽은 안개 속으로 (바닥과 같은 색에서 끝남)
      gl_FragColor = vec4(col, 1.0);
      ${COLOR_OUT}
    }`, {
    uRock0: { value: new THREE.Color(o.rock[0]) }, uRock1: { value: new THREE.Color(o.rock[1]) }, uRock2: { value: new THREE.Color(o.rock[2]) },
    uSnow0: { value: new THREE.Color(o.snow[0]) }, uSnow1: { value: new THREE.Color(o.snow[1]) }, uSnow2: { value: new THREE.Color(o.snow[2]) },
    uHaze: { value: new THREE.Color(o.haze) },
    uLight: { value: new THREE.Vector3(-0.9, 0.42, 0.12).normalize() }, // 왼쪽 위에서 비스듬히 오는 달빛 → 능선 왼쪽 면 밝고 오른쪽 면 그늘
    uP: { value: new THREE.Vector4(o.snowY, o.snowW, o.hazeFrom, o.hazeTo) },
    uCam: { value: new THREE.Vector3() }, uR1: { value: 70 },
  });
  m.depthTest = true; m.depthWrite = true; // 산끼리는 앞뒤를 가려야 함 (맵 안 물체보다 훨씬 멀어서 안 겹침)
  m.side = THREE.FrontSide;
  return new THREE.Mesh(g, m);
}

export function createNightSky(scene) {
  let seed = 20261204;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const group = new THREE.Group();
  const glow = makeGlow(), stars = makeStars(rnd), moon = makeMoon();
  // 뒤 산맥: 크고 높음, 가장 멀어서 하늘색에 가장 가까움
  const back = makeRange({
    seed: 11, cols: 220, rows: 16, near: 160, far: 190, base: -14, top: 13, cells: 14, depthCells: 1.4, lo: 0.12, hi: 0.72, sharp: 1.3, moonDip: 0.5,
    rock: [0x1c234b, 0x212953, 0x262f5b], snow: [0x2c3665, 0x36416f, 0x434e7e], haze: NIGHT.sky,
    snowY: -1, snowW: 6, hazeFrom: D(4.5), hazeTo: D(1.2),
  });
  // 앞 산맥: 낮고 조금 더 진함
  const front = makeRange({
    seed: 37, cols: 260, rows: 14, near: 128, far: 156, base: -14, top: 5, cells: 22, depthCells: 1.2, lo: 0.12, hi: 0.75, sharp: 1.3, moonDip: 0.35,
    rock: [0x161d40, 0x1a2147, 0x1f274f], snow: [0x262f5a, 0x2d3764, 0x353f6d], haze: NIGHT.sky,
    snowY: -6, snowW: 5, hazeFrom: D(2.8), hazeTo: D(0.3),
  });
  // 산 아래 받침: 수평선 아래 전부를 산맥 맨 아래 색으로 채움 → 원판 같은 바깥 눈밭 아래로 구멍이 안 보임
  const skirt = makeSkirt();
  // 그리는 순서: 하늘빛 → 별 → 달 → 산 아래 받침 → 뒤 산 → 앞 산 → (바깥 눈밭 -20) → 맵 안 (0)
  [glow, stars, moon, skirt, back, front].forEach((o, i) => { o.renderOrder = -30 + i; o.frustumCulled = false; group.add(o); });
  scene.add(group);

  const v = new THREE.Vector3(), buf = new THREE.Vector2();
  return {
    // skyR: 이 반지름(세상 중심 기준)에서 바깥 눈밭이 산맥 밑동 색이 되어 사라짐
    update(camera, renderer, skyR) {
      group.position.copy(camera.position); // 아주 먼 배경: 카메라를 따라다님 (방향만 의미 있음)
      for (const r of [back, front]) { r.material.uniforms.uCam.value.copy(camera.position); r.material.uniforms.uR1.value = skyR; }
      group.updateMatrixWorld(true);
      moon.quaternion.copy(camera.quaternion);
      moon.updateMatrixWorld(true);
      renderer.getDrawingBufferSize(buf);
      moon.getWorldPosition(v).project(camera);
      moon.visible = v.z < 1;
      moon.material.uniforms.uCenter.value.set(Math.floor((v.x * 0.5 + 0.5) * buf.x), Math.floor((v.y * 0.5 + 0.5) * buf.y));
      const ph = camera.view && camera.view.enabled ? camera.view.fullHeight / camera.view.height : 1;
      moon.material.uniforms.uR.value = Math.max(4, Math.round(Math.tan(MOON_R) / Math.tan(D(camera.fov / 2)) * (buf.y / 2) / ph));
      stars.material.size = 1 / renderer.getPixelRatio();
    },
  };
}

// 맵 바깥 눈밭: 세상 중심에서 r0 부터 r1 까지 바이어 도트로 점점 '산맥 맨 아래 색(= 밤 안개 색)'으로 바뀜
//  → 멀어지는 바닥이 산맥 밑동의 가장 어두운 색과 같은 색이 되어 이음매 없이 이어짐. r1 너머는 지움(뒤의 산맥이 보임)
export function fadeOuter(material, r0, r1) {
  const fadeR = { value: new THREE.Vector2(r0, r1) };
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uFadeR = fadeR;
    // 이 셰이더는 화면 색(sRGB)으로 바뀐 뒤에 덮어쓰므로 색도 화면 색으로 넘김 (그냥 넘기면 거의 검정이 됨)
    const far = new THREE.Color(NIGHT.sky).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    sh.uniforms.uFarCol = { value: new THREE.Vector3(far.r, far.g, far.b) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWorldXZ;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWorldXZ;\nuniform vec2 uFadeR;\nuniform vec3 uFarCol;\n' + BAYER)
      .replace('void main() {', 'void main() {\n  if (length(vWorldXZ) > uFadeR.y + 1.0) discard;')
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n  if (step(dither(), smoothstep(uFadeR.x, uFadeR.y, length(vWorldXZ))) > 0.5) gl_FragColor.rgb = uFarCol;');
  };
  return (a, b) => fadeR.value.set(a, b); // 맵 크기가 바뀌면 다시 맞춤
}
