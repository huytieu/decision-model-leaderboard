"""Draw the Decision Realm: web/assets/map.svg (static pixel map for the README) and
web/assets/realm.json (layout the site's playable map renders on a canvas).

Each area is a land. Each entry is a settlement: hosted APIs are castles, open weights and
services are towns, libraries are villages, benchmarks and datasets are watchtowers, papers
are scrolls. The most important entry of a land is its capital. A hub island in the middle
holds the Arena, the Jobs Board and the Directory. Lands are packed by size; settlements sit
on a sunflower spiral inside each coastline.
"""
import html, json, math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esc = lambda s: html.escape(str(s or ''), quote=True)
slug = lambda s: ''.join(c if c.isalnum() else '-' for c in str(s).lower()).strip('-')
FONT = "'Press Start 2P', 'Silkscreen', ui-monospace, monospace"
INK = '#1d1b2e'

# area -> (land name, motto, colour)
LANDS = {
    'Hosted decision APIs': ('Oracle Kingdom', 'typed answers in under a second', '#ffd166'),
    'Open decision models': ('Open Weights Woods', 'models you can run yourself', '#8fe388'),
    'Inference engines & runtimes': ('Engine Forge', 'servers and runtimes', '#ff9f6b'),
    'SDKs & integrations': ('Adapter Docks', 'clients, adapters and cookbooks', '#7cc6fe'),
    'Classification & routing': ('Router Crossroads', 'triage, intent and routing', '#c3a6ff'),
    'Verification & guardrails': ('Guard Mountains', 'checks, gates and moderation', '#b8c0d9'),
    'Scoring & ranking': ('Ranking Fields', 'rubrics, rerankers, rewards', '#ffe08a'),
    'Agent decisions': ('Agent Keep', 'next step, tool or escalation', '#ff8fab'),
    'Browser & OS action': ('Clicker Canyon', 'the next click or key', '#f7b267'),
    'CLI & pipelines': ('Pipeline Canals', 'hooks and batch jobs', '#9ae6d8'),
    'Evaluation & benchmarks': ('Benchmark Heights', 'who is best, measured', '#d4d8e2'),
    'Calibration & research': ('Scholar Isles', 'papers and calibration', '#e2c6ff'),
    'Data labeling & curation': ('Label Orchards', 'labels and dedupe', '#b5ea8c'),
    'Domain tools': ('Guild Quarter', 'one industry each', '#ffc6a5'),
    'Creative & media': ("Painter's Bay", 'image, video and music', '#ffadd2'),
    'Voice & conversation': ('Echo Cliffs', 'speech and dialogue', '#a0e7ff'),
    'Games & simulation': ('Arcade Atoll', 'games and simulations', '#c1f07a'),
    'Robotics & physical': ('Gearworks', 'robots and sensors', '#c9b79c'),
    'Finance': ('Coin Harbor', 'trading and payments', '#f9e07f'),
    'Compliance & legal': ('Ledger Court', 'contracts and policy', '#d6ccc2'),
    'Related lists & discussions': ('Tavern Row', 'lists, threads and talks', '#f4b6a6'),
}
HUB = ('Town Square', 'arena, jobs board and directory', '#fff3b0')
CROWNS = [  # (name prefix, short name, specialty)
    ('SubQ Snap 1.3', 'SubQ Snap 1.3', 'crown of text accuracy (measured)'),
    ('Gemini Decision 1', 'Gemini Decision 1', 'crown of audio, video and PDF (measured)'),
    ('OpenAI Decisions API', 'GPT-6 Luna Decisions', 'crown of long documents and star ratings'),
    ('TypeSafe Jev', 'TypeSafe Jev', 'crown of routing (OpenRouter Auto)'),
    ('Base Labs', 'Base Labs Bison 1', 'crown of tool-call gating'),
    ('Celeris', 'Celeris-1.1', 'crown of speed and price (vendor)'),
]
LEADERS = ('snap', 'jev', 'gemini decision', 'luna')
H = 'hub'
ROUTES = [(H, 'Hosted decision APIs'), (H, 'Open decision models'), (H, 'Evaluation & benchmarks'), (H, 'SDKs & integrations'),
          ('Hosted decision APIs', 'Classification & routing'), ('Hosted decision APIs', 'Verification & guardrails'),
          ('Hosted decision APIs', 'Scoring & ranking'), ('Hosted decision APIs', 'Agent decisions'),
          ('Open decision models', 'Inference engines & runtimes'), ('Agent decisions', 'Browser & OS action'),
          ('Agent decisions', 'CLI & pipelines'), ('Evaluation & benchmarks', 'Calibration & research'),
          ('Evaluation & benchmarks', 'Data labeling & curation'), ('SDKs & integrations', 'CLI & pipelines'),
          ('Domain tools', 'Finance'), ('Domain tools', 'Compliance & legal'), ('Creative & media', 'Voice & conversation'),
          ('Games & simulation', 'Robotics & physical'), ('Related lists & discussions', 'Calibration & research'),
          ('Hosted decision APIs', 'Domain tools'), ('Creative & media', 'Games & simulation'), ('Agent decisions', 'Creative & media'), ('Related lists & discussions', 'SDKs & integrations')]


