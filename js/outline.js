import * as THREE from 'three';
import { NIGHT } from './night.js';

// ─────────────────────────────────────────────
// 만화 외곽선 (화면 공간 방식)
//
// 1) 외곽선을 그릴 물체(OUTLINE_LAYER)만 따로 한 번 더 그리는데,
//    색 대신 "부위 번호(partId)"와 "깊이"를 그림으로 저장한다.
// 2) 화면 전체를 훑으면서 옆 픽셀과
//    - 물체가 있다/없다가 바뀌면 → 바깥 테두리
//    - 부위 번호가 다르면       → 팔과 몸통 사이 같은 경계선
//    - 깊이가 확 차이 나면      → 같은 부위가 겹친 곳 (감자튀김끼리 등)
//    검은 선을 그린다.
// 메시를 부풀리는 방식과 달리 선이 끊기거나 속이 비지 않는다.
// ─────────────────────────────────────────────

export const OUTLINE_LAYER = 1;
const DEPTH_RANGE = 80; // 깊이 저장 범위(월드 단위)
export const FADE_NEAR = 35, FADE_FAR = 110; // 110: 먼 숲까지 희미하게 보이게 (예전 90) // 안개와 같은 거리(js/main.js): 멀리 있는 선도 안개처럼 옅어짐
export const SOFT_PART = 202; // 이 부위 번호는 얇은 회색 선 (눈무더기 등 눈새가 아닌 환경물)
export const BURIED_PART = 210; // 땅에 박힌 환경물(모닥불 돌): 연한 선, 단 땅에 닿는 아랫부분 바깥에는 선을 안 그림
export const WOOD_PART = 211;   // 장작: 짙은 갈색 선, 땅에 닿는 아랫부분 바깥에는 선 없음
const WOOD_LINE = 0x4a2412;      // 장작 선 색 (화면 색 그대로)
const GROUND_BAND = 0.02;      // '땅에 닿은 부분' 최소 높이 (실제로는 화면 1.5픽셀 높이와 비교해 큰 쪽)
export const FLAME_PART = 250; // (예전 방식, 지금은 안 씀)
export const FIRE_LAYER = 3;  // 불 큐브: 선 계산에는 안 들어가고, 선을 다 구한 뒤 불이 더 앞인 곳만 선을 가림

// 맵 밖 나무처럼 여러 개를 한 번에 그리는 물체(InstancedMesh)가
// 카메라와 내 눈새 사이를 가리면 그 부분만 뚫어서 보이게 함 (나무 재질과 외곽선 그리기에 같이 씀)
export const seeThrough = {
  uFocus: { value: new THREE.Vector3() },   // 내 눈새 (월드 위치)
  uFocusPx: { value: new THREE.Vector2() }, // 화면에서 내 눈새 위치 (픽셀)
  uCutR: { value: 100 },                    // 화면에서 뚫는 동그라미 반지름 (픽셀)
};
// 화면 기준 동그라미 구멍: 내 눈새보다 카메라 쪽에 있는 나무만, 가장자리는 점점이 부드럽게
export const SEE_THROUGH_GLSL = /* glsl */`
  uniform vec3 uFocus;
  uniform vec2 uFocusPx;
  uniform float uCutR;
  bool seeThroughCut(vec3 wp, vec3 cam) {
    if (distance(wp, cam) < 2.5) return true;                       // 카메라 바로 앞
    if (distance(wp, cam) > distance(uFocus, cam) - 0.6) return false; // 눈새 뒤쪽 나무는 그대로
    float d = length(gl_FragCoord.xy - uFocusPx) / uCutR;
    if (d >= 1.0) return false;
    float soft = smoothstep(0.78, 1.0, d);                           // 가장자리 22%는 점점이 옅어지게
    vec2 q = floor(gl_FragCoord.xy);
    float dither = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453);
    return soft < dither;
  }`;

