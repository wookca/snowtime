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
  moonAz: Math.PI,        // 달 방위 (세상 기준, atan2(x, z)). π = -z 쪽. 입장하면 이쪽을 보며 시작 (main.js pickSpawn)
  moonEl: D(4.0),         // 달 높이 (수평선 위 각도)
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

// ── 산맥 한 줄: 뾰족한 봉우리를 이어 붙인 능선 → 아래로 내린 띠
//    봉우리마다 왼쪽 면은 달빛 받는 밝은 면, 오른쪽 면은 그늘. 높은 봉우리 꼭대기엔 눈(도트 경계)
function makeRange(rnd, o) {
  // 1) 큰 봉우리·골짜기 번갈아
  const coarse = [];
  const n = o.peaks;
  for (let i = 0; i < n * 2; i++) {
    const a = (i + (rnd() - 0.5) * 0.5) / (n * 2) * Math.PI * 2;
    const peak = i % 2 === 0;
    let e = peak ? o.peakLo + rnd() * (o.peakHi - o.peakLo) : o.valLo + rnd() * (o.valHi - o.valLo);
    if (peak && o.lowAround !== undefined) { // 달 근처는 봉우리를 낮춰 달이 가려지지 않게
      const da = Math.abs(Math.atan2(Math.sin(a - o.lowAround), Math.cos(a - o.lowAround)));
      if (da < D(9)) e = Math.min(e, o.peakLo + (o.peakHi - o.peakLo) * 0.35 * (da / D(9)) + D(0.3));
    }
    coarse.push({ a, e, peak });
  }
  // 2) 사이를 잘게 나눠 들쭉날쭉하게 (중점 변위)
  const pts = []; // {a, e, pk: 이 구간이 속한 봉우리}
  for (let i = 0; i < coarse.length; i++) {
    const A = coarse[i], B = coarse[(i + 1) % coarse.length];
    const bA = B.a + (i + 1 === coarse.length ? Math.PI * 2 : 0);
    const pk = A.peak ? { a: A.a, e: A.e } : { a: bA, e: B.e };
    let seg = [{ a: A.a, e: A.e }, { a: bA, e: B.e }];
    for (let lv = 0; lv < 4; lv++) {
      const nx = [seg[0]];
      for (let k = 0; k < seg.length - 1; k++) {
        const p0 = seg[k], p1 = seg[k + 1], w = p1.a - p0.a;
        nx.push({ a: (p0.a + p1.a) / 2 + (rnd() - 0.5) * w * 0.25, e: (p0.e + p1.e) / 2 + (rnd() - 0.5) * w * o.rough }, p1);
      }
      seg = nx;
    }
    for (let k = 0; k < seg.length - 1; k++) pts.push({ a0: seg[k].a, e0: seg[k].e, a1: seg[k + 1].a, e1: seg[k + 1].e, pk });
  }
  // 3) 구간마다 능선 두 점 + 바닥 두 점 → 삼각형 둘
  const pos = [], attr = []; // attr: el, top, dAz(봉우리 기준 방위), pkEl
  const P = (a, e) => [Math.cos(e) * Math.sin(a) * R, Math.sin(e) * R, Math.cos(e) * Math.cos(a) * R];
  const base = D(-30);
  for (const s of pts) {
    const v = [[s.a0, s.e0, s.e0], [s.a1, s.e1, s.e1], [s.a0, base, s.e0], [s.a1, base, s.e1]];
    for (const k of [0, 2, 1, 1, 2, 3]) {
      const [a, e, top] = v[k];
      pos.push(...P(a, e));
      attr.push(e, top, a - s.pk.a, s.pk.e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('info', new THREE.Float32BufferAttribute(attr, 4));
  const m = skyMat(/* glsl */`
    attribute vec4 info; varying vec4 vInfo;
    void main() { vInfo = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, /* glsl */`
    uniform vec3 uLit, uShade, uSnowLit, uSnowShade, uHaze;
    uniform vec4 uSnow;   // x: 눈 시작 높이, y: 눈 덮이는 깊이(최대), z: 아래 안개 시작, w: 안개 끝
    varying vec4 vInfo;
    ${BAYER}
    void main() {
      float el = vInfo.x, top = vInfo.y, dAz = vInfo.z, pkEl = vInfo.w;
      // 봉우리에서 오른쪽 아래로 비스듬히 내려가는 능선 기준 왼쪽 = 밝은 면
      bool lit = dAz < (pkEl - el) * 0.32;
      // 눈: 높은 곳일수록 깊게, 골짜기 줄무늬(sin)로 들쭉날쭉, 경계는 도트
      float depth = uSnow.y * clamp((top - uSnow.x) / uSnow.y, 0.0, 1.0) * (0.45 + 0.55 * sin(dAz * 300.0 + pkEl * 90.0));
      float snowV = depth > 0.0 ? (depth - (top - el)) / ${D(0.9).toFixed(4)} + 0.5 : 0.0;
      bool snow = step(dither(), clamp(snowV, 0.0, 1.0)) > 0.5;
      vec3 col = snow ? (lit ? uSnowLit : uSnowShade) : (lit ? uLit : uShade);
      // 아래쪽은 안개 속으로 (도트로 섞임)
      float h = smoothstep(uSnow.z, uSnow.w, el);
      if (step(dither(), h) > 0.5) col = uHaze;
      gl_FragColor = vec4(col, 1.0);
      ${COLOR_OUT}
    }`, {
    uLit: { value: new THREE.Color(o.lit) }, uShade: { value: new THREE.Color(o.shade) },
    uSnowLit: { value: new THREE.Color(o.snowLit) }, uSnowShade: { value: new THREE.Color(o.snowShade) },
    uHaze: { value: new THREE.Color(o.haze) },
    uSnow: { value: new THREE.Vector4(o.snowFrom, o.snowDepth, o.hazeFrom, o.hazeTo) },
  });
  return new THREE.Mesh(g, m);
}

export function createNightSky(scene) {
  let seed = 20261204;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const group = new THREE.Group();
  const glow = makeGlow(), stars = makeStars(rnd), moon = makeMoon();
  // 뒤 산맥: 높고 가장 멀어서 하늘색에 거의 녹음 (먼 나무가 안개로 어두워지는 것과 같은 방향)
  const back = makeRange(rnd, {
    peaks: 28, peakLo: D(0.6), peakHi: D(4.2), valLo: D(-1.6), valHi: D(0.4), rough: 0.8, lowAround: NIGHT.moonAz,
    lit: 0x202852, shade: 0x1c234b, snowLit: 0x39446f, snowShade: 0x2c3664, haze: 0x1b2249,
    snowFrom: D(0.3), snowDepth: D(2.3), hazeFrom: D(-0.8), hazeTo: D(-3.4),
  });
  // 앞 산맥: 낮고 조금 더 진함. 눈도 안개 속이라 은은하게만
  const front = makeRange(rnd, {
    peaks: 34, peakLo: D(-1.6), peakHi: D(1.8), valLo: D(-4.2), valHi: D(-2.4), rough: 0.85, lowAround: NIGHT.moonAz,
    lit: 0x1b2248, shade: 0x171e41, snowLit: 0x323c68, snowShade: 0x272f5a, haze: NIGHT.sky,
    snowFrom: D(-1.1), snowDepth: D(2.0), hazeFrom: D(-3.0), hazeTo: D(-6.0),
  });
  // 그리는 순서: 하늘빛 → 별 → 달 → 뒤 산 → 앞 산 → (바깥 눈밭 -20) → 맵 안 (0)
  [glow, stars, moon, back, front].forEach((o, i) => { o.renderOrder = -30 + i; o.frustumCulled = false; group.add(o); });
  scene.add(group);

  const v = new THREE.Vector3(), buf = new THREE.Vector2();
  return {
    update(camera, renderer) {
      group.position.copy(camera.position); // 아주 먼 배경: 카메라를 따라다님 (방향만 의미 있음)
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

// 맵 바깥 눈밭: 세상 중심에서 r0 부터 r1 까지 바이어 도트로 구멍이 뚫리며 사라짐 → 뒤의 산맥·하늘이 드러남
export function fadeOuter(material, r0, r1) {
  const fadeR = { value: new THREE.Vector2(r0, r1) };
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uFadeR = fadeR;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWorldXZ;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWorldXZ;\nuniform vec2 uFadeR;\n' + BAYER)
      .replace('void main() {', 'void main() {\n  if (step(dither(), smoothstep(uFadeR.x, uFadeR.y, length(vWorldXZ))) > 0.5) discard;');
  };
  return (a, b) => fadeR.value.set(a, b); // 맵 크기가 바뀌면 다시 맞춤
}
