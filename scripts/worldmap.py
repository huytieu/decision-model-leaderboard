"""Draw the decision-model world map as a standalone SVG (web/assets/map.svg).

Each category is a land. Each entry is a settlement: hosted APIs are kingdoms (castles),
open weights and services are towns, libraries are villages, benchmarks and datasets are
watchtowers, papers are scrolls. The most important entry of a land is its capital.
Lands are packed by size; settlements sit on a sunflower spiral inside each coastline.
"""
import html, json, math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esc = lambda s: html.escape(str(s or ''), quote=True)
slug = lambda s: ''.join(c if c.isalnum() else '-' for c in str(s).lower()).strip('-')

LANDS = {
    'decision-api': ('The Decision Realm', 'typed answers with probabilities in under a second', '#e9d8a6'),
    'reward-model': ('Reward Marches', 'ranking answers for best-of-N and RLHF', '#cde5c3'),
    'judge-model': ("Judges' Coast", 'grading outputs, often with written reasons', '#f3c9b6'),
    'guard-classifier': ('Guard Mountains', 'harm and prompt-injection screening', '#c9cde0'),
    'router': ('Router Straits', 'picking the model and effort for each prompt', '#bfe0e0'),
    'classifier': ('Classifier Plains', 'fixed labels at high volume', '#e6e1b8'),
    'reranker': ('Reranker Isles', 'sorting documents by relevance', '#d8c8e6'),
    'typed-output-lib': ('Schema Forge', 'forcing LLM output into a schema', '#e8c7cf'),
    'eval-harness': ('Eval Workshops', 'running evals and judges at scale', '#d9e3c0'),
    'benchmark': ('Benchmark Heights', 'measuring who is best', '#d2d6dc'),
    'dataset': ('Dataset Delta', 'labelled data to train and test', '#cfe0c8'),
    'other': ('Free Towns', 'gateways, runtimes and apps', '#e3d3bd'),
}
LEADERS = ('snap', 'jev', 'gemini decision', 'luna')
CROWNS = [  # (name prefix, short name, specialty); 'measured' means this repo's live run backs it
    ('SubQ Snap 1.3', 'SubQ Snap 1.3', 'crown of text accuracy (measured)'),
    ('Gemini Decision 1', 'Gemini Decision 1', 'crown of audio, video and PDF (measured)'),
    ('OpenAI Decisions API', 'GPT-6 Luna Decisions', 'crown of long documents and star ratings'),
    ('TypeSafe Jev', 'TypeSafe Jev', 'crown of routing (OpenRouter Auto)'),
    ('Base Labs', 'Base Labs Bison 1', 'crown of tool-call gating'),
    ('Celeris', 'Celeris-1.1', 'crown of speed and price (vendor)'),
]


def crown_of(e):
    for pre, short, title in CROWNS:
        if e['name'].startswith(pre) and (e.get('kind') or '').startswith('hosted-api'):
            return short, title
    return None


def crown(x, y, s):
    w = 12 * s
    return (f'<path d="M{x-w/2:.1f} {y:.1f}l{w*0.12:.1f} {-w*0.55:.1f}l{w*0.2:.1f} {w*0.3:.1f}l{w*0.18:.1f} {-w*0.45:.1f}'
            f'l{w*0.18:.1f} {w*0.45:.1f}l{w*0.2:.1f} {-w*0.3:.1f}l{w*0.12:.1f} {w*0.55:.1f}z" fill="#e8b923" stroke="#6b4e00" stroke-width="1"/>')
ROUTES = [('decision-api', 'router'), ('decision-api', 'judge-model'), ('judge-model', 'reward-model'),
          ('guard-classifier', 'classifier'), ('benchmark', 'decision-api'), ('benchmark', 'reward-model'),
          ('eval-harness', 'judge-model'), ('typed-output-lib', 'decision-api'), ('reranker', 'classifier'), ('dataset', 'benchmark')]


def rng(seed):
    s = seed % 2147483647 or 1
    while True:
        s = s * 16807 % 2147483647
        yield s / 2147483647


def importance(e):
    k = (e.get('kind') or '').split()[0]
    w = {'hosted-api': 3, 'open-weights': 2, 'service': 2, 'library': 1.5, 'benchmark': 1.5, 'dataset': 1.5, 'paper': 1}.get(k, 1)
    if any(l in e['name'].lower() for l in LEADERS) and k == 'hosted-api':
        w += 2
    if e.get('verify') == 'Verified':
        w += 0.3
    if 'snap' in e['name'].lower() and k == 'hosted-api':
        w += 0.6
    return w


