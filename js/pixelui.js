// ─────────────────────────────────────────────
// 픽셀 UI (포켓몬 게임 같은 도트 화면)
// 1) 폰트 픽셀 맞추기: 갈무리14(기본 15px 도트)의 한 점이 화면 픽셀 정수 칸에 딱 맞게
//    윈도우 배율(125%·150%)이나 폰 화면에서도 한 획이 1칸·2칸으로 섞이지 않게 --fp(폰트 한 점 크기)를 계산
// 2) 도트 아이콘: 아래 ICONS 의 글자 그림을 그대로 SVG 사각형으로 (K 진한 선, W 흰색, A 주황, G 회색, B 파랑)
//    HTML 에서 <i class="pxi" data-icon="이름"></i> 로 쓰면 자동으로 채워짐
// 3) 벡터 그림(조작 가이드 아이콘)은 작은 칸에 다시 그려 도트로 바꿈
// ─────────────────────────────────────────────

// 화면 픽셀 정수 배율: 폰트 한 점 = n 개 화면 픽셀
export function fontPixel() {
  const dpr = window.devicePixelRatio || 1;
  const n = Math.max(1, Math.round(dpr));
  return n / dpr; // CSS px
}
// UI 도트 한 칸(아이콘·창 테두리): 큰 화면은 약 2px, 폰은 약 1.3px — 역시 화면 픽셀 정수 칸으로
export function uiDot() {
  const dpr = window.devicePixelRatio || 1;
  const target = window.innerWidth <= 520 ? 1.34 : 2;
  return Math.max(1, Math.round(dpr * target)) / dpr;
}
// 창·버튼 테두리 도트 한 칸: 큰 화면 약 3px, 폰 약 2px
export function frameDot() {
  const dpr = window.devicePixelRatio || 1;
  const target = window.innerWidth <= 520 ? 2 : 3;
  return Math.max(1, Math.round(dpr * target)) / dpr;
}
function applyFontPixel() {
  const st = document.documentElement.style;
  st.setProperty('--fp', `${fontPixel()}px`);
  st.setProperty('--u', `${uiDot()}px`);
  st.setProperty('--fu', `${frameDot()}px`);
}
applyFontPixel();
window.addEventListener('resize', applyFontPixel);

