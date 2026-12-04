// ─────────────────────────────────────────────
// 게임 설정 (브라우저에 저장). 나중에 만들 설정 창은 여기 값을 읽고 바꾸기만 하면 됨
//   getSettings() → 지금 설정, setSetting('joystick.size', 1.2) → 바꾸고 저장 + 화면에 바로 반영
// ─────────────────────────────────────────────
const KEY = 'snowtimeSettings';
export const DEFAULT_SETTINGS = {
  joystick: {
    show: 'touch',   // 'on' 늘 보임 / 'touch' 터치 화면에서만 (PC는 WASD·방향키) / 'off' 숨김
    side: 'left',    // 'left' 왼쪽 아래 / 'right' 오른쪽 아래
    size: 1,         // 크기 배율 (0.8 ~ 1.4)
    deadZone: 0.15,  // 가운데 이만큼은 안 움직임 (0 ~ 0.4)
    floating: false, // true: 누른 자리에 조이스틱이 생김 (왼쪽 아래 구역 안에서)
  },
};

let current = load();
const listeners = new Set();

function merge(base, over) {
  const out = { ...base };
  for (const k of Object.keys(base)) {
    if (over && typeof base[k] === 'object' && base[k] && !Array.isArray(base[k])) out[k] = merge(base[k], over[k]);
    else if (over && over[k] !== undefined) out[k] = over[k];
  }
  return out;
}
function load() {
  try { return merge(DEFAULT_SETTINGS, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return merge(DEFAULT_SETTINGS, {}); }
}
export function getSettings() { return current; }
export function setSetting(path, value) {
  const keys = path.split('.');
  const next = structuredClone(current);
  let o = next;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys.at(-1)] = value;
  current = next;
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch {}
  listeners.forEach((fn) => fn(current));
}
export function resetSettings() {
  current = merge(DEFAULT_SETTINGS, {});
  try { localStorage.removeItem(KEY); } catch {}
  listeners.forEach((fn) => fn(current));
}
export function onSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }
