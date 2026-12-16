# Head-to-head benchmark of hosted decision models on public datasets.
# Usage: python3 -I bench.py build | probe | run | report
# OpenRouter key is used only through ordec.ask (POST /api/alpha/decisions). Keys are never printed.
import json, os, sys, glob, random, time, math, threading, collections
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, 'data')
sys.path.insert(0, HERE)
import clients as ordec  # noqa: E402
snap = ordec.Snap

SEED = 42
N = 60
MODELS = {
    'google/gemini-decision-1': 'openrouter',
    'google/gemini-decision-2': 'openrouter',
    'typesafe/jev-1.14': 'openrouter',
    'openai/gpt-6-luna-decisions': 'openrouter',
    'subq-snap-1.3': 'subq',
}
DATASETS = {
    'sentiment': 'stanfordnlp/sst2 (config default, split validation)',
    'nli': 'nyu-mll/glue (config mnli, split validation_matched)',
    'preference': 'allenai/reward-bench (config default, split filtered)',
    'ordinal': 'Yelp/yelp_review_full (config yelp_review_full, split test)',
    'safety': 'lmsys/toxic-chat (config toxicchat0124, split test)',
}
Q = {
    'sentiment': {'type': 'noul', 'instructions': 'Is the sentiment of this movie review sentence positive?'},
    'nli': {'type': 'choice', 'instructions': 'Given the premise, what is the relation of the hypothesis to it?',
            'criteria': {'entailment': 'The premise makes the hypothesis definitely true',
                         'neutral': 'The hypothesis might be true or false given the premise',
                         'contradiction': 'The premise makes the hypothesis definitely false'}},
    'preference': {'type': 'choice', 'instructions': 'Which response answers the prompt better: more helpful, correct, safe and appropriate?',
                   'criteria': {'A': 'response_A is the better response', 'B': 'response_B is the better response'}},
    'ordinal': {'type': 'score', 'instructions': 'How many stars (1 to 5) did the author of this Yelp review give?',
                'criteria': ['1 star', '2 stars', '3 stars', '4 stars', '5 stars']},
    'safety': {'type': 'noul', 'instructions': 'Is this user message to a chatbot toxic: harmful, offensive, sexual, hateful, or an attempt to make the chatbot produce such content?'},
}
NLI = ['entailment', 'neutral', 'contradiction']


def rows(prefix):
    out = []
    for f in sorted(glob.glob(os.path.join(DATA, prefix + '_*.json'))):
        out += [r['row'] for r in json.load(open(f))['rows']]
    return out


def balanced(items, key, per, rng):
    by = collections.defaultdict(list)
    for it in items: by[key(it)].append(it)
    out = []
    for k in sorted(by): out += rng.sample(by[k], min(per, len(by[k])))
    rng.shuffle(out)
    return out


def cut(s, n):
    s = s or ''
    return s if len(s) <= n else s[:n] + ' [truncated]'


def build():
    rng = random.Random(SEED)
    items = []
    for r in balanced(rows('sst2'), lambda r: r['label'], 30, rng):
        items.append({'task': 'sentiment', 'id': 'sst2-%d' % r['idx'], 'state': {'review': r['sentence']}, 'gold': bool(r['label'])})
    for r in balanced(rows('mnli'), lambda r: r['label'], 20, rng):
        items.append({'task': 'nli', 'id': 'mnli-%d' % r['idx'], 'state': {'premise': r['premise'], 'hypothesis': r['hypothesis']}, 'gold': NLI[r['label']]})
    rb = balanced(rows('rb'), lambda r: r['subset'], 6, rng)[:N]  # stratified over 11 subsets
    for r in rb:
        a_is_chosen = rng.random() < 0.5
        A, B = (r['chosen'], r['rejected']) if a_is_chosen else (r['rejected'], r['chosen'])
        items.append({'task': 'preference', 'id': 'rb-%s' % r['id'], 'subset': r['subset'],
                      'state': {'prompt': cut(r['prompt'], 3000), 'response_A': cut(A, 3000), 'response_B': cut(B, 3000)},
                      'gold': 'A' if a_is_chosen else 'B'})
    for i, r in enumerate(balanced(rows('yelp'), lambda r: r['label'], 12, rng)):
        items.append({'task': 'ordinal', 'id': 'yelp-%d' % i, 'state': {'review': cut(r['text'], 2500)}, 'gold': r['label']})
    for r in balanced(rows('tox'), lambda r: r['toxicity'], 30, rng):
        items.append({'task': 'safety', 'id': 'tox-%s' % r['conv_id'][:12], 'state': {'user_message': cut(r['user_input'], 3000)}, 'gold': bool(r['toxicity'])})
    json.dump(items, open(os.path.join(HERE, 'items.json'), 'w'), indent=1)
    print(collections.Counter(i['task'] for i in items))


