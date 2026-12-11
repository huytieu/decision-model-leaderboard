"""The home page's first screen: hero proof numbers, the four model cards and the jobs strip.

Every number comes from a file in this repo:
  data/proof.json        replays of real LLM call sites (decide-anything results; refresh with --proof <dir>)
  data/room-items.json   agreement with the reference answer on the office's real items
  data/bench-results.json accuracy per benchmark task
  bench/gemini/results.md the large media run
build.py calls render(src) to fill {{HOME_*}} placeholders in web/index.html.
"""
import html, json, os, re, sys

SRC = 'https://github.com/huytieu/decision-model-leaderboard/blob/main/data/proof.json'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esc = html.escape
MODELS = ['subq-snap-1.3', 'google/gemini-decision-1', 'typesafe/jev-1.14', 'openai/gpt-6-luna-decisions']
SHEET_IX = {'subq-snap-1.3': 0, 'typesafe/jev-1.14': 1, 'google/gemini-decision-1': 2, 'openai/gpt-6-luna-decisions': 3}
NAMES = {'subq-snap-1.3': ('Snap 1.3', 'SubQ'), 'typesafe/jev-1.14': ('Jev 1.14', 'TypeSafe'),
         'google/gemini-decision-1': ('Gemini Decision 1', 'Google'), 'openai/gpt-6-luna-decisions': ('GPT-6 Luna Decisions', 'OpenAI')}
JOBS = [('Support inbox', 'Sort support email by what the customer wants', 'floor-1-front-desk', 'support-desk', 'mail'),
        ('Trust and safety', 'Flag posts that break your community rules', 'floor-1-front-desk', 'trust-and-safety', 'post'),
        ('QA', 'Find why a test failed', 'floor-5-engineering', 'qa-lab', 'log'),
        ('Finance', 'Put each receipt in its bookkeeping category', 'floor-3-finance-and-legal', 'accounts', 'receipt'),
        ('Online shop', 'Sort customer messages for an online shop', 'online-shop', None, 'mail')]


def parse_replay(path):
    t = open(path).read()
    rows = {m.group(1): {'agreement': float(m.group(2)), 'cost_per_1m': float(m.group(3).replace(',', ''))}
            for m in re.finditer(r'^\| (\S+) \| ([\d.]+)% \|.*?\| \$([\d,.]+) \|', t, re.M)}
    o = re.search(r'Original judge: ([^,]+), .*?about \$([\d,]+) per 1M calls', t)
    n = re.search(r'on [\d.]+% of (\d+) cases', t)
    return {'source': os.path.basename(path), 'judge': o.group(1), 'judge_cost_per_1m': int(o.group(2).replace(',', '')), 'cases': int(n.group(1)), 'models': rows}


def write_proof(d):
    out = {'note': 'Replays of real LLM call sites by decide-anything. Decision-model cost is billed cost (Snap: input tokens at $0.04 per 1M); '
                   'the original judge cost is an estimate at list price from characters / 4.',
           'replays': {k: parse_replay(os.path.join(d, k + '.md')) for k in ('FastChat', 'self-instruct')}}
    json.dump(out, open(os.path.join(ROOT, 'data', 'proof.json'), 'w'), indent=1)
    print(json.dumps(out, indent=1))


def agreement(room_ids=None):
    ri = json.load(open(os.path.join(ROOT, 'data', 'room-items.json')))['rooms']
    n, ok = {}, {}
    for rid, r in ri.items():
        if room_ids is not None and rid not in room_ids:
            continue
        for s in r['sets']:
            for it in s['items']:
                if it.get('ref') is None:
                    continue
                for m, a in it.get('answers', {}).items():
                    p = a.get('probs')
                    if p:
                        n[m] = n.get(m, 0) + 1
                        ok[m] = ok.get(m, 0) + (max(p, key=p.get) == it['ref'])
    return {m: (ok[m] / n[m], n[m]) for m in n}