// 부위 번호 + 깊이를 기록하는 재질
const idMaterial = new THREE.ShaderMaterial({
  uniforms: seeThrough,
  vertexShader: /* glsl */`
    attribute float partId;
    varying float vPart;
    varying float vDepth;
    varying vec3 vWorld;
    void main() {
      vPart = partId;
      vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      vec4 wp = modelMatrix * p;
      vWorld = wp.xyz;
      vec4 mv = viewMatrix * wp;
      vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    varying float vPart;
    varying float vDepth;
    varying vec3 vWorld;
    ${SEE_THROUGH_GLSL}
    void main() {
      #ifdef USE_INSTANCING
        if (vPart < ${FLAME_PART}.0 - 0.5 && seeThroughCut(vWorld, cameraPosition)) discard;
      #endif
      if (vWorld.y < 0.0) discard; // 땅(높이 0 평면) 아래는 화면에서도 땅에 가려지므로 선 계산에서도 뺌 — 화면과 같은 기준
      float d = clamp(vDepth / ${DEPTH_RANGE.toFixed(1)}, 0.0, 0.9999);
      float hi = floor(d * 255.0) / 255.0;
      float lo = fract(d * 255.0);
      // 땅에 닿은 부분: 땅에서 '화면 1.5픽셀 높이' 이내 (고정 높이로 하면 멀리서/낮은 시점에서 1픽셀이 그보다 커져 선이 남았음)
      float band = max(${GROUND_BAND.toFixed(3)}, 1.5 * fwidth(vWorld.y));
      bool touch = (abs(vPart - ${BURIED_PART}.0) < 0.5 || abs(vPart - ${WOOD_PART}.0) < 0.5) && vWorld.y < band;
      gl_FragColor = vec4(vPart / 255.0, hi, lo, touch ? 0.75 : 1.0); // 알파 0.75 = 땅에 닿은 부분 표시
    }`,
  toneMapped: false,
});