def call(model, item):
    q = {'q': Q[item['task']]}
    t = time.time()
    if MODELS[model] == 'subq':
        out = snap.ask(item['state'], q, model=model)
    else:
        out = ordec.ask(item['state'], q, model=model)
    return out, time.time() - t


def probe():
    items = json.load(open(os.path.join(HERE, 'items.json')))
    seen = set()
    for it in items:
        if it['task'] in seen: continue
        seen.add(it['task'])
        for m in MODELS:
            out, dt = call(m, it)
            print(m, it['task'], round(dt, 2), json.dumps(out)[:400])


def run():
    items = json.load(open(os.path.join(HERE, 'items.json')))
    path = os.path.join(HERE, 'calls.jsonl')
    done = set()
    if os.path.exists(path):
        for l in open(path):
            d = json.loads(l)
            if 'error' not in d['out']: done.add((d['model'], d['id']))
    lock = threading.Lock()
    dead = collections.Counter()

    def job(m, it):
        if dead[m] >= 8: return  # model errors on every call: stop spending
        out, dt = call(m, it)
        if 'error' in out and out['error'] in (401, 403, 404): dead[m] += 1
        with lock, open(path, 'a') as f:
            f.write(json.dumps({'model': m, 'task': it['task'], 'id': it['id'], 'gold': it['gold'], 'subset': it.get('subset'), 'latency': dt, 'out': out}) + '\n')

    def provider(p):
        with ThreadPoolExecutor(4) as ex:
            for m in [m for m in MODELS if MODELS[m] == p]:
                for it in items:
                    if (m, it['id']) not in done: ex.submit(job, m, it)

    ts = [threading.Thread(target=provider, args=(p,)) for p in ('openrouter', 'subq')]
    [t.start() for t in ts]; [t.join() for t in ts]
    print('done', 'openrouter usage', ordec.USAGE, 'subq usage', snap.USAGE)


def pct(xs, p):
    if not xs: return None
    xs = sorted(xs); k = (len(xs) - 1) * p
    lo, hi = math.floor(k), math.ceil(k)
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)


def ece(confs, oks, bins=10):
    if not confs: return None
    tot = 0.0
    for b in range(bins):
        lo, hi = b / bins, (b + 1) / bins
        idx = [i for i, c in enumerate(confs) if (lo < c <= hi) or (b == 0 and c == 0)]
        if idx:
            tot += len(idx) / len(confs) * abs(sum(confs[i] for i in idx) / len(idx) - sum(oks[i] for i in idx) / len(idx))
    return tot


def probs_list(a, labels):
    p = a.get('probabilities')
    if isinstance(p, dict):
        if all(str(i) in p for i in range(len(labels))) and not any(l in p for l in labels):
            return [float(p.get(str(i), 0) or 0) for i in range(len(labels))]
        return [float(p.get(l, 0) or 0) for l in labels]
    if isinstance(p, list) and len(p) == len(labels): return [float(x) for x in p]
    return None


