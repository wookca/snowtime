# 게임 UI 창·버튼 테두리 CSS 만들기 (포켓몬 대화창 느낌: 진한 남색 한 줄 + 둥근 계단 모서리 + 쿨화이트)
# 테두리는 글자 그림(9-slice) → 작은 PNG → border-image. 도트 한 칸 = --fu (js/pixelui.js 가 화면 픽셀 정수 칸으로 계산)
# 실행: python3 tools/gen_ui_styles.py  →  css/ui-styles.css  (그 다음 tools/bump_version.py)
import base64, io
from PIL import Image

def rgba(col):
    a = 1.0
    if isinstance(col, tuple):
        col, a = col
    c = col.lstrip('#')
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), round(a * 255))

def png(rows, pal):
    h = len(rows); w = len(rows[0])
    assert all(len(r) == w for r in rows), rows
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != '.':
                im.putpixel((x, y), rgba(pal[ch]))
    buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
    return 'url(data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode() + ')'

def frame(rows, pal, sl, unit='--fu'):
    """sl = (위, 오른쪽, 아래, 왼쪽) 도트 수, unit = 도트 한 칸 크기 변수"""
    t, r, b, l = sl
    bw = ' '.join(f'calc(var({unit}) * {n})' for n in sl)
    return (f'border-style: solid; border-color: transparent; border-width: {bw}; '
            f'border-image: {png(rows, pal)} {t} {r} {b} {l} fill / {bw} / 0 stretch; '
            f'image-rendering: pixelated; background: none; box-shadow: none;')

