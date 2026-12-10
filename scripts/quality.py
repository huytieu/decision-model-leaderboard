"""Quality pass over data/entries.json.

  python3 scripts/quality.py dedupe     merge entries with the same normalized URL or GitHub repo
  python3 scripts/quality.py links      GitHub GraphQL + HTTP check; sets stars, pushed_at, archived, link_status, checked
  python3 scripts/quality.py areas      re-file every entry with two decision models (OpenRouter /api/alpha/decisions only)
  python3 scripts/quality.py what       rewrite terse or cut-off `what` lines from the GitHub description or page title
  python3 scripts/quality.py stats      print the numbers behind the README quality line

Facts from the link check are cached in data/linkcheck.json so `areas` and `what` can reuse them.
"""
import datetime, json, os, re, subprocess, sys, threading, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from catalog_areas import AREAS, AREA_DESC, slug  # noqa: E402

EP = os.path.join(ROOT, 'data', 'entries.json')
CACHE = os.path.join(ROOT, 'data', 'linkcheck.json')
LOG = os.path.join(ROOT, 'data', 'dogfood-log.jsonl')
AREA_LOG = os.path.join(ROOT, 'data', 'area-votes.jsonl')
TODAY = os.environ.get('RUN_DATE') or datetime.date.today().isoformat()
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
RANK = {'Verified': 4, 'Weakened': 3, 'Checked': 2, 'Listed': 1, 'Falsified': 0}
GH = re.compile(r'^https?://(?:www\.)?github\.com/([^/#?]+)/([^/#?]+)/?$', re.I)


def load():
    return json.load(open(EP))


def save(entries):
    json.dump(entries, open(EP, 'w'), indent=1, ensure_ascii=False)
    open(EP, 'a').write('\n')


def norm_url(u):
    u = u.strip()
    u = re.sub(r'^https?://(www\.)?', '', u, flags=re.I)
    u = u.split('#')[0]
    host, _, rest = u.partition('/')
    rest = re.sub(r'[?&]utm_[^&]*', '', rest).rstrip('?&')
    u = host.lower() + '/' + rest
    if host.lower() == 'github.com':
        u = u.lower()
    return re.sub(r'\.git$', '', u.rstrip('/'))


def repo_key(e):
    """GitHub repo identity, only when the entry stands for the whole repo (root URL, or a paper or model whose code is that repo)."""
    m = GH.match(e['url'])
    if m:
        return (m.group(1) + '/' + re.sub(r'\.git$', '', m.group(2))).lower()
    if 'github.com' in e['url']:
        return None  # a PR, file or gist inside a repo is its own item
    return e['repo'].lower() if e.get('repo') else None


def richness(e):
    return (RANK.get(e.get('verify'), 1), 'github.com' in e['url'] and bool(GH.match(e['url'])),
            sum(1 for v in e.values() if v not in (None, '', [], 'unknown')), len(e.get('what', '')))


