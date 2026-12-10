"""Ingest the community lists into data/entries.json (one-off bulk load; the weekly refresh adds new items later).

Steps: fetch and parse every list, dedupe by normalized url, place each entry in an area, write one short factual
sentence, fetch GitHub stars in bulk, add `area` to every entry, write data/entries.json.
Set GITHUB_TOKEN (gh auth token works). Writes a summary dict to stdout as JSON.
"""
import datetime, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import awesome_lists as AL
from catalog_areas import PAPER, AREAS, CAT_FOR_AREA, KIND_FOR_AREA, area_for_existing, area_for_listed, slug

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EP = os.path.join(ROOT, 'data', 'entries.json')
TODAY = os.environ.get('RUN_DATE') or datetime.date.today().isoformat()
PRIORITY = {l: i for i, l in enumerate(['OmniJev/awesome-jev-gallery', 'andyrewlee/awesome-system-one', 'AnotiaWang/awesome-decision-models', 'cobanov/awesome-jev', 'yibie/awesome-jev', 'v-modal/awesome-jev-tools'])}

DROP_WORDS = re.compile(r'\b(blazing(-fast)?|powerful|seamless(ly)?|robust|genuinely|quietly|load-bearing|delve[sd]?|empower(s|ed)?|streamline[sd]?|cutting-edge|state-of-the-art|game-chang\w+|revolutionary|best-in-class|next-gen(eration)?|lightning(-fast)?|production-grade|world-class|amazing|incredible|clean|plain|simple|simply|easily|effortless(ly)?)\s+', re.I)
CLAIM = re.compile(r'\d+(\.\d+)?\s?(%|×|x\b|ms\b|s\b|µs|seconds?\b)|\$\s?\d|\bp\d\d\b|\b(scores?|scored|accuracy|f1|auc|ece|brier)\W+(of |at |is |was )?\d|\d\s?(accuracy|auc)\b|\bfaster\b|\bcheaper\b|\bpoints\b|\bstars\b', re.I)
PREFIX = re.compile(r'^([A-Z][^:.`\[\]()]{1,45}?):\s+(?=\S)')


TRAIL = re.compile(r'(\s+(a|an|the|of|and|or|with|to|for|by|on|in|at|from|than|as|per|that|which|while|using|plus|but))+$', re.I)


def drop_claims(t):
    for _ in range(6):
        m = CLAIM.search(t)
        if not m:
            break
        left = max(t.rfind(', ', 0, m.start()), t.rfind('; ', 0, m.start()), t.rfind(' while ', 0, m.start()), t.rfind(' and ', 0, m.start()), t.rfind(' with ', 0, m.start()))
        rights = [i for i in (t.find(', ', m.end()), t.find('; ', m.end())) if i != -1]
        right = min(rights) if rights else len(t)
        t = (t[:left] if left > 0 else '') + t[right:] if left > 0 else t[right:].lstrip(', ;')
    return t


def clean_what(name, desc):
    d = re.sub(r'\s*\u2014\s*', ', ', desc.strip()).replace('\u2013', ' to ')
    d = re.sub(r'\s+-\s+', ', ', d)
    d = re.sub(r'\s+,', ',', re.sub(r'\s+', ' ', d))
    d = d.replace('\\_', '_').replace('**', '').replace('\\*', '')
    m = PREFIX.match(d)
    if m and len(m.group(1).split()) <= 6 and not re.search(r'\bhttps?\b', m.group(1)):
        d = d[m.end():]
    d = DROP_WORDS.sub('', d)
    d = re.sub(r'\bleverag(e|es|ed|ing)\b', 'use', d, flags=re.I)
    sents = re.split(r'(?<=[.!?])\s+(?=[A-Z`])', d)
    first = sents[0]
    if len(first) < 40 and len(sents) > 1:
        first += ' ' + sents[1]
    first = first.rstrip('.')
    clean = drop_claims(first).strip(' ,;')
    if len(clean) < 30 and first and CLAIM.search(first):
        out = 'Authors report ' + (first[0].lower() + first[1:] if not re.match(r'[A-Z]{2}', first) else first)
        clean = out
    if len(clean) > 200:
        cut = clean[:200]
        i = max(cut.rfind(', '), cut.rfind('; '), cut.rfind(' and '), cut.rfind(' with '))
        clean = cut[:i] if i > 90 else cut[:cut.rfind(' ')]
    clean = TRAIL.sub('', clean.strip(' ,;'))
    if not clean:
        clean = 'Listed in community lists about decision models'
    clean = clean[0].upper() + clean[1:]
    return clean.rstrip('.') + '.'


