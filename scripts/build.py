"""Build the static site for GitHub Pages: SEO and GEO surfaces generated from data/.

Inputs: data/entries.json, data/tasks.json, data/bench-results.json (optional), site/index.html (hand-built).
Outputs under site/: entries.json, tasks.json, bench-results.json, models/<slug>/index.html + index.md,
tasks/<slug>/index.html + index.md, sitemap.xml, robots.txt, llms.txt, llms-full.txt.
"""
import html, json, os, re, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.environ.get('SITE_DIR', os.path.join(ROOT, 'site'))
BASE = os.environ.get('SITE_URL', 'https://decision.land/')
NAME = 'Decision Model Leaderboard'
import datetime, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from quality import stats as quality_stats
import shop
Q = quality_stats()
QUALITY = (f"{Q['entries']:,} entries; {Q['links_pct']}% of links checked on {Q['date']}; {Q['source_n']:,} checked against their source; "
           f"areas set by two decision models with {Q['agree_pct']}% agreement.")
TODAY = os.environ.get('RUN_DATE') or datetime.date.today().isoformat()
esc = lambda s: html.escape(str(s or ''), quote=True)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:80]


def load(f, d):
    p = os.path.join(ROOT, 'data', f)
    return json.load(open(p)) if os.path.exists(p) else d