def pill(fill, line='K', H=13):
    """양옆이 반원인 알약 모양 (첨부 버튼처럼). 왼쪽 끝·가운데 한 줄·오른쪽 끝 세 장 → 배경 세 겹"""
    r = H / 2
    rows = []
    for y in range(H):
        row = ''
        for x in range(H):
            def inside(px, py):
                return 0 <= px < H and 0 <= py < H and ((px + .5 - r) ** 2 + (py + .5 - r) ** 2) <= r * r + 0.3
            if not inside(x, y): row += '.'; continue
            edge = any(not inside(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            row += line if edge else fill
        rows.append(row)
    c = H // 2
    left = [r_[:c] for r_ in rows]; mid = [r_[c] for r_ in rows]; right = [r_[H - c:] for r_ in rows]
    return left, mid, right, c

def pill_bg(pal, fill, unit='--u', H=16):  # 높이 16칸: 글씨 위아래 여백 넉넉히
    left, mid, right, c = pill(fill, 'K', H)
    L, R = png(left, pal), png(right, pal)
    cw = f'calc(var({unit}) * {c})'; h = f'calc(var({unit}) * {H})'; u = f'var({unit})'
    line, body = rgba(pal['K']), rgba(pal[fill])
    lc = '#%02x%02x%02x' % line[:3]; bc = '#%02x%02x%02x' % body[:3]
    # 가운데는 그림을 늘리지 않고 CSS 줄무늬로 (위·아래 선 한 칸 + 안쪽 채움) → 번지지 않음
    M = f'linear-gradient({lc} 0 {u}, {bc} {u} calc(100% - {u}), {lc} calc(100% - {u}) 100%)'
    return (f'border: 0; box-shadow: none; image-rendering: pixelated; height: {h}; line-height: {h}; '
            f'padding: 0 calc(var({unit}) * {c - 1}); '   # 양옆 여백
            f'background: {L} left top / {cw} {h} no-repeat, {R} right top / {cw} {h} no-repeat, '
            f'{M} calc({cw} - {u}) top / calc(100% - {cw} * 2 + {u} * 2) {h} no-repeat; box-sizing: border-box; text-align: center;')

# 상단 아이콘 버튼: 위 밝은 줄 + 아래 두꺼운 띠 (첨부 레퍼런스처럼 두께감). 슬라이스 위 3, 아래 5
# 윗면(밝은 하늘색)이 둥근 네모로 아래 띠 위에 얹힌 모양 → 명암 경계도 양 끝이 위로 둥글게 말려 올라감 (레퍼런스처럼)
# 윗면 안쪽 테두리에 밝은 줄(H). 슬라이스: 위 4, 아래 7, 좌우 4
SNOW_BTN = ['...KKK...',
            '.KKHHHKK.',
            '.KHCCCHK.',
            'KHCCCCCHK',
            'KHCCCCCHK',   # 가운데 (늘어나는 줄)
            'KHCCCCCHK',
            'KEHCCCHEK',
            'KEECCCEEK',
            'KEEEEEEEK',
            'KEEEEEEEK',
            '.KDDDDDK.',
            '.KKDDDKK.',
            '...KKK...']
SNOW_BTN_DN = ['...KKK...',   # 눌림: 윗면이 내려와 띠가 얇아짐
               '.KKEEEKK.',
               '.KECCCEK.',
               'KEHCCCHEK',
               'KHCCCCCHK',
               'KHCCCCCHK',
               'KHCCCCCHK',
               'KHCCCCCHK',
               'KHCCCCCHK',
               'KEHCCCHEK',
               '.KECCCEK.',
               '.KKEEEKK.',
               '...KKK...']
SNOW = dict(K='#2a2640', H='#f2faff', C='#c2e5fb', E='#80bbe9', D='#62a0d9')          # 눈·얼음 하늘색
SNOW_ON = dict(K='#2a2640', H='#b5dcf6', C='#94cbee', E='#5f9fd8', D='#4a88c4')       # 켜진 버튼(기록 창 열림)


# ─────────────────────────────────────────────
# 상단 아이콘 버튼: 레퍼런스(IMG_4369) 버튼을 도트 단위로 그대로 옮김 (24×24칸 + 바깥 흰 줄 + 그림자)
#   모서리: 위·아래 각 줄의 안쪽 들여쓰기 4,2,1,1,0 칸
#   윗면 하늘색, 위쪽 안쪽 흰 줄 + 왼쪽 위 반짝 점, 아래 4줄은 진한 하늘색 띠(양 끝이 둥글게 올라감)
# ─────────────────────────────────────────────
def ref_button(pal, shadow=True):
    N = 24
    inset = [4, 2, 1, 1] + [0] * (N - 8) + [1, 1, 2, 4]
    inside = lambda x, y: 0 <= y < N and inset[y] <= x < N - inset[y]
    def body(x, y):  # 안쪽 색 (테두리 제외), 레퍼런스에서 읽은 그대로
        if y == 1: return 'H'
        if y == 2 and (x in (2, 3, 4) or x in (20, 21)): return 'H'
        if y == 3 and x == 3: return 'H'
        if y == 4 and x in (1, 22): return 'H'
        if y == 16 and x in (1, 22): return 'E'
        if y == 17 and x in (1, 22): return 'D'
        if y == 18: return 'D' if x in (1, 22) else 'E' if x in (2, 3, 20, 21) else 'C'
        if y == 19: return 'D' if x <= 3 or x >= 20 else 'E'
        if y >= 20: return 'D'
        return 'C'
    W_, H_ = N + 3, N + 3                       # 바깥 흰 줄 1칸 + 그림자 (오른쪽 1, 아래 2)
    grid = [['.'] * W_ for _ in range(H_)]
    O = 1                                       # 버튼 시작 위치 (바깥 흰 줄 자리)
    if shadow:
        for y in range(N):
            for x in range(N):
                if inside(x, y): grid[y + O + 2][x + O + 1] = 'S'
    for y in range(-1, N + 1):
        for x in range(-1, N + 1):
            if inside(x, y): continue
            if any(inside(x + dx, y + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
                if grid[y + O][x + O] == '.': grid[y + O][x + O] = 'W'
    for y in range(N):
        for x in range(N):
            if not inside(x, y): continue
            edge = any(not inside(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            grid[y + O][x + O] = 'K' if edge else body(x, y)
    return png([''.join(r) for r in grid], pal)

REF = dict(K='#2a2640', W='#ffffff', H='#eaf6ff', C='#b9e1f9', E='#86bdeb', D='#6496d6', S=('#2a2640', 0.16))
REF_ON = dict(REF, H='#b9e1f9', C='#93c8f0', E='#6aa2dd', D='#4f7fc4')
def ref_outline(fill):
    """레퍼런스 버튼의 바깥 모양만: 진한 테두리 + 바깥 흰 줄, 안은 한 가지 색. 9-slice (조각 6칸)"""
    N = 11
    inset = [4, 2, 1, 1, 0, 0, 0, 1, 1, 2, 4]
    inside = lambda x, y: 0 <= y < N and 0 <= x < N and inset[y] <= x < N - inset[y] and inset[x] <= y < N - inset[x]
    g = [['.'] * (N + 2) for _ in range(N + 2)]
    for y in range(-1, N + 1):
        for x in range(-1, N + 1):
            if inside(x, y):
                edge = any(not inside(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
                g[y + 1][x + 1] = 'K' if edge else 'F'
            elif any(inside(x + dx, y + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
                g[y + 1][x + 1] = 'W'
    return png([''.join(r) for r in g], dict(K='#2a2640', W='#ffffff', F=fill))

HUD_IMG = ref_button(REF)
HUD_IMG_DN = ref_button(REF, shadow=False)
HUD_IMG_ON = ref_button(REF_ON)
CHAT_IN = ref_outline('#ffffff')
CHAT_IN_ON = ref_outline('#fffaf4')


# ── 둥근 모서리 (도트 원): 반지름 R칸. R=6 → 각 줄 들여쓰기 4,2,1,1,0,0 (상단 버튼과 같은 곡선) ──
import math
def corner_insets(R):
    return [max(0, round(R - math.sqrt(R * R - (R - y - 0.5) ** 2))) for y in range(R)]
def round_rows(R, fill='F', shade=None, open_top=False, open_bottom=False, hi=None):
    """(2R+1)칸 정사각 9-slice 그림. 테두리 K, 안 fill, 아래 안쪽 두 줄 shade(있으면)"""
    ins = corner_insets(R); N = 2 * R + 1
    def row_inset(y):
        if y < R and not open_top: return ins[y]
        if y > R and not open_bottom: return ins[N - 1 - y]
        return 0
    inside = lambda x, y: 0 <= y < N and row_inset(y) <= x < N - row_inset(y)
    rows = []
    for y in range(N):
        r = ''
        for x in range(N):
            if not inside(x, y): r += '.'; continue
            nb = [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
            edge = any(not inside(a, b_) and not (open_top and b_ < 0) and not (open_bottom and b_ >= N) for a, b_ in nb)
            if edge: r += 'K'
            elif shade and not open_bottom and y >= N - 3: r += shade
            elif hi and not open_top and y <= 2 and y == min(yy for yy in range(N) if inside(x, yy)) + 1: r += hi   # 위 안쪽 밝은 줄
            else: r += fill
        rows.append(r)
    return rows
def notch_polygon(R, unit='--fu'):
    """위쪽 두 모서리를 도트 원으로 깎는 clip-path (아래쪽은 그대로)"""
    ins = corner_insets(R); u = lambda n: f'calc(var({unit}) * {n})'
    pts = ['0 100%']
    for y in reversed(range(R)):
        pts += [f'{u(ins[y])} {u(y + 1)}', f'{u(ins[y])} {u(y)}']
    for y in range(R):
        pts += [f'calc(100% - {u(ins[y])}) {u(y)}', f'calc(100% - {u(ins[y])}) {u(y + 1)}']
    pts.append('100% 100%')
    return 'polygon(' + ', '.join(pts) + ')'
RR = 6   # 꾸미기 창·아이템 칸·탭 줄 모서리 반지름 (도트 칸)

# ── 색 ──
K = '#2a2640'      # 선 (한 가지 색만)
W = '#f7f9fc'      # 창 바탕 (쿨화이트)
F = '#e9eff6'      # 아이템 칸 바탕
WH = '#ffffff'
S = '#d6dfe9'      # 버튼 아래 그림자
ORG, ORG_HI, ORG_LO = '#f26b1d', '#ff9a52', '#c24f10'

# ── 모양 (글자 = 색 자리, . = 투명) ──
ROUND7 = lambda c: ['..KKK..', f'.K{c*3}K.', f'K{c*5}K', f'K{c*5}K', f'K{c*5}K', f'.K{c*3}K.', '..KKK..']  # 모서리 3칸
TAB = ['..KKK..', '.KFFFK.', 'KFFFFFK', 'KFFFFFK', 'KFFFFFK']    # 위 3, 아래 1 (칸 윗선을 덮어서 열린 모양)
SMALL = lambda c: ['.KKK.', f'K{c*3}K', f'K{c*3}K', f'K{c*3}K', '.KKK.']           # 모서리 2칸
SMALL_SH = lambda c, s: ['.KKK.', f'K{c*3}K', f'K{c*3}K', f'K{s*3}K', '.KKK.']   # 아래 그림자 한 줄
BTN = lambda c, h, s: ['.KKK.', f'K{h*3}K', f'K{c*3}K', f'K{s*3}K', f'K{s*3}K', '.KKK.']   # 위 2, 아래 3 (입체 버튼)
BTN_DN = lambda c, h, s: ['.KKK.', f'K{s*3}K', f'K{c*3}K', f'K{c*3}K', f'K{s*3}K', '.KKK.']
# 둥근 모서리 2계단(꾸미기 창과 같은 모양) — 버튼·입력칸용
R7 = lambda c: ['..KKK..', f'.K{c*3}K.', f'K{c*5}K', f'K{c*5}K', f'K{c*5}K', f'.K{c*3}K.', '..KKK..']
R7_SH = lambda c, s: ['..KKK..', f'.K{c*3}K.', f'K{c*5}K', f'K{c*5}K', f'K{s*5}K', f'.K{s*3}K.', '..KKK..']
R7_BTN = lambda c, h, s: ['..KKK..', f'.K{h*3}K.', f'K{c*5}K', f'K{c*5}K', f'K{s*5}K', f'.K{s*3}K.', '..KKK..']
R7_DN = lambda c, h, s: ['..KKK..', f'.K{s*3}K.', f'K{c*5}K', f'K{c*5}K', f'K{c*5}K', f'.K{s*3}K.', '..KKK..']

P = dict(K=K, W=W, F=F, H=WH, S=S, w=WH, O=ORG, o=ORG_HI, l=ORG_LO, p='#ffe9d4', q='#ffd6b0', L='#c6d1dc', g='#e3e9ef', d=K)
ITEM_LINE = dict(P, K='#c6d1dc')     # 아이템 칸은 연한 선 (고른 것만 진한 선)
FR = {
    'panel': frame(round_rows(RR, 'W'), P, (RR, RR, RR, RR)),
    'box': frame(ROUND7('F'), P, (3, 3, 3, 3)),
    'tab': frame(TAB, P, (3, 3, 1, 3)),
    'item': frame(SMALL_SH('w', 'g'), ITEM_LINE, (2, 2, 2, 2)),
    'sel': frame(SMALL_SH('p', 'q'), P, (2, 2, 2, 2)),
    'lock': frame(SMALL('g'), ITEM_LINE, (2, 2, 2, 2)),
    'input': frame(round_rows(5, 'w'), P, (5, 5, 5, 5)),
    'inputOn': frame(round_rows(5, 'w'), dict(P, K=ORG), (5, 5, 5, 5)),
    'btn': frame(round_rows(5, 'W', shade='S', hi='w'), P, (5, 5, 5, 5)),
    'btnDn': frame(round_rows(5, 'W', hi='S'), P, (5, 5, 5, 5)),
    'start': frame(round_rows(5, 'O', shade='l', hi='o'), P, (5, 5, 5, 5)),
    'startDn': frame(round_rows(5, 'O', hi='l'), P, (5, 5, 5, 5)),
    'startOff': frame(round_rows(5, 'L', shade='g', hi='g'), dict(P, L='#b9c4cf', g='#c9d2db'), (5, 5, 5, 5)),
    'hud': frame(SNOW_BTN, SNOW, (4, 4, 8, 4), '--u'),
    'hudDn': frame(SNOW_BTN_DN, SNOW, (4, 4, 8, 4), '--u'),
    'hudOn': frame(SNOW_BTN_DN, SNOW_ON, (4, 4, 8, 4), '--u'),
    'flat': frame(R7('W'), P, (3, 3, 3, 3)),
    'flatS': frame(SMALL('W'), P, (2, 2, 2, 2)),
    # 캐릭터 위 이름표: 캐릭터보다 튀지 않게 작은 도트(--u)로
    'tag': frame(R7('W'), P, (3, 3, 3, 3), '--u'),
    'tagMe': frame(R7('O'), P, (3, 3, 3, 3), '--u'),
    'meItem': frame(SMALL('p'), P, (2, 2, 2, 2)),
}

NOTCH = ('polygon(var(--fu) 0, calc(100% - var(--fu)) 0, calc(100% - var(--fu)) var(--fu), 100% var(--fu), '
         '100% calc(100% - var(--fu)), calc(100% - var(--fu)) calc(100% - var(--fu)), calc(100% - var(--fu)) 100%, '
         'var(--fu) 100%, var(--fu) calc(100% - var(--fu)), 0 calc(100% - var(--fu)), 0 var(--fu), var(--fu) var(--fu))')

PILL_TAG = pill_bg(P, 'W', '--fp', 16)   # 캐릭터 위 이름표: 양옆 반원, 작게 (글씨 갈무리9)
PILL_ME = pill_bg(P, 'O', '--fp', 16)
PILL_TAG_PC = pill_bg(P, 'W', '--fp', 19)   # PC: 글씨 갈무리11(12px)로 한 단계 크게
PILL_ME_PC = pill_bg(P, 'O', '--fp', 19)
TAB_OFF = '#cfdae6'   # 고르지 않은 탭: 칸 색(F)보다 한 톤 어둡게
TOP_LINE = png(round_rows(RR, '.', open_bottom=True)[:RR + 1], dict(K=K))   # 탭 줄 위쪽 테두리 (안은 비움)
BOTTOM_BOX = png(round_rows(RR, 'F', shade='S', open_top=True)[RR:], dict(K=K, F=F, S='#dde6f0'))  # 칸 아래쪽 (위는 열림, 아래 안쪽 그늘 두 줄)
TOP_NOTCH = notch_polygon(RR)
TOP_NOTCH_DEEP = TOP_NOTCH.replace('0 100%', '0 calc(100% + var(--fu) * 12)').replace('100% 100%', '100% calc(100% + var(--fu) * 12)')  # 아래 칸에 걸친 2줄까지 보이게
# 고르지 않은 탭 칸 (레퍼런스처럼 직각 안쪽 모서리 없이): 왼쪽 3칸 + 가운데 1칸 + 오른쪽 3칸, 가운데 줄 1 + 아래 5줄(2줄은 아래 칸에 걸침)
TAB_LEFT = {
    'round': ['KDD', 'KDD', 'KKK', '...', '...'],   # 고른 탭과 만나는 쪽: 아래는 직각 그대로 (밝은 면 쪽에서 보면 안쪽으로 꺾이는 모서리)
    'join':  ['KDD', 'KDD', 'KKK', '...', '...'],   # 고르지 않은 칸끼리: 이어짐
    'edge':  ['KDD', 'KDD', 'KKK', '...', '...'],   # 줄 맨 끝 (둥근 이음은 아래 모서리 조각이 그림)
}
def tab_cell(lt, rt):
    L = TAB_LEFT[lt]; R = [r[::-1] for r in TAB_LEFT[rt]]
    mid_col = ['D', 'D', 'K', '.', '.']
    rows = ['KDD' + 'D' + 'DDK']   # 가운데(늘어나는) 줄
    rows += [L[i] + mid_col[i] + R[i] for i in range(5)]
    return png(rows, dict(K=K, D=TAB_OFF))
TAB_CELLS = {(l, r): tab_cell(l, r) for l in TAB_LEFT for r in TAB_LEFT}

def light_corner(which):
    """밝은 면(고른 탭·아래 칸)이 바깥으로 튀어나온 모서리를 다른 곳과 같은 반지름(RR)으로 둥글게 깎는 조각.
    which = 'tl' | 'tr' (밝은 면의 왼쪽 위 / 오른쪽 위). 곡선 바깥은 어두운 탭 색, 원래 선 자리는 선, 곡선 안쪽은 투명"""
    full = round_rows(RR, 'F')
    blk = [r[:RR] for r in full[:RR]]                 # 왼쪽 위 RR×RR
    out = []
    for y, r in enumerate(blk):
        row = ''
        for x, c in enumerate(r):
            if c == '.': row += 'K' if (y == 0 or x == 0) else 'D'
            elif c == 'K': row += 'K'
            else: row += '.'
        out.append(row)
    if which == 'tr': out = [r[::-1] for r in out]
    return png(out, dict(K=K, D=TAB_OFF))
CORNER_TL = light_corner('tl')
CORNER_TR = light_corner('tr')
b = 'body.uix'
css = f'''/* 게임 UI 테두리 — tools/gen_ui_styles.py 가 만든 파일 (직접 고치지 말고 생성기를 고칠 것) */
/* 꾸미기 창 */
{b} .select-panel {{ {FR["panel"]} padding: calc(var(--fu) * 2); color: {K}; }}
{b} .select-panel .game-title {{ font-family: "Galmuri11", sans-serif; font-size: 13px; font-weight: 800; color: {ORG}; letter-spacing: 0.5px; margin-bottom: 2px; }}
{b} .select-panel h1 {{ font-family: "Galmuri11", sans-serif; font-size: 22px; font-weight: 700; line-height: 1.2; margin: 0; color: {K}; }}
{b} .select-panel .sub {{ font-family: "Galmuri11", sans-serif; font-size: 14px; margin: 4px 0 14px; color: #607080; }}
{b} .name-row label, {b} .palette-label {{ color: #607080; }}
/* 탭: 아이템 칸 윗부분에 붙은 한 줄 (레퍼런스 IMG_4370) — 고른 탭은 칸과 같은 색으로 이어지고, 나머지 탭은 한 톤 어둡게 파인 칸 */
{b} .slot-tabs {{ position: relative; display: flex; align-items: stretch; gap: 0; padding: 0; margin: 0; background: {F}; box-shadow: none;
  clip-path: {TOP_NOTCH_DEEP}; z-index: 1; }}
{b} .slot-tabs::after {{ content: ''; position: absolute; left: 0; right: 0; top: 0; bottom: 0; z-index: 3; pointer-events: none;
  border-style: solid; border-color: transparent; border-width: calc(var(--fu) * {RR}) calc(var(--fu) * {RR}) 0 calc(var(--fu) * {RR});
  border-image: {TOP_LINE} {RR} {RR} 0 {RR} / calc(var(--fu) * {RR}) calc(var(--fu) * {RR}) 0 calc(var(--fu) * {RR}) / 0 stretch; image-rendering: pixelated; }}
{b} .slot-tab, {b} .look-dice {{ position: relative; z-index: 2; margin: 0 0 calc(var(--fu) * -2); box-shadow: none; background: none;
  border-style: solid; border-color: transparent; border-width: 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3); image-rendering: pixelated; }}
{b} .slot-tab {{ flex: 1 1 0; min-width: 0; color: #74859a; padding: calc(var(--fu) * 2 + 5px) 0 2px; }}
{b} .slot-tab:hover {{ color: {K}; }}
{b} .slot-tab.active {{ color: {K}; }}
{b} .look-dice {{ flex: 0 0 auto; width: 44px; height: auto; align-self: stretch; padding: calc(var(--fu) * 2) 0 0; display: flex; align-items: center; justify-content: center; }}
{b} .look-dice.off {{ cursor: default; }}
{b} .look-dice.off .pxi-svg {{ visibility: hidden; }}
{b} .tl-join {{ margin-left: calc(var(--fu) * -1); }}   /* 고르지 않은 칸끼리 사이 선 한 줄로 */
/* 밝은 면이 바깥으로 튀어나온 모서리 = 다른 곳과 같은 둥글기 (RR칸 곡선 조각)
   - 고른 탭 위쪽 양 모서리: 옆 어두운 칸 세로선 바깥 위
   - 탭 줄 양 끝 어두운 칸 아래: 아래 칸 테두리와 만나는 곳 */
{b} .tl-round::before, {b} .tr-round::after, {b} .tl-edge::before, {b} .tr-edge::after {{ content: ''; position: absolute; z-index: 3; pointer-events: none;
  width: calc(var(--fu) * {RR}); height: calc(var(--fu) * {RR}); image-rendering: pixelated; background: 0 0 / 100% 100% no-repeat; }}
{b} .tl-round::before {{ top: 0; left: calc(var(--fu) * -{RR + 2}); background-image: {CORNER_TR}; }}
{b} .tr-round::after {{ top: 0; right: calc(var(--fu) * -{RR + 2}); background-image: {CORNER_TL}; }}
{b} .tl-edge::before {{ top: calc(100% + var(--fu) * 2); left: calc(var(--fu) * -3); background-image: {CORNER_TL}; }}
{b} .tr-edge::after {{ top: calc(100% + var(--fu) * 2); right: calc(var(--fu) * -3); background-image: {CORNER_TR}; }}
{b} .tl-round.tr-round {{ border-image: {TAB_CELLS[('round', 'round')]} 0 3 5 3 fill / 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3) / 0 stretch; }}
{b} .tl-round.tr-join {{ border-image: {TAB_CELLS[('round', 'join')]} 0 3 5 3 fill / 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3) / 0 stretch; }}
{b} .tl-round.tr-edge {{ border-image: {TAB_CELLS[('round', 'edge')]} 0 3 5 3 fill / 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3) / 0 stretch; }}
{b} .tl-join.tr-round {{ border-image: {TAB_CELLS[('join', 'round')]} 0 3 5 3 fill / 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3) / 0 stretch; }}
{b} .tl-join.tr-join {{ border-image: {TAB_CELLS[('join', 'join')]} 0 3 5 3 fill / 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3) / 0 stretch; }}
{b} .tl-join.tr-edge {{ border-image: {TAB_CELLS[('join', 'edge')]} 0 3 5 3 fill / 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3) / 0 stretch; }}
{b} .tl-edge.tr-round {{ border-image: {TAB_CELLS[('edge', 'round')]} 0 3 5 3 fill / 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3) / 0 stretch; }}
{b} .tl-edge.tr-join {{ border-image: {TAB_CELLS[('edge', 'join')]} 0 3 5 3 fill / 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3) / 0 stretch; }}
{b} .tl-edge.tr-edge {{ border-image: {TAB_CELLS[('edge', 'edge')]} 0 3 5 3 fill / 0 calc(var(--fu) * 3) calc(var(--fu) * 5) calc(var(--fu) * 3) / 0 stretch; }}
{b} .cards {{ border-style: solid; border-color: transparent; border-width: 0 calc(var(--fu) * {RR}) calc(var(--fu) * {RR}) calc(var(--fu) * {RR});
  border-image: {BOTTOM_BOX} 0 {RR} {RR} {RR} fill / 0 calc(var(--fu) * {RR}) calc(var(--fu) * {RR}) calc(var(--fu) * {RR}) / 0 stretch; image-rendering: pixelated;
  background: none; box-shadow: none; margin: 0 0 12px; padding: 8px 2px 4px; }}
{b} .card {{ {FR["item"]} width: 52px; height: 52px; padding: 0; display: flex; align-items: center; justify-content: center; }}
{b} .card .thumb {{ width: 40px; height: 40px; }}
{b} .card:active:not(.locked) {{ transform: translateY(var(--fu)); }}
{b} .card.selected {{ {FR["sel"]} }}
{b} .card.locked {{ {FR["lock"]} }}
{b} .lock-icon {{ right: calc(var(--fu) * -2); bottom: calc(var(--fu) * -2); }}
{b} .chip {{ width: 22px; height: 22px; border: 0; background: var(--c); clip-path: {NOTCH}; transform: none; box-shadow: inset 0 0 0 var(--fu) rgba(42, 38, 64, 0.5); }}
{b} .chip:hover:not(.selected) {{ box-shadow: inset 0 0 0 var(--fu) {K}; }}
{b} .chip.selected {{ box-shadow: inset 0 0 0 var(--fu) {K}, inset 0 0 0 calc(var(--fu) * 2) #fff; }}
{b} .palette {{ gap: 7px; }}
{b} .name-row {{ gap: 8px; }}
{b} .name-row input {{ {FR["input"]} margin: 0; padding: 2px 6px; outline: none; }}
{b} .name-row input:focus {{ {FR["inputOn"]} }}
{b} .dice-btn {{ {FR["btn"]} margin: 0; width: 48px; height: auto; align-self: stretch; padding: 0; }}
{b} .dice-btn:active {{ {FR["btnDn"]} transform: none; }}
{b} .start-btn {{ {FR["start"]} margin: 4px 0 0; width: 100%; padding: 3px; color: #fff; text-shadow: var(--fp) var(--fp) 0 {ORG_LO}; transform: none; }}
{b} .start-btn:active:not(:disabled) {{ {FR["startDn"]} transform: none; }}
{b} .start-btn:disabled {{ {FR["startOff"]} text-shadow: none; }}
@media (max-width: 520px) {{
  {b} .select-panel {{ padding: var(--fu) 0 0; }}
  {b} .select-panel h1 {{ font-size: 20px; }}
  {b} .select-panel .sub {{ font-size: 13px; margin-bottom: 12px; }}
  {b} .chip {{ width: 20px; height: 20px; }}
  {b} .palette {{ gap: 4px; }}
  {b} .cards {{ padding: 6px 0 2px; }}
}}

/* 게임 중 위쪽 버튼 */
{b} .hud-btn {{ {FR["hud"]} }}
{b} .hud-btn.hud-icon {{ border: 0; box-shadow: none; image-rendering: pixelated; width: calc(var(--u) * 27); height: calc(var(--u) * 27);
  background: {HUD_IMG} 0 0 / 100% 100% no-repeat; padding: 0 var(--u) calc(var(--u) * 6) 0; align-items: center; justify-content: center; }}
{b} .hud-btn.hud-icon:active {{ background-image: {HUD_IMG_DN}; transform: translate(var(--u), calc(var(--u) * 2)); }}
{b} .hud-btn.hud-icon.on {{ background-image: {HUD_IMG_ON}; }}
{b} .hud-icon.on .pxi-svg .k {{ fill: {K}; }} {b} .hud-icon.on .pxi-svg .w {{ fill: #fff; }}
{b} .hud-name {{ display: none !important; }} /* 왼쪽 위 내 이름: 안 보이게 (나중에 채널 표시 자리) */
{b} .hud-name-old {{ {FR["flat"]} padding: 0 8px; height: 42px; display: flex; align-items: center; }}

@media (max-width: 520px) {{

}}
{b} .vol-box {{ {FR["flat"]} }}
@media (max-width: 520px) {{ {b} .hud-name {{ padding: 0 6px; height: 30px; display: block; line-height: calc(30px - var(--fu) * 6); }} }}

/* 조작 방법 · 채널 창 */
{b} .guide {{ {FR["panel"]} padding: 8px 10px 4px; }}
{b} .channel-box {{ {FR["panel"]} }}
{b} .ch-item {{ {FR["item"]} margin: 4px 0; }}
{b} .ch-item:hover {{ {FR["flatS"]} }}
{b} .ch-item.me {{ {FR["meItem"]} }}

/* 채팅 */
{b} .chat-input {{ border-style: solid; border-color: transparent; border-width: calc(var(--u) * 6); border-image: {CHAT_IN} 6 fill / calc(var(--u) * 6) / 0 stretch;
  image-rendering: pixelated; background: none; box-shadow: none; margin: 0; height: calc(var(--u) * 26); padding: 0 2px; }}
{b} .chat-input:focus {{ border-image-source: {CHAT_IN_ON}; box-shadow: none; }}
{b} .chat-form {{ align-items: flex-start; }}
{b} .chat-send {{ border: 0; box-shadow: none; image-rendering: pixelated; margin: 0; flex: 0 0 auto; width: calc(var(--u) * 27); height: calc(var(--u) * 27);
  background: {HUD_IMG} 0 0 / 100% 100% no-repeat; padding: 0 var(--u) calc(var(--u) * 6) 0; display: flex; align-items: center; justify-content: center; }}
{b} .chat-send:active {{ background-image: {HUD_IMG_DN}; transform: translate(var(--u), calc(var(--u) * 2)); }}
{b} .chat.open .chat-send {{ background-image: {HUD_IMG}; }}
{b} .chat.open .chat-send .pxi-svg .k {{ fill: {K}; }}

/* 이름표 · 말풍선 */
{b} .name-tag {{ {PILL_TAG} font-family: "Galmuri9", "Galmuri11", sans-serif; font-size: calc(var(--fp) * 10); font-weight: 400; }}
{b} .name-tag.me {{ {PILL_ME} color: #fff; text-shadow: var(--fp) var(--fp) 0 {ORG_LO}; }}
@media (min-width: 521px) {{
  {b} .name-tag {{ {PILL_TAG_PC} font-family: "Galmuri11", sans-serif; font-size: calc(var(--fp) * 12); }}
  {b} .name-tag.me {{ {PILL_ME_PC} }}
}}
{b} .bubble {{ {FR["flatS"]} padding: 3px 8px 4px; }}
/* 말풍선 꼬리: 테두리 아랫선을 한 칸 열고 계단 모양으로 */
{b} .bubble::before, {b} .bubble::after {{ content: ''; position: absolute; left: 50%; transform: translateX(-50%); margin: 0; border: 0; }}
{b} .bubble::before {{ top: calc(100% + var(--fu) * 2); width: calc(var(--fu) * 4); height: calc(var(--fu) * 2); background: {K};
  clip-path: polygon(0 0, 100% 0, 100% 50%, 75% 50%, 75% 100%, 25% 100%, 25% 50%, 0 50%); }}
{b} .bubble::after {{ top: calc(100% + var(--fu)); width: calc(var(--fu) * 2); height: calc(var(--fu) * 2); background: {W}; clip-path: none; }}
'''
open('css/ui-styles.css', 'w', encoding='utf-8').write(css)
print('ok', len(css))
