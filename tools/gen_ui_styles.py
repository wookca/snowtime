# 꾸미기 창 스타일 시안(A·B·C) CSS 만들기
# 테두리는 글자 그림(9-slice)으로 그려서 border-image 로 씀 → 모서리 계단, 선 굵기 모두 도트 한 칸(--u) 단위
# 실행: python3 tools/gen_ui_styles.py  →  css/ui-styles.css
# 게임에서 보기: index.html?ui=a (b, c)

def hexrgba(col):
    a = 1.0
    if isinstance(col, tuple):
        col, a = col
    c = col.lstrip('#')
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), round(a * 255))

def svg(rows, pal):
    """글자 그림 → 작은 PNG (data URI). 브라우저가 픽셀 그대로 키우도록 image-rendering: pixelated 와 함께 씀"""
    import base64, io
    from PIL import Image
    h = len(rows); w = len(rows[0])
    assert all(len(r) == w for r in rows), rows
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != '.':
                im.putpixel((x, y), hexrgba(pal[ch]))
    buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
    return 'url(data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode() + ')'

def frame(rows, pal, sl):
    """sl = (위, 오른쪽, 아래, 왼쪽) 도트 수"""
    t, r, b, l = sl
    img = svg(rows, pal)
    bw = ' '.join(f'calc(var(--u) * {n})' for n in sl)
    return (f'border-style: solid; border-color: transparent; border-width: {bw}; '
            f'border-image: {img} {t} {r} {b} {l} fill / {bw} / 0 stretch; image-rendering: pixelated; background: none; box-shadow: none;')

# ── 공통 모양 (글자 = 색 자리) ─────────────────
PANEL7 = ['...OOO...', '.OOWWWOO.', '.OWWWWWO.', 'OWWWWWWWO', 'OWWWWWWWO', 'OWWWWWWWO', '.OSSSSSO.', '.OOSSSOO.', '...OOO...']  # 둥근 모서리 4칸
BOX7 = ['..OOO..', '.OFFFO.', 'OFFFFFO', 'OFFFFFO', 'OFFFFFO', '.OFFFO.', '..OOO..']
TAB = ['..OOO..', '.OFFFO.', 'OFFFFFO', 'OFFFFFO', 'OFFFFFO']          # 위 3, 아래 1 (칸 위 선을 덮음)
ITEM = ['.OOO.', 'OWWWO', 'OWWWO', 'OSSSO', '.OOO.']
FLAT = ['.OOO.', 'OWWWO', 'OWWWO', 'OWWWO', '.OOO.']
BTN = ['.OOO.', 'OHHHO', 'OWWWO', 'OSSSO', 'OSSSO', '.OOO.']           # 위 2, 아래 3 (입체 버튼)
BTN_DOWN = ['.OOO.', 'OSSSO', 'OWWWO', 'OWWWO', 'OSSSO', '.OOO.']

STYLES = {}

# A. 말랑 도트 — 진한 선 없이 연한 하늘빛 테두리, 흰 창, 은은한 아래 그림자
A = dict(O='#b7c8dc', W='#ffffff', S='#dfe8f1', F='#eef4fa', H='#ffffff')
A_ACC = dict(O='#d4580f', W='#f26b1d', H='#ff9452', S='#c9500d')
A_SEL = dict(O='#f26b1d', W='#fff1e3', S='#fff1e3')
A_LOCK = dict(O='#ccd7e3', W='#e7eef5', S='#e7eef5')
STYLES['a'] = dict(
    name='말랑 도트',
    panel=frame(PANEL7, A, (4, 4, 4, 4)), box=frame(BOX7, A, (3, 3, 3, 3)), tab=frame(TAB, A, (3, 3, 1, 3)),
    item=frame(ITEM, A, (2, 2, 2, 2)), sel=frame(FLAT, A_SEL, (2, 2, 2, 2)), lock=frame(FLAT, A_LOCK, (2, 2, 2, 2)),
    input=frame(FLAT, A, (2, 2, 2, 2)), inputFocus=frame(FLAT, dict(O='#f26b1d', W='#ffffff'), (2, 2, 2, 2)),
    btn=frame(BTN, A, (2, 2, 3, 2)), btnDown=frame(BTN_DOWN, A, (2, 2, 3, 2)),
    start=frame(BTN, A_ACC, (2, 2, 3, 2)), startDown=frame(BTN_DOWN, A_ACC, (2, 2, 3, 2)),
    startOff=frame(BTN, dict(O='#b3c0cd', W='#c9d4de', H='#d6dee6', S='#b9c6d2'), (2, 2, 3, 2)),
    ink='#3f4a5c', mute='#8a99aa', tabOff='#9aa9b9', chipLine='rgba(40,50,70,0.22)', accent='#f26b1d',
    startText='#ffffff', startShadow='#c9500d', extra='',
)

