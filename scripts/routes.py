"""Static routes, share images and badges for decision.land. build.py calls main() after it writes site/index.html.

Writes under SITE_DIR (default site/):
  arena/, quests/, library/, survival/   the full page with real content for readers without JS; JS opens that building
  arena/<task>/                          one page per duel task, each with its own link-preview image
  og/*.png                               8-bit link-preview cards (1200x630): one per duel task, survival, home
  badge/<slug>.svg                       "listed on decision.land" badges, one per catalog entry
Images need Pillow; without it the routes are still written and the images are skipped.
"""
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout, directory

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.environ.get('SITE_DIR', os.path.join(ROOT, 'site'))
BASE = 'https://decision.land/'
esc = lambda s: html.escape(str(s or ''), quote=True)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:80]
KN = [('subq-snap-1.3', 'Snap', 'SubQ Snap 1.3'), ('typesafe/jev-1.14', 'Jev', 'TypeSafe Jev 1.14'),
      ('google/gemini-decision-1', 'Gemini', 'Gemini Decision 1'), ('openai/gpt-6-luna-decisions', 'OpenAI', 'OpenAI GPT-6 Luna Decisions')]
KCOL = ['#ff7a1a', '#4d6580', '#4285f4', '#a6a9c2']
TASKS = {'sentiment': 'Sentiment', 'nli': 'Entailment', 'preference': 'Preference', 'ordinal': 'Star rating', 'safety': 'Toxicity'}
LANDCOL = ['#ffd23f', '#6ad66a', '#ffe7a8', '#5ec8f2', '#c9cde0', '#e0883a', '#14b8a6', '#ff4f7b']


def jload(name, d):
    p = os.path.join(SITE, name)
    return json.load(open(p)) if os.path.exists(p) else d


def cells_by(arena):
    out = {}
    for c in arena.get('cells', []):
        out.setdefault(c['task'], {})[c['model']] = c
    return out


def arena_html(arena, only=None):
    cb = cells_by(arena)
    rows = []
    for t, name in TASKS.items():
        if only and t != only:
            continue
        cs = cb.get(t, {})
        if not cs:
            continue
        best = max(KN, key=lambda k: (cs.get(k[0]) or {}).get('accuracy') or 0)
        rows.append(f'<h3><a href="{BASE}arena/{t}/">{esc(name)} duel</a></h3><table><thead><tr><th>Knight</th><th>Accuracy</th><th>Brier</th><th>Median latency</th></tr></thead><tbody>'
                    + ''.join(f"<tr><td>{esc(k[2])}{' (winner)' if k is best else ''}</td><td>{(cs.get(k[0]) or {}).get('accuracy', 0):.3f}</td>"
                              f"<td>{(cs.get(k[0]) or {}).get('brier') or 0:.3f}</td><td>{(cs.get(k[0]) or {}).get('p50_s') or 0:.2f} s</td></tr>" for k in KN)
                    + '</tbody></table>')
    n = len(arena.get('items', []))
    return (f'<p>The Arena replays the {esc(arena.get("run", ""))} benchmark run: {n:,} real items, four decision models. '
            'Each duel is one item; the knight that put the most probability on the true answer wins.</p>' + ''.join(rows))


def quests_html(tasks):
    return '<p>Jobs a coding agent hands to a decision model, with the model to call for each.</p><ul>' + ''.join(
        f"<li><b>{esc(t.get('task'))}</b>: {esc(t.get('best'))}. {esc(t.get('why'))}"
        + (' Seen in: ' + ', '.join(f'<a href="{esc(x["url"])}" rel=nofollow>{esc(x["name"])}</a>' for x in t['seen_in_wild'][:4]) + '.' if t.get('seen_in_wild') else '')
        + '</li>' for t in tasks) + '</ul>'


def library_html(entries):
    by = {}
    for e in entries:
        by.setdefault(e.get('area') or 'Other', []).append(e)
    out = [f'<p>The catalog: {len(entries):,} projects in {len(by)} areas. Each name links to its profile page.</p>']
    for a in sorted(by):
        es = sorted(by[a], key=lambda e: -(e.get('stars') or 0))
        out.append(f'<h3>{esc(a)} ({len(es)})</h3><p>' + ', '.join(f'<a href="{BASE}models/{slug(e["name"])}/">{esc(e["name"])}</a>' for e in es) + '</p>')
    return ''.join(out)


