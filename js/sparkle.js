import * as THREE from 'three';

// ─────────────────────────────────────────────
// 눈밭 표면: 한 톤 밝게 + 바람이 만든 완만한 눈결 음영 + 보는 각도 따라 반짝이는 얼음 알갱이
//  1) 밝기: 바닥 눈을 눈사람처럼 한 톤 밝게
//  2) 음영: 바람 방향으로 길게 늘어진 완만한 굴곡 → 오목한 곳만 살짝 푸르게 어둡게 (4×4 도트로 단계 섞음)
//     + 아주 옅은 가루 알갱이 점 (가까이서만)
//  3) 반짝임: 실제 눈처럼 '보는 자리가 바뀔 때' 빤짝 → 카메라·눈새가 움직일 때만 여기저기 반짝이고,
//     가만히 있을 땐 아주 드물게 한두 알만 반짝임
//     알갱이는 가루라서 딱 화면 픽셀 1칸만 반짝임. 눈 굴곡의 볼록(빛 받는) 쪽에 몰려 있고 오목한 그늘엔 거의 없음
// 바닥 셰이더에 몇 줄 더하는 것뿐이라 추가 텍스처·물체 없음
// ─────────────────────────────────────────────
export const snowSurface = {
  uSparkleTime: { value: 0 },
  uSparkleMove: { value: 0 }, // 0 가만히 ~ 1 움직이는 중 (카메라 이동량으로 매 프레임 갱신)
};
export const SNOW_BRIGHT = 1.16; // 바닥 눈 밝기 배율 (눈사람처럼 한 톤 밝게)

