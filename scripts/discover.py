"""Find new candidates for the atlas. Stdlib only.

Sources: Hugging Face model search, GitHub repo search, arXiv, the OpenRouter
model list, the community lists in awesome_lists.LISTS (Jev and System One awesome lists, including
yibie's category files), and vendor doc pages
(changes flagged by hash). Writes data/candidates.json.
"""
import hashlib, json, os, re, sys, urllib.parse, urllib.request, xml.etree.ElementTree as ET
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import awesome_lists

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE = os.path.join(ROOT, 'data', 'state.json')
ENTRIES = os.path.join(ROOT, 'data', 'entries.json')
OUT = os.path.join(ROOT, 'data', 'candidates.json')

HF_QUERIES = ['reward model', 'reward', 'judge', 'guard', 'safety classifier', 'router', 'reranker', 'prm', 'verifier']
GH_QUERIES = ['llm-as-a-judge', 'reward model', 'llm router', 'guardrail classifier', 'decision model', 'typed decision', 'structured output llm']
ARXIV_QUERIES = ['"reward model"', '"LLM-as-a-judge"', '"LLM routing"', '"decision model" AND calibrat*']
VENDOR_PAGES = [
    'https://openrouter.ai/docs/api-reference/decisions',
    'https://docs.typesafe.ai',
    'https://docs.subq.ai',
    'https://ai.google.dev/gemini-api/docs/models',
    'https://platform.openai.com/docs/models',
]
DECISION_HINT = re.compile(r'decision|jev|snap|system.?one', re.I)


class _Redirect(urllib.request.HTTPRedirectHandler):
    def http_error_308(self, req, fp, code, msg, headers):
        return self.http_error_302(req, fp, code, msg, headers)


urllib.request.install_opener(urllib.request.build_opener(_Redirect))


def get(url, headers=None, timeout=30):
    h = {'User-Agent': 'decision-models-atlas/0.1'}
    h.update(headers or {})
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
        return r.read().decode('utf-8', 'replace')


def norm_url(u):
    return u.lower().rstrip('/').replace('http://', 'https://').replace('www.', '')


def hf(since):
    out = []
    for q in HF_QUERIES:
        url = 'https://huggingface.co/api/models?' + urllib.parse.urlencode(
            {'search': q, 'sort': 'createdAt', 'direction': -1, 'limit': 100, 'full': 'false'})
        for m in json.loads(get(url)):
            if m.get('createdAt', '')[:10] < since or m.get('likes', 0) < 5:
                continue
            out.append({'name': m['id'], 'source': 'huggingface', 'url': 'https://huggingface.co/' + m['id'],
                        'signal': f"likes={m.get('likes')} downloads={m.get('downloads')}", 'tags': m.get('tags', [])[:12]})
    return out


def gh(since):
    out, tok = [], os.environ.get('GITHUB_TOKEN')
    hdr = {'Accept': 'application/vnd.github+json'}
    if tok:
        hdr['Authorization'] = 'Bearer ' + tok
    for q in GH_QUERIES:
        url = 'https://api.github.com/search/repositories?' + urllib.parse.urlencode(
            {'q': f'{q} created:>={since} stars:>=30', 'sort': 'stars', 'per_page': 20})
        for r in json.loads(get(url, hdr)).get('items', []):
            out.append({'name': r['full_name'], 'source': 'github', 'url': r['html_url'],
                        'signal': f"stars={r['stargazers_count']}", 'what': r.get('description') or '',
                        'license': (r.get('license') or {}).get('spdx_id', 'unknown')})
    return out


def arxiv(since):
    out, ns = [], {'a': 'http://www.w3.org/2005/Atom'}
    for q in ARXIV_QUERIES:
        url = 'https://export.arxiv.org/api/query?' + urllib.parse.urlencode(
            {'search_query': 'all:' + q, 'sortBy': 'submittedDate', 'sortOrder': 'descending', 'max_results': 15})
        for e in ET.fromstring(get(url)).findall('a:entry', ns):
            if e.find('a:published', ns).text[:10] < since:
                continue
            out.append({'name': ' '.join(e.find('a:title', ns).text.split()), 'source': 'arxiv',
                        'url': e.find('a:id', ns).text, 'what': ' '.join(e.find('a:summary', ns).text.split())[:400]})
    return out


def openrouter():
    data = json.loads(get('https://openrouter.ai/api/v1/models')).get('data', [])
    return [{'name': m['id'], 'source': 'openrouter', 'url': 'https://openrouter.ai/' + m['id'],
             'what': (m.get('description') or '')[:300]} for m in data if DECISION_HINT.search(m['id'])]


def awesome_list():
    """Every entry of every list in awesome_lists.LISTS, with its area hint and badge links."""
    out = []
    for p in awesome_lists.fetch_all():
        out.append({'name': p['name'], 'source': 'awesome:' + p['list'], 'url': p['url'], 'what': p['desc'][:300],
                    'section': p['section'], 'hf': p['hf'], 'website': p['website']})
    return out


def vendor_changes(state):
    changed = []
    for u in VENDOR_PAGES:
        try:
            text = re.sub(r'<[^>]+>|\s+', ' ', get(u))
        except Exception as e:
            print('vendor page failed', u, e, file=sys.stderr)
            continue
        h = hashlib.sha256(text.encode()).hexdigest()
        if state['pages'].get(u) not in (None, h):
            changed.append({'name': 'Vendor page changed: ' + u, 'source': 'vendor-watch', 'url': u})
        state['pages'][u] = h
    return changed


def main():
    state = json.load(open(STATE))
    since = state.get('last_run', '2026-01-01')
    known = {norm_url(e['url']) for e in json.load(open(ENTRIES))} | {norm_url(u) for u in state['seen']}
    found = []
    for name, fn in [('hf', lambda: hf(since)), ('gh', lambda: gh(since)), ('arxiv', lambda: arxiv(since)),
                     ('openrouter', openrouter), ('awesome', awesome_list), ('vendor', lambda: vendor_changes(state))]:
        try:
            got = fn()
            print(f'{name}: {len(got)} raw', file=sys.stderr)
            found += got
        except Exception as e:
            print(f'{name} failed: {e}', file=sys.stderr)
    fresh, seen_now = [], set()
    for c in found:
        k = norm_url(c['url'])
        if c['source'] == 'vendor-watch' or (k not in known and k not in seen_now):
            fresh.append(c)
            seen_now.add(k)
    state['seen'] = sorted(set(state['seen']) | {c['url'] for c in fresh if c['source'] != 'vendor-watch'})
    state['last_run'] = os.environ.get('RUN_DATE', since)
    json.dump(fresh, open(OUT, 'w'), indent=1)
    json.dump(state, open(STATE, 'w'), indent=1)
    print(f'{len(fresh)} new candidates -> {OUT}')


if __name__ == '__main__':
    main()