def survival_html(arena):
    cb = cells_by(arena)
    rows = ''.join(f"<tr><td>{esc(k[2])}</td>" + ''.join(f"<td>{(cb.get(t, {}).get(k[0]) or {}).get('accuracy', 0):.3f}</td>" for t in TASKS) + '</tr>' for k in KN)
    return ('<p>Survival: pick a knight and face seven waves of monsters. Each monster is a real benchmark item; a right answer defeats it, '
            'a wrong one costs a heart, an API error raises a shield. Your best runs stay on your device.</p>'
            f'<table><thead><tr><th>Knight</th>{"".join(f"<th>{esc(n)}</th>" for n in TASKS.values())}</tr></thead><tbody>{rows}</tbody></table>')


ENTRIES = []


def dir_block(s, route):
    """The directory section is on home and /catalog/ only. /catalog/ gets the h1 and the all-names list; every other shell page drops the block."""
    if route == 'catalog':
        s = s.replace('<h2 id="dir-h" class="dh">Directory</h2>', '<h1 id="dir-h" class="dh">Directory</h1>', 1)
        return s.replace('<!--DIR-ALL-->', directory.all_by_area(ENTRIES) if ENTRIES else '', 1)
    return re.sub(r'<!--DIR-->.*?<!--/DIR-->', '', s, flags=re.S)


