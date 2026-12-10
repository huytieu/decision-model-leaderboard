"""Render the 5-second demo GIF for each app landing page into web/assets/apps/<slug>.gif.

Each GIF shows the app's output appearing step by step, drawn at 320x180 in the site's pixel style and scaled 2x.
The numbers in the frames are examples of the output format. Run: python3 scripts/app_gifs.py
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'web', 'assets', 'apps')
FONT = ImageFont.truetype(os.path.join(ROOT, 'web', 'assets', 'fonts', 'silkscreen-400.woff'), 8)
W, H, SCALE, FRAMES, MS = 320, 180, 2, 21, 200
C = dict(K='#1d1b2e', W='#f6f9ff', G='#8a8aa3', L='#c9cde0', P='#ff4f7b', Y='#ffd23f', g='#6ad66a', D='#2f9e44', w='#5ec8f2', U='#2f6fd6', V='#8b5cf6', S='#ffe7a8')
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def text(d, xy, s, c='K'):
    d.text(xy, s, font=FONT, fill=rgb(C[c]))


def box(d, x, y, w, h, fill='W', edge='K'):
    d.rectangle([x + 2, y + 2, x + w + 2, y + h + 2], fill=rgb(C[edge]))
    d.rectangle([x, y, x + w, y + h], fill=rgb(C[fill]), outline=rgb(C[edge]), width=1)


def chip(d, x, y, s, fill='Y'):
    w = int(d.textlength(s, font=FONT)) + 8
    d.rectangle([x, y, x + w, y + 11], fill=rgb(C[fill]), outline=rgb(C['K']))
    text(d, (x + 4, y + 1), s)
    return x + w + 4


def bar(d, x, y, w, frac, fill='D'):
    d.rectangle([x, y, x + w, y + 6], fill=rgb(C['L']), outline=rgb(C['K']))
    if frac > 0:
        d.rectangle([x + 1, y + 1, x + 1 + int((w - 2) * min(frac, 1)), y + 5], fill=rgb(C[fill]))


def header(d, title):
    d.rectangle([0, 0, W, 14], fill=rgb(C['K']))
    text(d, (6, 3), title, 'Y')


def dupe_guard(d, f):
    header(d, 'DUPE GUARD  /  NEW ISSUE')
    box(d, 8, 22, 300, 40)
    text(d, (14, 26), '#482  App crashes on PNG export', 'K')
    text(d, (14, 38), 'Export with a transparent layer closes', 'G')
    text(d, (14, 48), 'the app. Windows 11, v3.2.', 'G')
    if f >= 4:
        text(d, (10, 72), 'shortlist: #317  #455  #201  #96  #388', 'U' if f < 8 else 'G')
    if f >= 8:
        p = min(1, (f - 8) / 6) * 0.94
        text(d, (10, 86), f'#317 same bug?  p={p:.2f}', 'K')
        bar(d, 180, 87, 120, p / 1)
    if f >= 15:
        box(d, 8, 104, 300, 46, 'S')
        text(d, (14, 108), 'dupe-guard bot', 'V')
        text(d, (14, 120), 'Possible duplicate of #317 (p=0.94):', 'K')
        text(d, (14, 132), 'Crash exporting PNG with alpha channel', 'K')
    if f >= 19:
        chip(d, 10, 158, 'possible-duplicate', 'L')


def triage_label(d, f):
    header(d, 'TRIAGE LABEL  /  NEW ISSUE')
    box(d, 8, 22, 300, 30)
    text(d, (14, 26), '#91  Sync stops after the update', 'K')
    text(d, (14, 38), 'Since 2.4 nothing syncs.', 'G')
    rows = [('bug', 0.91, 'P'), ('feature', 0.04, 'w'), ('question', 0.03, 'V'), ('docs', 0.02, 'g')]
    for i, (k, p, c) in enumerate(rows):
        if f >= 3 + i:
            q = min(1, (f - 3 - i) / 5) * p
            text(d, (14, 62 + i * 13), k, 'K')
            bar(d, 80, 63 + i * 13, 150, q, c)
            text(d, (240, 62 + i * 13), f'{q:.2f}', 'K')
    if f >= 13:
        x = chip(d, 14, 118, 'bug  p=0.91', 'P')
        text(d, (x + 4, 119), 'steps missing', 'G')
    if f >= 17:
        box(d, 8, 136, 300, 32, 'S')
        text(d, (14, 140), 'triage-label bot', 'V')
        text(d, (14, 152), 'Can you add steps to reproduce?', 'K')


def toxic_gate(d, f):
    header(d, 'TOXIC GATE  /  #GENERAL')
    box(d, 8, 20, 300, 22, 'S')
    text(d, (14, 23), 'rule 1: no insults about other members', 'K')
    text(d, (14, 32), 'rule 2: trash talk about games is fine', 'K')
    msgs = [('mai', 'that boss fight was brutal lol', None),
            ('tom', 'git gud, this game eats you alive', 0.08),
            ('rex', 'you are a worthless idiot, leave', 0.97),
            ('ana', 'anyone up for a run tonight?', None)]
    for i, (who, s, p) in enumerate(msgs):
        if f < 2 + i * 4:
            continue
        y = 50 + i * 26
        text(d, (12, y), who, 'U')
        if p is not None and p > 0.5 and f >= 2 + i * 4 + 3:
            d.rectangle([50, y - 2, 306, y + 20], fill=rgb(C['L']), outline=rgb(C['K']))
            text(d, (54, y), 'hidden: breaks rule 1', 'P')
            text(d, (54, y + 9), f'p={p:.2f}, moderators told', 'G')
        else:
            text(d, (50, y), s, 'K')
            if p is not None:
                text(d, (50, y + 9), f'ok  p={p:.2f}', 'D')


def review_radar(d, f):
    header(d, 'REVIEW RADAR  /  WEEK 49')
    rows = [('"Crashes when I open the camera"', 'BUG', 'P', 0.95),
            ('"Please add a dark mode"', 'FEATURE', 'w', 0.92),
            ('"Best budget app I have used"', 'PRAISE', 'g', 0.97),
            ('"Price went up, cancelling"', 'CHURN', 'Y', 0.89),
            ('"Login loops on Android 15"', 'BUG', 'P', 0.93)]
    for i, (s, tag, c, p) in enumerate(rows):
        if f < 1 + i * 3:
            continue
        y = 22 + i * 22
        box(d, 8, y, 300, 16)
        text(d, (12, y + 4), s, 'K')
        if f >= 2 + i * 3:
            chip(d, 236, y + 2, tag, c)
    if f >= 17:
        box(d, 8, 136, 300, 34, 'K', 'K')
        text(d, (14, 140), 'bug 41   feature 28   praise 63', 'Y')
        text(d, (14, 152), 'churn risk 9   ->  reviews.csv + email', 'W')


def photo_sorter(d, f):
    header(d, 'PHOTO SORTER  /  TERMINAL')
    d.rectangle([8, 20, 312, 172], fill=rgb(C['K']))
    text(d, (14, 24), '$ photo-sorter ~/Pictures/2026', 'g')
    done = min(2250, int(2250 * f / 18))
    text(d, (14, 38), f'{done:>5} / 2250 items', 'W')
    bar(d, 120, 39, 180, done / 2250, 'g')
    tags = [('people', 1221, 'P'), ('food', 498, 'Y'), ('screenshots', 287, 'w'), ('receipts', 64, 'S'), ('documents', 180, 'V')]
    for i, (k, n, c) in enumerate(tags):
        v = int(n * done / 2250)
        text(d, (14, 54 + i * 13), k, c)
        bar(d, 110, 55 + i * 13, 140, v / 1300, c)
        text(d, (258, 54 + i * 13), str(v), 'W')
    if f >= 19:
        text(d, (14, 124), '474 items a minute', 'L')
        text(d, (14, 136), 'about $0.15 per 1,000, your key', 'L')
        text(d, (14, 152), 'wrote tags.csv', 'g')


SCENES = {'dupe-guard': dupe_guard, 'triage-label': triage_label, 'toxic-gate': toxic_gate, 'review-radar': review_radar, 'photo-sorter': photo_sorter}


def render(slug, fn):
    frames = []
    for f in range(FRAMES):
        im = Image.new('RGB', (W, H), rgb(C['W']))
        d = ImageDraw.Draw(im)
        d.fontmode = '1'
        fn(d, f)
        frames.append(im.resize((W * SCALE, H * SCALE), Image.NEAREST).convert('P', palette=Image.ADAPTIVE, colors=32))
    # The finished output comes first and holds 1 s, so a still preview shows the result; then 4 s of build-up. 5 s per loop.
    frames = [frames[-1]] + frames[:-1]
    durations = [1000] + [MS] * (FRAMES - 1)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, slug + '.gif')
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=True)
    return path


if __name__ == '__main__':
    for s, fn in SCENES.items():
        p = render(s, fn)
        print(p, os.path.getsize(p))
