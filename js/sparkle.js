import * as THREE from 'three';

// ─────────────────────────────────────────────
// 눈밭 반짝임: 고정된 얼룩 무늬가 아니라, 얼음 알갱이가 바람에 굴러가며
// 여기저기서 짧게 '반짝'하고 사라지는 가루 같은 빛.
//  - 바닥을 작은 칸으로 나눠 일부 칸에만 알갱이를 둠 (칸마다 위치·박자 무작위)
//  - 알갱이 칸 전체가 바람 방향으로 천천히 흘러감 → 반짝이는 자리가 계속 바뀜
//  - 칸마다 자기 박자로 아주 잠깐만 밝아짐 (사인파를 크게 거듭제곱 → 대부분 꺼져 있다가 '빤짝')
//  - 내가 움직이거나 카메라가 돌면 박자가 어긋나서 또 다른 알갱이가 반짝 (실제 눈처럼 보는 각도 따라)
//  - 크기는 화면 픽셀 1칸 이상으로 맞춤 → 멀리서도 점이 사라지거나 깜빡이며 끊기지 않음
// 바닥 셰이더에 몇 줄 더하는 것뿐이라 추가로 그리는 물체·텍스처는 없음
// ─────────────────────────────────────────────
export const sparkleTime = { value: 0 };

const GLSL = /* glsl */`
  uniform float uSparkleTime;
  varying vec3 vSparkleWorld;
  float spHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float snowSparkle() {
    float t = uSparkleTime;
    vec2 p = vSparkleWorld.xz * 3.2 + vec2(0.55, 0.2) * t * 0.9; // 칸 크기 ≈ 0.3, 바람 따라 천천히 흘러감
    vec2 cell = floor(p), f = fract(p);
    float h = spHash(cell);
    if (h > 0.42) return 0.0;                                     // 알갱이 없는 칸
    float h2 = spHash(cell + 17.3), h3 = spHash(cell + 41.7);
    vec2 c = vec2(spHash(cell + 3.1), spHash(cell + 7.7)) * 0.7 + 0.15
           + 0.08 * vec2(sin(t * (0.7 + h2) + h * 20.0), cos(t * (0.9 + h3) + h2 * 20.0)); // 제자리에서 살짝 구름
    vec2 q = (f - c) / max(vec2(0.07), fwidth(p) * 0.55);        // 가로·세로 각각 화면 픽셀 1칸 크기 (멀리서도 가로로 늘어나지 않게)
    if (dot(q, q) > 1.0) return 0.0;
    float view = dot(cameraPosition.xz, vec2(0.37, 0.53));         // 보는 자리에 따라 박자가 바뀜
    float tw = sin(t * (1.3 + h2 * 2.6) + h3 * 6.2832 + view);
    float far = 1.0 - smoothstep(14.0, 40.0, distance(cameraPosition, vSparkleWorld)); // 멀리는 촘촘해 보이니 줄임
    return pow(max(tw, 0.0), 30.0) * far;                         // 대부분 꺼져 있다가 아주 잠깐 빤짝
  }
`;

// 바닥 재질에 반짝임을 더함. 이미 onBeforeCompile 이 있으면(바깥 눈밭 페이드) 그다음에 이어서 적용
export function addSnowSparkle(material, strength = 1.6) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(material, sh, r);
    sh.uniforms.uSparkleTime = sparkleTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSparkleWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSparkleWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL)
      // 조명 계산 뒤·안개 앞에 더함 → 멀리 있는 반짝임은 안개에 자연스럽게 묻힘
      .replace('#include <opaque_fragment>', `outgoingLight += vec3(0.85, 0.92, 1.0) * ${strength.toFixed(2)} * snowSparkle();\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'snowSparkle' + (prev ? '+fade' : '');
  material.needsUpdate = true;
}