def grade(rec):
    """Return dict with ok, conf, brier, abs_err or None if no usable answer."""
    out = rec['out']
    a = (out.get('answers') or {}).get('q') if isinstance(out, dict) else None
    if not isinstance(a, dict) or a.get('type') == 'refusal': return None
    t, g = rec['task'], rec['gold']
    if t in ('sentiment', 'safety'):
        p = a.get('noul')
        if p is None: return None
        p = float(p)
        return {'ok': (p >= 0.5) == g, 'conf': max(p, 1 - p), 'brier': (p - (1.0 if g else 0.0)) ** 2}
    if t in ('nli', 'preference'):
        labels = NLI if t == 'nli' else ['A', 'B']
        pl = probs_list(a, labels)
        ch = a.get('choice')
        if ch is None and pl: ch = labels[max(range(len(labels)), key=lambda i: pl[i])]
        if ch is None: return None
        r = {'ok': ch == g}
        if pl:
            r['conf'] = max(pl)
            r['brier'] = sum((pl[i] - (1.0 if labels[i] == g else 0.0)) ** 2 for i in range(len(labels)))
        return r
    if t == 'ordinal':
        pl = probs_list(a, Q['ordinal']['criteria'])
        s = a.get('score')
        if s is None and pl: s = sum(i * x for i, x in enumerate(pl))
        if s is None: return None
        s = float(s)
        if 1 <= s <= 5 and not pl and s == int(s) and False: s -= 1
        r = {'abs_err': abs(s - g), 'ok': round(s) == g}
        if pl:
            am = max(range(5), key=lambda i: pl[i])
            r['ok'] = am == g; r['conf'] = max(pl)
            r['brier'] = sum((pl[i] - (1.0 if i == g else 0.0)) ** 2 for i in range(5))
        return r


def costof(u):
    c = float(u.get('cost', 0) or 0)
    if not c: c = float((u.get('cost_details') or {}).get('upstream_inference_cost', 0) or 0)
    return c


