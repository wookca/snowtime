// ─────────────────────────────────────────────
// 특수 능력 (내 캐릭터와 다른 사람 화면이 같은 규칙을 씀)
// 지금은 눈새 하나라 능력 없음. 나중에 특별한 악세사리·캐릭터에 능력을 주고 싶으면 ABILITIES 에 추가
//   twoBalls: 눈을 모으면 양손에 하나씩 눈덩이 2개
//   bigBall: 눈덩이가 크고 맞히는 범위가 넓음
//   speed: 이동 속도 배율, feet: 발자국 위치표
// ─────────────────────────────────────────────
export const SLOW_SPEED = 0.75;   // 느린 캐릭터 이동 속도 배율
export const BIG_BALL = 1.8;      // 큰 눈덩이 크기 배율
export const BIG_HIT_EXTRA = 0.55; // 큰 눈덩이가 맞히는 범위를 이만큼 넓힘 (m)

const ABILITIES = {};

// code: 'bird', 'bird-beanie.none.scarf_red.none' 처럼 꾸미기까지 붙은 이름도 됨
export function abilityOf(code) {
  return ABILITIES[String(code || '').split('-')[0]] || {};
}
export function ballSizeOf(code) { return abilityOf(code).bigBall ? BIG_BALL : 1; }
export function hitExtraOf(size) { return size > 1 ? BIG_HIT_EXTRA : 0; }

// 몸 크기에 맞춘 맞는 범위 (원통). 키 1.3 안팎이면 반지름 0.62, 높이 1.55
export function hitShape(dims) {
  const h = dims ? dims.h : 1.3;
  const rx = dims ? dims.rx : 0.4;
  return { r: Math.max(0.62, rx * 0.85), h: Math.max(1.55, h + 0.25) };
}
