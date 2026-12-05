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

