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
import shop, layout, listing
import urllib.parse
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
    """Light content page (entries, team hubs): the shared template in layout.py."""
    return layout.doc_page(title, desc, path, body, ld=ld, md_alt=True, kind='article', base=BASE)


def claim_block(e):
    """Claim or edit: a prefilled GitHub edit request, or an email for people without GitHub."""
    name = e['name']
    gh = 'https://github.com/' + layout.REPO + '/issues/new?' + urllib.parse.urlencode({'template': 'add-entry.yml', 'title': f'Edit: {name}', 'name': name, 'url': e.get('url') or ''})
    mail = listing.mailto(f'Edit: {name}', f'Entry: {BASE}models/{slug(name)}/\n\nWhat should change (link, description, area, licence), or: I run this project and want to claim the entry.\n')
    return (f'<div class="claim"><h2>Claim or edit this entry</h2><p>Run this project, or spotted a wrong line? <a href="{esc(gh)}">Send an edit request on GitHub</a> '
            f'or <a href="{esc(mail)}">email it</a>. Edits are free and reviewed within 7 days. <a href="{BASE}list/">List another project</a>.</p></div>')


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


def llms_short(entries, tasks, areas, doms):
    """The ~5 KB agent entry point. Everything long lives in llms-full.txt, entries.json and tasks.json."""
    of = shop.offers()
    paid = [f"- {o['name']}: " + ('amount set by the poster' if o['price_usd'] == 'poster sets' else ' '.join(shop.price_text(o))) for o in of['offers']]
    L = [f'# {NAME}', '',
         f'> A directory of {len(entries):,} open decision projects in {len(areas)} areas (libraries, open-weights models, hosted APIs, benchmarks), plus a live head-to-head benchmark of decision models and the best model per job. '
         'A decision model answers a typed question with calibrated probabilities and writes no text.', '',
         '## Use it from an agent', '',
         '- Install the MCP server: `npx -y decision-model-leaderboard mcp`. Tools: pick_model, find_use_cases, search_catalog, benchmark, build_request, ask, request_service. Prompt: scan_repo.',
         '- CLI: `npx decision-model-leaderboard pick "<task>"`.',
         f'- Scan a repo for LLM calls a decision model can take over: {BASE}scan.md', '',
         '## Pages', '',
         f'- Directory ({len(entries):,} entries, search and filters): {BASE}catalog/',
         f'- Jobs ({len(tasks)} jobs, the model to pick for each): {BASE}use-cases/',
         f'- Benchmark (four decision models on public items): {BASE}benchmark/',
         f'- Play (office, arena, realm): {BASE}office/',
         f'- Install for 9 agents: {BASE}install/',
         f'- Pricing and what can be requested: {BASE}pricing/',
         f'- Each entry: {BASE}models/<slug>/ (add index.md for markdown). Each job: {BASE}tasks/<slug>/ (add index.md). Each area: {BASE}area/<slug>/', '',
         '## Machine-readable files', '',
         f'- {BASE}entries.json: all entries (name, org, kind, area, license, what, best_for, use_cases, url, stars, verify)',
         f'- {BASE}tasks.json: the pick, runner-up, open-source option and recipe per job',
         f'- {BASE}bench-results.json: accuracy, Brier, calibration, latency and cost per model and task',
         f'- {BASE}usecases.json and {BASE}office.json: worked examples by team and the office map',
         f'- {BASE}.well-known/offers.json and {BASE}ads.json: offers and ad slots with prices',
         f'- {BASE}llms-full.txt: the long listing, every job, area and entry as text', '',
         '## Prices', '',
         'The directory, the leaderboard, the CLI and the MCP server are free. Offers, with request links in offers.json:'] + paid + [
         '', 'Results are published win or lose. Money never changes rank, picks, items or wording.', '',
         '## Citing', '',
         f'Cite a model or job page with its URL. Numbers on those pages come from the 2026-12-10 benchmark run and each entry\'s source link. Source: https://github.com/huytieu/decision-model-leaderboard']
    return '\n'.join(L) + '\n'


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
                + claim_block(e)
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
    # /tasks/<slug>/ pages (and their markdown) are written by shop.build with the shared template
    if os.path.isdir(os.path.join(ROOT, 'web', 'sponsor')):  # static sample report (bench/sample-report/page.py)
        shutil.copytree(os.path.join(ROOT, 'web', 'sponsor'), os.path.join(SITE, 'sponsor'), dirs_exist_ok=True)
    shop_urls, shop_llms = shop.build(SITE, BASE, entries, tasks, bench, write)
    urls += shop_urls
    write('list/index.html', listing.page(BASE, layout.areas()))
    urls.append(BASE + 'list/')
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
    # llms-full.txt: the long listing (tasks, rooms, areas, every entry) plus the dossier and each entry's profile text
    full = list(llms) + ['']
    if os.path.exists(os.path.join(ROOT, 'data', 'dossier.md')):
        full.append(open(os.path.join(ROOT, 'data', 'dossier.md')).read())
    full += [entry_md(e) for e in entries]
    write('llms-full.txt', '\n'.join(full))
    write('llms.txt', llms_short(entries, tasks, areas, doms))
    src = open(os.path.join(ROOT, 'web', 'index.html')).read()
    head = ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
            f'<link rel="canonical" href="{BASE}"><meta property="og:title" content="{NAME}"><meta property="og:url" content="{BASE}">'
            '<meta property="og:description" content="The decision-model list to give your coding agent: which model to call for each job, with live benchmarks and an MCP server.">'
            f'<link rel="alternate" type="text/plain" href="{BASE}llms.txt"><script src="{BASE}assets/track.js" defer></script>'
            f'<meta property="og:image" content="{BASE}og/home.png"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{BASE}og/home.png">')
    import home  # the first screen: proof numbers, model cards, jobs strip
    src = home.render(src, arena, entries, layout.areas(), datetime.date.fromisoformat(TODAY))
    src = src.replace('{{ENTRY_COUNT}}', f'{len(entries):,}').replace('{{AREA_COUNT}}', str(len(areas)))
    src = re.sub(r'<title>[^<]*</title>', f'<title>{layout.title(NAME)}</title>', src, 1)
    src, links = layout.apply_shell(src, BASE, SITE)  # shared header and footer, CSS and JS as cached files
    write('index.html', head + src.replace('\x00SPLIT', links + '</head><body>', 1) + '</body></html>')
    print(f'{len(entries)} entry pages, {len(tasks)} task pages, {len(urls)} urls')
    import office  # the office tower and Main Street: office.json, per-place items, static room pages
    office.main()
    import routes  # static routes (/arena/, /quests/, /library/, /survival/), share images and badges
    routes.main()
    moved = layout.write_redirects(write, tasks, BASE)  # stubs replace the old pages; they leave the sitemap
    sm = os.path.join(SITE, 'sitemap.xml')
    keep = re.findall(r'<url>.*?</url>', open(sm).read())
    seen = set()
    rows = []
    for u in keep:
        loc = re.search(r'<loc>([^<]+)</loc>', u).group(1)
        if loc not in moved and loc not in seen:
            seen.add(loc); rows.append(f'<url><loc>{loc}</loc><lastmod>{TODAY}</lastmod></url>')
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + '\n'.join(rows) + '\n</urlset>\n')
    print(f'{len(moved)} redirect stubs, {len(rows)} sitemap urls')


if __name__ == '__main__':
    main()
