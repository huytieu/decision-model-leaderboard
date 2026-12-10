"""Decision API clients for the benchmark. Keys come from env and are never printed.

OpenRouter: only POST /api/alpha/decisions (OPENROUTER_API_KEY).
SubQ: POST https://api.subq.ai/v1/systemone (SUBQ_API_KEY).
"""
import json, os, time, urllib.error, urllib.request

USAGE = {'input_tokens': 0, 'calls': 0, 'cost': 0.0}


def _post(url, key_env, payload, retries=4):
    body = json.dumps(payload).encode()
    delay = 1.0
    for attempt in range(retries):
        key = os.environ.get(key_env)
        if not key:
            return {'error': 'missing-key', 'detail': key_env}
        req = urllib.request.Request(url, data=body, method='POST', headers={
            'Authorization': 'Bearer ' + key, 'HTTP-Referer': 'https://github.com/huytieu/decision-model-leaderboard', 'X-OpenRouter-Title': 'Decision Model Leaderboard', 'X-OpenRouter-Categories': 'benchmark,research,cli', 'Content-Type': 'application/json', 'User-Agent': 'decision-model-leaderboard/0.1'})
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code in (408, 429, 500, 502, 503, 529) and attempt < retries - 1:
                time.sleep(delay); delay *= 2; continue
            return {'error': e.code, 'detail': e.read().decode()[:300]}
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(delay); delay *= 2; continue
            return {'error': 'network', 'detail': str(e)[:200]}


def _count(out, usage):
    u = out.get('usage', {}) if isinstance(out, dict) else {}
    usage['input_tokens'] += u.get('input_tokens', 0)
    usage['cost'] = usage.get('cost', 0) + (u.get('cost', 0) or 0)
    usage['calls'] += 1
    return out


def ask(state, questions, model='google/gemini-decision-1'):
    if not isinstance(state, (str, list)):
        state = json.dumps(state, ensure_ascii=False)
    return _count(_post('https://openrouter.ai/api/alpha/decisions', 'OPENROUTER_API_KEY',
                        {'model': model, 'state': state, 'questions': questions}), USAGE)


class Snap:
    USAGE = {'input_tokens': 0, 'calls': 0, 'cost': 0.0}

    @staticmethod
    def ask(state, questions, model='subq-snap-1.3'):
        return _count(_post('https://api.subq.ai/v1/systemone', 'SUBQ_API_KEY',
                            {'model': model, 'state': state, 'questions': questions}), Snap.USAGE)
