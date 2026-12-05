import * as THREE from 'three';
import { charLight } from './pixelstyle.js';

// ─────────────────────────────────────────────
// 눈새 몸 색 · 눈 색 · 입(부리·발) 색 바꾸기 (세 줄 모두 12가지)
// 모델(models/bird.glb) 텍스처는 4×4 팔레트 (한 칸 = 한 색, 예전 16×16·4픽셀 칸과 UV 위치가 같음):
//   (0,0) 몸   (1,0) 흰색(배·눈 테두리)   (2,0) 눈   (3,0) 입(부리·발)
//   (0,1) 날개·꼬리 = 몸 색보다 반 톤 밝게 (잘 보이게)
// 같은 배치로 이미지를 새로 그려 바꿔 끼우면 색이 바뀜
// ─────────────────────────────────────────────
export const BODY_COLORS = [
  { name: '남색', hex: 0x232342 }, { name: '검정', hex: 0x26262b }, { name: '회색', hex: 0x6b7280 },
  { name: '갈색', hex: 0x6e4630 }, { name: '빨강', hex: 0xc23a3a }, { name: '주황', hex: 0xe8782c },
  { name: '노랑', hex: 0xf0c23a }, { name: '초록', hex: 0x2f8f55 }, { name: '하늘', hex: 0x4fa8e0 },
  { name: '파랑', hex: 0x2f5fc4 }, { name: '보라', hex: 0x6a46c8 }, { name: '분홍', hex: 0xe882a4 },
];
export const EYE_COLORS = [
  { name: '파랑', hex: 0x3d76cc }, { name: '하늘', hex: 0x5cc0f2 }, { name: '청록', hex: 0x2bb5a8 }, { name: '초록', hex: 0x3fae5a },
  { name: '노랑', hex: 0xf5c63a }, { name: '주황', hex: 0xff8a2a }, { name: '빨강', hex: 0xe23a3a },
  { name: '분홍', hex: 0xff8fa8 }, { name: '보라', hex: 0x8b5cf6 }, { name: '갈색', hex: 0x7a4a2a },
  { name: '회색', hex: 0x8a93a0 }, { name: '검정', hex: 0x22242e },
];
export const MOUTH_COLORS = [
  { name: '주황', hex: 0xffc061 }, { name: '진주황', hex: 0xff9a3c }, { name: '노랑', hex: 0xffd84a },
  { name: '연두', hex: 0xa8d65a }, { name: '분홍', hex: 0xff9fb5 }, { name: '빨강', hex: 0xe2523a },
  { name: '하늘', hex: 0x7cc8f0 }, { name: '보라', hex: 0xa07cf0 },
  { name: '갈색', hex: 0x9a6236 }, { name: '회색', hex: 0x9aa3ad }, { name: '검정', hex: 0x34384a },
  { name: '흰색', hex: 0xf4f1ea },
];
const WHITE = 0xffffff;
const CELL = 1, SIZE = 4; // 4×4 팔레트: 한 칸 = 한 색 (모델 UV가 칸 가운데를 가리켜서 크기만 바꿔도 그대로)

// 반 톤 밝게: 밝기(L)만 +9%
export function halfLighter(hex) {
  const c = new THREE.Color().setHex(hex, THREE.SRGBColorSpace);
  const hsl = {};
  c.getHSL(hsl, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(1, hsl.l + 0.09), THREE.SRGBColorSpace).getHex(THREE.SRGBColorSpace);
}

const hexCss = (h) => '#' + h.toString(16).padStart(6, '0');
const texCache = new Map();
export function birdTexture(bodyIdx = 0, eyeIdx = 0, mouthIdx = 0) {
  const key = `${bodyIdx}~${eyeIdx}~${mouthIdx}`;
  if (texCache.has(key)) return texCache.get(key);
  const body = (BODY_COLORS[bodyIdx] || BODY_COLORS[0]).hex;
  const eye = (EYE_COLORS[eyeIdx] || EYE_COLORS[0]).hex;
  const mouth = (MOUTH_COLORS[mouthIdx] || MOUTH_COLORS[0]).hex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, SIZE, SIZE);
  const cell = (cx, cy, hex) => { g.fillStyle = hexCss(hex); g.fillRect(cx * CELL, cy * CELL, CELL, CELL); };
  cell(0, 0, body); cell(1, 0, WHITE); cell(2, 0, eye); cell(3, 0, mouth); cell(0, 1, halfLighter(body));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // glb UV 방향과 같게
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  texCache.set(key, tex);
  return tex;
}

// 모델(복제본)의 눈새 몸 메시 재질을 이 색 텍스처로 바꿈 (악세사리는 건드리지 않음)
export function paintBird(model, bodyIdx, eyeIdx, mouthIdx) {
  const tex = birdTexture(bodyIdx, eyeIdx, mouthIdx);
  model.traverse((o) => {
    if (!o.isMesh || !o.material?.map || o.userData.isAccessory) return;
    o.material = o.material.clone();
    charLight(o.material); // 복사본엔 색 보정이 안 따라오므로 다시 붙임
    o.material.map = tex;
  });
}