def rng(seed):
    s = seed % 2147483647 or 1
    while True:
        s = s * 16807 % 2147483647
        yield s / 2147483647


def kind_of(e):
    return (e.get('kind') or '').split()[0] if e.get('kind') else 'library'


def importance(e):
    k = kind_of(e)
    w = {'hosted-api': 3, 'open-weights': 2, 'service': 2, 'library': 1.5, 'benchmark': 1.5, 'dataset': 1.5, 'paper': 1}.get(k, 1)
    if any(l in e['name'].lower() for l in LEADERS) and k == 'hosted-api':
        w += 2
    if e.get('verify') == 'Verified':
        w += 0.3
    if e.get('verify') == 'Listed':
        w -= 1
    if 'snap' in e['name'].lower() and k == 'hosted-api':
        w += 0.6
    return w + math.log10((e.get('stars') or 0) + 1) * 0.4


def coast_pts(cx, cy, R, seed):
    r = rng(seed)
    a, b, c = next(r) * 6.28, next(r) * 6.28, next(r) * 6.28
    pts = []
    for i in range(48):
        t = i / 48 * 2 * math.pi
        rr = R * (1 + 0.12 * math.sin(3 * t + a) + 0.07 * math.sin(5 * t + b) + 0.03 * math.sin(9 * t + c))
        pts.append((round(cx + rr * math.cos(t)), round(cy + rr * math.sin(t) * 0.86)))
    return pts


def stair(pts, g=16):
    """Snap a polygon to a g-unit grid and walk it with horizontal and vertical steps, so the coast reads as pixels."""
    q = [(round(x / g) * g, round(y / g) * g) for x, y in pts]
    d = f'M{q[0][0]} {q[0][1]}'
    for x, y in q[1:] + q[:1]:
        d += f'H{x}V{y}'
    return d + 'Z'


def pack(sizes):
    placed = []
    for key, R in sizes:
        if not placed:
            placed.append((key, 0.0, 0.0, R)); continue
        best = None
        for d in range(0, 6000, 12):
            for k in range(0, 360, 8):
                t = math.radians(k + d * 0.7)
                x, y = d * math.cos(t), d * math.sin(t) * 0.8
                if all(math.hypot(x - px, (y - py) / 0.86) > R + pr + 84 for _, px, py, pr in placed):
                    best = (x, y); break
            if best: break
        placed.append((key, best[0], best[1], R))
    return placed