const edgeMaterial = new THREE.ShaderMaterial({
  uniforms: {
    tId: { value: null },
    tFire: { value: null },
    texel: { value: new THREE.Vector2() },
    thickness: { value: 2 },
    depthThreshold: { value: 0.06 },
    color: { value: new THREE.Color(0x1b1726) }, // 바깥선: 아주 진한 남보라 (도트 그림 느낌)
    woodColor: { value: new THREE.Color().setRGB(((WOOD_LINE >> 16) & 255) / 255, ((WOOD_LINE >> 8) & 255) / 255, (WOOD_LINE & 255) / 255) }, // 장작 선: 짙은 갈색
    softColor: { value: new THREE.Color().setRGB(((NIGHT.pileLine >> 16) & 255) / 255, ((NIGHT.pileLine >> 8) & 255) / 255, (NIGHT.pileLine & 255) / 255) }, // 눈무더기 선: 바닥보다 한 단계 짙은 색. 이 패스는 색 변환 없이 그대로 나가므로 화면 색 값을 그대로 넣음
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tId;
    uniform sampler2D tFire;
    uniform vec2 texel;
    uniform float thickness;
    uniform float depthThreshold;
    uniform vec3 color;
    uniform vec3 softColor;
    uniform vec3 woodColor;
    varying vec2 vUv;
    float depthOf(vec4 c) { return (c.g + c.b / 255.0) * ${DEPTH_RANGE.toFixed(1)}; }
    // 부드러운 선 대상(눈무더기 등, 부위 번호 ${SOFT_PART}): 선을 절반 두께, 쿨톤 회색으로
    // 202~209 모두 부드러운 선 (눈사람처럼 한 물체 안에 부위가 여럿이면 202, 203, 204 ... 로 나눠서 부위 경계에도 연한 선)
    bool wood(vec4 c) { return c.a > 0.5 && abs(c.r * 255.0 - ${WOOD_PART}.0) < 0.5; }
    bool soft(vec4 c) { float id = c.r * 255.0; return c.a > 0.5 && ((id > ${SOFT_PART}.0 - 0.5 && id < ${SOFT_PART}.0 + 7.5) || abs(id - ${BURIED_PART}.0) < 0.5); }
    // 픽셀 외곽선: 낮은 해상도 화면에서 딱 1픽셀, 반투명 없이 또렷하게
    //  - 바깥 테두리: 물체 바로 바깥 픽셀에 (도트 그림의 바깥선처럼)
    //  - 부위 경계·겹친 곳: 두 픽셀 중 더 먼 쪽에 (선이 두 줄로 겹치지 않게)
    void main() {
      vec4 c = texture2D(tId, vUv);
      bool a = c.a > 0.5;
      float dc = a ? depthOf(c) : 1e9;
      float hard = 0.0, softE = 0.0, woodE = 0.0, nearD = 1e9;
      for (int i = 0; i < 4; i++) {
        vec2 o = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
        vec4 n = texture2D(tId, vUv + o * texel);
        if (n.a < 0.5) continue; // 빈 곳 쪽으로는 선 없음
        if (!a && n.a < 0.9) continue; // 땅에 박힌 부분 바로 바깥(땅 쪽)에는 선 없음 → 선이 땅을 뚫고 보이지 않음
        float dn = depthOf(n);
        bool line = false;
        if (!a) line = true;
        else if (abs(n.r - c.r) > 0.5 / 255.0 || abs(dc - dn) > depthThreshold * max(1.0, dn * 0.15)) line = dc > dn + 0.0001;
        if (!line) continue;
        nearD = min(nearD, dn);
        // 선 색은 앞에 있는 물체(선 주인) 기준: 장작이면 갈색, 눈·돌이면 연한 선. 단 눈새 등 진한 선 물체 위에 걸치면 진한 선
        if (wood(n) && (!a || soft(c) || wood(c))) woodE = 1.0;
        else if (soft(n) && (!a || soft(c) || wood(c))) softE = 1.0; else hard = 1.0;
      }
      // 선은 불이 없는 것처럼 먼저 구하고, 그 자리에 선 주인보다 앞에 있는 불이 있으면 불이 선을 덮음
      //  → 불 뒤 장작 선은 불에 가려지고(불에 테두리가 생기지 않음), 불 앞 눈새 선은 불 위에도 보임
      vec4 f = texture2D(tFire, vUv);
      if ((hard > 0.5 || softE > 0.5 || woodE > 0.5) && f.a > 0.5 && depthOf(f) < nearD) discard;
      float fade = 1.0 - smoothstep(${FADE_NEAR.toFixed(1)}, ${FADE_FAR.toFixed(1)}, nearD); // 멀수록 옅게 (안개처럼)
      if (hard > 0.5) { gl_FragColor = vec4(color, fade); return; }
      if (woodE > 0.5) { gl_FragColor = vec4(woodColor, fade); return; }
      if (softE > 0.5) { gl_FragColor = vec4(softColor, fade); return; }
      discard;
    }`,
  transparent: true,
  depthTest: false,
  depthWrite: false,
});

export class OutlinePass {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    edgeMaterial.uniforms.tId.value = this.target.texture;
    this.fireTarget = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    edgeMaterial.uniforms.tFire.value = this.fireTarget.texture;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), edgeMaterial));
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.thickness = 2;
    this.setSize();
  }

  setSize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.target.setSize(size.x, size.y);
    this.fireTarget.setSize(size.x, size.y);
    edgeMaterial.uniforms.texel.value.set(1 / size.x, 1 / size.y);
    this.pixelRatio = this.renderer.getPixelRatio();
  }

  // 선 두께 (CSS 픽셀 기준)
  setThickness(px) { this.thickness = px; }

  render(scene, camera) {
    const r = this.renderer;
    const prev = {
      bg: scene.background, fog: scene.fog, override: scene.overrideMaterial,
      mask: camera.layers.mask, autoClear: r.autoClear, shadow: r.shadowMap.autoUpdate,
      clear: r.getClearColor(new THREE.Color()), clearAlpha: r.getClearAlpha(),
    };
    // 1) 부위 번호 + 깊이 그리기
    scene.background = null;
    scene.fog = null;
    scene.overrideMaterial = idMaterial;
    camera.layers.set(OUTLINE_LAYER);
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(scene, camera);
    // 1-2) 불 큐브만 깊이 그리기 (선을 덮을지 판단용)
    camera.layers.set(FIRE_LAYER);
    r.setRenderTarget(this.fireTarget);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(null);

    scene.background = prev.bg;
    scene.fog = prev.fog;
    scene.overrideMaterial = prev.override;
    camera.layers.mask = prev.mask;
    r.shadowMap.autoUpdate = prev.shadow;
    r.setClearColor(prev.clear, prev.clearAlpha);

    // 2) 경계에 검은 선
    edgeMaterial.uniforms.thickness.value = this.thickness * this.pixelRatio;
    r.autoClear = false;
    r.render(this.quadScene, this.quadCam);
    r.autoClear = prev.autoClear;
  }
}

// 외곽선 대상으로 등록 (partId 속성이 없으면 전체를 한 부위로)
export function enableOutline(object, defaultPartId = 1) {
  object.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    if (!g.attributes.partId) {
      g.setAttribute('partId', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(defaultPartId), 1));
    }
    o.layers.enable(OUTLINE_LAYER);
  });
}