def facts():
    P = json.load(open(os.path.join(ROOT, 'data', 'proof.json')))['replays']
    fc, si = P['FastChat'], P['self-instruct']
    jev = fc['models']['typesafe/jev-1.14']
    ag = agreement()
    total = len({it['id'] for r in json.load(open(os.path.join(ROOT, 'data', 'room-items.json')))['rooms'].values() for s in r['sets'] for it in s['items'] if it.get('ref') is not None})
    g = open(os.path.join(ROOT, 'bench', 'gemini', 'results.md')).read()
    gi, gpm, gc = re.search(r'Items: (\d+)\.', g).group(1), re.search(r'Throughput: (\d+) items per minute', g).group(1), re.search(r'Cost: \$(\d+\.\d+)', g).group(1)
    B = {(c['model'].split('/')[-1], c['task']): c for c in json.load(open(os.path.join(ROOT, 'data', 'bench-results.json')))['cells']}
    ordl = {m: B[(m.split('/')[-1], 'ordinal')]['accuracy'] for m in MODELS}
    return {'fc': fc, 'si': si, 'jev': jev, 'ag': ag, 'total': total, 'gem': (int(gi), int(gpm), float(gc)), 'ordinal': ordl}


SHOW_VENDOR_LOGOS = True  # one switch for every third-party logo on the site (hero, job cards, agent picker, legends, catalog)
VENDOR = {  # official product page (checked 200 on 2026-12-10) and the maker's own icon file, self-hosted unmodified
    'subq-snap-1.3': {'url': 'https://docs.subq.ai/endpoints/decisions-api/', 'logo': 'subq.svg', 'maker': 'SubQ'},
    'typesafe/jev-1.14': {'url': 'https://docs.typesafe.ai/models', 'logo': 'typesafe.png', 'maker': 'TypeSafe'},
    'google/gemini-decision-1': {'url': 'https://ai.google.dev/gemini-api/docs/decisions-api', 'logo': 'google.svg', 'maker': 'Google'},
    'openai/gpt-6-luna-decisions': {'url': 'https://developers.openai.com/api/docs/guides/decisions', 'logo': 'openai.svg', 'maker': 'OpenAI'},
}
AGENTS = [('claude', 'Claude Code', 'claude.svg'), ('cursor', 'Cursor', 'cursor.svg'), ('codex', 'Codex', 'codex.png'), ('gemini', 'Gemini CLI', 'gemini-cli.ico'),
          ('vscode', 'VS Code (Copilot)', 'vscode.png'), ('windsurf', 'Windsurf', 'windsurf.ico'), ('cline', 'Cline', 'cline.svg'), ('zed', 'Zed', 'zed.png'), ('other', 'Other (MCP JSON)', 'plug.svg')]


def logo(m, cls='vlogo'):
    v = VENDOR[m]
    return f'<img class="{cls}" src="assets/vendor/brand/{v["logo"]}" alt="{esc(v["maker"])} logo" width="16" height="16">' if SHOW_VENDOR_LOGOS else ''


def vlink(m, text, cls=''):
    return f'<a class="{cls}" href="{VENDOR[m]["url"]}" rel="noopener" target="_blank" data-vendor="{esc(NAMES[m][0])}">{text}</a>'


def agent_picker():
    out = []
    for i, (k, name, ico) in enumerate(AGENTS):
        img = f'<img src="assets/vendor/brand/{ico}" alt="" width="16" height="16">' if SHOW_VENDOR_LOGOS or k == 'other' else ''
        out.append(f'<label><input type="radio" name="agent" value="{k}"{" checked" if not i else ""}><span>{img}{esc(name)}</span></label>')
    return '<div class="agrow">' + ''.join(out) + '</div>'