def px_icon(kind, x, y, s, fill, capital=False):
    """Pixel icons built from rects; (x, y) is the base centre."""
    u = 2 * s
    R = lambda gx, gy, w, h, f: f'<rect x="{x + gx * u:.0f}" y="{y + gy * u:.0f}" width="{w * u:.0f}" height="{h * u:.0f}" fill="{f}"/>'
    roof = '#e63946' if capital else '#ef476f'
    if kind == 'hosted-api':  # castle with a flag
        return (R(-4, -7, 8, 7, INK) + R(-3, -6, 6, 6, fill) + R(-4, -9, 2, 2, INK) + R(-1, -9, 2, 2, INK) + R(2, -9, 2, 2, INK)
                + R(-1, -3, 2, 3, INK) + R(0, -14, 1, 5, INK) + f'<rect class="flag" x="{x + u:.0f}" y="{y - 14 * u:.0f}" width="{3 * u:.0f}" height="{2 * u:.0f}" fill="{roof}"/>')
    if kind in ('open-weights', 'service'):  # town house with chimney
        return (R(-4, -5, 8, 5, INK) + R(-3, -4, 6, 4, fill) + R(-5, -6, 10, 1, INK) + R(-4, -7, 8, 1, roof) + R(-3, -8, 6, 1, roof)
                + R(-2, -9, 4, 1, roof) + R(2, -10, 1, 3, INK) + R(-1, -3, 2, 3, INK))
    if kind in ('benchmark', 'dataset'):  # watchtower
        return R(-2, -10, 4, 10, INK) + R(-1, -9, 2, 9, fill) + R(-3, -12, 6, 2, INK) + R(-1, -6, 2, 1, INK)
    if kind == 'paper':  # scroll
        return R(-4, -5, 8, 5, INK) + R(-3, -4, 6, 3, '#fff8e1') + R(-2, -3, 4, 1, '#b0a080')
    return R(-2, -4, 4, 4, INK) + R(-1, -3, 2, 2, fill) + R(-3, -5, 6, 1, roof)  # village hut


def px_crown(x, y, s):
    u = 2 * s
    R = lambda gx, gy, w, h, f: f'<rect x="{x + gx * u:.0f}" y="{y + gy * u:.0f}" width="{w * u:.0f}" height="{h * u:.0f}" fill="{f}"/>'
    return ('<g class="crown">' + R(-4, -1, 8, 3, INK) + R(-3, 0, 6, 1, '#ffd23f') + R(-4, -4, 2, 3, INK) + R(-1, -5, 2, 4, INK) + R(2, -4, 2, 3, INK)
            + R(-3, -3, 1, 2, '#ffd23f') + R(0, -4, 1, 3, '#ffd23f') + R(3, -3, 1, 2, '#ffd23f')
            + f'<rect x="{x + 4 * u:.0f}" y="{y - 6 * u:.0f}" width="{u:.0f}" height="{u:.0f}" fill="#fff"><animate attributeName="opacity" values="0;1;0" dur="1.6s" repeatCount="indefinite"/></rect></g>')