def icon(kind, x, y, s, fill):
    k = (kind or '').split()[0]
    if k == 'hosted-api':  # castle
        w, h = 14 * s, 11 * s
        return (f'<path d="M{x-w/2:.1f} {y:.1f}v{-h:.1f}h{w*0.22:.1f}v{h*0.3:.1f}h{w*0.18:.1f}v{-h*0.3:.1f}h{w*0.2:.1f}v{h*0.3:.1f}h{w*0.18:.1f}v{-h*0.3:.1f}h{w*0.22:.1f}v{h:.1f}z" fill="{fill}" stroke="#2b2620" stroke-width="1"/>'
                f'<path d="M{x-2*s:.1f} {y:.1f}v{-4*s:.1f}a{2*s:.1f} {2*s:.1f} 0 0 1 {4*s:.1f} 0v{4*s:.1f}z" fill="#2b2620"/>')
    if k in ('open-weights', 'service'):  # town house
        w = 10 * s
        return f'<path d="M{x-w/2:.1f} {y:.1f}v{-w*0.6:.1f}l{w/2:.1f} {-w*0.5:.1f}l{w/2:.1f} {w*0.5:.1f}v{w*0.6:.1f}z" fill="{fill}" stroke="#2b2620" stroke-width="1"/>'
    if k in ('benchmark', 'dataset'):  # watchtower
        return f'<path d="M{x-4*s:.1f} {y:.1f}l{2*s:.1f} {-11*s:.1f}h{4*s:.1f}l{2*s:.1f} {11*s:.1f}z" fill="{fill}" stroke="#2b2620" stroke-width="1"/>'
    if k == 'paper':  # scroll
        return f'<rect x="{x-5*s:.1f}" y="{y-6*s:.1f}" width="{10*s:.1f}" height="{6*s:.1f}" rx="{2*s:.1f}" fill="#fbf6e9" stroke="#2b2620" stroke-width="1"/>'
    return f'<circle cx="{x:.1f}" cy="{y - 3*s:.1f}" r="{3.2*s:.1f}" fill="{fill}" stroke="#2b2620" stroke-width="1"/>'  # village


def coast(cx, cy, R, seed):
    r = rng(seed)
    a, b, c = next(r) * 6.28, next(r) * 6.28, next(r) * 6.28
    pts = []
    for i in range(72):
        t = i / 72 * 2 * math.pi
        rr = R * (1 + 0.13 * math.sin(3 * t + a) + 0.08 * math.sin(5 * t + b) + 0.04 * math.sin(11 * t + c))
        pts.append((cx + rr * math.cos(t), cy + rr * math.sin(t) * 0.86))
    return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + 'Z'


def pack(sizes):
    placed = []
    for key, R in sizes:
        if not placed:
            placed.append((key, 0.0, 0.0, R)); continue
        best = None
        for d in range(0, 4000, 12):
            for k in range(0, 360, 8):
                t = math.radians(k + d * 0.7)
                x, y = d * math.cos(t), d * math.sin(t) * 0.8
                if all(math.hypot(x - px, (y - py) / 0.86) > R + pr + 46 + (40 if y > py else 0) for _, px, py, pr in placed):
                    best = (x, y); break
            if best: break
        placed.append((key, best[0], best[1], R))
    return placed