def write(rel, text):
    p = os.path.join(SITE, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w').write(text)


def page(title, desc, path, body, ld):
    ldj = json.dumps(ld).replace('</', '<\\/')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title><meta name="description" content="{esc(str(desc)[:300])}">
<link rel="canonical" href="{BASE}{path}"><link rel="alternate" type="text/markdown" href="{BASE}{path}index.md">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(str(desc)[:300])}">
<meta property="og:url" content="{BASE}{path}"><meta property="og:type" content="article"><meta name="twitter:card" content="summary">
<link rel="stylesheet" href="{BASE}assets/page.css">
<script type="application/ld+json">{ldj}</script></head>
<body><header><a href="{BASE}">{NAME}</a></header><main>{body}</main>
<footer>Updated {TODAY}. {esc(QUALITY)} <a href="https://github.com/huytieu/decision-model-leaderboard">Source and data on GitHub</a>. <code>npx decision-model-leaderboard pick "your task"</code></footer></body></html>"""


def entry_md(e):
    rows = [f"# {e['name']}", '', e.get('what', ''), '']
    for k in ('org', 'kind', 'category', 'area', 'license', 'pricing', 'best_for', 'url', 'stars', 'source_list', 'verify'):
        if e.get(k):
            rows.append(f"- {k.replace('_', ' ')}: {e[k]}")
    if e.get('use_cases'):
        rows += ['', '## Use cases'] + [f'- {u}' for u in e['use_cases']]
    return '\n'.join(rows) + '\n'


# option order for the per-option probabilities the battles draw (index 5 of each model row)
Q_OPTS = {'nli': ['entailment', 'neutral', 'contradiction'], 'preference': ['A', 'B'], 'ordinal': ['0', '1', '2', '3', '4']}
ARENA_MODELS = ['subq-snap-1.3', 'typesafe/jev-1.14', 'google/gemini-decision-1', 'openai/gpt-6-luna-decisions']


def arena_data():
    """Compact replay of the 2026-12-10 run for the site's Arena and Survival mode.

    Per item: task, short state text, gold, and per model [pick, p(pick), p(gold), latency s, Brier, p per option] or
    ['blocked', ...] for an API error, or null when the model was not called (audio for text-only models)."""
    sets = [(os.path.join(ROOT, 'bench', 'calls.jsonl'), os.path.join(ROOT, 'bench', 'items.json'), 'bench-results.json'),
            (os.path.join(ROOT, 'bench', 'media', 'calls.jsonl'), os.path.join(ROOT, 'bench', 'media', 'items.json'), None)]
    if not os.path.exists(sets[0][0]):
        return None
    clip = lambda v, n: (str(v)[:n] + '...') if len(str(v)) > n else str(v)
    out, questions = [], {}
    for cp, ip, _ in sets:
        if not (os.path.exists(cp) and os.path.exists(ip)):
            continue
        items = {(i['task'], i['id']): i for i in json.load(open(ip))}
        calls = {}
        for line in open(cp):
            c = json.loads(line)
            k = (c['task'], c['id'], c['model'])
            if k not in calls or (c.get('out') or {}).get('answers'):  # keep the last answered attempt
                calls[k] = c
        for (t, iid), it in items.items():
            lim = 260 if t == 'preference' else 420
            st = it.get('state') or {'file': it.get('file', ''), 'type': it.get('mime', '')}
            row = {'t': t, 'id': iid, 's': {k: clip(v, lim) for k, v in st.items()}, 'g': it['gold'], 'm': []}
            for m in ARENA_MODELS:
                c = calls.get((t, iid, m))
                a = ((c or {}).get('out') or {}).get('answers', {}).get('q') if c else None
                lat = round((c or {}).get('latency') or 0, 2)
                if not a:
                    row['m'].append(None if not c else ['blocked', 0, 0, lat, None]); continue
                g = it['gold']
                if a.get('type') == 'noul':
                    p = float(a['noul']); y = 1.0 if g else 0.0
                    row['m'].append([p >= 0.5, round(max(p, 1 - p), 3), round(p if g else 1 - p, 3), lat, round((p - y) ** 2, 4), [round(p, 3), round(1 - p, 3)]])
                else:
                    pr = {str(k): float(v) for k, v in (a.get('probabilities') or {}).items()}
                    pick = a.get('choice') if a.get('type') == 'choice' else max(range(5), key=lambda k: pr.get(str(k), 0))
                    bri = sum((v - (1.0 if k == str(g) else 0.0)) ** 2 for k, v in pr.items())
                    order = (Q_OPTS.get(t) or sorted(pr, key=lambda k: (len(k), k)))
                    row['m'].append([pick, round(pr.get(str(pick), 0), 3), round(pr.get(str(g), 0), 3), lat, round(bri, 4), [round(pr.get(str(o), 0), 3) for o in order]])
            out.append(row)
    cost = {}
    for f in (os.path.join(ROOT, 'data', 'bench-results.json'), os.path.join(ROOT, 'bench', 'media', 'results.json')):
        if os.path.exists(f):
            for c in json.load(open(f)).get('cells', []):
                cost.setdefault(c['model'], {})[c['task']] = round((c.get('cost_usd') or 0) / max(1, c.get('n_items') or 1), 7)
                if 'brier' in c:
                    questions.setdefault('cells', []).append({k: c.get(k) for k in ('model', 'task', 'accuracy', 'brier', 'ece10', 'p50_s', 'cost_usd', 'n_items')})
    return {'run': '2026-12-10', 'models': ARENA_MODELS, 'items': out, 'cost_per_call': cost, 'cells': questions.get('cells', [])}


def main():
    entries = [e for e in load('entries.json', []) if e.get('verify') != 'Falsified']
    tasks = load('tasks.json', [])
    bench = load('bench-results.json', None)
    os.makedirs(SITE, exist_ok=True)
    shutil.copytree(os.path.join(ROOT, 'web', 'assets'), os.path.join(SITE, 'assets'), dirs_exist_ok=True)
    for f in os.listdir(os.path.join(ROOT, 'web')):
        if f.endswith('.txt') or f.endswith('.md') or f == 'CNAME':
            shutil.copy(os.path.join(ROOT, 'web', f), os.path.join(SITE, f))
    for d in ('models', 'tasks', 'use-cases', 'use', 'area'):
        shutil.rmtree(os.path.join(SITE, d), ignore_errors=True)
    json.dump(entries, open(os.path.join(SITE, 'entries.json'), 'w'))
    json.dump(tasks, open(os.path.join(SITE, 'tasks.json'), 'w'))
    if bench:
        json.dump(bench, open(os.path.join(SITE, 'bench-results.json'), 'w'))
    arena = arena_data()
    if arena:
        json.dump(arena, open(os.path.join(SITE, 'arena.json'), 'w'), separators=(',', ':'))
    sc = os.path.join(ROOT, 'data', 'showcase.json')
    if os.path.exists(sc):  # optional: written by the showcase job; the site falls back to GitHub social previews
        shutil.copy(sc, os.path.join(SITE, 'showcase.json'))
    if os.path.isdir(os.path.join(ROOT, 'showcase', 'media')):
        shutil.copytree(os.path.join(ROOT, 'showcase', 'media'), os.path.join(SITE, 'showcase', 'media'), dirs_exist_ok=True)
    room_items = load('room-items.json', None)
    if room_items:
        json.dump(room_items, open(os.path.join(SITE, 'room-items.json'), 'w'), separators=(',', ':'))
    office = load('office.json', None)
    if office:
        json.dump(office, open(os.path.join(SITE, 'office.json'), 'w'))
    usecases = load('usecases.json', [])
    json.dump(usecases, open(os.path.join(SITE, 'usecases.json'), 'w'))
    urls = [BASE]
    doms = {}
    for u in usecases:
        doms.setdefault((u['domain'], u['domain_name']), []).append(u)
    for (d, dname), items in doms.items():
        path = f'use-cases/{d}/'
        cards = ''.join(f"<h2>{esc(u['title'])}</h2><p>{esc(u['decision'])}</p><p><b>Model:</b> {esc(u['pick'])}. <b>Open source:</b> {esc(u['oss'])}</p>"
                        f"<pre>{esc(json.dumps({'state': u['state'], 'questions': u['questions']}, indent=1))}</pre>" for u in items)
        q = f'How can {dname.lower()} teams use decision models?'
        ans = ' '.join(f"{u['title']}: {u['decision']} Recommended: {u['pick']}." for u in items)
        ld = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': ans}}]}
        write(path + 'index.html', page(f'Decision models for {dname.lower()}: {len(items)} use cases | {NAME}', ans[:300], path,
                                        f'<h1>Decision models for {esc(dname.lower())}</h1><p class=lede>{len(items)} use cases, each tested live on 2026-12-10.</p>' + cards, ld))
        write(path + 'index.md', f'# {q}\n\n' + '\n'.join(f"## {u['title']}\n\n{u['decision']}\n\n- Model: {u['pick']}\n- Open source: {u['oss']}\n- Request: `{json.dumps({'state': u['state'], 'questions': u['questions']})}`\n" for u in items))
        urls.append(BASE + path)
    by_cat = {}
    for e in entries:
        by_cat.setdefault(e.get('area') or e.get('category', 'other'), []).append(e)
    for e in entries:
        s, path = slug(e['name']), f"models/{slug(e['name'])}/"
        peers = sorted([p for p in by_cat.get(e.get('area') or e.get('category'), []) if p is not e], key=lambda p: -(p.get('stars') or 0))[:8]
        facts = ''.join(f"<tr><th>{esc(k.replace('_', ' '))}</th><td>{esc(e.get(k))}</td></tr>"
                        for k in ('org', 'kind', 'category', 'area', 'license', 'pricing', 'limits', 'best_for', 'stars', 'verify') if e.get(k))
        uses = ''.join(f'<li>{esc(u)}</li>' for u in e.get('use_cases') or [])
        body = (f"<h1>{esc(e['name'])}</h1><p class=lede>{esc(e.get('what'))}</p><table>{facts}</table>"
                + (f'<h2>Use cases</h2><ul>{uses}</ul>' if uses else '')
                + f"<p><a href=\"{esc(e['url'] if str(e['url']).startswith(('http://', 'https://')) else '#')}\" rel=nofollow>Official page</a></p>"
                + ('<h2>Others in this area</h2><ul>' + ''.join(
                    f"<li><a href=\"{BASE}models/{slug(p['name'])}/\">{esc(p['name'])}</a>: {esc(str(p.get('what', ''))[:140])}</li>" for p in peers) + '</ul>' if peers else ''))
        typ = 'Dataset' if e.get('kind') in ('dataset', 'benchmark') else 'SoftwareApplication'
        ld = {'@context': 'https://schema.org', '@type': typ, 'name': e['name'], 'description': e.get('what'),
              'url': e['url'], 'license': e.get('license'), 'creator': {'@type': 'Organization', 'name': e.get('org') or 'unknown'}}
        if typ == 'SoftwareApplication':
            ld['applicationCategory'] = 'DeveloperApplication'
        write(path + 'index.html', page(f"{e['name']}: {e.get('category', '')} profile | {NAME}", e.get('what', ''), path, body, ld))
        write(path + 'index.md', entry_md(e))
        urls.append(BASE + path)
    for t in tasks:
        path = f"tasks/{slug(t['task'])}/"
        q = f"What is the best decision model for {t['task'].lower()}?"
        ans = f"{t['best']}. Runner-up: {t['runner_up']}. Open-source option: {t['oss']}. {t['why']}"
        body = (f"<h1>Best model for {esc(t['task'].lower())}</h1><table><tr><th>Best</th><td>{esc(t['best'])}</td></tr>"
                f"<tr><th>Runner-up</th><td>{esc(t['runner_up'])}</td></tr><tr><th>Open source</th><td>{esc(t['oss'])}</td></tr></table>"
                f"<h2>Why</h2><p>{esc(t['why'])}</p>" + shop.recipe_html(t) + shop.wild_html(t))
        ld = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': ans}}]}
        write(path + 'index.html', page(f"Best decision model for {t['task'].lower()} | {NAME}", ans, path, body, ld))
        write(path + 'index.md', f"# {q}\n\n{ans}\n" + shop.usecase_md(t))
        urls.append(BASE + path)
    if os.path.isdir(os.path.join(ROOT, 'web', 'sponsor')):  # static sample report (bench/sample-report/page.py)
        shutil.copytree(os.path.join(ROOT, 'web', 'sponsor'), os.path.join(SITE, 'sponsor'), dirs_exist_ok=True)
    shop_urls, shop_llms = shop.build(SITE, BASE, entries, tasks, bench, write)
    urls += shop_urls
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + '\n'.join(f'<url><loc>{u}</loc><lastmod>{TODAY}</lastmod></url>' for u in urls) + '\n</urlset>\n')
    write('robots.txt', f'User-agent: *\nAllow: /\nSitemap: {BASE}sitemap.xml\n')
    llms = [f'# {NAME}', '', '> A benchmarked list of decision models (hosted APIs that answer typed questions with calibrated probabilities and no text) and the open-source work around them: reward models, LLM judges, guard classifiers, routers, typed-output libraries, datasets and benchmarks. Includes a live head-to-head benchmark and the best model per task.', '',
            f'- [Scan a repo for LLM calls a decision model can take over (agent instructions)]({BASE}scan.md)', f'- [Full text for LLMs]({BASE}llms-full.txt)', f'- [All entries as JSON]({BASE}entries.json)', f'- [Best model per task as JSON]({BASE}tasks.json)',
            '- CLI: `npx decision-model-leaderboard pick "<task>"`', '', '## Best model per task']
    llms += [f"- [{t['task']}]({BASE}tasks/{slug(t['task'])}/index.md): {t['best']}" for t in tasks]
    if office:
        llms += ['', f'## Where each use case happens ({BASE}office.json)']
        llms += [f"- Floor {f['floor']} {f['name']}, {r['name']}: " + ', '.join(r['use_cases']) for f in office['building']['floors'] for r in f['rooms']]
        llms += [f"- Main Street, {x['name']}: " + ', '.join(x['use_cases']) for x in office['main_street']['shops']]
    llms += ['', '## Use cases by team'] + [f"- [{dn}]({BASE}use-cases/{d}/index.md)" for (d, dn) in doms]
    areas = {}
    for e in entries:
        areas[e.get('area') or 'Other'] = areas.get(e.get('area') or 'Other', 0) + 1
    llms += ['', f'## Areas ({len(entries)} entries)'] + [f'- {a}: {n} entries' for a, n in sorted(areas.items(), key=lambda x: -x[1])]
    llms += ['', '## Entries'] + [f"- [{e['name']}]({BASE}models/{slug(e['name'])}/index.md): {e.get('what', '')[:160]}" for e in entries]
    llms += shop_llms
    write('llms.txt', '\n'.join(llms) + '\n')
    full = [f'# {NAME}: full text', '']
    if os.path.exists(os.path.join(ROOT, 'data', 'dossier.md')):
        full.append(open(os.path.join(ROOT, 'data', 'dossier.md')).read())
    full += [entry_md(e) for e in entries]
    write('llms-full.txt', '\n'.join(full))
    src = open(os.path.join(ROOT, 'web', 'index.html')).read()
    head = ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
            f'<link rel="canonical" href="{BASE}"><meta property="og:title" content="{NAME}"><meta property="og:url" content="{BASE}">'
            '<meta property="og:description" content="The decision-model list to give your coding agent: which model to call for each job, with live benchmarks and an MCP server.">'
            f'<link rel="alternate" type="text/plain" href="{BASE}llms.txt"><script src="{BASE}assets/track.js" defer></script>'
            f'<meta property="og:image" content="{BASE}og/home.png"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{BASE}og/home.png">')
    import home  # the first screen: proof numbers, model cards, jobs strip
    src = home.render(src, arena)
    src = src.replace('{{ENTRY_COUNT}}', f'{len(entries):,}').replace('{{AREA_COUNT}}', str(len(areas)))
    write('index.html', head + src.replace('<style>', '</head><body><style>', 1) + '</body></html>')
    print(f'{len(entries)} entry pages, {len(tasks)} task pages, {len(urls)} urls')
    import office  # the office tower and Main Street: office.json, per-place items, static room pages
    office.main()
    import routes  # static routes (/arena/, /quests/, /library/, /survival/), share images and badges
    routes.main()


if __name__ == '__main__':
    main()