def build(entries):
    groups = {}
    for e in entries:
        a = e.get('area') if e.get('area') in LANDS else 'Related lists & discussions'
        groups.setdefault(a, []).append(e)
    pins, crowned_names = {}, set()
    for a, g in groups.items():
        g.sort(key=lambda e: -importance(e))
        cap = min(len(g), 10 + int(math.sqrt(len(g))))
        chosen = g[:cap]
        for e in g:  # crowned hosted APIs always appear
            if crown_of(e) and e not in chosen:
                chosen.append(e)
        pins[a] = chosen
    sizes = [(H, 150)] + sorted(((a, 70 + 15 * math.sqrt(len(g))) for a, g in groups.items()), key=lambda x: -x[1])
    placed = pack(sizes)
    minx = min(x - R for _, x, _, R in placed) - 80; maxx = max(x + R for _, x, _, R in placed) + 80
    miny = min(y - R for _, _, y, R in placed) - 110; maxy = max(y + R for _, _, y, R in placed) + 80
    minx, miny = math.floor(minx / 16) * 16, math.floor(miny / 16) * 16  # tile-aligned for the site's 16 px tile map
    W, Hh = math.ceil((maxx - minx) / 16) * 16, math.ceil((maxy - miny) / 16) * 16
    maxx, maxy = minx + W, miny + Hh
    pos = {c: (x, y, R) for c, x, y, R in placed}
    realm = {'bounds': [round(minx), round(miny), round(W), round(Hh)], 'lands': [], 'roads': [], 'buildings': []}
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{minx:.0f} {miny:.0f} {W:.0f} {Hh:.0f}" role="img" aria-label="Pixel map of the Decision Realm: each area is a land, each project a settlement" font-family="{esc(FONT)}" shape-rendering="crispEdges">',
           '<title>The Decision Realm</title>',
           '<defs><pattern id="waves" width="64" height="40" patternUnits="userSpaceOnUse"><rect x="6" y="10" width="12" height="4" fill="#8fd3f4"/><rect x="38" y="30" width="12" height="4" fill="#8fd3f4"/>'
           '<animateTransform attributeName="patternTransform" type="translate" values="0 0;16 0;0 0" dur="4s" repeatCount="indefinite" calcMode="discrete"/></pattern></defs>',
           f'<rect x="{minx:.0f}" y="{miny:.0f}" width="{W:.0f}" height="{Hh:.0f}" fill="#bfe9ff"/>',
           f'<rect x="{minx:.0f}" y="{miny:.0f}" width="{W:.0f}" height="{Hh:.0f}" fill="url(#waves)"/>']
    for a, b in ROUTES:
        if a in pos and b in pos:
            (x1, y1, _), (x2, y2, _) = pos[a], pos[b]
            mx, my = (x1 + x2) / 2 + (y2 - y1) * 0.1, (y1 + y2) / 2 - (x2 - x1) * 0.1
            realm['roads'].append([[round(x1), round(y1)], [round(mx), round(my)], [round(x2), round(y2)]])
            out.append(f'<path d="M{x1:.0f} {y1:.0f}Q{mx:.0f} {my:.0f} {x2:.0f} {y2:.0f}" fill="none" stroke="#a0754a" stroke-width="6" stroke-dasharray="8 10" opacity="0.85"/>')
    labels = []
    crowns_used = set()
    for i, (c, x, y, R) in enumerate(placed):
        name, motto, fill = HUB if c == H else LANDS[c]
        pts = coast_pts(x, y, R, 97 + i * 31)
        d = stair(pts)
        out.append(f'<g class="land" data-area="{esc(c)}"><path d="{d}" fill="{INK}" transform="translate(0 10)"/>'
                   f'<path d="{stair(coast_pts(x, y, R + 10, 97 + i * 31))}" fill="#fff3c4"/><path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="4"/></g>')
        land = {'key': 'hub' if c == H else slug(c), 'area': None if c == H else c, 'name': name, 'motto': motto, 'color': fill,
                'x': round(x), 'y': round(y), 'r': round(R), 'coast': pts, 'count': 0 if c == H else len(groups[c]), 'pins': []}
        realm['lands'].append(land)
        labels.append((x, y - R * 0.86 - 30, name, 22, fill))
        if c == H:
            for k, (bk, bn) in enumerate((('arena', 'Arena'), ('quests', 'Jobs Board'), ('library', 'Directory'))):
                bx, by = x + (k - 1) * 90, y + (18 if k == 1 else 40)
                realm['buildings'].append({'key': bk, 'name': bn, 'x': round(bx), 'y': round(by)})
                out.append(px_icon('hosted-api' if bk == 'arena' else ('paper' if bk == 'quests' else 'open-weights'), bx, by, 2.2, '#fff'))
                labels.append((bx, by + 26, bn, 11, None))
            realm['spawn'] = [round(x), round(y + 80)]
            continue
        g = pins[c]
        n = len(g)
        crowned = []
        for e in g:
            cr = crown_of(e)
            if cr and cr[0] not in crowns_used:
                crowns_used.add(cr[0]); crowned.append(e)
        k_c = 0
        for j, e in enumerate(g):
            cr = crown_of(e) if e in crowned else None
            if j == 0:
                rr, t = 0, 0
            elif cr:
                rr, t = R * 0.58, math.radians(-90 + 360 / len(crowned) * k_c); k_c += 1
            else:
                rr, t = R * (0.24 + 0.5 * math.sqrt((j + 0.5) / n)), j * 2.39996
            sx, sy = x + rr * math.cos(t), y + rr * math.sin(t) * 0.82 + 10
            s = 1.7 if j == 0 else (1.3 if cr else 1.0)
            k = kind_of(e)
            tip = f"{e['name']} ({e.get('org') or 'unknown'}). {e.get('what') or ''}"
            out.append(f'<g class="pin{" crowned" if cr else ""}" data-name="{esc(e["name"])}" data-slug="{slug(e["name"])}"><title>{esc(tip)}</title>'
                       f'{px_icon(k, sx, sy, s, "#fff8e1" if j else "#ffd23f", j == 0)}{px_crown(sx, sy - 26 * s, s) if cr else ""}</g>')
            land['pins'].append({'n': e['name'], 'k': k, 'x': round(sx), 'y': round(sy), 'cap': j == 0,
                                 'crown': [cr[0], cr[1]] if cr else None})
            if cr:
                labels.append((sx, sy + 20, cr[0], 10, None))
            elif j == 0:
                labels.append((sx, sy + 20, e['name'] if len(e['name']) < 22 else e['name'][:20] + '..', 10, None))
        labels.append((x, y - R * 0.86 - 10, f'{len(groups[c])} projects', 9, None))
    for lx, ly, text, size, chip in labels:
        if chip:
            w = len(text) * size + 24
            out.append(f'<rect x="{lx - w / 2 + 5:.0f}" y="{ly - size - 9:.0f}" width="{w:.0f}" height="{size + 18}" fill="{INK}"/>'
                       f'<rect x="{lx - w / 2:.0f}" y="{ly - size - 14:.0f}" width="{w:.0f}" height="{size + 18}" fill="{chip}" stroke="{INK}" stroke-width="3"/>')
            out.append(f'<text x="{lx:.0f}" y="{ly:.0f}" text-anchor="middle" font-size="{size}" fill="{INK}">{esc(text)}</text>')
        else:
            out.append(f'<text x="{lx:.0f}" y="{ly:.0f}" text-anchor="middle" font-size="{size}" fill="{INK}" stroke="#fff" stroke-width="3" paint-order="stroke">{esc(text)}</text>')
    lx, ly = minx + 30, maxy - 30
    leg = [('hosted-api', 'Castle: hosted API'), ('open-weights', 'Town: open weights'), ('library', 'Village: library'), ('benchmark', 'Tower: benchmark'), ('paper', 'Scroll: paper')]
    out.append(f'<rect x="{lx - 14:.0f}" y="{ly - 30 * len(leg) - 30:.0f}" width="330" height="{30 * len(leg) + 40:.0f}" fill="#fff" stroke="{INK}" stroke-width="4"/>')
    for k, (kind, text) in enumerate(leg):
        yy = ly - 30 * (len(leg) - 1 - k) - 6
        out.append(px_icon(kind, lx + 10, yy + 6, 1.1, '#fff8e1'))
        out.append(f'<text x="{lx + 34:.0f}" y="{yy:.0f}" font-size="11" fill="{INK}">{esc(text)}</text>')
    out.append(f'<text x="{lx + 4:.0f}" y="{ly - 30 * len(leg) - 6:.0f}" font-size="11" fill="{INK}">Crown: best at one job</text>')
    out.append('</svg>')
    return '\n'.join(out), realm


def crown_of(e):
    for pre, short, title in CROWNS:
        if e['name'].startswith(pre) and (e.get('kind') or '').startswith('hosted-api'):
            return short, title
    return None


if __name__ == '__main__':
    entries = [e for e in json.load(open(os.path.join(ROOT, 'data', 'entries.json'))) if e.get('verify') != 'Falsified']
    svg, realm = build(entries)
    os.makedirs(os.path.join(ROOT, 'web', 'assets'), exist_ok=True)
    open(os.path.join(ROOT, 'web', 'assets', 'map.svg'), 'w').write(svg)
    json.dump(realm, open(os.path.join(ROOT, 'web', 'assets', 'realm.json'), 'w'), separators=(',', ':'))
    print('map.svg', len(svg) // 1024, 'KB;', 'realm.json', sum(len(l['pins']) for l in realm['lands']), 'settlements in', len(realm['lands']), 'lands')