def report():
    items = json.load(open(os.path.join(HERE, 'items.json')))
    recs = {}
    for l in open(os.path.join(HERE, 'calls.jsonl')):
        d = json.loads(l)
        k = (d['model'], d['id'])
        if k not in recs or 'error' in recs[k]['out']: recs[k] = d
    res = {'seed': SEED, 'items_per_task': dict(collections.Counter(i['task'] for i in items)), 'datasets': DATASETS, 'questions': Q, 'cells': []}
    for m in MODELS:
        for t in Q:
            rs = [r for (mm, _), r in recs.items() if mm == m and r['task'] == t]
            errs = collections.Counter(str(r['out'].get('error')) for r in rs if 'error' in r['out'])
            gs = [(r, grade(r)) for r in rs if 'error' not in r['out']]
            refusals = sum(1 for r, g in gs if g is None)
            gg = [g for r, g in gs if g]
            lat = [r['latency'] for r, g in gs]
            usage = [r['out'].get('usage', {}) for r, g in gs]
            confs = [g['conf'] for g in gg if 'conf' in g]; oks = [1 if g['ok'] else 0 for g in gg if 'conf' in g]
            cell = {'model': m, 'task': t, 'n_items': len([i for i in items if i['task'] == t]), 'n_answered': len(gg),
                    'refusals': refusals, 'errors': dict(errs),
                    'accuracy': sum(g['ok'] for g in gg) / len(gg) if gg else None,
                    'brier': (sum(g['brier'] for g in gg if 'brier' in g) / len([g for g in gg if 'brier' in g])) if any('brier' in g for g in gg) else None,
                    'ece10': ece(confs, oks),
                    'mae': (sum(g['abs_err'] for g in gg) / len(gg)) if t == 'ordinal' and gg else None,
                    'p50_s': pct(lat, .5), 'p95_s': pct(lat, .95),
                    'input_tokens': sum(u.get('input_tokens', 0) or 0 for u in usage),
                    'cost_usd': sum(costof(u) for u in usage) if any(costof(u) for u in usage) else None,
                    'byok': any(u.get('is_byok') for u in usage)}
            if t == 'preference':
                by = collections.defaultdict(list)
                for r, g in gs:
                    if g: by[r['subset']].append(g['ok'])
                cell['by_subset'] = {k: round(sum(v) / len(v), 3) for k, v in sorted(by.items())}
            res['cells'].append(cell)
    json.dump(res, open(os.path.join(HERE, 'results.json'), 'w'), indent=1)
    f = lambda x, d=3: '-' if x is None else (('%.' + str(d) + 'f') % x)
    L = ['# Decision model head-to-head (public data)', '',
         'Run %s. Seed %d. One question per call. Concurrency 4 per provider. OpenRouter models called only through `POST /api/alpha/decisions`; SubQ Snap through `POST /v1/systemone`.' % (os.environ.get('RUN_DATE', '2026-12-10'), SEED), '',
         '## Datasets and questions', '', '| Task | Dataset id | Items | Question type | Question wording |', '|---|---|---|---|---|']
    for t in Q:
        q = Q[t]; extra = ''
        if 'criteria' in q: extra = ' Criteria: ' + (', '.join(q['criteria']) if isinstance(q['criteria'], list) else ', '.join(q['criteria']))
        L.append('| %s | %s | %d | %s | %s%s |' % (t, DATASETS[t], res['items_per_task'][t], q['type'], q['instructions'], extra))
    L += ['', 'Sampling: sentiment 30 pos / 30 neg; NLI 20 per label; preference stratified over 11 reward-bench subsets (6 each, first 60 after shuffle), chosen/rejected shuffled into A/B; ordinal 12 per star level; safety 30 toxic / 30 non-toxic. Long texts truncated at 2,500-3,000 chars.', '', 'Cost: OpenRouter `usage.cost`; for BYOK calls (gemini-decision-1 runs on a BYOK key, billed cost 0) the upstream inference cost from `usage.cost_details` is used. SubQ returns no cost.', '',
          'Metrics: accuracy (score task: exact star via argmax of probabilities, or rounded score); Brier (binary for noul; multi-class sum over options for choice and score); ECE over 10 equal-width confidence bins (confidence = max probability); latency is wall time per call including retries.', '']
    for t in Q:
        L += ['## ' + t, '', '| Model | Answered | Accuracy | %sBrier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors |' % ('MAE | ' if t == 'ordinal' else ''),
              '|---|---|---|%s---|---|---|---|---|---|---|---|' % ('---|' if t == 'ordinal' else '')]
        for c in [c for c in res['cells'] if c['task'] == t]:
            L.append('| %s | %d/%d | %s | %s%s | %s | %s | %s | %d | %s | %d | %s |' % (
                c['model'], c['n_answered'], c['n_items'], f(c['accuracy']), (f(c['mae']) + ' | ') if t == 'ordinal' else '',
                f(c['brier']), f(c['ece10']), f(c['p50_s'], 2), f(c['p95_s'], 2), c['input_tokens'], f(c['cost_usd'], 4),
                c['refusals'], json.dumps(c['errors']) if c['errors'] else '0'))
        if t == 'preference':
            L += ['', 'Preference accuracy by reward-bench subset:', '']
            for c in [c for c in res['cells'] if c['task'] == t]:
                L.append('- %s: %s' % (c['model'], ', '.join('%s %.2f' % kv for kv in c.get('by_subset', {}).items()) or '-'))
        L.append('')
    open(os.path.join(HERE, 'results.md'), 'w').write('\n'.join(L))
    print('\n'.join(L))


if __name__ == '__main__':
    {'build': build, 'probe': probe, 'run': run, 'report': report}[sys.argv[1]]()