def hero(F):
    fc, jev, ag, (gi, gpm, gc) = F['fc'], F['jev'], F['ag'], F['gem']
    snap, luna = ag['subq-snap-1.3'], F['ordinal']['openai/gpt-6-luna-decisions']
    best_ord = max(F['ordinal'].values()) == luna
    cards = {
        'subq-snap-1.3': ('Sorting text and spotting duplicates', f'<b>{snap[0] * 100:.1f}%</b> right on {F["total"]} real office items, the best of the four'),
        'google/gemini-decision-1': ('Photos, video and PDFs: the only one of the four that read them', f'<b>{gi:,}</b> photos and videos sorted for <b>${gc:.2f}</b>, {gpm} a minute'),
        'typesafe/jev-1.14': ('Judging which of two answers is better', f'Same verdict as GPT-4 on <b>{jev["agreement"]:.0f}%</b> of {fc["cases"]} answer pairs, <b>${jev["cost_per_1m"]:.0f}</b> per million'),
        'openai/gpt-6-luna-decisions': ('Ratings and scales', f'<b>{luna * 100:.0f}%</b> exact star matches on Yelp reviews{", the best of the four" if best_ord else ""}'),
    }
    li = ''.join(f'<li class="mcard"><canvas class="msp" width="16" height="16" data-k="{SHEET_IX[m]}" aria-hidden="true"></canvas>'
                 f'<div><h3>{vlink(m, esc(NAMES[m][0]))} <small>{logo(m)}{esc(NAMES[m][1])}</small></h3><p class="bf">{esc(cards[m][0])}</p><p class="num">{cards[m][1]}</p>'
                 f'<p class="try">{vlink(m, "Try it")}</p></div></li>' for m in MODELS)
    proof = (f'${fc["judge_cost_per_1m"]:,} is GPT-4 at list price for one million MT-bench verdicts. Jev 1.14 gave the same verdict on {jev["agreement"]:.0f}% of {fc["cases"]} of them, billed at ${jev["cost_per_1m"]:.2f} per million.')
    lk = lambda t: f'<a class="src" href="{SRC}" title="{esc(proof)}" rel="noopener">{t}</a>'
    h1 = (f'<h1 id="h1">Pay {lk("$" + format(jev["cost_per_1m"], ".0f"))}, not {lk("$" + format(fc["judge_cost_per_1m"], ","))}, for a million AI judgments</h1>'
          '<p class="lede">A decision model is a small AI that only picks from options you give it, and tells you how sure it is.</p>')
    return h1, f'<ul class="mcards" aria-label="The four decision models we measured">{li}</ul>'


SCENE = {'support-desk': 'support', 'trust-and-safety': 'moderation', 'qa-lab': 'qa', 'accounts': 'finance', 'online-shop': 'shop'}


def text_of(f, n=110):
    t = ' / '.join(str(v) for v in f.values())
    t = ' '.join(t.split())
    return t if len(t) <= n else t[:n - 1].rsplit(' ', 1)[0] + '...'


