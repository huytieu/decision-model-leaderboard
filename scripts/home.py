"""The home page's first screen: hero proof numbers, the four model cards and the jobs strip.

Every number comes from a file in this repo:
  data/proof.json        replays of real LLM call sites (decide-anything results; refresh with --proof <dir>)
  data/room-items.json   agreement with the reference answer on the office's real items
  data/bench-results.json accuracy per benchmark task
  bench/gemini/results.md the large media run
build.py calls render(src) to fill {{HOME_*}} placeholders in web/index.html.
"""
import html, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esc = html.escape
MODELS = ['subq-snap-1.3', 'google/gemini-decision-1', 'typesafe/jev-1.14', 'openai/gpt-6-luna-decisions']
SHEET_IX = {'subq-snap-1.3': 0, 'typesafe/jev-1.14': 1, 'google/gemini-decision-1': 2, 'openai/gpt-6-luna-decisions': 3}
NAMES = {'subq-snap-1.3': ('Snap 1.3', 'SubQ'), 'typesafe/jev-1.14': ('Jev 1.14', 'TypeSafe'),
         'google/gemini-decision-1': ('Gemini Decision 1', 'Google'), 'openai/gpt-6-luna-decisions': ('GPT-6 Luna Decisions', 'OpenAI')}
JOBS = [('Support inbox', 'floor-1-front-desk', 'support-desk'), ('Moderation', 'floor-1-front-desk', 'trust-and-safety'),
        ('QA and bug reports', 'floor-5-engineering', 'qa-lab'), ('Finance documents', 'floor-3-finance-and-legal', 'accounts'),
        ('Online shop', 'online-shop', None)]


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
                 f'<div><h3>{esc(NAMES[m][0])} <small>{esc(NAMES[m][1])}</small></h3><p class="bf">{esc(cards[m][0])}</p><p class="num">{cards[m][1]}</p></div></li>' for m in MODELS)
    return (f'<h1 id="h1">Pay ${jev["cost_per_1m"]:.0f}, not ${fc["judge_cost_per_1m"]:,}, for a million AI judgments</h1>'
            '<p class="lede">A decision model is a small AI that only picks from options you give it, and tells you how sure it is.</p>'
            f'<ul class="mcards" aria-label="The four decision models we measured">{li}</ul>',
            f'${fc["judge_cost_per_1m"]:,} is GPT-4 at list price for one million MT-bench verdicts. Jev 1.14 gave the same verdict on {jev["agreement"]:.0f}% of {fc["cases"]} of them, billed at ${jev["cost_per_1m"]:.2f} per million.')


def jobs(F):
    rows = []
    for label, place, room in JOBS:
        ri = json.load(open(os.path.join(ROOT, 'data', 'room-items.json')))['rooms']
        rid = room or place
        if rid not in ri:
            continue
        ag = agreement({rid})
        best = max(ag, key=lambda m: (ag[m][0], ag[m][1]))
        pct, n = ag[best]
        jobs_q = ri[rid]['sets'][0]['question']['instructions'].split('?')[0] + '?'
        href = f'office/{place}/' + (f'{room}/' if room else '')
        rows.append(f'<li><a href="{href}" data-room="{esc(rid)}"><b>{esc(label)}</b><span class="q">{esc(jobs_q)}</span>'
                    f'<span class="pk">{esc(NAMES[best][0])}: <b>{pct * 100:.0f}%</b> right on {n} real items</span></a></li>')
    si, fc = F['si'], F['fc']
    lo = min(min(v['cost_per_1m'] for v in r['models'].values()) for r in (si, fc))
    hi = max(max(v['cost_per_1m'] for v in r['models'].values()) for r in (si, fc))
    note = (f'Cost: the four decision models billed ${lo:.0f} to ${hi:.0f} per million calls in two replays of real call sites. '
            f'The chat models they replaced cost ${si["judge_cost_per_1m"]:,} ({esc(si["judge"])}) and ${fc["judge_cost_per_1m"]:,} ({esc(fc["judge"])}) per million at list price.')
    return f'<ul class="jobs">{"".join(rows)}</ul><p class="note">{note}</p>'


def render(src):
    F = facts()
    h, proof = hero(F)
    return src.replace('{{HOME_HERO}}', h).replace('{{HOME_PROOF}}', esc(proof)).replace('{{HOME_JOBS}}', jobs(F))


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--proof':
        write_proof(sys.argv[2])
    else:
        F = facts()
        print(hero(F)[1]); print(jobs(F))
