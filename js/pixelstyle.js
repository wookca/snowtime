import * as THREE from 'three';

// ─────────────────────────────────────────────
// 픽셀 게임 느낌의 빛: 부드러운 그라데이션 대신 밝음/중간/그늘 3단계로 딱딱 끊어지는 툰 셰이딩
// (캐릭터·악세사리·눈사람에 씀. 바닥 눈은 하얀 평면이라 그대로)
// ─────────────────────────────────────────────
function makeSteps(values) {
  const data = new Uint8Array(values.length * 4);
  values.forEach((v, i) => { data.set([v, v, v, 255], i * 4); });
  const t = new THREE.DataTexture(data, values.length, 1, THREE.RGBAFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
export const TOON_STEPS = makeSteps([150, 205, 255]); // 그늘 · 중간 · 밝음

// 표준 재질 → 툰 재질 (색·텍스처·발광·양면 설정은 그대로)
export function toonMaterial(src, extra = {}) {
  return new THREE.MeshToonMaterial({
    name: src.name || '',
    color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
    map: src.map || null,
    emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0x000000),
    emissiveIntensity: src.emissiveIntensity ?? 1,
    side: src.side ?? THREE.FrontSide,
    gradientMap: TOON_STEPS,
    ...extra,
  });
}

// ─────────────────────────────────────────────
// 캐릭터 색 보정: 밤 조명이 푸른색이라 눈새·악세사리 색까지 파랗게 물듦 → 캐릭터만 푸른 기운을 절반쯤 덜어냄
// (빛 계산이 끝난 색에 빨강↑·파랑↓를 살짝 곱함. 밝기는 거의 그대로. 눈밭·나무·눈사람은 그대로 푸른 밤빛)
// 세기를 바꾸려면 CHAR_WB 숫자만: (1,1,1)이면 보정 없음
// ─────────────────────────────────────────────
export const CHAR_WB = { value: new THREE.Vector3(1.5, 0.98, 0.64) };
export function charLight(material) {
  if (!material || material._charLight) return material; // 복사(clone)하면 이 표시와 보정이 같이 빠지므로 다시 붙일 수 있음
  material._charLight = true;
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uCharWB = CHAR_WB;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uCharWB;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= uCharWB;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'charLight';
  material.needsUpdate = true;
  return material;
}
