"""Shared OpenRouter Decisions client. Calls only POST /api/alpha/decisions.

ask(state, questions, model) returns the answers dict, or None on failure.
Every call is appended to data/dogfood-log.jsonl (model, use case, answers, latency).
"""
import json, os, sys, time, urllib.error, urllib.request

URL = 'https://openrouter.ai/api/alpha/decisions'
PRIMARY = os.environ.get('DECISION_MODEL', 'google/gemini-decision-1')
SECOND = os.environ.get('DECISION_MODEL_2', 'typesafe/jev-1.14')
LOG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'dogfood-log.jsonl')


def ask(state, questions, model=PRIMARY, use_case='unknown', tries=3):
    if not os.environ.get('OPENROUTER_API_KEY'):
        return None
    if not isinstance(state, str):
        state = json.dumps(state, ensure_ascii=False)
    body = json.dumps({'model': model, 'state': state[:60000], 'questions': questions}).encode()
    for t in range(tries):
        t0 = time.time()
        try:
            req = urllib.request.Request(URL, data=body, method='POST', headers={
                'Authorization': 'Bearer ' + os.environ['OPENROUTER_API_KEY'], 'HTTP-Referer': 'https://github.com/huytieu/decision-model-leaderboard', 'X-OpenRouter-Title': 'Decision Model Leaderboard', 'X-OpenRouter-Categories': 'benchmark,research,cli', 'Content-Type': 'application/json'})
            with urllib.request.urlopen(req, timeout=120) as r:
                out = json.loads(r.read())
            ans = out.get('answers', {})
            with open(LOG, 'a') as f:
                f.write(json.dumps({'ts': int(time.time()), 'use_case': use_case, 'model': model,
                                    'latency_s': round(time.time() - t0, 2), 'answers': ans,
                                    'cost': out.get('usage', {}).get('cost')}) + '\n')
            return ans
        except urllib.error.HTTPError as e:
            print(f'decision call failed ({use_case}, {model}): {e.code} {e.read()[:200]!r}', file=sys.stderr)
            if e.code < 500 and e.code != 429 or t == tries - 1:
                return None
            time.sleep(2 * (t + 1))
        except Exception as e:
            print(f'decision call failed ({use_case}, {model}): {e}', file=sys.stderr)
            if t == tries - 1:
                return None
            time.sleep(2 * (t + 1))


def both(state, questions, use_case):
    """Ask the primary and second model. Returns (primary, second) answers for agreement tracking."""
    return ask(state, questions, PRIMARY, use_case), ask(state, questions, SECOND, use_case)
