import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { labelParts } from './parts.js';
import { OutlinePass, enableOutline, SOFT_PART, FADE_NEAR, FADE_FAR } from './outline.js';
import { animateBody, pokePress, pokeRelease, LONG_POKE } from './anim.js';
import { Net, detectServer, fetchChannels, SESSION_ID } from './net.js';
import { RemotePlayers } from './remote.js';
import { SnowballSystem, makeBallMesh, solveThrow, GRAVITY } from './snowball.js';
import { Footprints, stepCheck } from './footprints.js';
import { Imprints, landedCheck } from './imprints.js';
import { addTrees, setTreeFocus } from './trees.js';
import { SnowPiles, pickReach } from './snowpiles.js';
import { Campfire, FIRE_BLOCK_R } from './campfire.js';
import { Snowman, SNOWMAN_BLOCK_R, SNOWMAN_CHANNELS, SNOWMAN_POS } from './snowman.js';
import { PILE_MAX_SMALL, PILE_MAX_BIG } from './pilelogic.js';
import { playStep, playPack, playPackDone, playShatter, playChirp, isSoundOn, setSoundOn, isBgmOn, setBgmOn, getSfxVol, setSfxVol, getBgmVol, setBgmVol, VOL_DEFAULT } from './sound.js';
import { track, count, setContext, setPlaying } from './analytics.js';
import { abilityOf, ballSizeOf, hitExtraOf, hitShape } from './abilities.js';
import { JoinLog } from './joinlog.js';
import { Chat } from './chat.js';
import { birdify } from './birdspeak.js';
import { GAME_TITLE, CHAR_NAME, PIXEL_HEIGHT, BGM_ENABLED } from './config.js';
import { iconSVG, circleSVG, mountIcons, placeTag, uiDot } from './pixelui.js';
import { getSettings, onSettings } from './settings.js';
import { toonMaterial } from './pixelstyle.js';
import { mergeModel } from './merge.js';
import { NIGHT, createNightSky, fadeOuter } from './night.js';
import { addSnowSurface, updateSnowSurface } from './sparkle.js';
import { SLOTS, ITEMS, itemsOf, hasItem, DEFAULT_LOOK, encodeLook, decodeLook as decodeLookRaw, randomColors, isUnlocked, unlockItem, lockAll, onlyUnlocked, dressModel, buildItem } from './accessories.js';
import { BODY_COLORS, EYE_COLORS, MOUTH_COLORS, paintBird } from './birdcolors.js';
const decodeLook = (code) => decodeLookRaw(code, BODY_COLORS.length, EYE_COLORS.length, MOUTH_COLORS.length);

// ─────────────────────────────────────────────
// 설정
// ─────────────────────────────────────────────
let WORLD_RADIUS = 30;            // 흰 평지 반지름 (채널 맵에 따라 바뀜, 아래 MAPS)
const SPAWN_IN = 4;               // 외곽 스폰: 경계에서 이만큼 안쪽
const CHAR_HEIGHT = 1.3;          // 캐릭터 키 (월드 단위)
const MOVE_SPEED = 4.2;           // 초당 이동 거리
const TURN_SPEED = 10;            // 방향 전환 속도
const GATHER_TIME = 1.0;          // 눈 모으는 시간(초)
// 캐릭터와 카메라 거리: 처음엔 가장 먼 거리(26)에서 시작, 확대는 18까지만 (예전 확대 폭 16 → 절반 8)
const CAM_DIST = 26, CAM_DIST_MIN = 18, CAM_DIST_MAX = 26;
const CAM_PITCH = 0.26, CAM_PITCH_MIN = 0.12, CAM_PITCH_MAX = 1.35; // 내려다보는 각도(라디안). 0.26: 화면 위쪽에 산맥 위로 높이 뜬 달까지 보이는 각도 (예전 0.62)

// 캐릭터: 눈새 하나 (선택창에서는 캐릭터 대신 악세사리를 고름: js/accessories.js)
// glb: Y-up, 얼굴(부리) +Z, 단위 cm, 키 400 → unitScale 로 CHAR_HEIGHT 에 맞춤
// hand: 눈덩이를 쥐는 자리 (오른쪽 날개 끝 바깥, 모델 -X 쪽). 왼쪽은 x만 반대
const BIRD_SCALE = CHAR_HEIGHT / 400;
const ENV_SCALE = CHAR_HEIGHT / 124.04; // 나무 모델(models/trees.glb) 크기 기준 (예전 캐릭터 키 124cm = CHAR_HEIGHT)
const CHARACTERS = [
  { id: 'bird', name: CHAR_NAME, file: 'models/bird.glb', ready: true, outline: true, unitScale: BIRD_SCALE, hand: [-0.5, 0.42, 0.06] },
];

// ─────────────────────────────────────────────
// 기본 씬
// ─────────────────────────────────────────────
const app = document.getElementById('app');
// 픽셀 그래픽: 화면을 세로 약 PIXEL_HEIGHT 픽셀로 작게 그린 뒤, CSS로 픽셀이 또렷하게(image-rendering: pixelated) 크게 늘림
// 외곽선(js/outline.js)도 이 낮은 해상도에서 그려서 딱 1픽셀 도트 선이 됨
const renderer = new THREE.WebGLRenderer({ antialias: false }); // 계단이 그대로 보여야 도트 느낌
// 화면 '기기 픽셀' 기준 정수 배율: 게임 한 점 = 기기 픽셀 n 칸 (윈도우 125%·150% 배율에서도 점 크기가 들쭉날쭉하지 않게)
function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  const n = Math.max(1, Math.round((window.innerHeight * dpr) / PIXEL_HEIGHT));
  return dpr / n;
}
renderer.setPixelRatio(pixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.domElement.classList.add('pixel');
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // 그림자 가장자리도 흐리지 않게
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
app.appendChild(renderer.domElement);
const outline = new OutlinePass(renderer);

const scene = new THREE.Scene();
// 밤: 남색 하늘 + 보름달 (js/night.js). 안개도 하늘색과 같게 → 먼 눈밭이 밤하늘로 녹아듦
const SKY = new THREE.Color(NIGHT.sky);
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, FADE_NEAR, FADE_FAR); // 외곽선도 같은 거리에서 옅어짐
const nightSky = createNightSky(scene);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 200);

// 눈새 그늘진 쪽: 그늘을 더 어둡게 하지 않고, 그늘 색의 파랑(B)만 올림.
// 그늘엔 이 하늘 조명만 닿음 → 빨강·초록은 예전 그대로(세기를 맞춰서), 파랑만 더 (바닥 그림자 파랑의 절반 남짓)
const SKY_TINT = new THREE.Color(0.36, 0.56, 1.0); // 밤: 위에서 오는 푸른 밤빛. 캐릭터 색이 덜 물들게 푸른 기운을 덜어냄 (2026-12-05)
// 아래(땅)에서 올라오는 빛: 달빛을 받은 눈밭이 되비추는 밝은 하늘색 → 눈덩이 아랫면·그늘이 무거운 검정이 되지 않게
const SNOW_BOUNCE = 0xa2c6ff;
scene.add(new THREE.HemisphereLight(SKY_TINT, SNOW_BOUNCE, 1.6));
const sun = new THREE.DirectionalLight(NIGHT.moonLightCast, 1.55); // 이름은 sun 이지만 달빛. 비치는 빛은 푸른 흰색 (달 자체 색은 흰노랑 그대로)
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -8; sun.shadow.camera.right = 8;
sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 40;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const SUN_OFFSET = new THREE.Vector3(6, 14, 8);

// 흰 평지
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(WORLD_RADIUS, 96),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
addSnowSurface(ground.material); // 한 톤 밝게 + 눈결 음영 + 움직일 때 반짝이는 얼음 알갱이 (js/sparkle.js)
// 눈 위 그림자: 보통 그림자(검정 000000을 살짝 얹은 회색)에서 파랑(B)만 올린 색.
// 흰 바닥 바로 위에 그림자만 그리는 판을 깔아, 그림자 진 곳만 물들임. 결과 ≈ 회색 그림자 + 파랑
const SHADOW_COLOR = 0x0060ff; // 그림자 색: 검정에서 파랑을 올림 (초록을 조금 같이 올려 보라가 아닌 하늘색)
const shadowCatcher = new THREE.Mesh(
  new THREE.CircleGeometry(WORLD_RADIUS, 96),
  new THREE.ShadowMaterial({ color: SHADOW_COLOR, opacity: 0.17 })
);
shadowCatcher.rotation.x = -Math.PI / 2;
shadowCatcher.position.y = 0.003;
shadowCatcher.receiveShadow = true;
scene.add(shadowCatcher);
const footprints = new Footprints(scene, NIGHT.footprint);
const imprints = new Imprints(scene, renderer, NIGHT.footprint); // 넘어진 자리에 남는 눈새 모양 자국
const snowPiles = new SnowPiles(scene); // 바닥 눈무더기 (클릭하면 걸어가서 바로 눈덩이를 집음)
const campfire = new Campfire(scene); // 맵 한가운데 모닥불 (모든 맵, 2026-12-05부터 숲에도)
snowPiles.blocked = (p) => campfire.inMeltZone(p, 0.8) || snowman.near(p, 1.6);
const snowman = new Snowman(scene); // 채널 1 눈사람 과녁 (한가운데는 모닥불이라 왼쪽 앞으로 비켜 섬, js/snowman.js SNOWMAN_POS)

// 바깥 눈밭 (경계 밖, 그림자 없이 멀리까지)
const outer = new THREE.Mesh(
  new THREE.RingGeometry(WORLD_RADIUS - 0.5, 120, 96), // 바닥 원판 밑으로 0.5 겹쳐 깔아 이음매 틈(검은 점)이 안 생기게
  new THREE.MeshStandardMaterial({ color: 0xf2f6fa, roughness: 1 })
);
outer.rotation.x = -Math.PI / 2;
outer.position.y = -0.01;
outer.renderOrder = -20; // 하늘·달·산맥(-30~-26) 다음 → 도트로 구멍 뚫리며 사라지는 곳에 산맥이 비침
// 나무 고리 너머 눈밭은 도트 무늬로 사라짐 → 뒤로 먼 산맥과 하늘 (js/night.js)
const SKY_FADE = [34, 56]; // 먼 숲(나무 2번째 줄)이 서 있을 만큼 눈밭을 더 멀리까지 (예전 [24, 40]) // 맵 경계에서 이만큼 바깥부터 ~ 여기까지
const setOuterFade = fadeOuter(outer.material, WORLD_RADIUS + SKY_FADE[0], WORLD_RADIUS + SKY_FADE[1]);
addSnowSurface(outer.material); // 맵 밖 눈밭도 같은 표면 (사라지는 효과 다음에 이어서)
scene.add(outer);

// 경계 표시 (은은한 선)
const edge = new THREE.Mesh(
  new THREE.RingGeometry(WORLD_RADIUS - 0.12, WORLD_RADIUS, 128),
  new THREE.MeshBasicMaterial({ color: NIGHT.edgeLine, transparent: true, opacity: 0.8 })
);
edge.rotation.x = -Math.PI / 2;
edge.position.y = 0.005;
scene.add(edge);
// 맵 크기 바꾸기: 바닥·그림자판·바깥 눈밭·경계선을 새 반지름으로 다시 만듦
function setWorldRadius(r) {
  if (r === WORLD_RADIUS && ground.userData.r === r) return;
  WORLD_RADIUS = r;
  ground.userData.r = r;
  const swap = (mesh, geo) => { mesh.geometry.dispose(); mesh.geometry = geo; };
  swap(ground, new THREE.CircleGeometry(r, 96));
  swap(shadowCatcher, new THREE.CircleGeometry(r, 96));
  swap(outer, new THREE.RingGeometry(r - 0.5, 140, 96)); // 바닥 밑으로 겹쳐서 틈 없게
  swap(edge, new THREE.RingGeometry(r - 0.12, r, 160));
  setOuterFade(r + SKY_FADE[0], r + SKY_FADE[1]);
}