# B. 포켓몬 대화창 — 진한 남색 한 칸 선 + 하늘색 두 칸 띠 + 둥근 계단 모서리
PANEL9 = ['..KKKKK..', '.KBBBBBK.', 'KBBBBBBBK', 'KBBWWWBBK', 'KBBWWWBBK', 'KBBWWWBBK', 'KBBBBBBBK', '.KBBBBBK.', '..KKKKK..']  # 하늘색 띠 2칸
B = dict(K='#2a2640', B='#7fb0e3', W='#fbfaf3', O='#2a2640', F='#edf2f7', S='#d5dde6', H='#ffffff')
B_ITEM = dict(O='#c3cfdb', W='#ffffff', S='#e3e9ef')
B_SEL = dict(O='#2a2640', W='#ffe7cf', S='#ffd2a8')
B_LOCK = dict(O='#c3cfdb', W='#e3e9ef', S='#e3e9ef')
B_ACC = dict(O='#2a2640', W='#f26b1d', H='#ff9a52', S='#c24f10')
STYLES['b'] = dict(
    name='포켓몬 대화창',
    panel=frame(PANEL9, B, (4, 4, 4, 4)), box=frame(BOX7, B, (3, 3, 3, 3)), tab=frame(TAB, B, (3, 3, 1, 3)),
    item=frame(ITEM, B_ITEM, (2, 2, 2, 2)), sel=frame(ITEM, B_SEL, (2, 2, 2, 2)), lock=frame(FLAT, B_LOCK, (2, 2, 2, 2)),
    input=frame(FLAT, dict(O='#2a2640', W='#ffffff'), (2, 2, 2, 2)), inputFocus=frame(FLAT, dict(O='#f26b1d', W='#ffffff'), (2, 2, 2, 2)),
    btn=frame(BTN, B, (2, 2, 3, 2)), btnDown=frame(BTN_DOWN, B, (2, 2, 3, 2)),
    start=frame(BTN, B_ACC, (2, 2, 3, 2)), startDown=frame(BTN_DOWN, B_ACC, (2, 2, 3, 2)),
    startOff=frame(BTN, dict(O='#2a2640', W='#b9c4cf', H='#ccd5de', S='#a3b0bd'), (2, 2, 3, 2)),
    ink='#2a2640', mute='#6b7a89', tabOff='#8a98a8', chipLine='rgba(42,38,64,0.55)', accent='#f26b1d',
    startText='#ffffff', startShadow='#c24f10',
    # 고른 아이템 왼쪽 위에 ▶ 커서 대신 주황 점 (포켓몬 메뉴 느낌)
    extra='',
)