def dedupe():
    entries = load()
    parent = list(range(len(entries)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    seen = {}
    for i, e in enumerate(entries):
        for k in ('u:' + norm_url(e['url']), 'r:' + (repo_key(e) or '')):
            if k in ('r:',):
                continue
            if k in seen:
                parent[find(i)] = find(seen[k])
            else:
                seen[k] = i
    groups = {}
    for i in range(len(entries)):
        groups.setdefault(find(i), []).append(i)
    out, merged = [], []
    for root in sorted(groups, key=lambda r: min(groups[r])):
        idx = groups[root]
        if len(idx) == 1 or sum(RANK.get(entries[i].get('verify'), 1) >= 3 for i in idx) > 1:
            out.extend(entries[i] for i in idx)  # two hand-checked entries on one URL are separate products (hosted API and open weights)
            continue
        items = sorted((entries[i] for i in idx), key=richness, reverse=True)
        keep = dict(items[0])
        for o in items[1:]:
            for k, v in o.items():
                if k == 'use_cases':
                    keep[k] = list(dict.fromkeys((keep.get(k) or []) + (v or [])))
                elif k == 'source_list':
                    keep[k] = ', '.join(dict.fromkeys(filter(None, (keep.get(k, '') + ', ' + v).split(', '))))
                elif keep.get(k) in (None, '', [], 'unknown'):
                    keep[k] = v
            if norm_url(o['url']) != norm_url(keep['url']):
                keep['alt_urls'] = list(dict.fromkeys(keep.get('alt_urls', []) + [o['url']]))
            if 'arxiv.org' in o['url'] and not keep.get('paper'):
                keep['paper'] = o['url']
        if keep.get('alt_urls') and re.search(r' \([^)]+\)$', keep['name']):
            keep['name'] = re.sub(r' \([^)]+\)$', '', keep['name'])
        merged.append({'kept': keep['name'], 'url': keep['url'], 'dropped': [(o['name'], o['url']) for o in items[1:]]})
        out.append(keep)
    save(out)
    json.dump(merged, open(os.path.join(os.environ.get('QP_TMP', '/tmp'), 'dedupe-merged.json'), 'w'), indent=1)
    print(f'{len(entries)} -> {len(out)} entries; {len(merged)} groups merged')


# ---------- links ----------

def gh_batch(repos):
    parts = []
    for i, r in enumerate(repos):
        o, n = r.split('/', 1)
        parts.append(f'r{i}: repository(owner: {json.dumps(o)}, name: {json.dumps(n)}) {{ nameWithOwner url stargazerCount description '
                     'pushedAt createdAt isArchived homepageUrl licenseInfo { spdxId name } repositoryTopics(first: 12) { nodes { topic { name } } } }')
    q = 'query { ' + ' '.join(parts) + ' }'
    for t in range(4):
        p = subprocess.run(['gh', 'api', 'graphql', '-f', f'query={q}'], capture_output=True, text=True)
        try:
            data = json.loads(p.stdout or '{}').get('data') or {}
        except json.JSONDecodeError:
            data = {}
        if data or 'NOT_FOUND' in p.stdout:
            return {r: data.get(f'r{i}') for i, r in enumerate(repos)}
        time.sleep(5 * (t + 1))
    raise RuntimeError('graphql failed: ' + p.stderr[:300])


TITLE = re.compile(rb'<title[^>]*>(.*?)</title>', re.I | re.S)
OGD = re.compile(rb'<meta[^>]+(?:name|property)=["\'](?:og:)?description["\'][^>]+content=["\']([^"\']*)', re.I)


def http_check(url):
    """Return dict(status, final, code, title, desc). dead only on 404/410 or a host that does not resolve."""
    res = {'code': None, 'final': url, 'title': '', 'desc': ''}
    for method in ('HEAD', 'GET'):
        try:
            req = urllib.request.Request(url, method=method, headers={'User-Agent': UA, 'Accept': 'text/html,*/*;q=0.8', 'Accept-Language': 'en'})
            with urllib.request.urlopen(req, timeout=10) as r:
                res['code'], res['final'] = r.status, r.geturl()
                if method == 'GET':
                    body = r.read(200000)
                    m = TITLE.search(body)
                    res['title'] = re.sub(r'\s+', ' ', m.group(1).decode('utf-8', 'replace')).strip()[:300] if m else ''
                    m = OGD.search(body)
                    res['desc'] = m.group(1).decode('utf-8', 'replace').strip()[:400] if m else ''
                    break
                if method == 'HEAD':
                    continue  # GET for the title
        except urllib.error.HTTPError as e:
            res['code'] = e.code
            if method == 'GET' or e.code not in (403, 405, 400, 404, 429, 500, 501, 503):
                break
        except Exception as e:  # DNS, TLS, timeout
            res['code'] = 'error:' + type(e).__name__ + ':' + str(getattr(e, 'reason', e))[:80]
            if method == 'GET':
                break
    c = res['code']
    if isinstance(c, int) and c < 400:
        a, b = norm_url(url).lower(), norm_url(res['final']).lower()
        res['status'] = 'ok' if a == b or b.startswith(a) else 'redirect'
    elif c in (404, 410) or (isinstance(c, str) and ('Name or service' in c or 'nodename nor servname' in c or 'Errno 8' in c)):
        res['status'] = 'dead'
    else:
        res['status'] = 'unknown'  # 401/403/429/5xx/timeout: bot walls, not proof the page is gone
    return res


def tokens(s):
    return {w for w in re.findall(r'[a-z0-9]+', str(s).lower().replace('-', ' ').replace('_', ' ')) if len(w) > 2 and w not in STOP}


STOP = set('the and for with from that this you your are https http www com org github huggingface html official'.split())


def matches(e, facts):
    """The source the link resolves to describes this entry: a name token shows up in the repo name, title or description."""
    name = tokens(e['name'])
    src = tokens(' '.join(str(facts.get(k) or '') for k in ('nameWithOwner', 'title', 'description', 'desc')))
    if not name or not src:
        return False
    return len(name & src) >= max(1, min(2, len(name) // 2))


def links():
    entries = load()
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    repos = sorted({repo_key(e) or (e['repo'].lower() if e.get('repo') else None) for e in entries} - {None})
    print('github repos:', len(repos))
    gh = {}
    for i in range(0, len(repos), 50):
        gh.update(gh_batch(repos[i:i + 50]))
        print(f'  graphql {min(i + 50, len(repos))}/{len(repos)}', flush=True)
    others = sorted({e['url'] for e in entries if not GH.match(e['url'])})
    print('http urls:', len(others))
    with ThreadPoolExecutor(16) as ex:
        http = dict(zip(others, ex.map(http_check, others)))
    for e in entries:
        rk = repo_key(e) or (e['repo'].lower() if e.get('repo') else None)
        g = gh.get(rk) if rk else None
        facts = {}
        if GH.match(e['url']):
            if g is None:
                e['link_status'] = 'dead'
            else:
                facts = {'nameWithOwner': g['nameWithOwner'], 'description': g.get('description') or ''}
                e['link_status'] = 'ok' if g['nameWithOwner'].lower() == rk else 'redirect'
                if e['link_status'] == 'redirect':
                    e['url'] = g['url']
        else:
            h = http[e['url']]
            e['link_status'] = h['status']
            facts = {'title': h['title'], 'desc': h['desc'], 'final': h['final'], 'code': h['code']}
            if g:
                facts['description'] = g.get('description') or ''
        if g:
            e['repo'] = g['nameWithOwner']
            e['stars'] = g['stargazerCount']
            e['pushed_at'] = (g.get('pushedAt') or '')[:10]
            e['created_at'] = (g.get('createdAt') or '')[:10]
            e['archived'] = bool(g.get('isArchived'))
            if not e['archived']:
                e.pop('archived')
            lic = (g.get('licenseInfo') or {}).get('spdxId')
            if lic and lic != 'NOASSERTION' and e.get('license') in (None, '', 'unknown'):
                e['license'] = lic
            topics = [n['topic']['name'] for n in (g.get('repositoryTopics') or {}).get('nodes', [])]
            if topics:
                e['topics'] = topics
            if g.get('homepageUrl') and not e.get('website') and 'github.io' not in g['homepageUrl'] and GH.match(e['url']):
                e['website'] = g['homepageUrl']
        e['checked'] = TODAY
        if e['link_status'] == 'dead':
            e['verify'] = 'Falsified'
            e['falsified_reason'] = f'link dead on {TODAY}'
        elif e.get('verify') == 'Listed' and e['link_status'] in ('ok', 'redirect') and matches(e, facts):
            e['verify'] = 'Checked'
        cache[e['url']] = {**facts, 'topics': e.get('topics', []), 'status': e['link_status']}
    save(entries)
    json.dump(cache, open(CACHE, 'w'), indent=1, ensure_ascii=False)
    from collections import Counter
    print(Counter(e['link_status'] for e in entries), Counter(e['verify'] for e in entries))


def hf_check(url):
    """Hugging Face rate-limits page loads; its API answers the same question."""
    m = re.match(r'https?://huggingface\.co/(datasets/|spaces/|papers/)?([^/?#]+(?:/[^/?#]+)?)', url)
    if not m:
        return http_check(url)
    kind, rid = m.group(1) or '', m.group(2)
    api = {'': 'models', 'datasets/': 'datasets', 'spaces/': 'spaces', 'papers/': 'papers'}[kind]
    if not kind and '/' not in rid:
        return http_check(url)  # an org page
    for t in range(5):
        r = http_check(f'https://huggingface.co/api/{api}/{rid}')
        if r['code'] != 429:
            break
        time.sleep(10 * (t + 1))
    if r['status'] in ('ok', 'redirect'):
        r.update(status='ok', title=rid.replace('/', ' '), final=url)
    return r


def recheck():
    """Second pass over links whose first check was inconclusive (429, 403, timeouts)."""
    entries = load()
    cache = json.load(open(CACHE))
    todo = sorted({e['url'] for e in entries if e.get('link_status') == 'unknown'})
    with ThreadPoolExecutor(3) as ex:
        res = dict(zip(todo, ex.map(lambda u: hf_check(u) if 'huggingface.co' in u else http_check(u), todo)))
    for e in entries:
        h = res.get(e['url'])
        if not h:
            continue
        e['link_status'] = h['status']
        facts = {**cache.get(e['url'], {}), 'title': h['title'] or cache.get(e['url'], {}).get('title', ''), 'code': h['code'], 'status': h['status']}
        cache[e['url']] = facts
        if h['status'] == 'dead':
            e['verify'], e['falsified_reason'] = 'Falsified', f'link dead on {TODAY}'
        elif e.get('verify') == 'Listed' and h['status'] in ('ok', 'redirect') and matches(e, facts):
            e['verify'] = 'Checked'
    save(entries)
    json.dump(cache, open(CACHE, 'w'), indent=1, ensure_ascii=False)
    from collections import Counter
    print(Counter(e['link_status'] for e in entries), Counter(e['verify'] for e in entries))


# ---------- areas ----------

URL = 'https://openrouter.ai/api/alpha/decisions'
MODELS = ('google/gemini-decision-1', 'typesafe/jev-1.14')
QUESTION = {'area': {'type': 'choice', 'instructions': (
    'This item is listed in a catalog of decision models (APIs and open models that answer typed questions with calibrated '
    'probabilities) and the tools, papers, apps and discussions around them. Which catalog area fits this item best? '
    'Pick by what the item is and does, not by words it happens to mention.'),
    'criteria': {slug(a): f'{a}: {AREA_DESC[a]}' for a in AREAS}}}
SLUG2AREA = {slug(a): a for a in AREAS}
lock = threading.Lock()
spent = [0.0]
BUDGET = float(os.environ.get('QP_BUDGET', '3'))


def decide(state, model):
    body = json.dumps({'model': model, 'state': state, 'questions': QUESTION}).encode()
    for t in range(6):
        if spent[0] > BUDGET:
            return None
        t0 = time.time()
        try:
            req = urllib.request.Request(URL, data=body, method='POST', headers={
                'Authorization': 'Bearer ' + os.environ['OPENROUTER_API_KEY'], 'HTTP-Referer': 'https://github.com/huytieu/decision-model-leaderboard',
                'X-OpenRouter-Title': 'Decision Model Leaderboard', 'Content-Type': 'application/json'})
            with urllib.request.urlopen(req, timeout=90) as r:
                out = json.loads(r.read())
            u = out.get('usage', {})
            cost = (u.get('cost') or 0) + ((u.get('cost_details') or {}).get('upstream_inference_cost') or 0 if u.get('is_byok') else 0)
            ans = out.get('answers', {}).get('area')
            with lock:
                spent[0] += cost
                with open(LOG, 'a') as f:
                    f.write(json.dumps({'ts': int(time.time()), 'use_case': 'catalog-area', 'model': model,
                                        'latency_s': round(time.time() - t0, 2), 'answers': out.get('answers', {}), 'cost': cost}) + '\n')
            return ans
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:
                time.sleep(min(60, 2 ** t + 1))
                continue
            print('http', e.code, e.read()[:200], file=sys.stderr)
            return None
        except Exception as e:
            print('err', e, file=sys.stderr)
            time.sleep(2 ** t)
    return None


def areas():
    entries = load()
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    done = {}
    if os.path.exists(AREA_LOG):
        for line in open(AREA_LOG):
            r = json.loads(line)
            if r.get('a') and r.get('b'):
                done[r['url']] = r
    todo = [e for e in entries if e['url'] not in done and e.get('verify') != 'Falsified']
    print('to ask:', len(todo), 'cached:', len(done), flush=True)

    def one(e):
        c = cache.get(e['url'], {})
        state = '\n'.join(f'{k}: {v}' for k, v in [('name', e['name']), ('url', e['url']), ('what', e.get('what', '')),
                                                     ('github description', c.get('description') or c.get('desc') or c.get('title') or ''),
                                                     ('topics', ', '.join(e.get('topics', [])))] if v)
        a, b = decide(state, MODELS[0]), decide(state, MODELS[1])
        rec = {'url': e['url'], 'name': e['name'], 'rule': e['area'], 'a': a and a.get('probabilities'), 'b': b and b.get('probabilities')}
        with lock:
            with open(AREA_LOG, 'a') as f:
                f.write(json.dumps(rec) + '\n')
        return rec
    n = 0
    with ThreadPoolExecutor(8) as ex:
        for rec in ex.map(one, todo):
            done[rec['url']] = rec
            n += 1
            if n % 200 == 0:
                print(f'  {n}/{len(todo)} spent ${spent[0]:.3f}', flush=True)
            if spent[0] > BUDGET:
                print('budget passed, stopping', flush=True)
                break
    apply_areas(entries, done)


def apply_areas(entries, done):
    agree = asked = moved = 0
    dis = []
    for e in entries:
        r = done.get(e['url'])
        if not r or not r.get('a') or not r.get('b'):
            continue
        asked += 1
        pa, pb = r['a'], r['b']
        ta, tb = max(pa, key=pa.get), max(pb, key=pb.get)
        rule = r['rule']
        rs = slug(rule)
        new = rule
        if ta == tb:
            agree += 1
            if pa[ta] >= 0.5 and pb[tb] >= 0.5:
                new = SLUG2AREA[ta]
            elif pa.get(rs, 0) < 0.3 and pb.get(rs, 0) < 0.3:
                new = SLUG2AREA[ta]
        else:
            if pa.get(rs, 0) < 0.3 and pb.get(rs, 0) < 0.3:
                avg = {k: (pa.get(k, 0) + pb.get(k, 0)) / 2 for k in set(pa) | set(pb)}
                new = SLUG2AREA[max(avg, key=avg.get)]
            dis.append({'name': e['name'], 'rule': rule, 'gemini': SLUG2AREA[ta], 'p_gemini': round(pa[ta], 2),
                        'jev': SLUG2AREA[tb], 'p_jev': round(pb[tb], 2), 'final': new})
        e['area_by'] = 'two decision models' if ta == tb and new == SLUG2AREA[ta] else ('rules, models split' if ta != tb else 'rules')
        if new != e['area']:
            e.setdefault('area_rule', e['area'])
            e['area'] = new
            moved += 1
    save(entries)
    summary = {'asked': asked, 'agree': agree, 'agreement': round(agree / max(asked, 1), 4), 'moved': moved, 'disagreements': len(dis), 'cost_usd': round(spent[0], 4)}
    json.dump({'summary': summary, 'disagreements': dis}, open(os.path.join(os.environ.get('QP_TMP', '/tmp'), 'area-summary.json'), 'w'), indent=1)
    print(summary)


# ---------- what ----------

VERB = re.compile(r"\b(is|are|was|were|be|been|has|have|had|can|could|will|would|does|do|did|lets|let|get|gets|built|made|run|play|pick|turn|watch|\w+(?:s|ed))\b", re.I)
FRAGMENT = re.compile(r'^((but|and|or|so|which|that|because|beating)\b|in [^,]+, \w+\.$)', re.I)


def needs_rewrite(e):
    w = e.get('what', '').strip()
    if len(w) < 40:
        return 'short'
    if not re.search(r'[.!?)"\'`]$', w) or re.search(r'(\.\.\.|…)$', w):
        return 'cut off'
    if FRAGMENT.search(w):
        return 'fragment'
    if not VERB.search(w):
        return 'no verb'
    return None


def what():
    """Apply rewrites from a JSON map {url: new what}; the map is written by a person or model from the cached description."""
    src = sys.argv[2] if len(sys.argv) > 2 else None
    entries = load()
    if not src:
        cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
        rows = [{'url': e['url'], 'name': e['name'], 'why': needs_rewrite(e), 'what': e.get('what', ''),
                 'source': cache.get(e['url'], {}).get('description') or cache.get(e['url'], {}).get('desc') or cache.get(e['url'], {}).get('title') or ''}
                for e in entries if e.get('verify') != 'Falsified' and needs_rewrite(e)]
        print(json.dumps(rows, indent=1, ensure_ascii=False))
        return
    new = json.load(open(src))
    n = 0
    for e in entries:
        if new.get(e['url']) and new[e['url']] != e.get('what'):
            e.setdefault('what_listed', e.get('what', ''))
            e['what'] = new[e['url']]
            n += 1
    save(entries)
    print(n, 'what lines rewritten')


# ---------- stats ----------

def stats():
    entries = [e for e in load() if e.get('verify') != 'Falsified']
    n = len(entries)
    linked = sum(1 for e in entries if e.get('checked') and e.get('link_status') in ('ok', 'redirect'))
    src = sum(1 for e in entries if e.get('verify') in ('Verified', 'Weakened', 'Checked'))
    votes = [json.loads(l) for l in open(AREA_LOG)] if os.path.exists(AREA_LOG) else []
    urls = {e['url'] for e in entries}
    v = list({r['url']: r for r in votes if r.get('a') and r.get('b') and r['url'] in urls}.values())
    agree = sum(1 for r in v if max(r['a'], key=r['a'].get) == max(r['b'], key=r['b'].get))
    return {'entries': n, 'links_pct': round(100 * linked / n), 'links_n': linked, 'source_n': src, 'source_pct': round(100 * src / n),
            'agree_pct': round(100 * agree / max(len(v), 1)), 'voted': len(v), 'date': max((e.get('checked', '') for e in entries), default='')}


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'stats'
    {'dedupe': dedupe, 'links': links, 'recheck': recheck, 'areas': areas, 'what': what, 'stats': lambda: print(stats())}[cmd]()