def build(entries):
    groups = {}
    for e in entries:
        c = e.get('category') if e.get('category') in LANDS else 'other'
        groups.setdefault(c, []).append(e)
    for g in groups.values():
        g.sort(key=lambda e: -importance(e))
    sizes = sorted(((c, 70 + 26 * math.sqrt(len(g))) for c, g in groups.items()), key=lambda x: -x[1])
    placed = pack(sizes)
    minx = min(x - R for _, x, _, R in placed) - 60; maxx = max(x + R for _, x, _, R in placed) + 60
    miny = min(y - R for _, _, y, R in placed) - 90; maxy = max(y + R for _, _, y, R in placed) + 60
    W, H = maxx - minx, maxy - miny
    pos = {c: (x, y, R) for c, x, y, R in placed}
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{minx:.0f} {miny:.0f} {W:.0f} {H:.0f}" role="img" aria-label="Map of decision models and related tools by category" font-family="Georgia, \'Iowan Old Style\', serif">',
           '<title>Decision model world map</title>',
           '<defs><pattern id="waves" width="46" height="22" patternUnits="userSpaceOnUse"><path d="M2 12q6-6 12 0t12 0" fill="none" stroke="#9cc3d3" stroke-width="1.3"/></pattern>'
           '<filter id="shadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="5" stdDeviation="0" flood-color="#8fb3c2" flood-opacity="0.9"/></filter></defs>',
           f'<rect x="{minx:.0f}" y="{miny:.0f}" width="{W:.0f}" height="{H:.0f}" fill="#b9d8e4"/>',
           f'<rect x="{minx:.0f}" y="{miny:.0f}" width="{W:.0f}" height="{H:.0f}" fill="url(#waves)"/>']
    for a, b in ROUTES:
        if a in pos and b in pos:
            (x1, y1, _), (x2, y2, _) = pos[a], pos[b]
            mx, my = (x1 + x2) / 2 + (y2 - y1) * 0.12, (y1 + y2) / 2 - (x2 - x1) * 0.12
            out.append(f'<path d="M{x1:.0f} {y1:.0f}Q{mx:.0f} {my:.0f} {x2:.0f} {y2:.0f}" fill="none" stroke="#6b5a45" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" opacity="0.7"/>')
    labels = []
    for i, (c, x, y, R) in enumerate(placed):
        name, motto, fill = LANDS[c]
        out.append(f'<path d="{coast(x, y, R, 97 + i * 31)}" fill="{fill}" stroke="#5c4a36" stroke-width="2.2" filter="url(#shadow)" data-land="{c}"/>')
        out.append(f'<path d="{coast(x, y, R * 0.9, 97 + i * 31)}" fill="none" stroke="#5c4a36" stroke-width="0.8" stroke-dasharray="3 5" opacity="0.45"/>')
        g = groups[c]
        n = len(g)
        crowned = [e for e in g[1:] if crown_of(e)]
        for j, e in enumerate(g):
            cr = crown_of(e)
            if j == 0:
                rr, t = 0, 0
            elif crowned and cr:
                k = crowned.index(e)
                rr, t = R * 0.6, math.radians(-90 + 360 / len(crowned) * k)
            elif not crowned and j < 4 and importance(e) >= 3:
                rr, t = R * 0.42, math.radians(-150 + 100 * (j - 1))
            else:
                rr, t = R * (0.24 + 0.52 * math.sqrt((j + 0.5) / n)), j * 2.39996
            sx, sy = x + rr * math.cos(t), y + rr * math.sin(t) * 0.82 + 8
            s = 1.9 if j == 0 else (1.25 if importance(e) >= 3 else 1.0)
            tip = f"{e['name']} ({e.get('org') or 'unknown'}). {e.get('what') or ''}"
            if cr:
                s = max(s, 1.5)
            out.append(f'<g class="pin" data-name="{esc(e["name"])}" data-slug="{slug(e["name"])}"><title>{esc(tip)}</title>{icon(e.get("kind"), sx, sy, s, "#fbf6e9" if j else "#c0392b")}{crown(sx, sy - 12 * s, s) if cr else ""}</g>')
            if cr:
                labels.append((sx, sy + 13 * s + 4, cr[0], 13, 700))
                labels.append((sx, sy + 13 * s + 18, cr[1], 11.5, 400))
            elif not crowned and (j == 0 or (j < 4 and importance(e) >= 3)):
                labels.append((sx, sy + 13 * s, e['name'] if len(e['name']) < 28 else e['name'][:26] + '…', 13 if j == 0 else 11, 700 if j == 0 else 400))
        labels.append((x, y - R * 0.86 - 22, name, 26, 700))
        labels.append((x, y - R * 0.86 - 2, f'{n} entries · {motto}', 12.5, 400))
    for lx, ly, text, size, weight in labels:
        style = 'font-style:italic' if size in (12.5, 11.5) else ''
        out.append(f'<text x="{lx:.0f}" y="{ly:.0f}" text-anchor="middle" font-size="{size}" font-weight="{weight}" fill="#2b2620" stroke="#f4ecd8" stroke-width="4" paint-order="stroke" style="{style}">{esc(text)}</text>')
    lx, ly = minx + 30, maxy - 30
    leg = [('hosted-api', 'Kingdom: hosted API'), ('open-weights', 'Town: open weights or service'), ('library', 'Village: library'), ('benchmark', 'Watchtower: benchmark or dataset'), ('paper', 'Scroll: paper')]
    out.append(f'<rect x="{lx - 14:.0f}" y="{ly - 26 * len(leg) - 22:.0f}" width="300" height="{26 * len(leg) + 32:.0f}" rx="8" fill="#f4ecd8" stroke="#5c4a36"/>')
    for k, (kind, text) in enumerate(leg):
        yy = ly - 26 * (len(leg) - 1 - k) - 6
        out.append(icon(kind, lx + 8, yy + 4, 1.1, '#fbf6e9'))
        out.append(f'<text x="{lx + 28:.0f}" y="{yy:.0f}" font-size="14" fill="#2b2620">{esc(text)}</text>')
    out.append(f'<text x="{lx + 28:.0f}" y="{ly - 26 * len(leg) - 2:.0f}" font-size="14" font-weight="700" fill="#2b2620">Red: capital. Gold crown: best at one job</text>')
    out.append('</svg>')
    return '\n'.join(out)


if __name__ == '__main__':
    entries = [e for e in json.load(open(os.path.join(ROOT, 'data', 'entries.json'))) if e.get('verify') not in ('Falsified', 'Listed')]  # the map shows checked entries only
    svg = build(entries)
    os.makedirs(os.path.join(ROOT, 'web', 'assets'), exist_ok=True)
    open(os.path.join(ROOT, 'web', 'assets', 'map.svg'), 'w').write(svg)
    print('map.svg', len(svg) // 1024, 'KB')
