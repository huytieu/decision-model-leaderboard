"""Run every use-case example against live decision models and write data/usecases.json.

Models: subq-snap-1.3 (SUBQ_API_KEY) and google/gemini-decision-1 (OPENROUTER_API_KEY, decisions endpoint only).
"""
import json, os, sys, time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'usecases'))
sys.path.insert(0, os.path.join(ROOT, 'bench'))
import source  # noqa: E402
import clients  # noqa: E402

slug = lambda s: ''.join(c if c.isalnum() else '-' for c in s.lower()).strip('-')


def summarise(ans):
    out = {}
    for k, a in (ans or {}).items():
        t = a.get('type')
        if t == 'noul' or 'noul' in a:
            out[k] = {'p': round(a['noul'], 3)}
        elif 'choice' in a:
            out[k] = {'choice': a['choice'], 'probabilities': {o: round(p, 3) for o, p in (a.get('probabilities') or {}).items()}}
        elif 'score' in a:
            out[k] = {'score': round(a['score'], 2) if isinstance(a['score'], (int, float)) else a['score'],
                      'probabilities': [round(p, 3) for p in a.get('probabilities') or []] if isinstance(a.get('probabilities'), list) else a.get('probabilities')}
        else:
            out[k] = a
    return out


def run(u):
    dom, title, decision, state, qs, pick, oss = u
    live = {}
    for name, fn in (('subq-snap-1.3', lambda: clients.Snap.ask(state, qs)),
                     ('google/gemini-decision-1', lambda: clients.ask(json.dumps(state), qs))):
        t0 = time.time()
        out = fn()
        live[name] = {'answers': summarise(out.get('answers')), 'latency_s': round(time.time() - t0, 2)} if 'answers' in out \
            else {'error': str(out.get('error')), 'detail': str(out.get('detail', ''))[:160]}
    return {'id': slug(title), 'domain': dom, 'domain_name': source.DOMAINS[dom], 'title': title, 'decision': decision,
            'state': state, 'questions': qs, 'pick': pick, 'oss': oss, 'live': live, 'run_date': os.environ.get('RUN_DATE', '')}


with ThreadPoolExecutor(4) as ex:
    rows = list(ex.map(run, source.U))
json.dump(rows, open(os.path.join(ROOT, 'data', 'usecases.json'), 'w'), indent=1)
errs = sum(1 for r in rows for m in r['live'].values() if 'error' in m)
print(len(rows), 'use cases;', errs, 'model errors;', 'openrouter', clients.USAGE, 'subq', clients.Snap.USAGE)