# C. 밤하늘 창 — 어두운 남색 반투명 창, 흰 글씨, 연한 남색 테두리 (눈밭과 대비)
C = dict(K='#11122a', L='#6f7fc0', N=('#1d2040', 0.93), W=('#1d2040', 0.93), S='#2a2e55', O='#4c5590', F='#2a2e55', H='#3a3f6e')
C_ITEM = dict(O='#4c5590', W='#353a68', S='#2c3058')
C_SEL = dict(O='#ffb27a', W='#5a4566', S='#4d3c5a')
C_LOCK = dict(O='#3c4475', W='#262a4c', S='#262a4c')
C_ACC = dict(O='#11122a', W='#f26b1d', H='#ff9a52', S='#b84a0e')
PANEL9C = ['..KKKKK..', '.KLLLLLK.', 'KLNNNNNLK', 'KLNNNNNLK', 'KLNNNNNLK', 'KLNNNNNLK', 'KLNNNNNLK', '.KLLLLLK.', '..KKKKK..']
STYLES['c'] = dict(
    name='밤하늘 창',
    panel=frame(PANEL9C, C, (4, 4, 4, 4)), box=frame(BOX7, C, (3, 3, 3, 3)), tab=frame(TAB, C, (3, 3, 1, 3)),
    item=frame(ITEM, C_ITEM, (2, 2, 2, 2)), sel=frame(FLAT, C_SEL, (2, 2, 2, 2)), lock=frame(FLAT, C_LOCK, (2, 2, 2, 2)),
    input=frame(FLAT, dict(O='#4c5590', W='#14162e'), (2, 2, 2, 2)), inputFocus=frame(FLAT, dict(O='#ffb27a', W='#14162e'), (2, 2, 2, 2)),
    btn=frame(BTN, dict(O='#4c5590', W='#2f3460', H='#3d4378', S='#22264a'), (2, 2, 3, 2)),
    btnDown=frame(BTN_DOWN, dict(O='#4c5590', W='#2f3460', H='#3d4378', S='#22264a'), (2, 2, 3, 2)),
    start=frame(BTN, C_ACC, (2, 2, 3, 2)), startDown=frame(BTN_DOWN, C_ACC, (2, 2, 3, 2)),
    startOff=frame(BTN, dict(O='#11122a', W='#4a5078', H='#565c86', S='#3c4166'), (2, 2, 3, 2)),
    ink='#eef1ff', mute='#9aa5d0', tabOff='#7c86b4', chipLine='rgba(255,255,255,0.28)', accent='#ffb27a',
    startText='#ffffff', startShadow='#b84a0e',
    extra='''
B .select-panel input::placeholder { color: #7480b0; }
B .name-row input { color: #eef1ff; }
B .dice-btn .pxi-svg .k, B .look-dice .pxi-svg .k { fill: #dfe5ff; }
B .dice-btn .pxi-svg .w, B .look-dice .pxi-svg .w { fill: #2f3460; }
B .none-icon .k { fill: #8a94c4; } B .none-icon .g { fill: #6f7aae; }
B .card.locked .art { filter: brightness(0) invert(1) opacity(0.18); }
B .lock-icon .k { fill: #11122a; } B .lock-icon .g { fill: #c4cbe8; }
B .look-hint { background: #eef1ff; color: #1d2040; }
''',
)

NOTCH = ('polygon(var(--u) 0, calc(100% - var(--u)) 0, calc(100% - var(--u)) var(--u), 100% var(--u), '
         '100% calc(100% - var(--u)), calc(100% - var(--u)) calc(100% - var(--u)), calc(100% - var(--u)) 100%, '
         'var(--u) 100%, var(--u) calc(100% - var(--u)), 0 calc(100% - var(--u)), 0 var(--u), var(--u) var(--u))')

