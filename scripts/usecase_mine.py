"""Mine decision use cases from the catalog with decision models (dogfood).

Steps:
  python3 scripts/usecase_mine.py items      # catalog + showcase -> $UC_CACHE/items.json
  python3 scripts/usecase_mine.py pass1      # choice over the tasks + NEW + NONE, Gemini Decision 1 and Jev 1.14
  python3 scripts/usecase_mine.py readmes    # read-only gh api: README for the top 300 GitHub projects by stars
  python3 scripts/usecase_mine.py pass2      # choice over candidate new use cases ($UC_CANDIDATES) for NEW items and READMEs
  python3 scripts/usecase_mine.py spend      # total spend so far

Calls go only to POST https://openrouter.ai/api/alpha/decisions (bench/clients.py). The key comes from
OPENROUTER_API_KEY and is never printed. Spend stops at $UC_CAP (default 8 USD).
"""
import json, os, re, subprocess, sys, base64, threading
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'bench'))
import clients  # noqa: E402

CACHE = os.environ.get('UC_CACHE', os.path.join(ROOT, '.uc-cache'))
CAP = float(os.environ.get('UC_CAP', '8'))
MODELS = ['google/gemini-decision-1', 'typesafe/jev-1.14']
LOCK = threading.Lock()
SPEND = os.path.join(CACHE, 'spend.jsonl')


def load(f, d=None):
    p = f if os.path.isabs(f) else os.path.join(ROOT, 'data', f)
    try:
        return json.load(open(p))
    except Exception:
        return d


def spent():
    if not os.path.exists(SPEND):
        return 0.0
    return sum(json.loads(l)['usd'] for l in open(SPEND))


def call(state, questions, model, tag):
    if spent() >= CAP:
        raise SystemExit(f'spend cap {CAP} reached')
    out = clients.ask(state, questions, model)
    u = out.get('usage', {}) if isinstance(out, dict) else {}
    usd = (u.get('cost') or 0) or ((u.get('cost_details') or {}).get('upstream_inference_cost') or 0)
    with LOCK:
        with open(SPEND, 'a') as f:
            f.write(json.dumps({'tag': tag, 'model': model, 'usd': usd, 'tokens': u.get('input_tokens', 0)}) + '\n')
    return out


def items():
    entries = [e for e in load('entries.json', []) if e.get('verify') != 'Falsified']
    sc = {p['url'].rstrip('/').lower(): p for p in (load('showcase.json', {}) or {}).get('projects', [])}
    out, seen = [], set()
    for e in entries:
        k = e['url'].rstrip('/').lower()
        if k in seen:
            continue
        seen.add(k)
        p = sc.get(k, {})
        state = (f"Project: {e['name']} ({e.get('area', '')})\nWhat it does: {e.get('what', '')}\n"
                 f"Best for: {e.get('best_for', '')}\nListed use cases: {'; '.join(e.get('use_cases') or [])}")
        if p.get('use_case'):
            state += f"\nReal use case from its README: {p['use_case']}"
        if p.get('decision_shape'):
            state += f"\nDecision shape: {json.dumps(p['decision_shape'])[:600]}"
        out.append({'id': k, 'name': e['name'], 'url': e['url'], 'repo': e.get('repo'), 'stars': e.get('stars') or 0,
                    'area': e.get('area'), 'what': e.get('what', ''), 'showcase': bool(p), 'state': state})
    for k, p in sc.items():
        if k not in seen:
            out.append({'id': k, 'name': p['name'], 'url': p['url'], 'repo': p.get('repo'), 'stars': p.get('stars') or 0,
                        'area': p.get('area'), 'what': p.get('what', ''), 'showcase': True,
                        'state': f"Project: {p['name']}\nWhat it does: {p.get('what', '')}\nReal use case: {p.get('use_case', '')}"})
    os.makedirs(CACHE, exist_ok=True)
    json.dump(out, open(os.path.join(CACHE, 'items.json'), 'w'))
    print(len(out), 'items,', sum(i['showcase'] for i in out), 'showcase')


INSTR = ('Which decision job does this project perform, or help the software built with it perform? A decision job is a '
         'place where software makes a classify, route, gate, score, rank, judge, moderate, dedupe, verify or extract-label '
         'decision. Pick the closest job. Pick NEW when the project makes such a decision but none of the listed jobs fits. '
         'Pick NONE when the project makes no such decision (a plain runtime, a reading list, a game with no decision).')


def task_question():
    tasks = load('tasks.json', [])
    crit = {f'T{i + 1:02d}': t['task'] for i, t in enumerate(tasks)}
    crit['NEW'] = 'A different decision job that none of the jobs above describes'
    crit['NONE'] = 'No classify, route, gate, score, rank, judge, moderate, dedupe or verify decision'
    return {'job': {'type': 'choice', 'instructions': INSTR, 'criteria': crit}}, crit