def stars_for(repos):
    info, repos = {}, sorted(set(repos))
    for i in range(0, len(repos), 50):
        chunk = repos[i:i + 50]
        q = '{' + ' '.join(f'r{j}: repository(owner: "{r.split("/")[0]}", name: "{r.split("/")[1]}") {{ stargazerCount pushedAt isArchived nameWithOwner }}' for j, r in enumerate(chunk)) + '}'
        p = subprocess.run(['gh', 'api', 'graphql', '-f', f'query={q}'], capture_output=True, text=True)
        try:
            data = json.loads(p.stdout).get('data') or {}
        except Exception:
            print('graphql chunk failed', i, p.stderr[:200], file=sys.stderr)
            continue
        for j, r in enumerate(chunk):
            v = data.get(f'r{j}')
            info[r] = {'stars': v['stargazerCount'], 'pushed_at': v['pushedAt'][:10], 'archived': v['isArchived']} if v else None
    return info


def main():
    entries = json.load(open(EP))
    before = len(entries)
    parsed = AL.fetch_all()
    known = {AL.norm_url(e['url']) for e in entries}
    known_repos = {AL.gh_repo(AL.norm_url(e['url'])).lower() for e in entries if AL.gh_repo(AL.norm_url(e['url']))}
    names = {}
    for e in entries:
        names[slug(e['name'])] = names.get(slug(e['name']), 0) + 1
    groups = {}
    for p in parsed:
        groups.setdefault(p['url'], []).append(p)
    new, skipped = [], {'already in catalog': 0, 'no text or name': 0}
    for url, occ in groups.items():
        occ.sort(key=lambda p: (PRIORITY.get(p['list'], 9), -len(p['desc'])))
        repo = AL.gh_repo(url)
        if url in known or (repo and repo.lower() in known_repos and url.count('/') == 4):
            skipped['already in catalog'] += 1
            continue
        areas = [area_for_listed(p['section'], p['name'], p['desc'], url) for p in occ]
        generic = ('Domain tools', 'Related lists & discussions')
        area = next((a for a in areas if a not in generic), areas[0])
        best = max(occ, key=lambda p: len(p['desc']))
        if not best['name']:
            skipped['no text or name'] += 1
            continue
        hf = next((p['hf'] for p in occ if p['hf']), None) or (url if 'huggingface.co' in url and '/spaces/' not in url and '/papers/' not in url and '/collections/' not in url else None)
        web = next((p['website'] for p in occ if p['website']), None)
        ghr = repo or next((p['gh'] for p in occ if p['gh']), None)
        owner = (repo or ghr or '').split('/')[0] or (re.match(r'https://huggingface\.co/([^/]+)', url).group(1) if hf and 'huggingface.co' in url else re.match(r'https://([^/]+)', url).group(1))
        e = {'name': best['name'], 'org': owner, 'kind': KIND_FOR_AREA.get(area) or ('paper' if PAPER.search(url) else 'library'),
             'category': CAT_FOR_AREA.get(area, 'other'), 'area': area, 'what': clean_what(best['name'], best['desc']),
             'license': 'unknown', 'pricing': 'unknown', 'best_for': area.lower(), 'use_cases': [], 'url': url,
             'verify': 'Listed', 'added': TODAY, 'source_list': ', '.join(dict.fromkeys(p['list'] for p in occ))}
        if ghr:
            e['repo'] = ghr
        if hf:
            e['hf'] = hf
        if web:
            e['website'] = web
        new.append(e)
    # stars for every GitHub repo, existing and new
    for e in entries:
        r = AL.gh_repo(AL.norm_url(e['url']))
        if r and 'repo' not in e:
            e['repo'] = r
        if 'huggingface.co' in e['url'] and '/spaces/' not in e['url'] and 'hf' not in e:
            e['hf'] = e['url']
    info = stars_for([e['repo'] for e in entries + new if e.get('repo')])
    dropped = []
    kept = []
    for e in new:
        r = e.get('repo')
        if r and info.get(r) is None and AL.gh_repo(e['url']):
            dropped.append(e['url'])
            continue
        kept.append(e)
    for e in entries + kept:
        i = info.get(e.get('repo', ''))
        if i:
            e['stars'], e['pushed_at'] = i['stars'], i['pushed_at']
            if i['archived']:
                e['archived'] = True
    # unique names so model page slugs do not collide
    used = {}
    for e in entries:
        used.setdefault(slug(e['name']), 0)
    for e in kept:
        s = slug(e['name'])[:80]
        if s in used:
            e['name'] = f"{e['name']} ({e['org']})"
            s = slug(e['name'])[:80]
        n = 2
        while s in used:
            e['name'] = f"{e['name']} {n}"
            s, n = slug(e['name'])[:80], n + 1
        used[s] = 1
    for e in entries:
        e['area'] = e.get('area') or area_for_existing(e)
    allc = entries + kept
    assert all(e['area'] in AREAS for e in allc)
    json.dump(allc, open(EP, 'w'), indent=1, ensure_ascii=False)
    open(EP, 'a').write('\n')
    print(json.dumps({'before': before, 'parsed': len(parsed), 'unique_urls': len(groups), 'new_added': len(kept), 'after': len(allc),
                      'dropped_404': dropped, 'skipped': skipped}, indent=1))


if __name__ == '__main__':
    main()