// 내리는 눈: 카메라 주변 상자 안에서 떨어지고, 바닥에 닿으면 위로 다시 (개수만큼만 계속 돌려 씀)
// 흰 바닥·하늘에 묻히지 않게 송이 가장자리를 살짝 푸른 회색으로 (눈 그림자 색 계열)
const SNOW_COUNT = 800;    // 송이 수 (2026-11-20 절반으로, 2026-12-05 다시 2/3로 줄임)
const SNOW_AREA = 44;      // 카메라 주변 가로·세로 범위
const SNOW_TOP = 18;       // 떨어지기 시작하는 높이
const snowPos = new Float32Array(SNOW_COUNT * 3);
for (let i = 0; i < SNOW_COUNT; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * SNOW_AREA;
  snowPos[i * 3 + 1] = Math.random() * SNOW_TOP;
  snowPos[i * 3 + 2] = (Math.random() - 0.5) * SNOW_AREA;
}
// 눈송이 = 늘 카메라를 보는 작은 네모 판 (점(Points)으로 그리면 하드웨어 가속이 꺼진 컴퓨터에서 눈이 검게 보임, 2026-11-20)
// 판 하나에 송이 하나, 1200개를 한 번에 그림 (InstancedBufferGeometry)
// 판 안에서 그림(텍스처) 없이 동그라미를 계산: 가운데 흰색, 가장자리는 옅은 푸른 그늘 rgb(175,195,225)
// → 화면에선 밝은 회색 #d1dbeb로 보임 (눈무더기 선 outline.js softColor와 같게)
const SNOW_SIZE = 0.28 * Math.tan(THREE.MathUtils.degToRad(45 / 2)); // 예전 점 크기(0.28)와 같은 크기의 판 (세계 단위)
const snowGeo = new THREE.InstancedBufferGeometry();
snowGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
snowGeo.setIndex([0, 1, 2, 0, 2, 3]);
snowGeo.setAttribute('offset', new THREE.InstancedBufferAttribute(snowPos, 3));
snowGeo.instanceCount = SNOW_COUNT;
const snowMat = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSize: { value: SNOW_SIZE }, uOpacity: { value: 0.95 } }]),
  fog: true, transparent: true, depthWrite: false,
  vertexShader: `
    attribute vec3 offset;
    uniform float uSize;
    varying vec2 vUv;
    #include <fog_pars_vertex>
    void main() {
      vUv = position.xy + 0.5;
      vec4 mvPosition = viewMatrix * vec4(offset, 1.0);
      mvPosition.xy += position.xy * uSize;   // 카메라 기준 위·옆으로 펼침 → 늘 정면
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform float uOpacity;
    varying vec2 vUv;
    #include <common>
    #include <fog_pars_fragment>
    void main() {
      float d = length(vUv - vec2(0.5)) * 2.0;          // 0 = 가운데, 1 = 가장자리
      // 테두리 색 없이 흰 눈송이만: 가운데는 또렷, 가장자리로 갈수록 투명해짐
      vec3 c = vec3(1.0);
      float a = 1.0 - smoothstep(0.42, 1.0, d);
      if (a < 0.02) discard;
      gl_FragColor = vec4(c, a * uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
});
const snow = new THREE.Mesh(snowGeo, snowMat);
snow.frustumCulled = false;
scene.add(snow);

// 클릭 목적지 표시
const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.28, 0.4, 40),
  new THREE.MeshBasicMaterial({ color: 0xf26b1d, transparent: true, opacity: 0, depthWrite: false })
);
marker.rotation.x = -Math.PI / 2;
marker.position.y = 0.02;
scene.add(marker);

// 스폰 위치 표시 (선택 화면에서 보임)
const spawnGlow = new THREE.Mesh(
  new THREE.RingGeometry(0.5, 0.75, 48),
  new THREE.MeshBasicMaterial({ color: 0xf26b1d, transparent: true, opacity: 0.7, depthWrite: false })
);
spawnGlow.rotation.x = -Math.PI / 2;
spawnGlow.position.y = 0.02;
scene.add(spawnGlow);

// 꾸미기 창: 캐릭터 발밑 바닥에 회전 화살표 2개 (마법진처럼 바닥에 누워 있고, 카메라에서 볼 때 양옆)
// 색은 바닥 눈과 같은 흰색 + 눈더미처럼 연한 외곽선 → 과하지 않게
function rotateArrowShape(center, span, r, w) {
  // center 각도를 가운데로 span 만큼의 호 + 끝(시계 반대 방향)에 화살촉
  const a0 = center - span / 2, a1 = center + span / 2, head = 0.22, steps = 14;
  const pts = [];
  for (let i = 0; i <= steps; i++) { const a = a0 + (a1 - a0) * (i / steps); pts.push([Math.cos(a) * (r + w / 2), Math.sin(a) * (r + w / 2)]); }
  pts.push([Math.cos(a1) * (r + w * 1.6), Math.sin(a1) * (r + w * 1.6)]);
  pts.push([Math.cos(a1 + head) * r, Math.sin(a1 + head) * r]);
  pts.push([Math.cos(a1) * (r - w * 1.6), Math.sin(a1) * (r - w * 1.6)]);
  for (let i = steps; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / steps); pts.push([Math.cos(a) * (r - w / 2), Math.sin(a) * (r - w / 2)]); }
  return new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
}
const rotArrows = new THREE.Group();
{
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); // 바닥 눈과 같은 재질
  for (const c of [0, Math.PI]) { // 오른쪽, 왼쪽
    const m = new THREE.Mesh(new THREE.ShapeGeometry(rotateArrowShape(c, 1.0, 1.6, 0.17)), mat); // 반지름 1.6, 굵기 0.17
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.025;
    m.receiveShadow = true;
    rotArrows.add(m);
  }
  enableOutline(rotArrows, SOFT_PART);
  rotArrows.visible = false;
  scene.add(rotArrows);
}

// ─────────────────────────────────────────────
// 플레이어
// ─────────────────────────────────────────────
// player(위치, 방향) → body(걷기 흔들림) → model
const player = new THREE.Group();
const body = new THREE.Group();
player.add(body);
player.visible = false;
scene.add(player);

const state = {
  playing: false,
  selectedId: null,
  spawn: new THREE.Vector3(),
  camYaw: 0,               // 카메라 방향 (드래그로 회전)
  camPitch: CAM_PITCH,
  camDist: CAM_DIST,
  target: null,            // 클릭 목적지
  keys: new Set(),
  joy: null, // 조이스틱 입력 {x, y} (-1~1), 안 쓰면 null
  walk: 0,                 // 0(정지) ~ 1(걷는 중)
  phase: 0,
  yaw: 0,
  dropT: 1,                // 등장 연출
  gathering: false,        // 눈 모으는 중
  gather: 0,               // 게이지 0~1
  crouch: 0,               // 웅크리기 모션 0~1
  wantGather: false,       // 모으기 버튼을 누르고 있음 (서 있으면 차오름)
  gatherPaused: false,
  aiming: false,           // 눈덩이 들고 조준 중
  power: 0,                // 던지기 파워 0~1
  hasBall: false,          // 손에 눈덩이를 들고 있음
  throwT: 1,               // 던지기 모션 0~1
  throwSide: 1,            // 던지는 손 (1: 오른손, -1: 왼손)
};

// 손에 든 눈덩이 (캐릭터 오른손 위치)
const handBall = makeBallMesh();
handBall.position.set(-0.47, 0.34, 0.1);
handBall.visible = false;
body.add(handBall);
enableOutline(handBall, 200);
// 왼손 눈덩이 (양손 능력만: 양손에 하나씩)
const handBall2 = makeBallMesh();
handBall2.position.set(0.47, 0.34, 0.1);
handBall2.visible = false;
body.add(handBall2);
enableOutline(handBall2, 200);
state.ab = {};          // 지금 눈새의 특수 능력 (js/abilities.js)
state.ballSize = 1;     // 눈덩이 크기 배율 (큰 눈덩이 능력은 크게)
state.ball2 = false;    // 왼손에도 눈덩이가 있음 (양손 능력)
state.dims = null;      // 지금 눈새 몸 크기
// 눈새를 고르면: 손 위치·눈덩이 크기·능력을 그 눈새에 맞춤
function applyBody(model, code) {
  const d = model.userData.dims;
  state.dims = d || null;
  state.ab = abilityOf(code);
  state.ballSize = ballSizeOf(code);
  if (d) { handBall.position.fromArray(d.hand); handBall2.position.fromArray(d.hand2); }
  handBall.scale.setScalar(state.ballSize);
  handBall2.scale.setScalar(state.ballSize);
  state.hasBall = false; state.ball2 = false;
  handBall.visible = false; handBall2.visible = false;
}
const myTop = () => (state.dims ? state.dims.h : CHAR_HEIGHT); // 내 눈새 키 (이름표·게이지 높이)
const moveSpeed = () => MOVE_SPEED * (state.ab.speed || 1);

const snowballs = new SnowballSystem(scene);
// 눈덩이가 깨지는 소리: 가까울수록 크게 (내 눈새 또는 카메라 기준 12m까지 들림)
snowballs.onBurst = (at) => {
  const d = Math.hypot(at.x - (player.visible ? player.position.x : camera.position.x), at.z - (player.visible ? player.position.z : camera.position.z));
  playShatter(Math.max(0, 1 - d / 12));
};

// 다시 등장: 맵 가장자리 랜덤 자리에서 중심을 보며 통 떨어짐 (처음 입장할 때와 같은 연출)
function respawnAtEdge() {
  endAction(true);
  state.target = null; state.pilePick = null; state.down = null;
  pickSpawn();
  player.position.copy(state.spawn);
  state.yaw = Math.atan2(-state.spawn.x, -state.spawn.z);
  player.rotation.y = state.yaw;
  state.dropT = 0;
  lastSent = null; // 새 자리를 바로 알림
}
function pickSpawn() {
  // 달 반대편 가장자리(좌우 ±65°) 어딘가에 떨어지고, 카메라는 달 쪽을 바라봄 → 입장하면 맵 너머로 달이 보임
  const a = NIGHT.moonAz + Math.PI + (Math.random() * 2 - 1) * 1.13;
  state.spawn.set(Math.sin(a) * (WORLD_RADIUS - SPAWN_IN), 0, Math.cos(a) * (WORLD_RADIUS - SPAWN_IN));
  state.camYaw = NIGHT.moonAz - Math.PI;
  spawnGlow.position.set(state.spawn.x, 0.02, state.spawn.z);
}

// ─────────────────────────────────────────────
// 모델 불러오기
// ─────────────────────────────────────────────
const gltfLoader = new GLTFLoader();
// ─────────────────────────────────────────────
// 채널마다 맵: 홀수 채널 = 숲 (지금 크기, 50명), 짝수 채널 = 큰 숲 (넓이 2배, 100명)
// 두 맵 모두 맵 밖에 눈나무. 주소 끝에 ?ch=2 를 붙이면 그 채널로 시작 (혼자 하기 모드에서도 그 맵)
// ─────────────────────────────────────────────
const MAPS = {
  small: { name: '숲', radius: 30, max: 50 },
  big: { name: '큰 숲', radius: 30 * Math.SQRT2, max: 100 }, // 넓이 2배 = 반지름 √2배 (약 42.4)
};
function mapOf(ch) { return ch % 2 === 0 ? 'big' : 'small'; }
const START_CH = Math.max(1, parseInt(new URLSearchParams(location.search).get('ch') || '1', 10) || 1);
let currentMap = null;
const treeSets = {}; // 맵마다 나무 한 벌 (처음 들어갈 때 만들고, 다른 맵에선 숨김)
function startLocalPiles() {
  snowPiles.startLocal(currentMap === 'big' ? PILE_MAX_BIG : PILE_MAX_SMALL, MAPS[currentMap].radius); // 큰 맵은 넓은 만큼 더 많이
}
// 입장 가림막: 채널에 들어갈 때 서버가 그 채널 모습(눈무더기·다른 사람)을 알려줄 때까지 잠깐 하얗게 가림
let enterTimer = 0;
function showEnterFade(ch) {
  const el = $('enterFade');
  $('enterText').textContent = `채널 ${ch} · ${MAPS[mapOf(ch)].name} 들어가는 중…`;
  el.classList.remove('hidden');
  el.classList.add('on');
  clearTimeout(enterTimer);
  enterTimer = setTimeout(hideEnterFade, 5000); // 서버가 늦어도 5초 뒤엔 걷어냄 (연결 상태는 아래 글자로 보임)
}
function hideEnterFade() {
  clearTimeout(enterTimer);
  $('enterFade').classList.remove('on');
}
function applyMap(ch) {
  const key = mapOf(ch);
  snowman?.setVisible(SNOWMAN_CHANNELS.includes(ch)); // 눈사람은 맵이 아니라 채널마다 (채널 1에만)
  clampToWorld(player.position);
  if (key === currentMap) return;
  currentMap = key;
  const map = MAPS[key];
  setWorldRadius(map.radius);
  // 눈무더기: 혼자 하기면 내 컴퓨터가 놓고, 온라인이면 서버 목록이 올 때까지 비워 둠
  // (예전엔 임시로 놓았다가 1초 뒤 서버 목록으로 바뀌어서 맵이 다시 그려지는 것처럼 보였음)
  campfire.setVisible(true); // 모든 맵 한가운데 (눈무더기보다 먼저: 모닥불 둘레엔 더미를 안 놓음)
  if (state.online) snowPiles.clear();
  else startLocalPiles();
  clampToWorld(player.position);
  if (!treeSets[key]) {
    treeSets[key] = addTrees(scene, gltfLoader, ENV_SCALE, map.radius)
      .catch((e) => { console.warn('나무 불러오기 실패', e); delete treeSets[key]; return null; });
  }
  for (const [k, p] of Object.entries(treeSets)) p.then((g) => { if (g) g.visible = k === currentMap; });
}
const modelCache = new Map();

// 캐릭터 + 꾸미기: variant 자리에 꾸미기 코드(js/accessories.js encodeLook, 예: beanie.none.scarf_red.none)
// 기본 모델은 한 번만 불러서 공유하고, 꾸미기마다 복제본에 악세사리만 붙임
function charName(ch) { return ch.name; }
function allCharNames(ch) { return [ch.name]; }
function defaultVariant() { return encodeLook(DEFAULT_LOOK); }
function loadCharacter(ch, variantId) {
  const code = encodeLook(decodeLook(variantId || defaultVariant()));
  const key = `${ch.id}-${code}`;
  if (modelCache.has(key)) return modelCache.get(key);
  const p = loadBaseCharacter(ch).then(async (base) => {
    const model = base.clone(true); // 지오메트리는 공유
    const look = decodeLook(code);
    paintBird(model, look.body, look.eye, look.mouth); // 몸·눈·입 색 (js/birdcolors.js)
    await dressModel(model, look, gltfLoader);
    model.userData.clips = base.userData.clips;
    model.userData.dims = measureBody(model, ch); // 모자까지 포함한 키 (이름표 높이)
    return mergeModel(model); // 몸 + 악세사리를 메시 1개로 (그리기 명령 줄이기, js/merge.js)
  });
  modelCache.set(key, p);
  // 꾸미기 조합은 많으니 오래된 것은 버림 (최근 24개만)
  if (modelCache.size > 30) for (const k of modelCache.keys()) { if (k !== ch.id && modelCache.size > 24) modelCache.delete(k); }
  return p;
}
// 네트워크로 주고받는 캐릭터 코드: "bird-beanie.none.scarf_red.none" (캐릭터-꾸미기)
function charCode(ch, variantId) { return `${ch.id}-${encodeLook(decodeLook(variantId))}`; }
function parseCharCode(code) {
  const str = String(code || '');
  const i = str.indexOf('-');
  const id = i < 0 ? str : str.slice(0, i);
  const ch = CHARACTERS.find((c) => c.id === id && c.ready) || CHARACTERS.find((c) => c.ready);
  return { ch, variant: i < 0 ? defaultVariant() : str.slice(i + 1) };
}

// 몸 크기(키, 옆 반폭)와 손 위치 (눈덩이를 쥐는 자리)
const LEGACY_HAND = [-0.47, 0.34, 0.1];
function measureBody(holder, ch) {
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const hand = ch.hand || LEGACY_HAND;
  return { h: box.max.y - box.min.y, rx: Math.max(-box.min.x, box.max.x), hand, hand2: [-hand[0], hand[1], hand[2]] };
}
function loadBaseCharacter(ch) {
  if (modelCache.has(ch.id)) return modelCache.get(ch.id);
  const p = new Promise((resolve, reject) => {
    gltfLoader.load(encodeURI(ch.file), (gltf) => {
     try {
      const root = gltf.scene;
      let tris = 0;
      root.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
      console.info(`[${ch.name}] ${ch.file} · 삼각형 ${Math.round(tris).toLocaleString()}개`);
      // 악세사리를 붙일 자리: 모델과 같은 좌표(cm)
      const mount = new THREE.Group();
      mount.name = 'AccMount';
      const wrap = new THREE.Group();
      wrap.add(root);
      const meshes = [];
      root.traverse((o) => { if (o.isMesh) meshes.push(o); });
      let nextPart = 0; // 덩어리(몸·날개·꼬리·발)마다 부위 번호 → 부위 사이에 외곽선
      meshes.forEach((o) => {
        o.castShadow = true;
        o.receiveShadow = false; // 자기 그림자로 얼굴이 칙칙해지지 않게 (땅에는 그림자 그대로)
        nextPart += labelParts(o, nextPart);
        const old = o.material;
        // 픽셀 텍스처: 확대해도 픽셀이 또렷하게 (glb 샘플러가 NEAREST)
        o.material = toonMaterial(old, { color: new THREE.Color(0xffffff) }); // 밝음·중간·그늘 3단계 빛 (js/pixelstyle.js)
      });
      root.add(mount);

      // 크기 맞추고, 발바닥을 y=0, 가운데를 원점에 (악세사리는 아직 없음 → 몸만 기준)
      wrap.scale.setScalar(ch.unitScale || CHAR_HEIGHT / new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).y);
      wrap.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(wrap);
      const c = box.getCenter(new THREE.Vector3());
      wrap.position.set(-c.x, -box.min.y, -c.z);

      const holder = new THREE.Group();
      holder.add(wrap);
      holder.userData.dims = measureBody(holder, ch);
      if (ch.outline) enableOutline(holder);
      holder.userData.clips = gltf.animations || [];
      resolve(holder);
     } catch (err) { reject(err); }
    }, (e) => {
      if (e.lengthComputable) setLoading(`${CHAR_NAME} 불러오는 중… ${Math.round((e.loaded / e.total) * 100)}%`);
    }, reject);
  });
  modelCache.set(ch.id, p);
  return p;
}

// ─────────────────────────────────────────────
// UI
// ─────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const setLoading = (t) => { $('loadingText').textContent = t; };

// ─────────────────────────────────────────────
// 꾸미기 선택창: 캐릭터는 눈새 하나, 부위(머리·목·등)마다 악세사리와 색을 고름
// 고른 꾸미기는 이 브라우저에 저장 (다음에 와도 그대로)
// ─────────────────────────────────────────────
const LOOK_KEY = 'snowtimeLook2'; // 예전 '몸~눈' 코드도 그대로 읽힘 (입은 기본색)
function savedLook() { try { return localStorage.getItem(LOOK_KEY); } catch { return null; } }
state.selectedId = CHARACTERS[0].id;
// 테스트용: 주소 뒤에 ?unlock=all 을 붙이면 악세사리 전부 열림 (?unlock=none 은 다시 잠금)
{
  const u = new URLSearchParams(location.search).get('unlock');
  if (u === 'all') unlockItem('*');
  else if (u === 'none') lockAll();
}
// 처음 온 사람: 악세사리 없이, 몸·눈·입 색은 랜덤 / 다시 온 사람: 저장된 꾸미기 (잠긴 아이템은 빼고)
const randomColorsOf = (look) => randomColors(look, BODY_COLORS.length, EYE_COLORS.length, MOUTH_COLORS.length);
state.look = savedLook() ? onlyUnlocked(decodeLook(savedLook())) : randomColorsOf(DEFAULT_LOOK);
try { localStorage.setItem(LOOK_KEY, encodeLook(state.look)); } catch {}
state.variant = encodeLook(state.look);
// 탭: 색(몸·눈) + 악세사리 부위들
const TABS = [{ id: 'color', name: '색' }, ...SLOTS];
let activeSlot = TABS[0].id;
const thumbs = new Map(); // 'slot:id:색' → 카드 그림 (dataURL)

const NONE_SVG = iconSVG('none', 'none-icon');
const LOCK_SVG = iconSVG('lock', 'lock-icon');
// 잠긴 아이템을 누르면 카드 위에 짧게 안내 (여는 조건은 js/accessories.js 의 unlock)
let lookHintTimer = 0;
function showLookHint(card, text) {
  let h = $('lookHint');
  if (!h) { h = document.createElement('div'); h.id = 'lookHint'; h.className = 'look-hint'; document.querySelector('.select-panel').appendChild(h); }
  h.textContent = text;
  const pr = h.parentElement.getBoundingClientRect(), cr = card.getBoundingClientRect();
  h.style.left = `${cr.left + cr.width / 2 - pr.left}px`;
  h.style.top = `${cr.top - pr.top - 6}px`;
  h.classList.add('show');
  card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
  playChirp({ ouch: true, volume: 0.35 });
  clearTimeout(lookHintTimer);
  lookHintTimer = setTimeout(() => h.classList.remove('show'), 1400);
}
const DICE_SVG = iconSVG('dice', 'dice-icon');
let lookDice = null;

function buildLookUI() {
  const tabs = $('slotTabs');
  tabs.innerHTML = '';
  for (const slot of TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'slot-tab';
    b.dataset.slot = slot.id;
    b.textContent = slot.name;
    b.addEventListener('click', () => { activeSlot = slot.id; renderCards(); playChirp({ combo: 0, volume: 0.5 }); });
    tabs.appendChild(b);
  }
  // 주사위: 색만 랜덤. 색 탭 안(몸·눈·입 줄 오른쪽)에 들어감 (renderCards)
  const dice = lookDice = document.createElement('button');
  dice.type = 'button';
  dice.className = 'look-dice';
  dice.title = '랜덤 색';
  dice.setAttribute('aria-label', '랜덤 색');
  dice.innerHTML = DICE_SVG;
  dice.addEventListener('click', () => { setLook(randomColorsOf(state.look)); selectChirp(); track('look_random'); });
  renderCards();
}

function renderCards() {
  document.querySelectorAll('.slot-tab[data-slot]').forEach((t) => t.classList.toggle('active', t.dataset.slot === activeSlot));
  // 줄 맨 끝 탭이 고르지 않은 탭이면 아랫선이 칸 테두리로 둥글게 이어지게 (css/ui-styles.css)
  const cells = [...document.querySelectorAll('#slotTabs > .slot-tab')];
  cells.forEach((c, i) => {
    c.classList.toggle('tl-edge', i === 0 && !c.classList.contains('active'));
    c.classList.toggle('tr-edge', i === cells.length - 1 && !c.classList.contains('active'));
  });
  const wrap = $('cards');
  wrap.innerHTML = '';
  wrap.classList.toggle('first', activeSlot === TABS[0].id);
  wrap.classList.toggle('colors', activeSlot === 'color'); // 맨 왼쪽 탭이 열렸을 때만 왼쪽 위 모서리를 각지게 (탭과 이어짐)
  if (activeSlot === 'color') {
    // 색 탭: 몸 · 눈 · 입(부리·발) (날개·꼬리는 몸 색보다 반 톤 밝게 자동) + 오른쪽에 주사위
    const cw = document.createElement('div');
    cw.className = 'color-wrap';
    const rows = document.createElement('div');
    rows.className = 'color-rows';
    cw.appendChild(rows);
    if (lookDice) cw.appendChild(lookDice);
    wrap.appendChild(cw);
    for (const [key, label, list] of [['body', '몸', BODY_COLORS], ['eye', '눈', EYE_COLORS], ['mouth', '입', MOUTH_COLORS]]) {
      const row = document.createElement('div');
      row.className = 'palette';
      const lb = document.createElement('span');
      lb.className = 'palette-label';
      lb.textContent = label;
      row.appendChild(lb);
      list.forEach((c, i) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip' + (state.look[key] === i ? ' selected' : '');
        chip.style.setProperty('--c', '#' + c.hex.toString(16).padStart(6, '0'));
        chip.setAttribute('aria-label', `${label} ${c.name}`);
        chip.addEventListener('click', () => {
          if (state.look[key] === i) return;
          setLook({ ...state.look, [key]: i });
          selectChirp();
        });
        row.appendChild(chip);
      });
      rows.appendChild(row);
    }
    return;
  }
  const list = itemsOf(activeSlot);
  const grid = document.createElement('div'); // 아이콘 칸: 늘 두 줄
  grid.className = 'icons';
  grid.style.setProperty('--cols', Math.max(1, Math.ceil(list.length / 2)));
  wrap.appendChild(grid);
  const sel = state.look[activeSlot];
  for (const it of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card' + (sel === it.id ? ' selected' : '');
    b.dataset.id = it.id;
    b.setAttribute('aria-label', it.name); // 이름은 화면에 안 보이고 읽어주기용
    const has = !!(it.build || it.file);
    const locked = !isUnlocked(it.slot, it.id);
    if (locked) b.classList.add('locked');
    const img = has ? thumbOf(it.slot, it.id, it.def) : null;
    b.innerHTML = `<div class="thumb">${has ? (img ? `<div class="art" style="background-image:url(${img})"></div>` : '') : NONE_SVG}${locked ? LOCK_SVG : ''}</div>`;
    b.addEventListener('click', () => {
      if (locked) { showLookHint(b, it.unlock || '아직 잠겨 있어요'); return; }
      if (state.look[activeSlot] === it.id) return;
      setLook({ ...state.look, [activeSlot]: it.id });
      selectChirp();
    });
    grid.appendChild(b);
  }
}

function setLook(look) {
  state.look = look;
  state.variant = encodeLook(look);
  try { localStorage.setItem(LOOK_KEY, state.variant); } catch {}
  renderCards();
  showPreview();
}

// 악세사리 카드 그림: 작은 화면에 하나씩 그려 둠 (그림 파일 없이). 색을 바꾸면 그 색으로 다시 그림
const THUMB = 52; // 작게 그려서 카드에서 픽셀이 보이게 늘림 (도트 아이콘 느낌)
let thumbR = null, thumbScene = null, thumbCam = null;
const thumbJobs = new Map();
function thumbRenderer() {
  if (thumbR) return thumbR;
  try {
    thumbR = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
  } catch (e) { console.warn('카드 그림을 못 그림', e); thumbR = false; return thumbR; }
  thumbR.setPixelRatio(1);
  thumbR.setSize(THUMB, THUMB);
  thumbR.outputColorSpace = THREE.SRGBColorSpace;
  thumbR.toneMapping = THREE.NeutralToneMapping;
  thumbScene = new THREE.Scene();
  thumbScene.add(new THREE.HemisphereLight(0xdfe9ff, 0xc8d4e0, 2.3));
  const dl = new THREE.DirectionalLight(0xffffff, 2.2);
  dl.position.set(2, 4, 3);
  thumbScene.add(dl);
  thumbCam = new THREE.PerspectiveCamera(28, 1, 1, 5000);
  return thumbR;
}
async function renderThumb(slot, id, ci) {
  const r = thumbRenderer();
  if (!r) return null;
  const obj = await buildItem(slot, id, gltfLoader, ci);
  if (!obj) return null;
  thumbScene.add(obj);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const dir = new THREE.Vector3(0.8, 0.5, slot === 'back' ? -1 : 1).normalize(); // 등 악세사리는 뒤에서
  const fit = Math.max(sz.x, sz.y, sz.z) / 2 / Math.tan(THREE.MathUtils.degToRad(thumbCam.fov / 2));
  thumbCam.position.copy(c).addScaledVector(dir, fit * 1.25 + Math.max(sz.x, sz.z) * 0.5);
  thumbCam.lookAt(c);
  r.render(thumbScene, thumbCam);
  const url = pixelOutline(r.domElement, THUMB);
  thumbScene.remove(obj);
  return url;
}
// 있으면 바로, 없으면 그려 두고 다 그리면 카드를 다시 그림
function thumbOf(slot, id, ci) {
  const key = `${slot}:${id}:${ci}`;
  if (thumbs.has(key)) return thumbs.get(key);
  if (!thumbJobs.has(key)) {
    thumbJobs.set(key, renderThumb(slot, id, ci).then((url) => {
      if (url) thumbs.set(key, url);
      if (slot === activeSlot) renderCards();
    }));
  }
  return null;
}
// 처음에 기본색 그림을 전부 그려 둠
async function makeThumbs() {
  for (const it of ITEMS) {
    if (!it.build && !it.file) continue;
    const key = `${it.slot}:${it.id}:${it.def}`;
    const url = await renderThumb(it.slot, it.id, it.def);
    if (url) thumbs.set(key, url);
  }
}

// 카드 그림을 도트 아이콘처럼: 반투명 없이 또렷하게 + 바깥에 1픽셀 진한 선 (게임 화면 외곽선과 같은 색)
function pixelOutline(src, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, size, size), d = img.data, out = new Uint8ClampedArray(d);
  const solid = (x, y) => x >= 0 && y >= 0 && x < size && y < size && d[(y * size + x) * 4 + 3] >= 128;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    if (solid(x, y)) { out[i + 3] = 255; continue; }
    if (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1)) out.set([27, 23, 38, 255], i);
    else out[i + 3] = 0;
  }
  g.putImageData(new ImageData(out, size, size), 0, 0);
  return c.toDataURL('image/png');
}

// 꾸미기를 바꿀 때마다 "짹" (빠르게 넘기면 "짹짹짹")
let selChirpAt = 0, selCombo = 0;
function selectChirp() {
  const now = performance.now();
  selCombo = now - selChirpAt < 400 ? selCombo + 1 : 0;
  selChirpAt = now;
  playChirp({ combo: selCombo });
}

// 선택 화면 미리보기: 꾸민 눈새를 스폰 지점에 세워서 보여줌 (카드를 누를 때마다 바로 바뀜)
const preview = new THREE.Group();
scene.add(preview);
let previewKey = '';
let previewPopT = 9;
let viewShift = 0;
function showPreview() {
  const ch = CHARACTERS.find((c) => c.id === state.selectedId);
  if (!ch || state.playing) return;
  const key = `${ch.id}-${state.variant}`;
  previewKey = key;
  loadCharacter(ch, state.variant).then((model) => {
    if (previewKey !== key || state.playing) return;
    preview.clear();
    const copy = model.clone(true);
    copy.visible = true;
    preview.add(copy);
    previewPopT = 0;
  }).catch(console.error);
}

function openSelect() {
  state.playing = false;
  setPlaying(false);
  if (player.visible) track('character_change_open');
  lastSent = null; // 고르는 중(하얗게)을 바로 알림
  state.target = null;
  state.keys.clear();
  endAction(true);
  if (!player.visible) spawnGlow.visible = true;
  showPreview();
  $('select').classList.remove('hidden');
  $('hud').classList.remove('hidden');
  $('hud').classList.add('selecting'); // 꾸미는 동안에도 옷걸이 버튼은 같은 자리에 (누르면 '이대로 시작')
  $('changeBtn').classList.add('on');   // 눌린 상태로 보여서 '지금 꾸미는 중'이 드러나게
  $('chat').classList.add('hidden');
  chat.blur();
  $('guide').classList.add('hidden');
  applyJoy();
}

async function startGame() {
  const ch = CHARACTERS.find((c) => c.id === state.selectedId);
  if (!ch) return;
  const model = await loadCharacter(ch, state.variant);
  state.down = null; // 눈새를 바꾸면 다시 서 있는 상태로

  if (state.model) body.remove(state.model);
  state.model = model;
  body.add(model);
  if (model.userData.clips.length) {
    console.info(`[${ch.name}] 모델 애니메이션 ${model.userData.clips.length}개 발견`);
  }

  const code = charCode(ch, state.variant);
  applyBody(model, code);
  setContext({ character: ch.id, character_variant: code });
  track(player.visible ? 'character_change' : 'game_start', { character: ch.id, character_variant: code, mode: state.online ? 'online' : 'solo' });
  if (!player.visible) {
    // 첫 입장: 외곽 랜덤 위치에서 중심을 바라보며 등장
    player.position.copy(state.spawn);
    state.yaw = Math.atan2(-state.spawn.x, -state.spawn.z);
    player.rotation.y = state.yaw;
    state.dropT = 0;
    player.visible = true;
  }
  spawnGlow.visible = false;
  preview.clear(); previewKey = '';
  model.visible = true;
  body.visible = true;
  myLabel.textContent = myName();
  $('hudName').textContent = myName();
  if (state.online) {
    if (!peeked && !welcomed) showEnterFade(net ? net.ch : START_CH); // 처음 입장: 서버가 채널 모습을 알려줄 때까지 가림 (미리 받아 뒀으면 안 가림)
    connectOnline(ch);
  }
  $('select').classList.add('hidden');
  $('hud').classList.remove('hidden', 'selecting');
  $('changeBtn').classList.remove('on');
  $('chat').classList.remove('hidden');
  state.playing = true;
  setPlaying(true);
  applyGuide();
  applyJoy();
}

$('startBtn').addEventListener('click', startGame);

// 조작 가이드 켜기/끄기 (선택은 기억해 둠)
let guideOn = true;
try { guideOn = localStorage.getItem('guideOn2') !== '0'; } catch {} // 키 이름을 바꿔서 예전에 닫았던 사람도 한 번 다시 보이게
function applyGuide() {
  $('guide').classList.toggle('hidden', !guideOn || !state.playing);
  $('guideBtn').classList.toggle('off', guideOn); // 가이드가 열려 있으면 i를 흐리게, 닫혀 있으면 또렷하게 (눌러서 열 수 있다는 표시)
  $('guideBtn').title = guideOn ? '조작 방법 닫기' : '조작 방법 보기';
}
function setGuide(on) {
  guideOn = on;
  try { localStorage.setItem('guideOn2', on ? '1' : '0'); } catch {}
  applyGuide();
}
$('guideBtn').addEventListener('click', () => { setGuide(!guideOn); track('guide_toggle', { on: guideOn ? 'on' : 'off' }); });
// 소리: 배경음악(음표), 효과음(스피커) 버튼 따로. 짧게 누르면 켜기/끄기,
// PC는 마우스를 올리면, 폰은 길게 누르면 버튼 아래로 세로 볼륨 바가 나옴. 바를 0까지 내리면 꺼짐 (다음에 와도 기억)
function volumeControl(btn, { name, label, isOn, setOn, getVol, setVol }) {
  const wrap = document.createElement('div');
  wrap.className = 'vol-wrap';
  btn.replaceWith(wrap);
  wrap.appendChild(btn);
  const pop = document.createElement('div');
  pop.className = 'vol-pop';
  pop.innerHTML = '<div class="vol-box"><div class="vol-track"><div class="vol-fill"></div><div class="vol-knob"></div></div></div>';
  wrap.appendChild(pop);
  const bar = pop.querySelector('.vol-track');
  const fill = pop.querySelector('.vol-fill');
  const knob = pop.querySelector('.vol-knob');
  const apply = () => {
    const on = isOn() && getVol() > 0;
    const v = on ? getVol() : 0;
    btn.classList.toggle('muted', !on);
    btn.title = on ? `${label} 끄기` : `${label} 켜기`;
    btn.setAttribute('aria-label', btn.title);
    fill.style.height = `${v * 100}%`;
    knob.style.bottom = `${v * 100}%`;
  };
  let suppressClick = false, pressTimer = 0;
  btn.addEventListener('click', (e) => {
    if (suppressClick) { suppressClick = false; e.preventDefault(); return; }
    const on = isOn() && getVol() > 0;
    if (!on && getVol() <= 0) setVol(VOL_DEFAULT);
    setOn(!on); apply();
    track(`${name}_toggle`, { on: on ? 'off' : 'on' });
  });
  // 폰: 길게 누르면 볼륨 바 열기
  btn.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { suppressClick = true; wrap.classList.add('open'); }, 450);
  });
  const cancelPress = () => clearTimeout(pressTimer);
  btn.addEventListener('pointerup', cancelPress);
  btn.addEventListener('pointercancel', cancelPress);
  btn.addEventListener('pointerleave', cancelPress);
  btn.addEventListener('contextmenu', (e) => e.preventDefault()); // 길게 누를 때 메뉴 안 뜨게
  document.addEventListener('pointerdown', (e) => { if (!wrap.contains(e.target)) wrap.classList.remove('open'); });
  // 바 끌기
  let dragging = false;
  const setFromY = (y) => {
    const r = bar.getBoundingClientRect();
    let v = 1 - (y - r.top) / r.height;
    v = Math.max(0, Math.min(1, v));
    if (v < 0.03) v = 0;
    setVol(v);
    if (v > 0 && !isOn()) setOn(true);
    if (v === 0 && isOn()) setOn(false);
    apply();
  };
  pop.addEventListener('pointerdown', (e) => {
    dragging = true;
    wrap.classList.add('dragging');
    pop.setPointerCapture(e.pointerId);
    setFromY(e.clientY);
  });
  pop.addEventListener('pointermove', (e) => { if (dragging) setFromY(e.clientY); });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    wrap.classList.remove('dragging');
    track(`${name}_volume`, { volume: Math.round(getVol() * 100) });
  };
  pop.addEventListener('pointerup', end);
  pop.addEventListener('pointercancel', end);
  apply();
}
volumeControl($('soundBtn'), { name: 'sound', label: '효과음', isOn: isSoundOn, setOn: setSoundOn, getVol: getSfxVol, setVol: setSfxVol });
if (!BGM_ENABLED) $('bgmBtn').style.display = 'none'; // 배경음악 잠시 끔 (js/config.js)
volumeControl($('bgmBtn'), { name: 'bgm', label: '배경음악', isOn: isBgmOn, setOn: setBgmOn, getVol: getBgmVol, setVol: setBgmVol });
$('guideClose').addEventListener('click', () => setGuide(false));
// 옷걸이: 놀 때는 꾸미기 열기, 꾸미는 중에는 '이대로 시작'과 같음
$('changeBtn').addEventListener('click', () => {
  if ($('hud').classList.contains('selecting')) { if (!$('startBtn').disabled) startGame(); }
  else openSelect();
});

// ─────────────────────────────────────────────
// 입력 (마우스 / 터치)
//  마우스 왼쪽   : 짧게 클릭 → 그 자리로 이동
//                  꾹 누르기 → 눈 모으기(링 게이지) / 눈덩이를 들고 꾹 누르기 → 조준 + 파워(바) → 떼면 던지기
//  마우스 가운데 : 드래그로 카메라 회전
//  마우스 오른쪽 : 클릭한 곳으로 이동 (보조)
//  휠            : 줌
//  터치          : 왼쪽 클릭과 같음 + 한 손가락 드래그 카메라, 핀치 줌
// ─────────────────────────────────────────────
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let press = null;             // 지금 누르고 있는 버튼 정보
const pointers = new Map();   // 화면을 누르고 있는 포인터 (멀티터치용)
let pinchDist = 0;
const HOLD_DELAY = 0.2;  // 이보다 오래 누르면 '클릭'이 아니라 '꾹 누르기'
const cursor = { x: window.innerWidth / 2, y: window.innerHeight / 2, has: false }; // 마지막 마우스 위치

const canvas = renderer.domElement;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // 가운데 버튼 자동 스크롤 막기

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  cursor.x = e.clientX; cursor.y = e.clientY; cursor.has = true;
  if (pointers.size >= 2) {
    // 두 손가락: 핀치 줌. 하던 동작은 취소
    endAction(true);
    if (press?.kind === 'poke') cancelPoke();
    press = null;
    pinchDist = pinchLength();
    return;
  }
  if (!state.playing) return;
  if (state.talk) { if (e.button !== 1) advanceTalk(); return; } // 대화 중: 누르면 다음 / 닫기
  if (e.button !== 1 && getUpIfDown()) return; // 누워 있으면 클릭/터치로 일어나기 (가운데 버튼 카메라는 그대로)
  const touch = e.pointerType === 'touch';
  let kind;
  if (e.button === 1) kind = 'camera';
  else if (e.button === 2) kind = 'move';
  else if (!state.down && isOnMe(e.clientX, e.clientY)) { kind = 'poke'; startPoke(); } // 내 눈새를 누름 → "짹" (이동·눈 모으기보다 먼저)
  else kind = 'snow';
  press = { kind, touch, x: e.clientX, y: e.clientY, t: performance.now(), dragging: false, started: false };
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' || pointers.has(e.pointerId)) { cursor.x = e.clientX; cursor.y = e.clientY; cursor.has = true; }
  // 마우스를 눈무더기 위에 올리면 손가락 커서 (누를 수 있다는 표시)
  if (e.pointerType === 'mouse' && state.playing && !pointers.size) {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    canvas.style.cursor = (isOnMe(e.clientX, e.clientY) || snowPiles.pick(ndc, camera) || (!state.talk && snowman.pick(ndc, camera))) ? 'pointer' : '';
  }
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  prev.x = e.clientX; prev.y = e.clientY;

  if (pointers.size >= 2) {
    const d = pinchLength();
    if (pinchDist > 0) zoomCamera(pinchDist / d);
    pinchDist = d;
    return;
  }
  if (!press || !state.playing) return;
  if (!press.dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) {
    press.dragging = true;
    // 터치로 꾹 누르기 전에 끌면 → 카메라 회전으로 전환
    if (press.touch && press.kind === 'snow' && !press.started) press.kind = 'camera';
    if (press.touch && press.kind === 'poke') { cancelPoke(); press.kind = 'camera'; } // 내 눈새 위에서 끌어도 카메라 회전
  }
  if (press.kind === 'camera' && press.dragging) {
    state.camYaw -= dx * 0.006;
    state.camPitch = THREE.MathUtils.clamp(state.camPitch + dy * 0.004, CAM_PITCH_MIN, CAM_PITCH_MAX);
  }
});

function endPointer(e, cancelled) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  const p = press;
  press = null;
  if (!p || !state.playing) return;
  if (p.kind === 'poke') {
    if (cancelled) cancelPoke(); else endPoke();
  } else if (p.kind === 'snow') {
    if (p.started) endAction(cancelled);                        // 꾹 누르기 끝 → 던지기/모으기 취소
    else if (!cancelled && (!p.dragging || !p.touch)) moveTo(e.clientX, e.clientY); // 짧은 클릭 → 이동
  } else if (p.kind === 'move' && !p.dragging && !cancelled) {
    moveTo(e.clientX, e.clientY);
  }
}
canvas.addEventListener('pointerup', (e) => endPointer(e, false));
canvas.addEventListener('pointercancel', (e) => endPointer(e, true));

// ─────────────────────────────────────────────
// 내 눈새 누르기: 짧게 탭 → "짹" (톡), 오래 눌렀다 떼기 → "짹~" (꾹 눌렸다 띠용)
// 다른 사람에게도 보이고 들림 (서버가 'poke'를 전해줌)
// ─────────────────────────────────────────────
const pokeA = new THREE.Vector3(), pokeB = new THREE.Vector3(), pokeC = new THREE.Vector3();
function toScreen(v) { v.project(camera); return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, z: v.z }; }
// 화면의 (x, y)가 내 눈새 몸 위인지: 발~머리를 잇는 선에서 몸 두께(화면 픽셀)만큼 안쪽이면 OK
function isOnMe(x, y) {
  if (!state.playing || !player.visible) return false;
  const top = myTop();
  const r = Math.max(0.45, (state.dims?.rx || 0.4) * 1.05);
  const a = toScreen(pokeA.copy(player.position).setY(0.1));
  const b = toScreen(pokeB.copy(player.position).setY(top * 0.95));
  if (a.z > 1 || b.z > 1) return false;
  pokeC.set(Math.cos(state.camYaw), 0, -Math.sin(state.camYaw)).multiplyScalar(r).add(player.position).setY(top * 0.5);
  const c = toScreen(pokeC);
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const rad = Math.max(18, Math.hypot(c.x - mx, c.y - my)); // 폰에서 너무 작으면 누르기 어려워서 최소 18px
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L));
  return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)) <= rad;
}
// 다른 눈새 목소리 크기: 3m 안은 70%, 멀어질수록 작아져서 16m부터 안 들림
function voiceVolumeAt(at) {
  const d = at.distanceTo(player.position);
  return 0.7 * Math.max(0, Math.min(1, (16 - d) / 13));
}
let lastPokeAt = 0, pokeCombo = 0;
function startPoke() {
  pokePress(state);
  net?.send({ t: 'poke', p: 1 });
}
function endPoke() {
  const long = state.pokeHeld >= LONG_POKE;
  pokeRelease(state, long);
  const now = performance.now();
  pokeCombo = !long && now - lastPokeAt < 400 ? pokeCombo + 1 : 0; // 빠르게 연달아 누르면 조금씩 높아짐
  lastPokeAt = now;
  playChirp({ long, combo: pokeCombo });
  net?.send({ t: 'poke', p: 0, l: long ? 1 : 0, c: pokeCombo });
  count(long ? 'chirp_long' : 'chirp');
}
function cancelPoke() {
  pokeRelease(state, false, true);
  net?.send({ t: 'poke', p: 0, s: 1 });
}

// ─────────────────────────────────────────────
// 눈사람과 대화: 눈사람을 짧게 누르면(또는 가까이서 '말 걸기' 말풍선) 앞까지 걸어가서 말을 걺
// 대화 중엔 카메라가 둘을 옆에서 담고(투샷), 화면 아래 대사창에 한 글자씩. 누르면 다음 / 닫기
// ─────────────────────────────────────────────
const TALK_LINES = ['……'];                 // 눈사람 대사 (의미심장한 말줄임표)
const TALK_DOT_T = 0.28;                   // 점 하나 찍히는 간격 (초)
const TALK_R = SNOWMAN_BLOCK_R + 0.75;     // 말 거는 자리: 눈사람에서 이 거리
const TALK_NEAR = TALK_R + 1.0;            // 이보다 가까우면 걸어가지 않고 바로 대화
const TALK_HINT_R = 4.5;                   // 이 안에 들어오면 '말 걸기' 말풍선
const TALK_CAM_DIST = 5.6, TALK_CAM_H = 2.1, TALK_LOOK_H = 1.05; // 투샷 카메라 거리·높이, 바라보는 높이
const TALK_CAM_TURN = 0.38;                // 정옆에서 눈새 뒤쪽으로 돌리는 각도 (라디안)
const talkEl = $('talk'), talkText = $('talkText'), talkHint = $('talkHint');
state.talk = null;
state.talkPick = false;
let camEaseUntil = 0;
const snowmanDist = () => Math.hypot(player.position.x - SNOWMAN_POS.x, player.position.z - SNOWMAN_POS.z);
function goTalk() {
  if (!snowman.active || state.talk || !state.playing) return;
  state.pilePick = null;
  if (snowmanDist() <= TALK_NEAR) { state.target = null; startTalk(); return; }
  const ax = player.position.x - SNOWMAN_POS.x, az = player.position.z - SNOWMAN_POS.z, d = Math.hypot(ax, az) || 1;
  state.target = new THREE.Vector3(SNOWMAN_POS.x + ax / d * TALK_R, 0, SNOWMAN_POS.z + az / d * TALK_R);
  clampToWorld(state.target);
  state.talkPick = true;
  marker.material.color.set(0xf26b1d);
  marker.position.set(state.target.x, 0.02, state.target.z);
  marker.material.opacity = 1;
  marker.scale.setScalar(1.4);
}
function startTalk() {
  if (!snowman.active || state.talk) return;
  endAction(true);
  if (press?.kind === 'poke') cancelPoke();
  press = null;
  state.keys.clear(); state.target = null; state.talkPick = false;
  // 카메라는 지금 있는 쪽 옆으로 (반대편으로 휙 돌지 않게)
  const dx = SNOWMAN_POS.x - player.position.x, dz = SNOWMAN_POS.z - player.position.z;
  const cx = camera.position.x - player.position.x, cz = camera.position.z - player.position.z;
  const side = (dz * cx - dx * cz) >= 0 ? 1 : -1;
  state.talk = { line: 0, t: 0, shown: -1, side };
  talkText.textContent = '';
  talkEl.classList.remove('hidden', 'done');
  document.body.classList.add('talking');
  talkHint.classList.add('hidden');
  count('snowman_talks');
}
function talkDots(line) { return line.replace(/…/g, '...').length; } // 말줄임표는 점 3개씩 찍힘
function talkRender(line, n) { // 점 n개까지: 3개가 모이면 '…' 한 글자로
  let out = '', left = n;
  for (const ch of line) {
    if (ch === '…') { if (left >= 3) { out += '…'; left -= 3; } else { out += '.'.repeat(left); left = 0; break; } }
    else { if (left <= 0) break; out += ch; left -= 1; }
  }
  return out;
}
function advanceTalk() {
  const tk = state.talk;
  if (!tk) return;
  const line = TALK_LINES[tk.line];
  if (tk.shown < talkDots(line)) { tk.t = 1e3; return; }        // 아직 찍는 중이면 한 번에 다 보여 주기
  if (tk.line + 1 < TALK_LINES.length) { tk.line++; tk.t = 0; tk.shown = -1; talkEl.classList.remove('done'); return; }
  endTalk();
}
function endTalk() {
  if (!state.talk) return;
  state.talk = null;
  talkEl.classList.add('hidden');
  document.body.classList.remove('talking');
  camEaseUntil = performance.now() + 1200;
}
talkEl.addEventListener('pointerdown', (e) => { e.preventDefault(); advanceTalk(); });
talkHint.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); goTalk(); });
const talkHintPos = new THREE.Vector3();
function updateTalk(dt) {
  // 가까이 가면 눈사람 머리 위에 '말 걸기'
  const near = state.playing && snowman.active && !state.talk && !state.down && snowmanDist() < TALK_HINT_R;
  if (near) {
    talkHintPos.set(SNOWMAN_POS.x, 2.45, SNOWMAN_POS.z).project(camera);
    const vis = talkHintPos.z < 1 && Math.abs(talkHintPos.x) < 1 && Math.abs(talkHintPos.y) < 1;
    talkHint.classList.toggle('hidden', !vis);
    if (vis) talkHint.style.transform = `translate(${Math.round((talkHintPos.x * 0.5 + 0.5) * window.innerWidth)}px, ${Math.round((-talkHintPos.y * 0.5 + 0.5) * window.innerHeight)}px)`;
  } else talkHint.classList.add('hidden');

  const tk = state.talk;
  if (!tk) return;
  if (!state.playing || !snowman.active) { endTalk(); return; }
  // 서로 마주 봄
  const want = Math.atan2(SNOWMAN_POS.x - player.position.x, SNOWMAN_POS.z - player.position.z);
  state.yaw = angleLerp(state.yaw, want, Math.min(1, TURN_SPEED * dt));
  player.rotation.y = state.yaw;
  snowman.faceTo(player.position);
  // 점을 하나씩 (처음엔 카메라가 다가가는 동안 잠깐 뜸 들이기)
  tk.t += dt;
  const line = TALK_LINES[tk.line];
  const total = talkDots(line);
  const n = Math.max(0, Math.min(total, Math.floor((tk.t - (tk.line === 0 ? 0.5 : 0.15)) / TALK_DOT_T) + 1));
  if (n !== tk.shown) {
    tk.shown = n;
    talkText.textContent = talkRender(line, n);
    talkEl.classList.toggle('done', n >= total);
  }
}

function groundPointAt(x, y) {
  ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  return raycaster.ray.intersectPlane(groundPlane, hit) ? hit : null;
}

function moveTo(x, y) {
  // 눈무더기를 눌렀으면: 그 앞까지 걸어가서 도착하면 바로 눈덩이 집기
  ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  state.talkPick = false;
  if (snowman.pick(ndc, camera)) { goTalk(); return; } // 눈사람을 눌렀으면: 앞까지 걸어가서 말 걸기
  const pile = snowPiles.pick(ndc, camera);
  if (pile) {
    const away = tmpPile.set(player.position.x - pile.pos.x, 0, player.position.z - pile.pos.z);
    if (away.lengthSq() < 1e-4) away.set(0, 0, 1);
    away.normalize().multiplyScalar(pickReach(pile));
    state.target = new THREE.Vector3(pile.pos.x + away.x, 0, pile.pos.z + away.z);
    clampToWorld(state.target);
    state.pilePick = pile;
    marker.material.color.set(0x3a8ee6);
    marker.position.set(pile.pos.x, 0.02, pile.pos.z);
    marker.material.opacity = 1;
    marker.scale.setScalar(2.2);
    if (Math.hypot(state.target.x - player.position.x, state.target.z - player.position.z) < 0.08) arriveAtPile();
    return;
  }
  state.pilePick = null;
  const hit = groundPointAt(x, y);
  if (!hit) return;
  clampToWorld(hit);
  state.target = hit;
  marker.material.color.set(0xf26b1d);
  marker.position.set(hit.x, 0.02, hit.z);
  marker.material.opacity = 1;
  marker.scale.setScalar(1.4);
}

// ─────────────────────────────────────────────
// 눈 모으기 / 조준 / 던지기
// ─────────────────────────────────────────────
const THROW_MIN = 3;   // 파워 0일 때 거리
const THROW_MAX = 12;  // 파워 MAX일 때 거리 (너무 멀지 않게)
const POWER_TIME = 1;  // 1초 누르면 파워 MAX

// 왼쪽 버튼을 누르기 시작
function beginSnowAction() {
  if (state.hasBall) {
    state.aiming = true;
    state.power = 0;
    $('power').classList.remove('hidden');
  } else {
    if (campfire.inMeltZone(player.position)) return; // 눈 녹은 땅에서는 모을 눈이 없음
    state.wantGather = true;   // 가만히 있으면 모으기 시작
    state.target = null;       // 오른쪽 클릭 이동 중이었다면 멈춤
  }
}
// 왼쪽 버튼을 뗌
function endAction(cancelled) {
  if (state.aiming) {
    if (cancelled) { state.aiming = false; $('power').classList.add('hidden'); hideAim(); }
    else throwNow();
  }
  cancelGather();
}

function cancelGather() {
  state.packTimer = 0;
  state.wantGather = false;
  state.gathering = false;
  state.gather = 0;
  $('ring').classList.add('hidden');
}
const tmpPile = new THREE.Vector3();
// 눈무더기 앞에 도착: 모으는 동작·시간 없이 바로 눈덩이를 손에
function arriveAtPile() {
  const pile = state.pilePick;
  state.pilePick = null;
  if (!pile || !pile.up || state.hasBall || !state.playing || state.down) return; // 그새 누가 먼저 집었으면 그냥 멈춤
  if (Math.hypot(pile.pos.x - player.position.x, pile.pos.z - player.position.z) > pickReach(pile) + 0.4) return;
  if (!snowPiles.take(pile.id)) return;
  net?.send({ t: 'take', id: pile.id }); // 서버가 모두에게 '사라짐'을 알림
  state.yaw = Math.atan2(pile.pos.x - player.position.x, pile.pos.z - player.position.z); // 더미 쪽을 보고
  player.rotation.y = state.yaw;
  finishGather();
  playPackDone();
  count('pile_pickups');
}
function finishGather() {
  state.wantGather = false;
  state.gathering = false;
  state.gather = 1;
  state.hasBall = true;
  handBall.visible = true;
  handBall.scale.setScalar(0.01);
  if (state.ab.twoBalls) { state.ball2 = true; handBall2.visible = true; handBall2.scale.setScalar(0.01); } // 양손 능력: 양손에 하나씩
  $('ring').classList.add('hidden');
}

// 조준 방향: 마우스(손가락)가 가리키는 땅 쪽. 없으면 바라보는 방향
const aimDir = new THREE.Vector3();
function updateAimDir() {
  const hit = cursor.has ? groundPointAt(cursor.x, cursor.y) : null;
  if (hit) {
    aimDir.set(hit.x - player.position.x, 0, hit.z - player.position.z);
    if (aimDir.lengthSq() > 0.04) { aimDir.normalize(); return; }
  }
  aimDir.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));
}

const handWorld = new THREE.Vector3();
const throwHand = () => (state.ball2 ? handBall2 : handBall); // 이번에 던질 손
function landingPoint(out) {
  const dist = THROW_MIN + (THROW_MAX - THROW_MIN) * state.power;
  return out.copy(player.position).addScaledVector(aimDir, dist).setY(0);
}

function throwNow() {
  updateAimDir();
  state.yaw = Math.atan2(aimDir.x, aimDir.z);
  player.rotation.y = state.yaw;
  player.updateMatrixWorld(true);
  const hand = throwHand();
  hand.getWorldPosition(handWorld);
  const target = landingPoint(new THREE.Vector3());
  const velocity = solveThrow(handWorld, target);
  snowballs.throwBall({ from: handWorld, velocity, size: state.ballSize });
  count('throws');
  net?.send({ t: 'throw', fx: handWorld.x, fy: handWorld.y, fz: handWorld.z, vx: velocity.x, vy: velocity.y, vz: velocity.z });
  state.throwSide = state.ball2 ? -1 : 1; // 양손 능력 첫 번째는 왼손 모션, 두 번째(와 다른 눈새)는 오른손 모션
  if (state.ball2) { state.ball2 = false; handBall2.visible = false; } // 양손 능력: 왼손 것 먼저, 오른손 것은 남음
  else { state.hasBall = false; handBall.visible = false; }
  state.aiming = false;
  state.power = 0;
  state.throwT = 0;
  $('power').classList.add('hidden');
  hideAim();
}

// 조준선 (점선 포물선) + 떨어질 자리 표시
const AIM_POINTS = 28;
const aimLine = new THREE.Line(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(AIM_POINTS * 3), 3)),
  new THREE.LineDashedMaterial({ color: 0x3a8ee6, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.9 })
);
aimLine.frustumCulled = false;
aimLine.visible = false;
scene.add(aimLine);
const aimRing = new THREE.Mesh(
  new THREE.RingGeometry(0.3, 0.42, 40),
  new THREE.MeshBasicMaterial({ color: 0x3a8ee6, transparent: true, opacity: 0.85, depthWrite: false })
);
aimRing.rotation.x = -Math.PI / 2;
aimRing.visible = false;
scene.add(aimRing);
function hideAim() { aimLine.visible = false; aimRing.visible = false; }

const aimTarget = new THREE.Vector3();
function updateAimPreview() {
  if (!state.aiming) return;
  player.updateMatrixWorld(true);
  throwHand().getWorldPosition(handWorld);
  landingPoint(aimTarget);
  const v = solveThrow(handWorld, aimTarget);
  const flight = 0.35 + Math.hypot(aimTarget.x - handWorld.x, aimTarget.z - handWorld.z) / 18;
  const arr = aimLine.geometry.attributes.position.array;
  for (let i = 0; i < AIM_POINTS; i++) {
    const t = (i / (AIM_POINTS - 1)) * flight;
    arr[i * 3] = handWorld.x + v.x * t;
    arr[i * 3 + 1] = Math.max(0.02, handWorld.y + v.y * t - 0.5 * GRAVITY * t * t);
    arr[i * 3 + 2] = handWorld.z + v.z * t;
  }
  aimLine.geometry.attributes.position.needsUpdate = true;
  aimLine.computeLineDistances();
  aimLine.visible = true;
  aimRing.position.set(aimTarget.x, 0.025, aimTarget.z);
  aimRing.visible = true;
}

// ─────────────────────────────────────────────
// 조이스틱 (기본 왼쪽 아래). 끄는 방향 = 화면 기준 이동 방향, 끈 거리 = 속도
// 설정(보이기·좌우·크기·가운데 무시 범위·누른 자리에 생기기)은 js/settings.js
// ─────────────────────────────────────────────
const joyEl = $('joy'), joyKnob = joyEl.querySelector('.joy-knob');
joyEl.querySelector('.joy-base').innerHTML = circleSVG(40, 2, 'joy-base-svg');
joyKnob.innerHTML = circleSVG(18, 2, 'joy-knob-svg');
let joyDrag = null;
const isTouchScreen = () => matchMedia('(pointer: coarse)').matches;
function applyJoy() {
  const js = getSettings().joystick;
  const show = state.playing && (js.show === 'on' || (js.show === 'touch' && isTouchScreen()));
  joyEl.classList.toggle('hidden', !show);
  joyEl.classList.toggle('right', js.side === 'right');
  joyEl.style.setProperty('--joy-scale', js.size);
  joyEl.classList.toggle('zone', !!js.floating);
  document.body.classList.toggle('has-joy', show && js.side === 'left');
  if (!show) endJoy();
}
onSettings(applyJoy);
function joyMove(e) {
  const r = joyEl.querySelector('.joy-base').getBoundingClientRect();
  const R = r.width / 2;
  const cx = joyDrag.cx, cy = joyDrag.cy;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  let d = Math.hypot(dx, dy);
  if (d > R) { dx *= R / d; dy *= R / d; d = R; }
  // 손잡이는 도트 칸에 맞춰 움직임
  const fp = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fp')) || 1;
  const unit = fp * 2 * getSettings().joystick.size;
  joyKnob.style.transform = `translate(calc(-50% + ${Math.round(dx / unit) * unit}px), calc(-50% + ${Math.round(dy / unit) * unit}px))`;
  const m = Math.min(1, d / R), dz = getSettings().joystick.deadZone;
  if (m < dz) { state.joy = null; return; }
  const k = (m - dz) / (1 - dz) / (d || 1);
  state.joy = { x: dx * k, y: -dy * k }; // 위로 끌면 앞으로
  state.target = null; state.pilePick = null; state.talkPick = false; // 클릭 목적지는 취소
}
function endJoy() {
  joyDrag = null;
  state.joy = null;
  joyKnob.style.transform = '';
  joyEl.classList.remove('active', 'floating');
  joyEl.style.removeProperty('--joy-x');
  joyEl.style.removeProperty('--joy-y');
}
joyEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  joyEl.setPointerCapture(e.pointerId);
  const base = joyEl.querySelector('.joy-base').getBoundingClientRect();
  let cx = base.left + base.width / 2, cy = base.top + base.height / 2;
  if (getSettings().joystick.floating) { // 누른 자리로 조이스틱을 옮김
    const er = joyEl.getBoundingClientRect();
    joyEl.classList.add('floating');
    joyEl.style.setProperty('--joy-x', `${e.clientX - er.left}px`);
    joyEl.style.setProperty('--joy-y', `${e.clientY - er.top}px`);
    cx = e.clientX; cy = e.clientY;
  }
  joyDrag = { id: e.pointerId, cx, cy };
  joyEl.classList.add('active');
  joyMove(e);
});
joyEl.addEventListener('pointermove', (e) => { if (joyDrag && e.pointerId === joyDrag.id) joyMove(e); });
joyEl.addEventListener('pointerup', (e) => { if (joyDrag && e.pointerId === joyDrag.id) endJoy(); });
joyEl.addEventListener('pointercancel', endJoy);
joyEl.addEventListener('contextmenu', (e) => e.preventDefault());

// 도트 아이콘 채우기 (조작 가이드 그림 포함)
mountIcons();

// 꾸미기 창: 패널 바깥 빈 화면을 끌면 카메라가 눈새 둘레를 돎 (좌우: 회전, 위아래: 높이)
// 패널(탭·카드·버튼) 위에서는 원래대로 누르기만
let selYaw = 0, selTilt = 0.42, selDrag = null;
{
  const selEl = $('select');
  selEl.addEventListener('pointerdown', (e) => {
    if (e.target !== selEl) return;
    selDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    selEl.setPointerCapture(e.pointerId);
    selEl.classList.add('dragging');
  });
  selEl.addEventListener('pointermove', (e) => {
    if (!selDrag || e.pointerId !== selDrag.id) return;
    selYaw -= (e.clientX - selDrag.x) * 0.008;
    selTilt = THREE.MathUtils.clamp(selTilt + (e.clientY - selDrag.y) * 0.004, 0.05, 1.1);
    selDrag.x = e.clientX; selDrag.y = e.clientY;
  });
  const endSel = (e) => { if (selDrag && e.pointerId === selDrag.id) { selDrag = null; selEl.classList.remove('dragging'); } };
  selEl.addEventListener('pointerup', endSel);
  selEl.addEventListener('pointercancel', endSel);
}

// 마우스 휠: 줌
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (state.playing) zoomCamera(Math.exp(e.deltaY * 0.001));
}, { passive: false });

function pinchLength() {
  const [a, b] = [...pointers.values()];
  return b ? Math.hypot(a.x - b.x, a.y - b.y) || 1 : 1;
}
function zoomCamera(factor) {
  state.camDist = THREE.MathUtils.clamp(state.camDist * factor, CAM_DIST_MIN, CAM_DIST_MAX);
}

// ─────────────────────────────────────────────
// 입력: 방향키 / WASD, 스페이스(= 내 눈새 누르기: "짹" / 길게 "짹~")
// ─────────────────────────────────────────────
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};
let spaceDown = false;
window.addEventListener('keydown', (e) => {
  if (e.target?.closest?.('input, textarea')) return; // 닉네임·채팅 입력 중
  if (state.talk) { // 대화 중: 스페이스·엔터로 다음 / 닫기, Esc는 바로 닫기. 방향키는 무시
    if (e.code === 'Escape') { e.preventDefault(); endTalk(); }
    else if ((e.code === 'Space' || e.key === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && !e.isComposing) { e.preventDefault(); advanceTalk(); }
    else if (KEYMAP[e.code]) e.preventDefault();
    return;
  }
  if ((e.key === 'Enter' || e.code === 'NumpadEnter') && state.playing && !e.isComposing) {
    e.preventDefault();
    chat.focus(); // Enter = 채팅 입력
    return;
  }
  if (e.code === 'Space' && state.playing) {
    e.preventDefault();
    if (e.repeat || spaceDown) return;
    if (getUpIfDown()) return;
    if (press?.kind === 'poke' || state.pokeHold) return; // 마우스로 누르는 중
    spaceDown = true;
    startPoke(); // 스페이스 = 내 눈새 누르기 (짧게 "짹", 길게 "짹~"). 2026-11-23 요청: 눈 모으기·던지기 대신
    return;
  }
  const k = KEYMAP[e.code];
  if (k && !state.playing && e.code.startsWith('Arrow') && moveLookSelection(k, e)) return; // 선택창: 방향키만 (WASD는 닉네임 입력용)
  if (!k || !state.playing) return;
  e.preventDefault();
  if (!e.repeat) getUpIfDown();
  state.keys.add(k);
  state.target = null; // 키보드를 쓰면 클릭 목적지는 취소
  state.pilePick = null;
  state.talkPick = false;
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    if (spaceDown && state.playing && state.pokeHold) endPoke();
    spaceDown = false;
    return;
  }
  const k = KEYMAP[e.code];
  if (k) state.keys.delete(k);
});
window.addEventListener('blur', () => { state.keys.clear(); if (spaceDown) { spaceDown = false; if (state.pokeHold) cancelPoke(); } });

function clampToWorld(v) {
  const max = WORLD_RADIUS - 0.8;
  const d = Math.hypot(v.x, v.z);
  if (d > max) { v.x *= max / d; v.z *= max / d; }
  v.y = 0;
  campfire.pushOut(v); // 한가운데 모닥불 안으로는 못 들어감
  snowman?.pushOut(v); // 채널 1 눈사람도 뚫고 못 지나감
  return v;
}

// ─────────────────────────────────────────────
// 업데이트
// ─────────────────────────────────────────────
const tmp = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();
const tmpFocus = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();

function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function placeOverHead(el, height) {
  tmp.copy(player.position).setY(height).project(camera);
  el.style.left = `${(tmp.x * 0.5 + 0.5) * window.innerWidth}px`;
  el.style.top = `${(-tmp.y * 0.5 + 0.5) * window.innerHeight}px`;
}

function updateSnowAction(dt) {
  // 왼쪽 버튼을 움직이지 않고 꾹 누르면 눈덩이 동작 시작
  // (마우스는 움직이면서 눌러도 OK. 터치는 끌면 카메라 회전이라 제외)
  if (press && press.kind === 'snow' && !press.started && (!press.dragging || !press.touch) &&
      performance.now() - press.t > HOLD_DELAY * 1000) {
    press.started = true;
    beginSnowAction();
  }
  // 모닥불 가까이(눈 녹은 땅): 손에 든 눈덩이가 녹아 없어지고, 모으던 것도 멈춤
  if (state.playing && campfire.inMeltZone(player.position)) {
    if (state.wantGather) cancelGather();
    if (state.hasBall) {
      if (state.aiming) { state.aiming = false; $('power').classList.add('hidden'); hideAim(); }
      state.hasBall = false; state.ball2 = false;
      state.gather = 0;
      handBall.visible = false; handBall2.visible = false;
    }
  }
  // 눈 모으기: 누르고 있고, 가만히 서 있을 때만 차오름
  if (state.wantGather && !state.hasBall) {
    const still = !dirInput() && !state.target;
    if (still && !state.gathering) {
      state.gathering = true;
      $('ring').classList.remove('hidden');
    }
    if (state.gathering && still) {
      state.gather = Math.min(1, state.gather + dt / GATHER_TIME);
      // 꾹꾹 뭉치는 소리: 약 0.25초마다 (박자를 조금씩 흔듦)
      state.packTimer = (state.packTimer ?? 0) - dt;
      if (state.packTimer <= 0 && state.gather < 0.9) { playPack(); state.packTimer = 0.22 + Math.random() * 0.1; }
      if (state.gather >= 1) { finishGather(); playPackDone(); }
    }
    state.gatherPaused = !still;
  }
  if (!$('ring').classList.contains('hidden')) {
    $('ringFill').style.width = `${Math.round(state.gather * 20) * 5}%`; // 5% 단위로 끊어서 (도트 게이지처럼 한 칸씩)
    $('ring').classList.toggle('paused', !!state.gatherPaused);
    placeOverHead($('ring'), myTop() + 0.35);
  }

  // 조준 + 파워
  if (state.aiming) {
    state.power = Math.min(1, state.power + dt / POWER_TIME);
    $('powerFill').style.width = `${Math.round(state.power * 20) * 5}%`; // 5% 단위 (도트 게이지)
    $('power').classList.toggle('max', state.power >= 1);
    placeOverHead($('power'), myTop() + 0.45);
    updateAimDir();
    if (!dirInput() && !state.target) {
      state.yaw = angleLerp(state.yaw, Math.atan2(aimDir.x, aimDir.z), Math.min(1, dt * 14));
      player.rotation.y = state.yaw;
    }
    updateAimPreview();
  }
  for (const hb of [handBall, handBall2]) {
    if (hb.visible && hb.scale.x < state.ballSize) hb.scale.setScalar(Math.min(state.ballSize, hb.scale.x + dt * 6 * state.ballSize));
  }
}

// 방향 입력 중인지 (키보드 또는 조이스틱)
const dirInput = () => state.keys.size > 0 || !!state.joy;

function updatePlayer(dt) {
  const move = new THREE.Vector3();

  if (state.playing && !state.talk && !state.gathering && !state.down && performance.now() > state.risingUntil) { // 모으는 동안엔 멈춤 (방향키를 누르면 모으기가 잠시 멈춤)
    // 조이스틱: 화면 기준 방향, 끈 만큼 빠르게 (0~1)
    if (state.joy) {
      forward.set(-Math.sin(state.camYaw), 0, -Math.cos(state.camYaw));
      right.set(Math.cos(state.camYaw), 0, -Math.sin(state.camYaw));
      move.addScaledVector(forward, state.joy.y).addScaledVector(right, state.joy.x);
    } else if (state.keys.size) { // 방향키: 화면 기준 위/아래/좌/우
      forward.set(-Math.sin(state.camYaw), 0, -Math.cos(state.camYaw));
      right.set(Math.cos(state.camYaw), 0, -Math.sin(state.camYaw));
      if (state.keys.has('up')) move.add(forward);
      if (state.keys.has('down')) move.sub(forward);
      if (state.keys.has('right')) move.add(right);
      if (state.keys.has('left')) move.sub(right);
    } else if (state.target) {
      tmp.subVectors(state.target, player.position).setY(0);
      const dist = tmp.length();
      if (dist < 0.08) {
        state.target = null;
        if (state.pilePick) arriveAtPile();
        else if (state.talkPick) startTalk();
      } else {
        move.copy(tmp).divideScalar(dist);
        if (dist < moveSpeed() * dt) move.multiplyScalar(dist / (moveSpeed() * dt));
      }
    }
  }

  const moving = move.lengthSq() > 1e-6;
  if (moving) {
    const len = Math.min(move.length(), 1);
    const dir = move.clone().normalize();
    // 모닥불(한가운데)·눈사람(옆)에 막히면: 클릭으로 가는 중엔 둘레를 따라 돌아가고, 방향키면 그쪽으로만 안 움직임
    const blockers = [];
    if (campfire.active) blockers.push([0, 0, FIRE_BLOCK_R]);
    if (snowman?.active) blockers.push([SNOWMAN_POS.x, SNOWMAN_POS.z, SNOWMAN_BLOCK_R]);
    const step = moveSpeed() * len * dt;
    for (const [cx, cz, blockR] of blockers) {
      const px = player.position.x - cx, pz = player.position.z - cz;
      const nx = px + dir.x * step, nz = pz + dir.z * step;
      const d = Math.hypot(px, pz);
      if (Math.hypot(nx, nz) < blockR + 0.02 && d > 1e-4) {
        const ux = px / d, uz = pz / d; // 장애물 바깥쪽 방향
        const inward = dir.x * ux + dir.z * uz;
        if (inward < 0) {
          if (state.target && !dirInput()) {
            const side = (dir.x * -uz + dir.z * ux) >= 0 ? 1 : -1;
            dir.set(-uz * side, 0, ux * side);
          } else {
            dir.x -= ux * inward; dir.z -= uz * inward;
          }
        }
      }
    }
    player.position.addScaledVector(dir, moveSpeed() * len * dt);
    clampToWorld(player.position);
    const want = Math.atan2(dir.x, dir.z);
    state.yaw = angleLerp(state.yaw, want, Math.min(1, TURN_SPEED * dt));
    player.rotation.y = state.yaw;
  }

  state.fallTarget = state.down ? 1 : 0;
  if (state.down) state.fallDir = state.down.dir;
  animateBody(body, state, dt, moving, state.gathering);
  if (landedCheck(state) && state.playing) imprints.add(player.position, state.yaw, state.fallDir, state.model);
  const side = stepCheck(state);
  if (side && state.playing) { footprints.add(player.position, state.yaw, side, state.ab.feet); playStep(1, player.position); } // 매 발 짧고 가볍게 (작은 강아지 발걸음 느낌)
}

// ─────────────────────────────────────────────
// 눈덩이에 맞기: 내 눈새는 내 컴퓨터가 판정 (다른 사람 화면에는 상태로 전해짐)
// 뒤에서 맞으면 앞으로, 앞에서 맞으면 뒤로 쓰러지고, 아무 조작이나 하면 일어남
// 일어난 뒤 1초 동안은 맞아도 안 쓰러짐
// ─────────────────────────────────────────────
// 맞는 범위: 몸 크기에 맞춘 원통 (예전 눈새는 반지름 0.62, 높이 1.55 그대로). 큰 눈덩이 능력 눈덩이는 범위가 더 넓음
const MIN_DOWN_TIME = 500; // 맞고 쓰러진 뒤 일어날 수 없는 시간 (ms)
const GETUP_TIME = 450, IMMUNE_TIME = 1000; // ms
state.down = null;
state.risingUntil = 0;
state.immuneUntil = 0;
function hitsBody(pos, at, dims, ball) {
  const shape = hitShape(dims), extra = hitExtraOf(ball.size || 1);
  return pos.y < shape.h + extra && Math.hypot(pos.x - at.x, pos.z - at.z) < shape.r + extra;
}
function checkSnowballHits() {
  const now = performance.now();
  snowballs.hitTest((ball, pos) => {
    if (campfire.hitsBall(pos)) return true; // 모닥불에 닿으면 부서짐
    if (snowman?.hitsBall(pos)) { // 눈사람에 맞으면 부서지고 눈사람이 살짝 흔들림
      if (ball.owner === 'me') count('snowman_hits');
      return true;
    }
    // 내가 맞음 (내 공은 제외)
    // 모닥불 갈색 흙바닥에 서 있으면 아무도 안 맞음: 공은 부서지지 않고 그냥 지나감
    if (ball.owner !== 'me' && state.playing && player.visible && !campfire.inSafeZone(player.position) && hitsBody(pos, player.position, state.dims, ball)) {
      tryKnockDown(fallDirFor(ball.velocity, state.yaw));
      return true;
    }
    // 다른 사람이 맞음: 눈덩이가 부서지고, 내가 던진 공이면 맞은 사람에게 알려줌 (그 사람이 쓰러짐)
    for (const r of remotes.map.values()) {
      if (String(r.id) === ball.owner || campfire.inSafeZone(r.root.position) || !hitsBody(pos, r.root.position, r.model?.userData.dims, ball)) continue;
      if (r.sel) return true; // 눈새 고르는 중(하얀 모습): 눈사람처럼 눈덩이만 부서지고 안 쓰러짐
      if (ball.owner === 'me') count('hits_given');
      if (ball.owner === 'me') net?.send({ t: 'hit', id: r.id, d: fallDirFor(ball.velocity, r.yaw) > 0 ? 1 : 2 });
      return true;
    }
    return false;
  });
}
// 공이 날아가는 방향과 바라보는 방향이 같으면 뒤에서 맞은 것 → 앞으로(1), 아니면 뒤로(-1)
function fallDirFor(velocity, yaw) {
  return velocity.x * Math.sin(yaw) + velocity.z * Math.cos(yaw) > 0 ? 1 : -1;
}
function tryKnockDown(dir) {
  if (!state.playing || state.down || performance.now() < state.immuneUntil) return;
  if (campfire.inSafeZone(player.position)) return; // 갈색 흙바닥 위에서는 안 쓰러짐
  knockDown(dir);
}
function knockDown(dir) {
  count('times_hit');
  playChirp({ ouch: true }); // 맞아서 "삐융"
  endAction(true);
  if (press?.kind === 'poke') { cancelPoke(); press = null; }
  if (spaceDown) { if (state.pokeHold) cancelPoke(); spaceDown = false; }
  state.target = null; state.talkPick = false;
  state.down = { dir, until: performance.now() + MIN_DOWN_TIME }; // 최소 0.5초는 강제로 누워 있음
  state.dropT = 1;
}
// 누워 있을 때 조작하면 일어남. true를 돌려주면 그 입력은 일어나는 데만 씀
function getUpIfDown() {
  if (!state.down) return false;
  if (performance.now() < state.down.until) return true; // 아직 강제로 누워 있는 시간: 입력은 무시
  state.down = null;
  const now = performance.now();
  state.risingUntil = now + GETUP_TIME;
  state.immuneUntil = now + GETUP_TIME + IMMUNE_TIME;
  return true;
}

function updateCamera(dt, time) {
  const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), state.camYaw);
  // 선택 창이 열려 있으면 창 위 빈 화면 가운데에 눈새가 오도록 화면을 위로 밀어 그림 (부드럽게)
  const W = window.innerWidth, H = window.innerHeight;
  const panel = document.querySelector('.select-panel');
  const selecting = !state.playing && panel && !$('select').classList.contains('hidden');
  const top = selecting ? Math.max(H * 0.22, panel.getBoundingClientRect().top - 8)
    : state.talk ? Math.max(H * 0.5, talkEl.getBoundingClientRect().top - 8) : H; // 대화 중: 대사창 위 빈 화면 가운데에 둘이 오게
  viewShift += ((H - top) / 2 - viewShift) * (1 - Math.exp(-dt * 6));
  if (viewShift > 0.5) camera.setViewOffset(W, H, 0, viewShift, W, H);
  else if (camera.view && camera.view.enabled) camera.clearViewOffset();

  if (state.playing && state.talk) {
    // 투샷: 눈새와 눈사람을 잇는 선의 옆에서 둘을 함께 담음. 말하는 눈사람 얼굴이 보이게 눈새 뒤쪽으로 조금 돌림
    rotArrows.visible = false;
    const sx = SNOWMAN_POS.x, sz = SNOWMAN_POS.z;
    const dx = sx - player.position.x, dz = sz - player.position.z, len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;                    // 눈새 → 눈사람
    const side = state.talk.side;                           // 대화 시작할 때 카메라가 있던 쪽 (휙 돌지 않게)
    const a = TALK_CAM_TURN;
    const px = (uz * side) * Math.cos(a) - ux * Math.sin(a), pz = (-ux * side) * Math.cos(a) - uz * Math.sin(a);
    const dist = Math.max(TALK_CAM_DIST, len * 2.4);
    tmp.set((player.position.x + sx) / 2, 0, (player.position.z + sz) / 2);
    camPos.set(tmp.x + px * dist, TALK_CAM_H, tmp.z + pz * dist);
    const k = 1 - Math.exp(-dt * 3);
    camera.position.lerp(camPos, k);
    lookAt.lerp(tmp.setY(TALK_LOOK_H), k);
  } else if (state.playing) {
    rotArrows.visible = false;
    camTarget.copy(player.position);
    camPos.set(0, Math.sin(state.camPitch), Math.cos(state.camPitch))
      .multiplyScalar(state.camDist).applyQuaternion(yawQ).add(camTarget);
    const k = 1 - Math.exp(-dt * (performance.now() < camEaseUntil ? 3 : 10)); // 대화가 끝난 직후엔 천천히 원래 시점으로
    camera.position.lerp(camPos, k);
    lookAt.lerp(tmp.copy(camTarget).setY(0.6), k);
  } else {
    // 선택 화면: 내 눈새(처음엔 스폰 지점, 플레이 중엔 지금 서 있는 곳)을 보여줌.
    // 게임 중 변경이면 카메라가 내 눈새 쪽으로 다가가고, 내 눈새 자리에서 바로 바뀜
    const anchor = player.visible ? player.position : state.spawn;
    const frac = Math.min(1, top / H);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = THREE.MathUtils.clamp(CHAR_HEIGHT / (2 * tanHalf * 0.36 * frac), 4, 16);
    const a = state.camYaw + selYaw; // 꾸미기 창에서 끌어 돌린 만큼 더해서
    preview.position.set(anchor.x, 0, anchor.z);
    rotArrows.position.set(anchor.x, 0, anchor.z);
    camPos.set(anchor.x + Math.sin(a) * dist, CHAR_HEIGHT * 0.5 + dist * selTilt, anchor.z + Math.cos(a) * dist);
    const k = 1 - Math.exp(-dt * 4);
    camera.position.lerp(camPos, k);
    lookAt.lerp(tmp.set(anchor.x, CHAR_HEIGHT * 0.5, anchor.z), k);
    // 바닥 화살표는 실제 카메라 위치를 따라 돌림 → 카메라가 부드럽게 따라오는 중에도 늘 화면 좌우에
    rotArrows.rotation.y = Math.atan2(camera.position.x - anchor.x, camera.position.z - anchor.z);
    // 미리보기가 떠 있는 동안은 원래 몸은 숨김 (같은 자리에서 바뀌는 것처럼)
    // (불러둔 모델은 다른 플레이어 표시에도 복제해 쓰니 모델 자체는 건드리지 않고, 내 몸 그룹만 숨김)
    body.visible = preview.children.length === 0;
    rotArrows.visible = selecting;
    // 반측면(약 45°)을 보여줌 → 옆에 있는 눈 색이 보이게. 아주 살짝만 흔들고, 바뀔 때 폴짝
    preview.rotation.y = state.camYaw + 0.8 + Math.sin(time * 0.7) * (selDrag ? 0 : 0.1); // 끄는 동안은 흔들지 않음
    previewPopT += dt;
    const u = Math.min(1, previewPopT / 0.35);
    preview.position.y = Math.sin(Math.PI * u) * 0.25;
    preview.scale.setScalar(1 + Math.sin(Math.PI * u) * 0.06);
  }
  camera.lookAt(lookAt);

  // 그림자 카메라가 캐릭터를 따라다니게
  const focus = player.visible ? player.position : state.spawn;
  sun.position.copy(focus).add(SUN_OFFSET);
  sun.target.position.copy(focus);
}

function updateEffects(dt, time) {
  // 눈 내리기 (카메라 주변에서 반복)
  const p = snowPos;
  // 카메라와 내 눈새 사이(화면에 보이는 곳)를 중심으로 내림
  const cx = camera.position.x * 0.4 + lookAt.x * 0.6, cz = camera.position.z * 0.4 + lookAt.z * 0.6;
  for (let i = 0; i < SNOW_COUNT; i++) {
    const ix = i * 3;
    p[ix + 1] -= dt * (0.8 + (i % 7) * 0.12);
    p[ix] += Math.sin(time * 0.7 + i) * dt * 0.15;
    // 카메라가 움직여도 늘 주변에 고르게: 범위를 벗어난 송이는 반대편으로 옮김
    const hx = p[ix] - cx, hz = p[ix + 2] - cz;
    if (hx > SNOW_AREA / 2) p[ix] -= SNOW_AREA; else if (hx < -SNOW_AREA / 2) p[ix] += SNOW_AREA;
    if (hz > SNOW_AREA / 2) p[ix + 2] -= SNOW_AREA; else if (hz < -SNOW_AREA / 2) p[ix + 2] += SNOW_AREA;
    if (p[ix + 1] < 0) {
      p[ix + 1] = SNOW_TOP + Math.random() * 2;
      p[ix] = cx + (Math.random() - 0.5) * SNOW_AREA;
      p[ix + 2] = cz + (Math.random() - 0.5) * SNOW_AREA;
    }
  }
  snowGeo.attributes.offset.needsUpdate = true;

  if (marker.material.opacity > 0) {
    marker.material.opacity = Math.max(0, marker.material.opacity - dt * (state.target ? 0.4 : 2.5));
    marker.scale.setScalar(Math.max(1, marker.scale.x - dt * 2));
  }
  spawnGlow.scale.setScalar(1 + Math.sin(time * 3) * 0.12);
}

const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;
  updateSnowAction(dt);
  updatePlayer(dt);
  snowballs.update(dt);
  checkSnowballHits();
  remotes.update_frame(dt);
  // 다른 사람 발자국 (소리는 가까이 있을 때만 작게)
  for (const r of remotes.map.values()) {
    if (landedCheck(r.anim)) imprints.add(r.root.position, r.yaw, r.anim.fallDir, r.model);
    const side = stepCheck(r.anim);
    if (!side) continue;
    footprints.add(r.root.position, r.yaw, side, abilityOf(r.char).feet);
    const d = r.root.position.distanceTo(player.visible ? player.position : camera.position);
    playStep(Math.max(0, 1 - d / 9) * 0.45, r.root.position);
  }
  footprints.update(dt);
  snowPiles.update(dt, player.visible ? [player.position] : []);
  campfire.update(dt);
  updateTalk(dt);
  snowman.update(dt);
  imprints.update(dt);
  updateMyLabel();
  sendState();
  updateCamera(dt, time);
  updateEffects(dt, time);
  setTreeFocus(player.visible ? tmpFocus.copy(player.position).setY(0.65) : lookAt, camera, renderer); // 카메라가 보는 곳(내 눈새)을 가리는 나무는 뚫어 보이게
  nightSky.update(camera, renderer, WORLD_RADIUS + SKY_FADE[1]);
  updateSnowSurface(camera, time, dt);
  renderer.render(scene, camera);
  // 만화 외곽선: 가까울수록 살짝 두껍게
  outline.setThickness(THREE.MathUtils.clamp(1.6 * Math.sqrt(CAM_DIST / camera.position.distanceTo(lookAt)), 1, 2.4));
  outline.render(scene, camera);
  requestAnimationFrame(loop);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  outline.setSize();
});

// ─────────────────────────────────────────────
// 온라인 (같은 채널 사람들과 위치/눈덩이 주고받기)
// ─────────────────────────────────────────────
let net = null;
const remotes = new RemotePlayers(scene, camera, (code) => {
  const { ch, variant } = parseCharCode(code);
  // 못 불러오면 기본 눈새으로라도 보이게
  return loadCharacter(ch, variant).catch((err) => {
    console.warn('다른 플레이어 눈새를 못 불러와서 기본 눈새으로 보여줌', code, err);
    const first = CHARACTERS.find((c) => c.ready);
    return loadCharacter(first, defaultVariant(first));
  });
}, $('labels'));

// 닉네임을 비워두면 "형용사 + 캐릭터 이름" (예: 포근한 눈새). 형용사는 4글자 이하 (서버 12자 제한)
const NAME_WORDS = ['포근한', '차가운', '통통한', '보송한', '폭신한', '말랑한', '동글한', '씩씩한', '뒤뚱한', '깡총한',
  '배고픈', '졸린', '신난', '들뜬', '수줍은', '용감한', '행복한', '반짝이는', '꽁꽁 언', '눈 덮인', '재빠른', '느긋한', '명랑한', '쌩쌩한'];
let autoName = null;
// "행복한 눈새" 처럼 자동 닉네임 모양이면 { word, ch } 를 돌려줌
function parseAutoName(text) {
  for (const word of NAME_WORDS) {
    if (!text.startsWith(word + ' ')) continue;
    const rest = text.slice(word.length + 1);
    const ch = CHARACTERS.find((c) => allCharNames(c).includes(rest));
    if (ch) return { word, ch, name: rest };
  }
  return null;
}
// 랜덤 버튼: 누를 때마다 다음 형용사 (한 바퀴 돌 때까지 겹치지 않게 섞어서)
let wordDeck = [];
function nextRandomName() {
  const ch = CHARACTERS.find((c) => c.id === state.selectedId) || CHARACTERS[0];
  const current = $('nameInput').value.trim();
  for (let tries = 0; tries < 3; tries++) {
    if (!wordDeck.length) wordDeck = [...NAME_WORDS].sort(() => Math.random() - 0.5);
    const name = `${wordDeck.pop()} ${charName(ch, state.variant)}`;
    if (name !== current) return name;
  }
  return current;
}
$('randomNameBtn').addEventListener('click', () => {
  $('nameInput').value = nextRandomName();
});
function savedName() {
  try { return localStorage.getItem('snowName') || ''; } catch { return ''; }
}
function myName() {
  const typed = $('nameInput') ? $('nameInput').value.trim().slice(0, 12) : '';
  if (typed) { try { localStorage.setItem('snowName', typed); } catch {} return typed; }
  try { localStorage.removeItem('snowName'); } catch {}
  const ch = CHARACTERS.find((c) => c.id === state.selectedId) || CHARACTERS[0];
  const key = `${ch.id}-${state.variant}`;
  if (!autoName || autoName.char !== key) {
    autoName = { char: key, name: `${NAME_WORDS[Math.floor(Math.random() * NAME_WORDS.length)]} ${charName(ch, state.variant)}` };
  }
  return autoName.name;
}

// 내 머리 위 이름표
const myLabel = document.createElement('div');
myLabel.className = 'name-tag me';
myLabel.style.display = 'none';
$('labels').appendChild(myLabel);
// 채팅: 서버(버전 13부터)가 눈새 말투로 바꿔서 모두에게 보냄. 혼자 하기·옛 서버는 내 화면에서만 바꿔서 보여줌
let chatOnServer = false;
let selOnServer = false; // 새 서버(14~): 고르는 중인 사람을 하얗게 보여 주고, 눈새 변경을 다시 접속 없이 알림
const chat = new Chat({
  root: $('chat'), log: $('chatLog'), form: $('chatForm'), input: $('chatInput'),
  labelOf: (id) => (id === 'me' || (net && id === net.id) ? myLabel : remotes.labelOf(id)),
  send: (text) => {
    count('chats');
    if (net && net.connected && chatOnServer) net.send({ t: 'chat', text });
    else chat.add({ id: 'me', name: myTagName(), text: birdify(text), mine: true });
  },
  onFocus: () => { state.keys.clear(); },
});
// 이름표의 닉네임만 (말풍선이 이름표 안에 붙어 있어서 textContent에는 말풍선 글도 섞임)
function myTagName() { const t = myLabel.firstChild; return t && t.nodeType === 3 ? t.nodeValue : ''; }
const labelPos = new THREE.Vector3();
function updateMyLabel() {
  if (!state.playing || !player.visible || !myTagName() || state.talk) { myLabel.style.display = 'none'; return; } // 대화(투샷) 중엔 숨김: 카메라가 가까워 이름표가 머리에서 떠 보임
  // 내 이름표는 눈 모으기·던지기 게이지(머리 위 +0.45)보다 위에: 게이지 위치에서 게이지 반 높이 + 여백만큼 더 올림
  labelPos.copy(player.position).setY(myTop() + 0.45 - (myTop() - 0.55) * (state.fall || 0)).project(camera);
  const visible = labelPos.z < 1 && Math.abs(labelPos.x) < 1.1 && Math.abs(labelPos.y) < 1.1;
  myLabel.style.display = visible ? '' : 'none';
  if (visible) placeTag(myLabel, (labelPos.x * 0.5 + 0.5) * window.innerWidth, (-labelPos.y * 0.5 + 0.5) * window.innerHeight - uiDot() * 3.5 - 3);
}

function setNetStatus(text) {
  const el = $('netStatus');
  el.textContent = text || '';
  el.classList.toggle('hidden', !text);
}
// 서버가 새 버전을 요구함: 한 번은 자동으로 새로고침, 그래도 옛 화면이면(캐시) 안내만 띄움
function onOldClient() {
  let last = 0;
  try { last = Number(sessionStorage.getItem('snowbirdOldReload')) || 0; } catch {}
  if (Date.now() - last > 60000) {
    try { sessionStorage.setItem('snowbirdOldReload', String(Date.now())); } catch {}
    setNetStatus('새 버전이 나왔어요. 새로고침하는 중…');
    setTimeout(() => location.reload(), 800);
    return;
  }
  setNetStatus('새 버전이 나왔어요. 새로고침(F5) 해 주세요');
}
function updateOnlineHud() {
  if (!net || !net.connected) { $('online').classList.add('hidden'); return; }
  $('online').textContent = `채널 ${net.ch} · ${MAPS[mapOf(net.ch)].name} · ${remotes.count + 1}명 ▾`;
  $('online').classList.remove('hidden');
}

// 채널 목록: 채널 표시를 누르면 열림. 눈밭(1)·숲(2)은 항상, 나머지는 사람이 있는 채널만
async function openChannels() {
  const panel = $('channelPanel'), list = $('channelList');
  panel.classList.remove('hidden');
  list.innerHTML = '<div class="ch-empty">불러오는 중…</div>';
  let chans = null;
  try { chans = await fetchChannels(); } catch {}
  if (!chans) { list.innerHTML = '<div class="ch-empty">채널 목록을 불러오지 못했어요.</div>'; return; }
  for (const n of [1, 2]) if (!chans.some((c) => c.ch === n)) chans.push({ ch: n, players: 0 }); // 서버는 빈 채널에서 목록을 끊으므로 1·2는 채워 넣음
  if (net && !chans.some((c) => c.ch === net.ch)) chans.push({ ch: net.ch, players: remotes.count + 1 });
  chans.sort((a, b) => a.ch - b.ch);
  const shown = chans.filter((c) => c.ch <= 2 || c.players > 0 || (net && c.ch === net.ch));
  list.innerHTML = '';
  for (const c of shown) {
    const me = net && c.ch === net.ch;
    const cmax = MAPS[mapOf(c.ch)].max;
    const full = c.players >= cmax && !me;
    const b = document.createElement('button');
    b.className = 'ch-item' + (me ? ' me' : '');
    b.disabled = full;
    b.innerHTML = `<span class="ch-no">채널 ${c.ch}</span><span class="ch-map">${MAPS[mapOf(c.ch)].name}</span>` +
      `<span class="ch-count">${me ? '지금 여기 · ' : ''}${full ? '꽉 참' : `${c.players}/${cmax}명`}</span>`;
    b.addEventListener('click', () => {
      panel.classList.add('hidden');
      if (me || !net) return;
      track('channel_switch', { channel: c.ch, map: mapOf(c.ch) });
      showEnterFade(c.ch);
      setTimeout(() => { // 하얗게 덮인 뒤에 맵을 바꿈
        remotes.clear();
        applyMap(c.ch);
        respawnAtEdge(); // 채널을 바꾸면 새 맵 가장자리 아무 곳에서 다시 시작 (2026-11-21 요청)
        net.switchTo(c.ch);
        updateOnlineHud();
      }, 200);
    });
    list.appendChild(b);
  }
}
$('online').addEventListener('click', () => { openChannels(); track('channel_list_open'); });
$('channelClose').addEventListener('click', () => $('channelPanel').classList.add('hidden'));
$('channelPanel').addEventListener('click', (e) => { if (e.target === $('channelPanel')) $('channelPanel').classList.add('hidden'); });

// 지금 내 눈새 코드 (예: bird-beanie.none.scarf_red.none). 접속·재접속 때마다 이 값을 보냄
function myCharCode() {
  const ch = CHARACTERS.find((c) => c.id === state.selectedId) || CHARACTERS.find((c) => c.ready);
  return charCode(ch, state.variant);
}
// 채널 기록 창 (왼쪽 위 버튼)
const joinLog = new JoinLog({ button: $('logBtn'), panel: $('logPanel'), list: $('logList'), title: $('logTitle'), close: $('logClose'), myName: () => myTagName(), sid: SESSION_ID });
let joinedCh = 0; // 애널리틱스: 마지막으로 알린 채널
let sentProfile = null; // 서버에 마지막으로 알린 { char, name }
function connectOnline(ch) {
  if (selOnServer && net) {
    // 새 서버: 고르는 동안에도 이미 들어가 있음 (다른 사람에게 하얗게 보임) → 바뀐 눈새·닉네임만 그 자리에서 알림
    syncProfile(!entered);
    entered = true;
    lastSent = null;
    return;
  }
  if (net && net.watching) {
    // 눈새를 고르는 동안 미리 접속해 둔 연결로 바로 들어감 (채널 모습은 이미 받아 둠)
    net.join(helloInfo, net.ch);
    return;
  }
  if (net) {
    // 이미 접속 중에 눈새(또는 닉네임)을 바꿨으면 같은 채널에 다시 접속해서 새 모습으로 알림
    // (서버는 접속할 때 받은 눈새만 기억하므로, 다시 접속해야 다른 사람 화면에도 바뀜)
    const now = { char: myCharCode(), name: myName() };
    if (sentProfile && (sentProfile.char !== now.char || sentProfile.name !== now.name)) net.switchTo(net.ch);
    return;
  }
  makeNet();
  net.ch = START_CH;
  net.join(helloInfo, START_CH);
}
// 서버에 처음 알리는 내 정보 (눈새·닉네임·자리, 고르는 중인지)
function helloInfo() {
  const at = myNetPos();
  return {
    ...(sentProfile = { name: myName(), char: myCharCode() }),
    x: at.x, z: at.z, yaw: at.yaw,
    ...(selOnServer && !state.playing ? { s: 1 } : {}),
  };
}
// 서버에 알리는 내 자리. 처음 들어와 고르는 중이면 아직 안 나타났으니 나타날 자리(가장자리)에서 중심을 보는 모습
function myNetPos() {
  if (player.visible) return { x: player.position.x, z: player.position.z, yaw: state.yaw };
  return { x: state.spawn.x, z: state.spawn.z, yaw: Math.atan2(-state.spawn.x, -state.spawn.z) };
}
// 눈새·닉네임이 서버에 알린 것과 다르면 다시 접속하지 않고 알림 (새 서버). force: 처음 [시작]
let entered = false;  // 처음 [시작]을 눌렀음
let welcomed = false; // 서버에 한 번이라도 들어감
function syncProfile(force, sel = 0) {
  if (!net || !net.connected) return; // 아직 안 들어감 → 들어갈 때(onWelcome) 다시 확인
  const now = { char: myCharCode(), name: myName() };
  if (!force && sentProfile && sentProfile.char === now.char && sentProfile.name === now.name) return;
  net.send({ t: 'prof', ...now, s: sel });
  sentProfile = now;
}
// 처음 들어와 고르는 중이라 아직 채널 기록에 안 들어간 사람들 (고르기를 마치면 그때 '들어옴')
const freshIds = new Set();
let myFreshLog = false; // 나도 처음 고르는 중이라 아직 기록에 '들어옴'이 없음
// 눈새 고르는 화면을 열자마자 서버에 들어감 (새 서버): 다른 사람 화면에는 하얀 눈새으로 보이고, 채널 기록에는 [시작]을 누를 때 남음
function joinEarly() {
  if (net) return;
  makeNet();
  net.ch = START_CH;
  net.join(helloInfo, START_CH);
}
// 눈새를 고르는 동안 서버에 미리 접속: 채널의 다른 사람·눈무더기를 받아 두기만 하고 나는 아직 안 들어감
// (다른 사람 화면에도, 채널 기록에도 안 나옴) → [시작]을 누르면 같은 연결로 바로 입장
function peekOnline() {
  if (net) return;
  makeNet();
  net.watch(START_CH);
}
let peeked = false; // 미리 접속해서 채널 모습을 받아 둠 → 입장할 때 가림막 없이 바로
function makeNet() {
  net = new Net({
    onPeek: (m) => {
      applyMap(net.ch);
      if (Array.isArray(m.piles)) snowPiles.setFromServer(m.piles);
      remotes.clear();
      m.players.forEach((p) => remotes.add(p));
      peeked = true;
    },
    onWelcome: (m) => {
      remotes.clear();
      welcomed = true;
      freshIds.clear();
      for (const p of m.players) if (p.nw) freshIds.add(p.id);
      applyMap(net.ch); // 꽉 차서 다른 채널로 넘어갔을 수도 있으니 맵 다시 맞춤
      if (Array.isArray(m.piles)) snowPiles.setFromServer(m.piles);
      else if (!snowPiles.local) startLocalPiles(); // 옛 서버는 더미를 모르므로 내 컴퓨터가 놓음
      m.players.forEach((p) => remotes.add(p));
      setContext({ channel: net.ch, map: mapOf(net.ch) });
      if (joinedCh !== net.ch) track('channel_join', { channel: net.ch, map: mapOf(net.ch), players: m.players.length + 1 }); // 재접속은 빼고
      joinedCh = net.ch;
      if (m.name) { const ch = CHARACTERS.find((c) => c.id === state.selectedId) || CHARACTERS[0]; $('hudName').textContent = `${charName(ch, state.variant)} · ${m.name}`; myLabel.textContent = m.name; }
      joinLog.welcome(net.ch, m.log, m.now, m.name || myName());
      myFreshLog = selOnServer && !entered;
      if (myFreshLog) net.lastName = null; // 처음 고르는 중에 끊겨 다시 들어가도 '닉네임 변경'이 아닌 새로 들어옴으로
      if (selOnServer && entered) syncProfile(false, state.playing ? 0 : 1); // [시작]을 누른 뒤에 들어갔으면 그사이 바뀐 눈새·닉네임을 알림
      lastSent = null;
      updateOnlineHud();
      requestAnimationFrame(() => requestAnimationFrame(hideEnterFade)); // 새 모습이 한 번 그려진 뒤에 걷어냄
    },
    onJoin: (p, re) => {
      if (p.nw) freshIds.add(p.id); // 처음 들어와 고르는 중: 기록은 [시작]을 누를 때
      else if (net.id) joinLog.join(p.name || '', re, !!re && remotes.hasName(re));
      remotes.add(p, re); updateOnlineHud();
    },
    onLeave: (id) => {
      const name = remotes.nameOf(id);
      remotes.remove(id, true); // 눈새 변경으로 다시 접속하는 거면 사라지지 않게 잠깐 남겨 둠
      if (freshIds.delete(id)) { updateOnlineHud(); return; } // 고르기만 하다 나감: 기록 없음
      if (net.id) joinLog.leave(name, !!name && remotes.hasName(name)); // 미리 접속 중(아직 안 들어감)엔 기록 안 함
      updateOnlineHud();
    },
    onState: (m) => {
      if (!m.s && freshIds.delete(m.id)) joinLog.join(remotes.nameOf(m.id) || '', null, false); // 고르기를 마치고 들어옴
      const fellAt = remotes.update(m);
      if (fellAt) playChirp({ ouch: true, volume: voiceVolumeAt(fellAt), who: m.id }); // 다른 새가 맞아 쓰러짐: "삐융"
    },
    onHit: (m) => tryKnockDown(m.d === 2 ? -1 : 1),
    onPile: (m) => snowPiles.apply(m),
    onProfile: (m) => {
      if (m.id === net.id) {
        // 내 눈새·닉네임이 서버에 반영됨 (서버가 다듬은 닉네임으로 표시)
        const ch = CHARACTERS.find((c) => c.id === state.selectedId) || CHARACTERS[0];
        if (m.name) { $('hudName').textContent = `${charName(ch, state.variant)} · ${m.name}`; myLabel.textContent = m.name; }
        if (m.name) joinLog.mine(m.name, myFreshLog && !m.s);
        if (!m.s) myFreshLog = false;
        return;
      }
      const oldName = remotes.setProfile(m.id, m.char, m.name);
      if (freshIds.has(m.id)) { if (!m.s) { freshIds.delete(m.id); joinLog.join(m.name || '', null, false); } }
      else if (oldName && m.name && oldName !== m.name) joinLog.rename(oldName, m.name);
    },
    onChat: (m) => chat.add({ id: m.id, name: m.name, text: m.text, mine: m.id === net.id }),
    onPoke: (m) => {
      const at = remotes.poke(m);
      if (!at || m.p || m.s) return;
      playChirp({ long: !!m.l, combo: Math.min(4, Number(m.c) || 0), volume: voiceVolumeAt(at), who: m.id });
    },
    onThrow: (m) => {
      remotes.thrown(m.id);
      snowballs.throwBall({ owner: String(m.id), from: new THREE.Vector3(m.fx, m.fy, m.fz), velocity: new THREE.Vector3(m.vx, m.vy, m.vz), size: ballSizeOf(remotes.charOf(m.id)) });
    },
    onDisconnect: () => { remotes.clear(); chat.clearBubbles(); updateOnlineHud(); },
    onStatus: setNetStatus,
    onOld: onOldClient,
  });
}

// 내 상태를 0.2초마다 (바뀌었을 때만, 아니면 2초마다) 보냄. 걷는 속도(vx, vz)도 함께 → 받는 쪽이 그 사이를 부드럽게 그림
// 옛 서버(버전 12 전)는 속도를 안 전해 주므로 예전처럼 0.1초마다
let lastSent = null, lastSendAt = 0, sendEvery = 200, velFrom = null, lastFlags = '';
function sendState() {
  if (!net || !net.connected || (!state.playing && !selOnServer)) return;
  const now = performance.now();
  const sel = state.playing ? 0 : 1; // 눈새 고르는 중 → 다른 사람 화면에서 하얗게
  // 쓰러짐·눈덩이 들기·조준 같은 상태가 바뀌면 기다리지 않고 바로 (0.05초 간격까지)
  const flags = `${state.walk > 0.5 ? 1 : 0}${state.gathering ? 1 : 0}${state.hasBall ? (state.ball2 ? 2 : 1) : 0}${state.aiming ? 1 : 0}${state.down ? (state.down.dir > 0 ? 1 : 2) : 0}${sel}`;
  const wait = flags !== lastFlags ? 50 : sendEvery;
  if (now - lastSendAt < wait) return;
  lastFlags = flags;
  let vx = 0, vz = 0;
  if (velFrom && now - velFrom.t > 30) {
    const k = 1000 / (now - velFrom.t);
    vx = (player.position.x - velFrom.x) * k; vz = (player.position.z - velFrom.z) * k;
    if (Math.hypot(vx, vz) > 12 || now - velFrom.t > 2500) { vx = 0; vz = 0; } // 순간이동(채널 이동·다시 태어남)이나 오래 멈춤
  }
  velFrom = { t: now, x: player.position.x, z: player.position.z };
  const at = myNetPos();
  const st = {
    t: 'state',
    x: Math.round(at.x * 100) / 100, z: Math.round(at.z * 100) / 100,
    yaw: Math.round(at.yaw * 100) / 100,
    m: state.walk > 0.5 ? 1 : 0, g: state.gathering ? 1 : 0, b: state.hasBall ? (state.ball2 ? 2 : 1) : 0, a: state.aiming ? 1 : 0,
    d: state.down ? (state.down.dir > 0 ? 1 : 2) : 0,
    vx: Math.round(vx * 100) / 100, vz: Math.round(vz * 100) / 100,
    ...(sel ? { s: 1 } : {}),
  };
  const key = JSON.stringify(st);
  if (key === lastSent && now - lastSendAt < 2000) return;
  net.send(st);
  lastSent = key;
  lastSendAt = now;
}

// ─────────────────────────────────────────────
// 시작
// ─────────────────────────────────────────────
async function init() {
  // 게임 이름 (js/config.js)
  document.title = GAME_TITLE;
  document.querySelectorAll('.game-logo, .game-title').forEach((el) => { el.textContent = GAME_TITLE; });
  $('nameInput').placeholder = `비우면 '포근한 ${CHAR_NAME}'처럼 자동으로`;
  applyMap(START_CH);
  pickSpawn();
  camera.position.set(state.spawn.x * 1.4, 8, state.spawn.z * 1.4);
  lookAt.copy(state.spawn);
  loop();

  // 서버(Cloudflare)에서 열었으면 온라인 모드
  const server = await detectServer();
  if (server && (server.version || 1) < 12) sendEvery = 100;
  chatOnServer = !!server && (server.version || 1) >= 13;
  selOnServer = !!server && (server.version || 1) >= 14;
  if (server && (server.version || 1) < 2) console.warn(`[${GAME_TITLE}] 서버가 옛날 버전이에요. deploy.bat을 다시 실행하면 쓰러지기가 다른 사람에게도 보여요.`);
  state.online = !!server;
  $('nameRow').classList.remove('hidden');
  $('nameInput').value = savedName();
  if (state.online) {
    snowPiles.clear(); // 온라인: 눈무더기는 서버 목록으로만 (로딩 화면이 걷히기 전이라 안 보임)
    $('select').querySelector('.sub').textContent = '닉네임을 정하고, 눈새를 꾸며 주세요';
  }

  try {
    await loadCharacter(CHARACTERS[0], state.variant);
    await makeThumbs(); // 악세사리 카드 그림
  } catch (err) {
    console.error(err);
    setLoading(`${CHAR_NAME} 모델을 불러오지 못했어요. 로컬 서버로 열었는지 확인해 주세요.`);
    return;
  }
  buildLookUI();
  $('startBtn').disabled = false;
  showPreview();
  $('loading').classList.add('hidden');
  openSelect();
  if (state.online) { if (selOnServer) joinEarly(); else peekOnline(); } // 고르는 동안 미리 접속 (새 서버: 남에게 하얗게 보임, 옛 서버: 안 보임)

  // 디버그/테스트용
  window.__game = { state, player, camera, renderer, scene, CHARACTERS, snowballs, remotes, get net() { return net; },
    unlock: (slot, id) => { unlockItem(slot, id); renderCards(); }, unlockAll: () => { unlockItem('*'); renderCards(); }, lockAll: () => { lockAll(); renderCards(); } };
}
init();

// 선택창이 열려 있을 때 방향키(WASD는 아님): ←→ 같은 부위 안에서 다음 악세사리, ↑↓ 부위 바꾸기
// (닉네임 입력 중에는 글자 입력 그대로)
function moveLookSelection(dir, e) {
  if ($('select').classList.contains('hidden')) return false;
  const a = document.activeElement;
  if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return false;
  e.preventDefault();
  if (dir === 'up' || dir === 'down') {
    const i = TABS.findIndex((x) => x.id === activeSlot);
    activeSlot = TABS[(i + (dir === 'down' ? 1 : TABS.length - 1)) % TABS.length].id;
    renderCards();
    return true;
  }
  const step = dir === 'right' ? 1 : -1;
  if (activeSlot === 'color') { // 색 탭: 좌우로 몸 색
    const n = BODY_COLORS.length;
    setLook({ ...state.look, body: (state.look.body + step + n) % n });
    selectChirp();
    return true;
  }
  const list = itemsOf(activeSlot).filter((x) => isUnlocked(x.slot, x.id)); // 열린 것만
  const i = Math.max(0, list.findIndex((x) => x.id === state.look[activeSlot]));
  const next = list[(i + step + list.length) % list.length];
  setLook({ ...state.look, [activeSlot]: next.id });
  selectChirp();
  document.querySelector(`.card[data-id="${next.id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}
