"""Animated pixel banner for the README: web/assets/banner.gif.

Uses the same 16-colour palette and 16x16 sprites as the site (web/index.html).
Run: python3 scripts/banner.py
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAL = {'K': '#1d1b2e', 'W': '#f6f9ff', 'G': '#8a8aa3', 'L': '#c9cde0', 'P': '#ff4f7b', 'M': '#a8235a', 'Y': '#ffd23f', 'O': '#e0883a',
       'B': '#7a4b22', 'g': '#6ad66a', 'D': '#2f9e44', 'w': '#5ec8f2', 'U': '#2f6fd6', 'V': '#8b5cf6', 'T': '#14b8a6', 'S': '#ffe7a8'}
RGB = {k: tuple(int(v[i:i + 2], 16) for i in (1, 3, 5)) for k, v in PAL.items()}
BL = '.' * 16
KN = [('SNAP', 'P', 'M', ['......aa........', '.....aaaa.......']),
      ('JEV', 'T', 'D', ['...Y......Y.....', '...YY....YY.....']),
      ('GEMINI', 'w', 'U', ['....Y.....Y.....', '....a.....a.....']),
      ('LUNA', 'V', 'M', ['.......YY.......', '......Y.........'])]
KBODY = ['....KKKKKK......', '...KWWWWWWK.....', '...KWKKKKWK.....', '...KWWWWWWK..L..', '....KKKKKK...L..', '...KaaaaaaK..L..',
         '..KaaaaaaaaK.L..', '..KaYaaaaaaKKYK.', '..KaWaaaaaaK.K..', '..KddddddddK....', '...KdK..KdK.....', '...KdK..KdK.....',
         '..KKKK..KKKK....', BL]
STRIKE = [s if not 5 <= i <= 9 else (s[:12] + '....' if i < 9 else '..KaYaaaaaaKYLLL') for i, s in enumerate(KBODY)]
RID = [BL, '...KKKKKKKKKK...', '..KYYYYYYYYYYK..', '..KYYYKKKKYYYK..', '..KYYKKYYKKYYK..', '..KYYYYYYKKYYK..', '..KYYYYYKKYYYK..',
       '..KYYYYKKYYYYK..', '..KYYYYKKYYYYK..', '..KYYYYYYYYYYK..', '..KYYYYKKYYYYK..', '..KYYYYKKYYYYK..', '..KOOOOOOOOOOK..',
       '...KKKKKKKKKK...', '....KK....KK....', BL]
CROWN = ['..Y...YY...Y....', '..YY.YYYY.YY....', '..YYYYYYYYYY....', '..YKYYPPYYKY....', '..YYYYYYYYYY....', '..KKKKKKKKKK....']
GROUND = ['aaaaaaaaaaaaaaaa', 'aaabaaaaaaaaaaaa', 'aabaaaaaaaaabaaa', 'aaaaaaaaaaabaaaa', 'aaaaaabaaaaaaaaa', 'aaaaabaaaaaaaaaa',
          'aaaaaaaaaaaaabaa', 'aaabaaaaaaaabaaa']
FONT = {  # 5x7 bitmap font, one string per row
    'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], 'B': ['11110', '10001', '11110', '10001', '10001', '10001', '11110'],
    'C': ['01111', '10000', '10000', '10000', '10000', '10000', '01111'], 'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
    'E': ['11111', '10000', '11110', '10000', '10000', '10000', '11111'], 'G': ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
    'I': ['11111', '00100', '00100', '00100', '00100', '00100', '11111'], 'J': ['00111', '00001', '00001', '00001', '10001', '10001', '01110'],
    'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'], 'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
    'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'], 'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
    'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'], 'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], 'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    'V': ['10001', '10001', '10001', '10001', '01010', '01010', '00100'], 'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
    'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'], 'Y': ['10001', '01010', '00100', '00100', '00100', '00100', '00100'],
    'H': ['10001', '10001', '11111', '10001', '10001', '10001', '10001'], 'F': ['11111', '10000', '11110', '10000', '10000', '10000', '10000'],
    'K': ['10001', '10010', '11100', '10010', '10001', '10001', '10001'], ' ': ['00000'] * 7,
    '.': ['0', '0', '0', '0', '0', '0', '1'], '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'], '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
}
W, H, SCALE = 320, 96, 3


def put(img, rows, x, y, cmap=None, flip=False):
    for j, r in enumerate(rows):
        for i, ch in enumerate(r[::-1] if flip else r):
            if ch == '.':
                continue
            c = (cmap or {}).get(ch, ch)
            if c in RGB and 0 <= x + i < W and 0 <= y + j < H:
                img.putpixel((x + i, y + j), RGB[c])


def rect(img, x, y, w, h, c):
    for j in range(max(0, y), min(H, y + h)):
        for i in range(max(0, x), min(W, x + w)):
            img.putpixel((i, j), RGB[c])


def text(img, s, x, y, c, shadow=None):
    for ch in s:
        g = FONT.get(ch, FONT[' '])
        if shadow:
            put(img, [r.replace('1', 'x').replace('0', '.') for r in g], x + 1, y + 1, {'x': shadow})
        put(img, [r.replace('1', 'x').replace('0', '.') for r in g], x, y, {'x': c})
        x += len(g[0]) + 1
    return x


def text_w(s):
    return sum(len(FONT.get(ch, FONT[' '])[0]) + 1 for ch in s) - 1


def frame(n):
    img = Image.new('RGB', (W, H), RGB['w'])
    for cx, cy in ((24, 12), (250, 20), (150, 6)):  # clouds drift one pixel every two frames
        x = (cx + n // 2) % (W + 20) - 10
        rect(img, x, cy, 18, 3, 'W'); rect(img, x + 4, cy - 2, 10, 2, 'W')
    title = 'DECISION MODEL LEADERBOARD'
    tw = text_w(title); tx = (W - tw) // 2
    rect(img, tx - 6, 6, tw + 12, 15, 'K'); rect(img, tx - 5, 7, tw + 10, 13, 'Y')
    text(img, title, tx, 10, 'K')
    rect(img, 0, H - 9, W, 1, 'K')
    for x in range(0, W, 16):
        put(img, GROUND, x, H - 8, {'a': 'g', 'b': 'D'})
    # the riddle bobs, the knights take turns to strike, the striker gets the crown
    put(img, RID, W // 2 - 8, 30 + (n // 2) % 2)
    hit = n // 4 % 4
    for i, (name, a, d, helm) in enumerate(KN):
        flip = i >= 2
        x = [36, 92, 212, 268][i]
        striking = i == hit and n % 4 in (1, 2)
        body = helm + (STRIKE if striking else KBODY)
        y = H - 24 - (1 if (n + i) % 4 < 2 and not striking else 0)
        put(img, body, x + (2 if striking and not flip else -2 if striking else 0), y, {'a': a, 'd': d}, flip)
        if i == hit and n % 4 >= 2:
            put(img, CROWN, x + (0 if not flip else 4), y - 7)
            # pixel burst on the riddle
            if n % 4 == 2:
                for dx, dy in ((-11, 0), (11, 0), (0, -9), (-8, -7), (8, -7), (-8, 7), (8, 7)):
                    rect(img, W // 2 + dx, 38 + dy, 2, 2, 'W')
    return img.resize((W * SCALE, H * SCALE), Image.NEAREST)


def main():
    frames = [frame(n) for n in range(32)]
    pal = Image.new('P', (1, 1)); flat = [c for v in RGB.values() for c in v]; pal.putpalette(flat + [0] * (768 - len(flat)))
    q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
    out = os.path.join(ROOT, 'web', 'assets', 'banner.gif')
    q[0].save(out, save_all=True, append_images=q[1:], duration=125, loop=0, optimize=False, disposal=1)
    print(out, os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    main()