const ICONS = {
  log: [
    '.KKKKKKKKKK.',
    '.KWWWWWWWWK.',
    '.KWKKKKKKWK.',
    '.KWWWWWWWWK.',
    '.KWKKKKKKWK.',
    '.KWWWWWWWWK.',
    '.KWKKKKKKWK.',
    '.KWWWWWWWWK.',
    '.KWKKKKWWWK.',
    '.KWWWWWWWWK.',
    '.KKKKKKKKKK.',
    '............',
  ],
  bgm: [
    '............',
    '....KKKKKKKK',
    '....KKKKKKKK',
    '....K......K',
    '....K......K',
    '....K......K',
    '....K......K',
    '.KKKK...KKKK',
    'KKKKK..KKKKK',
    'KKKK...KKKK.',
    '.KK.....KK..',
    '............',
  ],
  sound: [
    '............',
    '.....K......',
    '....KK....K.',
    '...KKK..K..K',
    'KKKKKK...K.K',
    'KKKKKK.K.K.K',
    'KKKKKK.K.K.K',
    'KKKKKK...K.K',
    '...KKK..K..K',
    '....KK....K.',
    '.....K......',
    '............',
  ],
  soundOff: [
    '............',
    '.....K......',
    '....KK......',
    '...KKK.A...A',
    'KKKKKK.AA.AA',
    'KKKKKK..AAA.',
    'KKKKKK..AAA.',
    'KKKKKK.AA.AA',
    '...KKK.A...A',
    '....KK......',
    '.....K......',
    '............',
  ],
  guide: [ // 물음표만 (버튼 테두리가 이미 네모라 안쪽 네모는 뺌)
    '............',
    '...KKKKK....',
    '..KKKKKKK...',
    '..KK...KK...',
    '.......KK...',
    '......KKK...',
    '.....KKK....',
    '.....KK.....',
    '.....KK.....',
    '............',
    '.....KK.....',
    '.....KK.....',
  ],
  hanger: [
    '............',
    '.....KK.....',
    '....K..K....',
    '.......K....',
    '......K.....',
    '.....KK.....',
    '....K..K....',
    '...K....K...',
    '..K......K..',
    '.K........K.',
    'KKKKKKKKKKKK',
    '............',
  ],
  send: [
    '............',
    '.....KK.....',
    '....KKKK....',
    '...KKKKKK...',
    '..KKKKKKKK..',
    '.KK..KK..KK.',
    '.....KK.....',
    '.....KK.....',
    '.....KK.....',
    '.....KK.....',
    '.....KK.....',
    '............',
  ],
  dice: [
    '.KKKKKKKKKK.',
    'KWWWWWWWWWWK',
    'KWKKWWWWKKWK',
    'KWKKWWWWKKWK',
    'KWWWWWWWWWWK',
    'KWWWWKKWWWWK',
    'KWWWWKKWWWWK',
    'KWWWWWWWWWWK',
    'KWKKWWWWKKWK',
    'KWKKWWWWKKWK',
    'KWWWWWWWWWWK',
    '.KKKKKKKKKK.',
  ],
  lock: [
    '..KKKK..',
    '.K....K.',
    '.K....K.',
    'KKKKKKKK',
    'KGGGGGGK',
    'KGGKKGGK',
    'KGGKKGGK',
    'KGGGGGGK',
    'KKKKKKKK',
  ],
  none: [
    '...GGGGGG...',
    '..GG....GG..',
    '.G.......GG.',
    'G.......GG.G',
    'G......GG..G',
    'G.....GG...G',
    'G....GG....G',
    'G...GG.....G',
    'G..GG......G',
    '.GGG......G.',
    '..GG....GG..',
    '...GGGGGG...',
  ],
  close: [
    'KK......KK',
    'KKK....KKK',
    '.KKK..KKK.',
    '..KKKKKK..',
    '...KKKK...',
    '...KKKK...',
    '..KKKKKK..',
    '.KKK..KKK.',
    'KKK....KKK',
    'KK......KK',
  ],
};
// ── 상단 버튼용 아이콘: 레퍼런스처럼 '흰 속 + 진한 테두리' ──
// 스피커는 레퍼런스 그림을 그대로, 나머지는 기존 아이콘의 선(K)을 흰색으로 바꾸고 바깥에 진한 테두리를 두름
// 스피커: 레퍼런스 모양을 두 칸 키움 (흰 모양을 그린 뒤 바깥에 진한 테두리)
const SPEAKER = [
  '....W......',
  '...WW...W..',
  'WWWWW....W.',
  'WWWWW.....W',
  'WWWWW.....W',
  'WWWWW.....W',
  'WWWWW.....W',
  'WWWWW....W.',
  '...WW...W..',
  '....W......',
];
function outlineIcon(rows) {
  const h = rows.length, w = rows[0].length;
  const on = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] === 'K';
  const out = [];
  for (let y = -1; y <= h; y++) {
    let r = '';
    for (let x = -1; x <= w; x++) {
      if (on(x, y)) { r += 'W'; continue; }
      let near = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (on(x + dx, y + dy)) near = true;
      r += near ? 'K' : '.';
    }
    out.push(r);
  }
  // 빈 줄·칸 잘라내기
  const used = (r) => /[^.]/.test(r);
  let top = 0, bot = out.length - 1; while (!used(out[top])) top++; while (!used(out[bot])) bot--;
  let rows2 = out.slice(top, bot + 1), l = 0, rr = rows2[0].length - 1;
  while (rows2.every((r) => r[l] === '.')) l++; while (rows2.every((r) => r[rr] === '.')) rr--;
  return rows2.map((r) => r.slice(l, rr + 1));
}
ICONS.hud_sound = outlineIcon(SPEAKER.map((r) => r.replace(/W/g, 'K')));
ICONS.hud_soundOff = (() => { // 스피커 + 주황 X
  const rows = outlineIcon(SPEAKER.map((r) => r.slice(0, 5).replace(/W/g, 'K') + '......'));
  const xs = ['.A...A', '..A.A.', '...A..', '..A.A.', '.A...A'];
  return rows.map((r, y) => (y >= 3 && y < 8 ? r.slice(0, 7) + xs[y - 3] : r.slice(0, 7) + '......'));
})();
ICONS.hud_guide = outlineIcon(ICONS.guide);
ICONS.hud_send = outlineIcon(ICONS.send);
ICONS.hud_hanger = outlineIcon(ICONS.hanger);
ICONS.hud_log = ICONS.log.filter((r) => /[^.]/.test(r)).map((r) => r.slice(1, -1));