const GLSL = /* glsl */`
  uniform float uSparkleTime, uSparkleMove;
  varying vec3 vSnowWorld;
  float spHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float spNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(spHash(i), spHash(i + vec2(1, 0)), f.x), mix(spHash(i + vec2(0, 1)), spHash(i + vec2(1, 1)), f.x), f.y);
  }
  float spBayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
  float spBayer(vec2 a) { return spBayer2(0.5 * a) * 0.25 + spBayer2(a) + 0.5 / 16.0; }
  // 눈결 음영: 1 = 그대로, 작을수록 푸르게 어두움
  // 눈 굴곡 높이 (0 볼록·밝음 ~ 1 오목·그늘)
  float snowHeight(vec3 w) {
    // 규칙적으로 보이지 않게: 겹마다 방향·크기를 다르게 돌리고, 좌표 자체를 노이즈로 한 번 비틀어 씀
    vec2 p = mat2(0.88, -0.47, 0.47, 0.88) * w.xz * vec2(0.33, 0.55); // 바람 방향으로 조금 늘어진 굴곡
    p += 1.6 * vec2(spNoise(p * 0.37 + 11.3), spNoise(p * 0.41 + 27.9)) - 0.8; // 비틀기
    float n = 0.55 * spNoise(p)
            + 0.3 * spNoise(mat2(0.6, -0.8, 0.8, 0.6) * p * 2.17 + 5.1)
            + 0.15 * spNoise(mat2(-0.28, 0.96, -0.96, -0.28) * p * 4.63 + 9.2);
    return n;
  }
  vec3 snowRelief(vec3 w, float n) {
    float s = smoothstep(0.5, 0.78, n);                       // 오목한 곳만
    float x = s * 2.0;
    float L = floor(x) + step(spBayer(gl_FragCoord.xy), fract(x)); // 0·1·2 단계, 사이는 도트로
    vec3 shade = mix(vec3(1.0), vec3(0.86, 0.9, 1.0), L * 0.5);
    // 가루 알갱이: 아주 옅은 어두운 점 (가까이서만)
    vec2 g = w.xz * 6.0; vec2 gc = floor(g);
    float gh = spHash(gc + 91.7);
    vec2 gq = (fract(g) - vec2(spHash(gc + 2.3), spHash(gc + 6.1)) * 0.7 - 0.15) / max(vec2(0.08), fwidth(g) * 0.55);
    float near = 1.0 - smoothstep(8.0, 20.0, distance(cameraPosition, w));
    if (gh < 0.22 && dot(gq, gq) < 1.0) shade *= mix(1.0, 0.93, near);
    return shade;
  }
  // 반짝임: 0 ~ 1
  float snowSparkle(vec3 w, float n) {
    float t = uSparkleTime;
    vec2 p = w.xz * 3.2 + vec2(0.55, 0.2) * t * 0.12;         // 바람에 아주 천천히 흘러감
    vec2 cell = floor(p), f = fract(p);
    float h = spHash(cell);
    // 눈 굴곡을 따라: 볼록하게 빛 받는 곳엔 알갱이가 많고, 오목한 그늘엔 거의 없음
    float lit = 1.0 - smoothstep(0.38, 0.66, n);
    if (h > 0.42 * lit) return 0.0;                           // 알갱이 없는 칸
    float h2 = spHash(cell + 17.3), h3 = spHash(cell + 41.7);
    vec2 c = vec2(spHash(cell + 3.1), spHash(cell + 7.7)) * 0.7 + 0.15;
    // 알갱이 중심이 정확히 이 화면 픽셀 안에 있을 때만 → 어느 각도에서도 딱 1픽셀
    // (바닥 좌표 차이를 화면 픽셀 단위로 바꿔서 비교. 비스듬히 보면 가로로 늘어나던 문제 해결)
    mat2 J = mat2(dFdx(p), dFdy(p));
    if (abs(determinant(J)) < 1e-8) return 0.0;
    vec2 sp = inverse(J) * (c - f);
    if (abs(sp.x) > 0.5 || abs(sp.y) > 0.5) return 0.0;
    // 보는 자리에 따라: 카메라가 1칸쯤 움직이면 다른 알갱이가 반짝 (움직일 때만 보임)
    float vp = dot(cameraPosition.xz, vec2(1.7, 2.3)) + cameraPosition.y * 1.3;
    float byView = pow(max(sin(vp + h3 * 6.2832 + h2 * 3.0), 0.0), 40.0) * uSparkleMove;
    // 가만히 있어도 아주 드물게: 일부 알갱이만 제 박자로 아주 짧게
    float byTime = h < 0.04 ? pow(max(sin(t * (0.6 + h2 * 1.2) + h3 * 6.2832), 0.0), 80.0) : 0.0;
    float far = 1.0 - smoothstep(14.0, 40.0, distance(cameraPosition, w));
    return max(byView, byTime) * far;
  }
`;

// 바닥 재질에 적용. 이미 onBeforeCompile 이 있으면(바깥 눈밭 페이드) 그다음에 이어서
export function addSnowSurface(material, sparkle = 1.5) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(material, sh, r);
    Object.assign(sh.uniforms, snowSurface);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSnowWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL)
      // 조명 계산 뒤·안개 앞 → 멀리 있는 음영·반짝임은 안개에 자연스럽게 묻힘
      .replace('#include <opaque_fragment>', `float snowN = snowHeight(vSnowWorld);
outgoingLight *= ${SNOW_BRIGHT.toFixed(3)} * snowRelief(vSnowWorld, snowN);
outgoingLight += vec3(0.85, 0.92, 1.0) * ${sparkle.toFixed(2)} * snowSparkle(vSnowWorld, snowN);
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'snowSurface' + (prev ? '+fade' : '');
  material.needsUpdate = true;
}

// 카메라 이동량 → 반짝임 세기 (매 프레임 호출)
const lastCam = new THREE.Vector3(); let hasLast = false;
export function updateSnowSurface(camera, time, dt) {
  snowSurface.uSparkleTime.value = time;
  const speed = hasLast && dt > 0 ? lastCam.distanceTo(camera.position) / dt : 0;
  lastCam.copy(camera.position); hasLast = true;
  const target = Math.min(1, speed / 3);
  const m = snowSurface.uSparkleMove;
  m.value += (target - m.value) * Math.min(1, dt * (target > m.value ? 8 : 2.5)); // 움직이면 바로, 멈추면 천천히 잦아듦
}
