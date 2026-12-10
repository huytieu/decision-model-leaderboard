"""Score candidates with a decision model (OpenRouter /api/alpha/decisions only).

Keeps a candidate when p(in scope) >= 0.6 and p(notable) >= 0.3 and assigns a category with
probabilities. Without OPENROUTER_API_KEY it keeps every candidate and marks
it untriaged, so the Claude step still sees them. Writes data/accepted.json.
"""
import json, os, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://openrouter.ai/api/alpha/decisions'
MODEL = os.environ.get('TRIAGE_MODEL', 'google/gemini-decision-1')
CATS = {
    'decision-api': 'hosted model that returns typed answers with probabilities',
    'reward-model': 'model that scores responses for preference or RL training',
    'judge-model': 'model that grades or compares outputs, LLM-as-a-judge',
    'guard-classifier': 'safety, moderation or policy classifier',
    'router': 'picks which model or path should handle a request',
    'classifier': 'other classifier, NLI or reranker used for decisions',
    'tooling': 'library, SDK, eval harness or typed-output framework',
    'dataset-benchmark': 'dataset, benchmark or leaderboard',
    'paper': 'research paper',
}
QUESTIONS = {
    'in_scope': {'type': 'noul', 'instructions': 'This item is a model, library, dataset, benchmark or paper whose main purpose is making machine decisions: judging, scoring, classifying, routing, guarding, or returning typed answers. Generic chatbots, apps and unrelated RL do not count.'},
    'notable': {'type': 'noul', 'instructions': 'This item is notable enough for a curated list: real adoption, a strong benchmark result, or a new capability.'},
    'category': {'type': 'choice', 'instructions': 'Which category fits this item best?', 'criteria': CATS},
}


SCOPE = ('Atlas scope: decision models (hosted APIs such as TypeSafe Jev, SubQ Snap, Gemini Decision and OpenAI decisions '
         'that answer typed questions with probabilities and no text) and the work around them: reward models, '
         'LLM judges, guard classifiers, model routers, typed-output libraries, calibration, and benchmarks for these.')


def readme(url):
    if 'github.com/' not in url:
        return ''
    repo = url.split('github.com/')[1].strip('/')
    for branch in ('main', 'master'):
        try:
            raw = f'https://raw.githubusercontent.com/{repo}/{branch}/README.md'
            with urllib.request.urlopen(raw, timeout=20) as r:
                return r.read().decode('utf-8', 'replace')[:2500]
        except Exception:
            continue
    return ''


def ask(state, tries=3):
    body = json.dumps({'model': MODEL, 'state': state, 'questions': QUESTIONS}).encode()
    req = urllib.request.Request(URL, data=body, method='POST', headers={
        'Authorization': 'Bearer ' + os.environ['OPENROUTER_API_KEY'], 'HTTP-Referer': 'https://github.com/huytieu/decision-model-leaderboard', 'X-OpenRouter-Title': 'Decision Model Leaderboard', 'X-OpenRouter-Categories': 'benchmark,research,cli', 'Content-Type': 'application/json'})
    for t in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except Exception:
            if t == tries - 1:
                raise
            time.sleep(2 * (t + 1))


def main():
    cands = json.load(open(os.path.join(ROOT, 'data', 'candidates.json')))
    keep, has_key = [], bool(os.environ.get('OPENROUTER_API_KEY'))
    for c in cands:
        if c['source'] == 'vendor-watch' or not has_key:
            keep.append({**c, 'triage': 'untriaged'})
            continue
        try:
            a = ask(json.dumps({'scope': SCOPE, 'item': c, 'readme_excerpt': readme(c['url'])}, ensure_ascii=False)).get('answers', {})
            p_scope, p_note = a['in_scope']['noul'], a['notable']['noul']
            cat = a['category']['choice']
        except Exception as e:
            print('triage failed', c['url'], e, file=sys.stderr)
            keep.append({**c, 'triage': 'error'})
            continue
        if p_scope >= 0.6 and p_note >= 0.3:
            keep.append({**c, 'triage': f'p_scope={p_scope:.2f} p_notable={p_note:.2f}', 'p_notable': p_note, 'category': cat})
    keep.sort(key=lambda c: -(c.get('p_notable') or 0))
    cap = int(os.environ.get('ACCEPT_CAP', '30'))
    if len(keep) > cap:
        print(f'capping {len(keep)} accepted to the top {cap} by p_notable; the rest stay for next week')
        later = {c['url'] for c in keep[cap:]}
        sp = os.path.join(ROOT, 'data', 'state.json')
        st = json.load(open(sp))
        st['seen'] = [u for u in st['seen'] if u not in later]
        json.dump(st, open(sp, 'w'), indent=1)
        keep = keep[:cap]
    json.dump(keep, open(os.path.join(ROOT, 'data', 'accepted.json'), 'w'), indent=1)
    print(f'{len(keep)}/{len(cands)} accepted')


if __name__ == '__main__':
    main()