// ── 조작 방법 그림 (도트로 직접 그림: 흰 속 + 진한 테두리, 강조는 주황) ──
const MOUSE = (L, M) => [
  '...KKKKKKK...',
  `..K${L}${L}K${M}KWWK..`,
  `.K${L}${L}${L}K${M}KWWWK.`,
  `.K${L}${L}${L}K${M}KWWWK.`,
  `.K${L}${L}${L}KKKWWWK.`,
  '.KKKKKKKKKKK.',
  '.KWWWWWWWWWK.',
  '.KWWWWWWWWWK.',
  '.KWWWWWWWWWK.',
  '.KWWWWWWWWWK.',
  '.KWWWWWWWWWK.',
  '..KWWWWWWWK..',
  '...KKKKKKK...',
];
const KEY = (a) => ['KKKKK', `K${a[0]}K`, `K${a[1]}K`, `K${a[2]}K`, 'KKKKK'];
const HAND = [
  '....KK......',
  '...KWWK.....',
  '...KWWK.....',
  '...KWWKKK...',
  '...KWWKWWKK.',
  '.KKKWWKWWKWK',
  'KWWKWWWWWWWK',
  'KWWWWWWWWWWK',
  '.KWWWWWWWWWK',
  '..KWWWWWWWWK',
  '...KWWWWWWK.',
  '...KKKKKKKK.',
];
const RING = ['.BBB.', 'G...B', 'G...B', 'G...B', '.GGG.'];
const BAR = ['KKKKKKK', 'KAAAWWK', 'KKKKKKK'];
const AR_L = ['..K', '.KK', 'KKK', '.KK', '..K'];
const AR_R = AR_L.map((r) => [...r].reverse().join(''));
const AR_U = ['..K..', '.KKK.', 'KKKKK'];
const AR_D = [...AR_U].reverse();
const DRAG = ['..K.........K..', '.KK.........KK.', 'KKKKKKKKKKKKKKK', '.KK.........KK.', '..K.........K..'];
const DOT = ['.KKK.', 'KAAAK', 'KAAAK', 'KAAAK', '.KKK.'];
function compose(w, h, parts, pixels = []) {
  const g = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const [spr, ox, oy] of parts) spr.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') g[oy + y][ox + x] = c; }));
  for (const [x, y, c] of pixels) g[y][x] = c;
  return g.map((r) => r.join(''));
}
ICONS.g_click = compose(13, 13, [[MOUSE('A', 'G'), 0, 0]]);
ICONS.g_keys = compose(17, 11, [[KEY(['WAW', 'AAA', 'WWW']), 6, 0], [KEY(['WAW', 'AAW', 'WAW']), 0, 6], [KEY(['WWW', 'AAA', 'WAW']), 6, 6], [KEY(['WAW', 'WAA', 'WAW']), 12, 6]]);
ICONS.g_gather = compose(18, 15, [[MOUSE('A', 'G'), 0, 2], [RING, 13, 0]]);
ICONS.g_throw = compose(18, 15, [[MOUSE('A', 'G'), 0, 0], [BAR, 11, 12]]);
ICONS.g_camera = compose(19, 13, [[AR_L, 0, 4], [MOUSE('W', 'A'), 3, 0], [AR_R, 16, 4]]);
ICONS.g_zoom = compose(19, 13, [[MOUSE('W', 'A'), 0, 0], [AR_U, 14, 2], [AR_D, 14, 8]]);
ICONS.t_tap = compose(15, 15, [[HAND, 3, 3]], [[3, 1, 'A'], [4, 2, 'A'], [7, 0, 'A'], [8, 0, 'A'], [12, 1, 'A'], [11, 2, 'A']]);
ICONS.t_hold = compose(17, 16, [[HAND, 0, 4], [RING, 12, 0]]);
ICONS.t_throw = compose(19, 16, [[HAND, 0, 4], [RING, 12, 0], [BAR, 12, 13]]);
ICONS.t_drag = compose(15, 17, [[DRAG, 0, 0], [HAND, 1, 5]]);
ICONS.t_pinch = compose(16, 16, [[DOT, 3, 8], [DOT, 8, 3]],
  [[2, 13, 'K'], [1, 14, 'K'], [0, 15, 'K'], [0, 13, 'K'], [0, 14, 'K'], [1, 15, 'K'], [2, 15, 'K'],
   [13, 2, 'K'], [14, 1, 'K'], [15, 0, 'K'], [13, 0, 'K'], [14, 0, 'K'], [15, 1, 'K'], [15, 2, 'K']]);

// 배경음악 끄기: 음표를 회색으로 + 주황 사선
ICONS.bgmOff = ICONS.bgm.map((row, y) => [...row].map((c, x) => (x === 11 - y || x === 12 - y ? 'A' : c === 'K' ? 'G' : c)).join(''));