def route_page(src, depth, route, title, desc, path, body, og, task='', attrs=''):
    root = '../' * depth
    src = dir_block(src, route)
    page_title = layout.title(title)  # one '| decision.land' suffix on every title
    s = src.replace('<html lang="en">', f'<html lang="en" data-root="{root}" data-route="{route}" data-task="{task}"{attrs}>', 1)
    s = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{BASE}{path}">', s, 1)
    s = re.sub(r'<meta property="og:url" content="[^"]*">', f'<meta property="og:url" content="{BASE}{path}">', s, 1)
    s = re.sub(r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{esc(page_title)}">', s, 1)
    s = re.sub(r'<meta property="og:image" content="[^"]*">', f'<meta property="og:image" content="{BASE}og/{og}">', s, 1)
    s = re.sub(r'<meta name="twitter:image" content="[^"]*">', f'<meta name="twitter:image" content="{BASE}og/{og}">', s, 1)
    s = re.sub(r'<title>[^<]*</title>', f'<title>{esc(page_title)}</title>', s, 1)
    s = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{esc(desc)}">', s, 1)
    s = re.sub(r'((?:src|href)=")(?!https?:|#|/|data:|mailto:|\$|javascript:)', lambda m: m.group(1) + root, s)
    s = re.sub(r'url\((?=[\'"]?assets/)', 'url(' + root, s)  # CSS asset urls only: the page script has its own url(p, r)
    body = re.sub(r'(href=")(?!https?:|#|/|mailto:)', lambda m: m.group(1) + root, body)
    if route == 'office':  # the readable page sits under the live office, so the building stays the first screen
        pre = f'<section class="band pre" id="pre"><div class="wrap"><h2>{esc(title)}</h2>{body}<p><a href="{root}">Back to the office building</a></p></div></section>'
        return s.replace('<section class="band" id="realm"', pre + '<section class="band" id="realm"', 1)
    if route == 'catalog':  # the directory is the first thing on the page and carries the h1
        return s.replace('</header>', '</header>', 1)
    pre = f'<section class="band pre" id="pre"><div class="wrap"><h1>{esc(title)}</h1>{body}<p><a href="{root}">Back to the office</a></p></div></section>'
    return s.replace('</header>', '</header>' + pre, 1)


def office_pages(src):
    """One static, readable page per floor, shop and room: /office/<place>/ and /office/<place>/<room>/."""
    O = jload('office.json', {})
    urls = []
    for p in O.get('floors', []) + O.get('shops', []):
        J = jload(os.path.join('office', p['slug'] + '.json'), {})
        floor = p['kind'] == 'floor'
        where = f"Floor {p['n']}: {p['name']}" if floor else p['name']

        def job_html(j):
            d = J.get(j['slug'], {})
            pk, app = d.get('pick') or {}, d.get('app') or {}
            oss = ''.join(f'<li><a href="{esc(o["u"])}" rel="noopener">{esc(o["n"])}</a>{f" ({o[chr(115)]:,} stars)" if o.get("s") else ""}: {esc(o.get("h", ""))}</li>' for o in (d.get('oss') or [])[:6])
            return (f"<h3>{esc(j['job'])}</h3>" + (f"<p>Pick: <b>{esc(pk.get('best', ''))}</b>. Runner-up: {esc(pk.get('runner_up') or '-')}. Open source: {esc(pk.get('oss') or '-')}. {esc(pk.get('why', ''))}</p>" if pk else '<p>No measured pick yet.</p>')
                    + (f"<p>Mini app: <a href=\"{esc(app.get('url', ''))}\">{esc(app.get('name', ''))}</a>{' ($' + str(app['price']) + ')' if app.get('price') else ''}. {esc(app.get('job', ''))}</p>" if app else '')
                    + (f'<ul>{oss}</ul>' if oss else '') + f"<p class=small>{j['n_items']} sample items with real model answers.</p>")
        rooms_html = ''.join(f"<li><a href=\"office/{esc(p['slug'])}/{esc(r['slug'])}/\">{esc(r['label'] if floor else 'Inside the shop')}</a>: {esc(r.get('covers') or ', '.join(j['job'] for j in r['jobs']))} ({len(r['jobs'])} jobs)</li>" for r in p['rooms'])
        body = f"<p>{esc(where)} has {p['n_jobs']} jobs a decision model can take over, with {p['n_oss']} open-source projects that do them.</p><ul>{rooms_html}</ul>"
        out = os.path.join(SITE, 'office', p['slug'])
        os.makedirs(out, exist_ok=True)
        open(os.path.join(out, 'index.html'), 'w').write(route_page(src, 2, 'office', f'{where}: decision models for its jobs', f'The jobs on {where} that a decision model handles, with the pick and open-source tools for each.', f"office/{p['slug']}/", body, 'home.png', attrs=f' data-place="{esc(p["slug"])}"'))
        urls.append(f"{BASE}office/{p['slug']}/")
        for r in p['rooms']:
            name = r['label'] if floor else p['name']
            body = f"<p>{esc(r.get('covers') or '')}</p>" + ''.join(job_html(j) for j in r['jobs'])
            os.makedirs(os.path.join(out, r['slug']), exist_ok=True)
            open(os.path.join(out, r['slug'], 'index.html'), 'w').write(route_page(src, 3, 'office', f'{name}: which decision model for each job', f"Jobs in the {name.lower()}: {', '.join(j['job'] for j in r['jobs'])[:150]}.", f"office/{p['slug']}/{r['slug']}/", body, 'home.png', attrs=f' data-place="{esc(p["slug"])}" data-room="{esc(r["slug"])}"'))
            urls.append(f"{BASE}office/{p['slug']}/{r['slug']}/")
    return urls


# ---------- images (Pillow) ----------
def images(arena, entries, lands):
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        print('routes: Pillow missing, skipped og images and badges')
        return
    A = os.path.join(ROOT, 'web', 'assets')
    font = ImageFont.truetype(os.path.join(A, 'fonts', 'silkscreen-400.woff'), 8)
    sheet = Image.open(os.path.join(A, 'sprites.png')).convert('RGBA')
    town = Image.open(os.path.join(A, 'vendor', 'kenney-tiny-town', 'tiny-town.png')).convert('RGBA')
    t16 = lambda im, i, cols: im.crop(((i % cols) * 16, (i // cols) * 16, (i % cols) * 16 + 16, (i // cols) * 16 + 16))
    rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))

    def txt(d, s, x, y, c, anchor='la'):
        d.fontmode = '1'
        d.text((x, y), s, font=font, fill=rgb(c), anchor=anchor)

    def card(title, sub, vals, labels, win, name):  # drawn at 300x158, scaled 4x: one source pixel is one 8-bit pixel
        im = Image.new('RGB', (300, 158), rgb('#1d1b2e'))
        d = ImageDraw.Draw(im)
        for x in range(0, 300, 16):
            g = t16(town, (0, 1, 0, 2)[(x // 16) % 4], 12)
            im.paste(g, (x, 142), g)
        txt(d, title.upper(), 150, 8, '#ffd23f', 'ma')
        txt(d, sub, 150, 20, '#c9cde0', 'ma')
        for i, (v, lab) in enumerate(zip(vals, labels)):
            cx = 38 + i * 75
            kn = t16(sheet, 16 + i, 16).resize((32, 32), Image.NEAREST)
            im.paste(kn, (cx - 16, 46), kn)
            if i == win:
                cr = t16(sheet, 12, 16).resize((32, 32), Image.NEAREST)
                im.paste(cr, (cx - 16, 26), cr)
            d.rectangle((cx - 26, 84, cx + 26, 92), fill=rgb('#f6f9ff'))
            d.rectangle((cx - 25, 85, cx - 25 + round(50 * max(0, min(1, v))), 91), fill=rgb(KCOL[i]))
            txt(d, KN[i][1].upper(), cx, 97, '#f6f9ff', 'ma')
            txt(d, lab, cx, 108, KCOL[i], 'ma')
        txt(d, 'DECISION.LAND', 150, 124, '#ff4f7b', 'ma')
        im = im.resize((1200, 632), Image.NEAREST).crop((0, 1, 1200, 631))
        os.makedirs(os.path.join(SITE, 'og'), exist_ok=True)
        im.save(os.path.join(SITE, 'og', name), optimize=True)

    cb = cells_by(arena)
    for t, n in TASKS.items():
        cs = cb.get(t, {})
        if not cs:
            continue
        acc = [(cs.get(k[0]) or {}).get('accuracy') or 0 for k in KN]
        card(f'{n} duel', f'{arena.get("run", "")} run, accuracy on real items', acc, [f'{a:.3f}' for a in acc], acc.index(max(acc)), f'duel-{t}.png')
    mean = [sum((cb.get(t, {}).get(k[0]) or {}).get('accuracy') or 0 for t in TASKS) / len(TASKS) for k in KN]
    card('Survival', 'seven waves of real benchmark items', mean, [f'{a:.3f}' for a in mean], mean.index(max(mean)), 'survival.png')
    card('The Decision Realm', 'which decision model should your agent call?', mean, [f'{a:.3f}' for a in mean], mean.index(max(mean)), 'home.png')

    # badges: 5x7-ish pixel text from Silkscreen, written as SVG rects so it stays crisp at any size
    def bits(s):
        w = int(font.getlength(s)) + 2
        im = Image.new('1', (w, 10), 0)
        dd = ImageDraw.Draw(im)
        dd.fontmode = '1'
        dd.text((1, 1), s, font=font, fill=1)
        return im

    def runs(im, ox, oy, col):
        out = []
        for y in range(im.height):
            x = 0
            while x < im.width:
                if im.getpixel((x, y)):
                    x0 = x
                    while x < im.width and im.getpixel((x, y)):
                        x += 1
                    out.append(f'<rect x="{ox + x0}" y="{oy + y}" width="{x - x0}" height="1" fill="{col}"/>')
                x += 1
        return ''.join(out)

    left = bits('DECISION.LAND')
    lcol = {L.get('area'): LANDCOL[i % len(LANDCOL)] for i, L in enumerate(lands)}
    os.makedirs(os.path.join(SITE, 'badge'), exist_ok=True)
    cache = {}
    for e in entries:
        area = e.get('area') or 'Listed'
        if area not in cache:
            right = bits(area.upper())
            lw, rw = left.width + 6, right.width + 6
            W = lw + rw
            cache[area] = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W * 2}" height="24" viewBox="0 0 {W} 12" shape-rendering="crispEdges" role="img" aria-label="Listed on decision.land: {esc(area)}">'
                           f'<title>Listed on decision.land: {esc(area)}</title><rect width="{W}" height="12" fill="#1d1b2e"/>'
                           f'<rect x="{lw}" y="1" width="{rw - 1}" height="10" fill="{lcol.get(area, "#ffd23f")}"/>'
                           + runs(left, 3, 1, '#f6f9ff') + runs(right, lw + 3, 1, '#1d1b2e') + '</svg>')
        open(os.path.join(SITE, 'badge', slug(e['name']) + '.svg'), 'w').write(cache[area])


def main():
    src = open(os.path.join(SITE, 'index.html')).read()
    arena, entries, tasks = jload('arena.json', {}), jload('entries.json', []), jload('tasks.json', [])
    global ENTRIES
    ENTRIES = entries
    lands = json.load(open(os.path.join(ROOT, 'web', 'assets', 'realm.json'))).get('lands', [])
    images(arena, entries, lands)
    pages = [('realm', 'Play mode: the realm of decision models', 'Walk the realm, meet four knights that are decision models, and take on quests.', '<p>Play mode: walk the realm with the arrow keys or by tapping. Each land is an area of the catalog; the knights are four decision models.</p>', 'home.png'),
             ('arena', 'Arena: duel replays of four decision models', 'Watch four decision models duel on real benchmark items, and share a duel.', arena_html(arena), 'duel-sentiment.png'),
             ('quests', 'Quest board: which decision model for which job', 'Jobs a coding agent hands to a decision model, with the model to call for each one.', quests_html(tasks), 'home.png'),
             ('library', f'Library: {len(entries):,} decision-model projects', 'The full catalog of decision models and the open-source tools around them, by area.', library_html(entries), 'home.png'),
             ('catalog', f'Directory: {len(entries):,} open decision projects', 'Search and filter every open decision project: libraries, open-weights models, hosted APIs and benchmarks. Free to list.', f'<p>{len(entries):,} entries. Search by name or purpose, filter by area, or read the best model for each task.</p>', 'home.png'),
             ('benchmark', 'Benchmark: four decision models on 1,200 public items', 'Accuracy, calibration, latency and cost of four decision models on the same public items.', '<p>Accuracy, Brier score, calibration error, latency and cost per model and task, from the 2026-12-10 run.</p>', 'home.png'),
             ('install', 'Install: give your agent the decision-model list', 'Add the decision-models MCP server to Claude Code, Cursor, Codex, Gemini CLI, VS Code and more.', '<p>One step per agent. The MCP server gives your agent six tools to pick and call a decision model.</p>', 'home.png'),
             ('learn', 'What a decision model is', 'A decision model answers a fixed question with probabilities and writes no text. How it compares with chat LLMs, reward models and classifiers.', '<p>The long answer: request shape, question types, and when to use something else.</p>', 'home.png'),
             ('projects', 'Projects: the hall of decision-model projects', 'Champion hosted APIs, open decision models and the top project in every area.', '<p>Select a card for details.</p>', 'home.png'),
             ('use-cases', 'Use cases by team', 'Worked decision-model examples for 14 teams, with the answers the models returned.', '<p>Pick a team to see its examples.</p>', 'home.png'),
             ('about', 'About decision.land', 'Founders, credits and licences.', '<p>Founders who keep the benchmark running, and the art and code this site is built on.</p>', 'home.png'),
             ('survival', 'Survival: seven waves of real benchmark items', 'Pick a knight and survive seven waves of monsters made from real benchmark items.', survival_html(arena), 'survival.png')]
    urls = []
    for r, title, desc, body, og in pages:
        os.makedirs(os.path.join(SITE, r), exist_ok=True)
        open(os.path.join(SITE, r, 'index.html'), 'w').write(route_page(src, 1, r, title, desc, r + '/', body, og))
        urls.append(BASE + r + '/')
    for t, n in TASKS.items():
        os.makedirs(os.path.join(SITE, 'arena', t), exist_ok=True)
        open(os.path.join(SITE, 'arena', t, 'index.html'), 'w').write(
            route_page(src, 2, 'arena', f'{n} duel: four decision models on real items', f'Replay {n.lower()} duels between four decision models.', f'arena/{t}/', arena_html(arena, t), f'duel-{t}.png', t))
        urls.append(f'{BASE}arena/{t}/')
    os.makedirs(os.path.join(SITE, 'office'), exist_ok=True)
    O = jload('office.json', {})
    ob = '<ul>' + ''.join(f'<li><a href="office/{esc(p["slug"])}/">{esc(p["name"])}</a></li>' for p in O.get('floors', []) + O.get('shops', [])) + '</ul>'
    open(os.path.join(SITE, 'office', 'index.html'), 'w').write(route_page(src, 1, 'office', 'The decision office: every team and shop, and the AI that sorts its work', 'Nine floors of teams and ten shops. Click one to watch four decision models sort its real work.', 'office/', ob, 'home.png'))
    urls.append(BASE + 'office/')
    urls += office_pages(src)
    sm = os.path.join(SITE, 'sitemap.xml')
    if os.path.exists(sm):
        s = open(sm).read()
        open(sm, 'w').write(s.replace('</urlset>', ''.join(f'<url><loc>{u}</loc></url>' for u in urls) + '</urlset>'))
    print(f'routes: {len(urls)} pages, {len(entries)} badges')


if __name__ == '__main__':
    main()