def jobs(F):
    ri = json.load(open(os.path.join(ROOT, 'data', 'room-items.json')))['rooms']
    rows = []
    for dept, title, place, room, kind in JOBS:
        rid = room or place
        if rid not in ri:
            continue
        ag = agreement({rid})
        best = max(ag, key=lambda m: (ag[m][0], ag[m][1]))
        pct, n = ag[best]
        right = round(pct * n)
        st = ri[rid]['sets'][0]
        q, keys = st['question'], [str(o) for o in st['question']['options']]
        lab = q.get('labels') or q.get('short') or {}
        ex = next((it for it in st['items'] if it.get('ref') is not None and (it.get('answers', {}).get(best) or {}).get('probs')
                   and max(it['answers'][best]['probs'], key=it['answers'][best]['probs'].get) == it['ref']), None)
        if not ex:
            continue
        pr = ex['answers'][best]['probs']; pick = max(pr, key=pr.get)
        body = ' '.join(str(list(ex['f'].values())[-1]).split())
        chips = ''.join(f'<span class="ch{" on" if k == pick else ""}">{esc(str(lab.get(k, k)))}</span>' for k in keys)
        href = f'office/{place}/' + (f'{room}/' if room else '')
        rows.append(f'<li><a href="{href}" data-room="{esc(rid)}"><span class="jhead"><canvas class="jscene" width="96" height="40" data-scene="{SCENE.get(rid, "support")}" aria-hidden="true"></canvas><small class="dept">{esc(dept)}</small></span>'
                    f'<b class="jt">{esc(title)}</b><span class="ex ex-{kind}" title="{esc(body)}">{esc(body)}</span>'
                    f'<span class="says"><canvas class="msp" width="16" height="16" data-k="{SHEET_IX[best]}" aria-hidden="true"></canvas>{logo(best)}<span><b>{esc(NAMES[best][0].split(" ")[0])}</b> says: <b>{esc(str(lab.get(pick, pick)))}</b> ({pr[pick] * 100:.0f}% sure)</span></span>'
                    f'<span class="chips2" aria-label="The options">{chips}</span>'
                    f'<span class="stat">Right on <b>{right} of {n}</b> real items</span><span class="go">See it sort &rarr;</span></a></li>')
    si, fc = F['si'], F['fc']
    lo = min(min(v['cost_per_1m'] for v in r['models'].values()) for r in (si, fc))
    hi = max(max(v['cost_per_1m'] for v in r['models'].values()) for r in (si, fc))
    costs = (f'<p class="costrow"><span><b>${lo:.0f} to ${hi:.0f}</b> per million calls with a decision model</span>'
             f'<span><b>${si["judge_cost_per_1m"]:,} to ${fc["judge_cost_per_1m"]:,}</b> with the chat models they replaced (list price)</span></p>')
    rows.append(f'<li class="all"><a href="use-cases/">All {len(json.load(open(os.path.join(ROOT, "data", "tasks.json"))))} jobs &rarr;<span class="stat">Each with its measured pick</span></a></li>')
    return f'<ul class="jobs">{"".join(rows)}</ul>{costs}'


TILE_JOBS = [('Support inbox', 'Email and message triage (priority, needs a reply)'), ('Refunds', 'E-commerce return-reason classification'),
             ('On-call alerts', 'Log and alert triage (actionable, severity, owner)'), ('Duplicate bugs', 'Duplicate-bug and repeat-finding merge'),
             ('Receipts', 'Receipt and invoice sorting for bookkeeping (category, deductible, duplicate)'), ('Review triage', 'Restaurant and hotel review triage (complaint, praise, urgent)')]


def tiles():
    """One row of three entry points under the directory: jobs, the office, the benchmark."""
    slug = lambda t: re.sub(r'[^a-z0-9]+', '-', str(t).lower()).strip('-')[:80]
    tasks = {t['task'] for t in json.load(open(os.path.join(ROOT, 'data', 'tasks.json')))}
    n = len(tasks)
    chips = ''.join(f'<a href="tasks/{slug(t)}/">{esc(lab)}</a>' for lab, t in TILE_JOBS if t in tasks)
    return ('<section class="band alt" id="entry" data-on="home" aria-label="Other ways in"><div class="wrap"><div class="tiles">'
            f'<div class="tile"><h3>Find the model for your job</h3><p>{n} jobs, each with a measured pick.</p>'
            '<form action="use-cases/" method="get" role="search"><label class="sr" for="jq">Search jobs</label><input type="search" id="jq" name="q" placeholder="refund emails, fake reviews...">'
            '<button class="btn sm" type="submit">Search</button></form>'
            f'<div class="jchips">{chips}</div></div>'
            '<a class="tile" href="office/"><h3>Play the office</h3><img src="assets/office-teaser.png" alt="The decision office: nine floors of teams and ten shops on Main Street" width="640" height="96"><span class="go">Open the office &rarr;</span></a>'
            '<a class="tile" href="benchmark/"><h3>See the benchmark</h3><p>Four decision models on the same public items: accuracy, calibration, latency and cost per call.</p><span class="go">Open the benchmark &rarr;</span></a>'
            '</div></div></section>')