def run(rows, questions, outfile, tag, state_key='state'):
    done = set()
    if os.path.exists(outfile):
        done = {(json.loads(l)['id'], json.loads(l)['model']) for l in open(outfile)}
    jobs = [(r, m) for r in rows for m in MODELS if (r['id'], m) not in done]
    print(len(jobs), 'calls to make')

    def one(job):
        r, m = job
        out = call(r[state_key][:12000], questions, m, tag)
        a = (out.get('answers') or {}).get('job') if isinstance(out, dict) else None
        rec = {'id': r['id'], 'model': m, 'choice': a and a.get('choice'), 'p': a and a.get('probabilities'),
               'error': None if a else str(out.get('error') if isinstance(out, dict) else out)[:200]}
        with LOCK:
            with open(outfile, 'a') as f:
                f.write(json.dumps(rec) + '\n')

    with ThreadPoolExecutor(12) as ex:
        list(ex.map(one, jobs))
    print('spent so far', round(spent(), 4))


def readmes():
    rows = [i for i in load(os.path.join(CACHE, 'items.json')) if i.get('repo')]
    rows = sorted(rows, key=lambda i: -i['stars'])[:300]
    d = os.path.join(CACHE, 'readme')
    os.makedirs(d, exist_ok=True)

    def one(r):
        p = os.path.join(d, r['repo'].replace('/', '__') + '.md')
        if os.path.exists(p):
            return
        res = subprocess.run(['gh', 'api', f"repos/{r['repo']}/readme"], capture_output=True, text=True)
        try:
            txt = base64.b64decode(json.loads(res.stdout)['content']).decode('utf-8', 'replace')
        except Exception:
            txt = ''
        open(p, 'w').write(txt)

    with ThreadPoolExecutor(8) as ex:
        list(ex.map(one, rows))
    json.dump([r['id'] for r in rows], open(os.path.join(CACHE, 'top300.json'), 'w'))
    print(len(rows), 'readmes in', d)


VERBS = re.compile(r'\b(classif|route|routing|gate|gating|score|scoring|rank|judge|moderat|dedup|duplicate|verif|detect|triage|'
                   r'filter|flag|label|approve|reject|block|screen|prioriti|grade|evaluat|guard|decid|select)\w*', re.I)


def snippets(text, n=12):
    text = re.sub(r'```.*?```', ' ', text, flags=re.S)
    text = re.sub(r'<[^>]+>|!\[[^\]]*\]\([^)]*\)|\[([^\]]*)\]\([^)]*\)', r'\1', text)
    sents = re.split(r'(?<=[.!?])\s+|\n+', text)
    keep = [s.strip(' #*-|>') for s in sents if VERBS.search(s) and 30 < len(s) < 300]
    return keep[:n]


def pass2():
    cand = load(os.environ['UC_CANDIDATES'])
    crit = {c['id']: c['desc'] for c in cand}
    crit['OTHER'] = 'None of these jobs'
    q = {'job': {'type': 'choice', 'instructions': 'Which of these decision jobs does this project perform, or help software built with it perform? Pick the closest one, or OTHER.', 'criteria': crit}}
    p1 = os.path.join(CACHE, 'pass1.jsonl')
    by = {}
    for l in open(p1):
        r = json.loads(l)
        by.setdefault(r['id'], []).append(r)
    its = {i['id']: i for i in load(os.path.join(CACHE, 'items.json'))}
    new_ids = {k for k, rs in by.items() if any(r['choice'] == 'NEW' or (r['p'] or {}).get('NEW', 0) >= 0.3 for r in rs)}
    top = set(load(os.path.join(CACHE, 'top300.json'), []))
    rows = []
    for k in new_ids | top:
        i = its[k]
        st = i['state']
        if k in top and i.get('repo'):
            p = os.path.join(CACHE, 'readme', i['repo'].replace('/', '__') + '.md')
            if os.path.exists(p):
                st += '\nREADME lines about decisions:\n' + '\n'.join(snippets(open(p).read()))
        rows.append({'id': k, 'state': st})
    run(rows, q, os.path.join(CACHE, 'pass2.jsonl'), 'pass2')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    os.makedirs(CACHE, exist_ok=True)
    if cmd == 'items':
        items()
    elif cmd == 'pass1':
        q, _ = task_question()
        run(load(os.path.join(CACHE, 'items.json')), q, os.path.join(CACHE, 'pass1.jsonl'), 'pass1')
    elif cmd == 'readmes':
        readmes()
    elif cmd == 'pass2':
        pass2()
    elif cmd == 'spend':
        print(round(spent(), 4))
    else:
        print(__doc__)