const COLOR_CLASS = { K: 'k', W: 'w', A: 'a', G: 'g', B: 'b' };
// 글자 그림 → SVG (색마다 path 하나, 사각형을 가로로 이어 붙여 짧게)
export function iconSVG(name, extraClass = '') {
  const rows = ICONS[name];
  if (!rows) return '';
  const h = rows.length, w = rows[0].length;
  const paths = {};
  rows.forEach((row, y) => {
    let x = 0;
    while (x < w) {
      const c = row[x];
      if (!COLOR_CLASS[c]) { x++; continue; }
      let e = x;
      while (e < w && row[e] === c) e++;
      (paths[c] ||= []).push(`M${x} ${y}h${e - x}v1h${x - e}z`);
      x = e;
    }
  });
  const body = Object.entries(paths).map(([c, d]) => `<path class="${COLOR_CLASS[c]}" d="${d.join('')}"/>`).join('');
  return `<svg class="pxi-svg ${extraClass}" viewBox="0 0 ${w} ${h}" style="--w:${w};--h:${h}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}

// <i class="pxi" data-icon="sound sndOff:soundOff"> → 아이콘 여러 개(상태별)도 한 번에
export function mountIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = el.dataset.icon.split(' ').map((spec) => {
      const [cls, name] = spec.includes(':') ? spec.split(':') : ['', spec];
      return iconSVG(name, cls);
    }).join('');
  });
}

// 도트 원 (조이스틱 등): 지름 d 칸, 테두리 굵기 t 칸 → SVG. fill/line 은 CSS 클래스
export function circleSVG(d, t = 1, cls = '') {
  const r = d / 2;
  const out = [], line = [];
  for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
    const dist = Math.hypot(x + 0.5 - r, y + 0.5 - r);
    if (dist <= r) (dist > r - t ? line : out).push(`M${x} ${y}h1v1h-1z`);
  }
  return `<svg class="${cls}" viewBox="0 0 ${d} ${d}" shape-rendering="crispEdges" aria-hidden="true"><path class="fill" d="${out.join('')}"/><path class="line" d="${line.join('')}"/></svg>`;
}

// 벡터 SVG 아이콘 → 도트 그림 (조작 가이드). grid 칸으로 그리고, 반투명 없이 팔레트 색으로 맞춤
const PALETTE = [[42, 38, 64], [255, 255, 255], [242, 107, 29], [200, 210, 220], [58, 142, 230], [255, 138, 61]];
function nearest(r, g, b) {
  let best = PALETTE[0], bd = 1e9;
  for (const p of PALETTE) { const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; best = p; } }
  return best;
}
const STYLE_PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'display', 'opacity'];
export async function pixelizeSVG(svg, grid = 24) {
  const clone = svg.cloneNode(true);
  // CSS 로 칠한 색을 속성으로 옮겨 적음 (그림 파일로 그릴 때 CSS 가 안 따라가므로)
  const src = [svg, ...svg.querySelectorAll('*')], dst = [clone, ...clone.querySelectorAll('*')];
  src.forEach((el, i) => {
    const cs = getComputedStyle(el);
    for (const p of STYLE_PROPS) dst[i].setAttribute(p, cs.getPropertyValue(p));
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', grid);
  clone.setAttribute('height', grid);
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  const img = new Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
  const cv = document.createElement('canvas');
  cv.width = cv.height = grid;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0, grid, grid);
  const data = g.getImageData(0, 0, grid, grid);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 110) { d[i + 3] = 0; continue; }
    const [r, gg, b] = nearest(d[i] * 255 / d[i + 3], d[i + 1] * 255 / d[i + 3], d[i + 2] * 255 / d[i + 3]);
    d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
  }
  g.putImageData(data, 0, 0);
  cv.className = 'pxi-raster';
  cv.style.setProperty('--w', grid);
  cv.style.setProperty('--h', grid);
  svg.replaceWith(cv);
}
export function pixelizeAll(selector, grid) {
  return Promise.all([...document.querySelectorAll(selector)].map((s) => pixelizeSVG(s, grid).catch(() => {})));
}

// 이름표를 화면 픽셀 칸에 딱 맞춰 놓기 (반 픽셀에 걸치면 도트 테두리가 번져 보임)
// x, y = 이름표 아래 가운데가 올 화면 좌표(CSS px)
export function placeTag(el, x, y) {
  const dpr = window.devicePixelRatio || 1;
  // 크기는 글자(또는 화면 폭)가 바뀔 때만 잼 → 매 프레임 브라우저가 배치를 다시 계산하지 않게 (사람이 많아도 가볍게)
  // 폭은 도트 칸의 정수배로 맞춤 → 양 끝 반원과 가운데가 틈 없이 이어짐
  const key = el.textContent + '|' + window.innerWidth + '|' + dpr;
  if (el._fitKey !== key) {
    el.style.width = '';
    const r = el.getBoundingClientRect();
    if (r.width > 0) { // 숨겨져 있어 크기가 0이면 다음에 다시 잼
      const u = fontPixel(); // 이름표 도트 한 칸 (css/ui-styles.css 의 이름표는 --fp 단위)
      const w = Math.ceil(r.width / u) * u;
      el.style.width = `${w}px`;
      el._fitKey = key; el._w = w; el._h = r.height;
    }
  }
  const left = Math.round((x - (el._w || 0) / 2) * dpr) / dpr;
  const top = Math.round((y - (el._h || 0)) * dpr) / dpr;
  el.style.transform = `translate(${left}px, ${top}px)`;
}