def wset(room, si, n=8):
    ri = json.load(open(os.path.join(ROOT, 'data', 'room-items.json')))['rooms'][room]['sets'][si]
    q = ri['question']; keys = [str(o) for o in q['options']]; short = q.get('short') or q.get('labels') or {}
    items = []
    for it in ri['items']:
        if it.get('ref') is None or str(it['ref']) not in keys:
            continue
        a = []
        for m in MODELS_KN:
            r = (it.get('answers') or {}).get(m) or {}
            a.append([round(float(r['probs'].get(k, 0)), 3) for k in keys] if r.get('probs') else ('cant' if r.get('cannot_see') else 'err' if r.get('error') else None))
        md = it.get('media') or {}
        ms = [(round(float(((it.get('answers') or {}).get(m) or {})['latency_s']) * 1000) if ((it.get('answers') or {}).get(m) or {}).get('latency_s') and isinstance(a[i], list) else None) for i, m in enumerate(MODELS_KN)]
        row = {'x': text_of({k: v for k, v in (it.get('f') or {}).items() if k != 'file'}, 180), 't': keys.index(str(it['ref'])), 'a': a, 'ms': ms}
        if md.get('thumb'):
            row['img'] = md['thumb']; row['fr'] = md.get('frames', 0)
        items.append(row)
        if len(items) >= n:
            break
    return {'q': q['instructions'].split('?')[0] + '?', 'o': [str(short.get(k, k)) for k in keys], 'items': items}


MODELS_KN = ['subq-snap-1.3', 'typesafe/jev-1.14', 'google/gemini-decision-1', 'openai/gpt-6-luna-decisions']  # the page's KN order


def widgets(arena):
    W = [dict(id='dup', title='Is this a duplicate bug?', side='l', **wset('bug-desk', 0)),
         dict(id='review', title='What does this review need?', side='l', **wset('cafe-restaurant', 0)),
         dict(id='clip', title="What's in this clip?", side='r', **wset('marketing-studio', 1))]
    stars = [r for r in (arena or {}).get('items', []) if r.get('t') == 'ordinal'][:8]
    if stars:
        items = [{'x': text_of(r['s'], 180), 't': int(r['g']), 'a': [(m[5] if m and isinstance(m, list) and len(m) > 5 and m[0] != 'blocked' else None) for m in r['m']]} for r in stars]
        W.append({'id': 'stars', 'title': 'How many stars?', 'side': 'r', 'q': 'How many stars did the reviewer give?', 'o': ['1', '2', '3', '4', '5'], 'items': items})
    return W


def render(src, arena=None, entries=None, areas=None, today=None):
    import directory
    F = facts()
    h1, cards = hero(F)
    d = directory.section(entries or [], areas or [], today, directory.asset_version()) if entries else ''
    return (src.replace('{{HOME_HERO}}', h1).replace('{{VENDOR_CARDS}}', cards).replace('{{DIRECTORY}}', d).replace('{{HOME_TILES}}', tiles())
            .replace('{{AGENT_PICKER}}', agent_picker()).replace('{{TASK_COUNT}}', str(len(json.load(open(os.path.join(ROOT, 'data', 'tasks.json'))))))
            .replace('{{SHOW_VENDOR_LOGOS}}', 'true' if SHOW_VENDOR_LOGOS else 'false')
            .replace('{{VENDORS_JSON}}', json.dumps([dict(VENDOR[m], logo=f'assets/vendor/brand/{VENDOR[m]["logo"]}') for m in MODELS_KN]))
            .replace('{{WIDGETS_JSON}}', json.dumps(widgets(arena), separators=(',', ':')).replace('</', '<\\/')))


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--proof':
        write_proof(sys.argv[2])
    else:
        F = facts()
        print(jobs(F)[:1500]); print(json.dumps(widgets(None))[:800])