out = ['/* 꾸미기 창 스타일 시안 — tools/gen_ui_styles.py 가 만든 파일 (직접 고치지 말고 생성기를 고칠 것) */',
       '/* 공통 배치: 테두리 두께가 도트 칸 단위라 여백도 도트 칸으로 */',
       '''body.uix .select-panel { padding: calc(var(--u) * 6) calc(var(--u) * 6) calc(var(--u) * 6); }
body.uix .select-panel h1 { font-size: var(--f-big); line-height: 1.05; margin: 0; }
body.uix .select-panel .sub { font-size: var(--f-small); font-family: "Galmuri11", "Galmuri14", sans-serif; margin: 4px 0 12px; }
body.uix .game-title { font-size: var(--f-small); margin-bottom: 4px; }
body.uix .slot-tabs { padding-left: calc(var(--u) * 3); gap: var(--u); }
body.uix .slot-tab { margin: 0; padding: 6px 12px 6px; border-style: solid; border-color: transparent; border-width: calc(var(--u) * 3) calc(var(--u) * 3) var(--u) calc(var(--u) * 3); background: none; box-shadow: none; }
body.uix .slot-tab.active { margin-bottom: calc(var(--u) * -1); padding-bottom: 6px; }
body.uix .cards { margin: 0 0 12px; padding: 10px; }
body.uix .card { width: 52px; height: 52px; padding: 0; display: flex; align-items: center; justify-content: center; }
body.uix .card .thumb { width: 40px; height: 40px; }
body.uix .card:active:not(.locked) { transform: translateY(var(--u)); }
body.uix .card.selected { box-shadow: none; }
body.uix .lock-icon { right: calc(var(--u) * -3); bottom: calc(var(--u) * -3); }
body.uix .chip { width: 22px; height: 22px; border: 0; background: var(--c); clip-path: ''' + NOTCH + '''; transform: none; }
body.uix .chip.selected { box-shadow: inset 0 0 0 var(--u) var(--chip-sel), inset 0 0 0 calc(var(--u) * 2) #fff; }
body.uix .palette { gap: 7px; }
body.uix .name-row { gap: 8px; }
body.uix .name-row input { margin: 0; padding: 8px 10px; outline: none; }
body.uix .dice-btn { margin: 0; width: 44px; height: auto; align-self: stretch; padding: 0; }
body.uix .dice-btn:active { transform: none; }
body.uix .start-btn { margin: 4px 0 0; width: 100%; padding: 10px; transform: none; }
body.uix .start-btn:active:not(:disabled) { transform: none; padding-top: 11px; padding-bottom: 9px; }
body.uix .look-dice { box-shadow: none; }
@media (max-width: 520px) {
  body.uix .select-panel { padding: calc(var(--u) * 5) calc(var(--u) * 4) calc(var(--u) * 4); }
  body.uix .slot-tab { padding: 6px 4px; }
  body.uix .chip { width: 20px; height: 20px; }
  body.uix .palette { gap: 4px; }
  body.uix .cards { padding: 8px 6px; }
}''']
for key, st in STYLES.items():
    b = f'body.ui-{key}'
    out.append(f'\n/* ── {key.upper()}. {st["name"]} ── */')
    out.append(f'''{b} .select-panel {{ {st["panel"]} color: {st["ink"]}; --chip-sel: {st["accent"]}; }}
{b} .select-panel .sub, {b} .name-row label, {b} .palette-label {{ color: {st["mute"]}; }}
{b} .select-panel h1 {{ color: {st["ink"]}; }}
{b} .cards {{ {st["box"]} }}
{b} .slot-tab {{ color: {st["tabOff"]}; }}
{b} .slot-tab:hover {{ color: {st["ink"]}; }}
{b} .slot-tab.active {{ {st["tab"]} color: {st["ink"]}; }}
{b} .card {{ {st["item"]} }}
{b} .card.selected {{ {st["sel"]} }}
{b} .card.locked {{ {st["lock"]} }}
{b} .chip {{ box-shadow: inset 0 0 0 var(--u) {st["chipLine"]}; }}
{b} .chip.selected {{ box-shadow: inset 0 0 0 var(--u) {st["accent"]}, inset 0 0 0 calc(var(--u) * 2) #fff; }}
{b} .name-row input {{ {st["input"]} }}
{b} .name-row input:focus {{ {st["inputFocus"]} }}
{b} .dice-btn {{ {st["btn"]} }}
{b} .dice-btn:active {{ {st["btnDown"]} }}
{b} .start-btn {{ {st["start"]} color: {st["startText"]}; text-shadow: var(--fp) var(--fp) 0 {st["startShadow"]}; }}
{b} .start-btn:active:not(:disabled) {{ {st["startDown"]} }}
{b} .start-btn:disabled {{ {st["startOff"]} text-shadow: none; }}''')
    if st['extra']:
        out.append(st['extra'].replace('B ', b + ' ').strip())

open('css/ui-styles.css', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('ok', sum(len(x) for x in out))
