"""Showcase: real use cases, quickstarts and screenshots for the top GitHub projects in the catalog.

Steps (run in order):
  python3 scripts/showcase.py select            # pick the projects, print the list
  python3 scripts/showcase.py fetch             # read-only gh api calls, README cache under $SHOWCASE_CACHE
  python3 scripts/showcase.py extract           # media + quickstart from README -> data/showcase.json
  python3 scripts/showcase.py merge <file.json> # add hand-checked use_case / agent_snippet fields
  python3 scripts/showcase.py shots             # attach homepage screenshots / OpenGraph cards (browser-harness takes the PNGs)
  python3 scripts/showcase.py render            # showcase/README.md + showcase/<owner>__<repo>.md

Selection: GitHub entries in data/entries.json, decision areas first, at most 15 per area,
sorted by stars, skipping very large general projects unless the entry names a decision feature.
"""
import base64, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
OUT = os.path.join(DATA, 'showcase.json')
SHOW = os.path.join(ROOT, 'showcase')
CACHE = os.environ.get('SHOWCASE_CACHE', os.path.join(ROOT, '.showcase-cache'))
FETCHED = os.environ.get('SHOWCASE_DATE', '2026-12-10')
LIMIT, PER_AREA, BIG = 150, 15, 50000

DECISION_AREAS = [
    'Hosted decision APIs', 'Open decision models', 'Inference engines & runtimes',
    'Classification & routing', 'Verification & guardrails', 'Scoring & ranking',
    'Agent decisions', 'Browser & OS action', 'CLI & pipelines', 'Evaluation & benchmarks',
]
DECISION_WORDS = re.compile(r'jev|system ?one|systemone|decision|typesafe|\bchoice\b|noul|guardrail|classif|rerank|judge', re.I)


def repo_of(url):
    m = re.match(r'https://github\.com/([^/#?]+)/([^/#?]+)', url)
    return (m.group(1), m.group(2).removesuffix('.git')) if m else None


def select():
    entries = json.load(open(os.path.join(DATA, 'entries.json')))
    gh = [e for e in entries if repo_of(e.get('url', '')) and not e.get('archived')]
    areas = DECISION_AREAS + sorted({e['area'] for e in gh} - set(DECISION_AREAS),
                                    key=lambda a: -max(x.get('stars') or 0 for x in gh if x['area'] == a))
    seen, picked, skipped = set(), [], []
    for area in areas:
        n = 0
        for e in sorted((x for x in gh if x['area'] == area), key=lambda x: -(x.get('stars') or 0)):
            if n >= PER_AREA or len(picked) >= LIMIT + 5:
                break
            o, r = repo_of(e['url'])
            key = f'{o}/{r}'.lower()
            if key in seen:
                continue
            text = ' '.join([e.get('what', ''), e.get('best_for', ''), ' '.join(e.get('use_cases') or [])])
            if (e.get('stars') or 0) >= BIG and not DECISION_WORDS.search(text):
                skipped.append({'url': e['url'], 'reason': 'large general project, no decision feature named'})
                continue
            seen.add(key)
            picked.append({'url': e['url'], 'owner': o, 'repo': r, 'name': e['name'], 'area': area,
                           'stars': e.get('stars'), 'what': e.get('what', '')})
            n += 1
        if len(picked) >= LIMIT + 5:
            break
    return picked, skipped


def gh(path):
    p = subprocess.run(['gh', 'api', path], capture_output=True, text=True)
    return json.loads(p.stdout) if p.returncode == 0 else None


def fetch_one(item):
    o, r = item['owner'], item['repo']
    f = os.path.join(CACHE, f'{o}__{r}.json')
    if os.path.exists(f):
        return
    meta = gh(f'repos/{o}/{r}') or {}
    sub = re.match(r'https://github\.com/[^/]+/[^/]+/(tree|blob)/[^/]+/(.+)', item['url'])
    rd = {}
    if sub and sub.group(1) == 'tree':
        rd = gh(f'repos/{o}/{r}/readme/{sub.group(2)}') or {}
    elif sub and sub.group(2).lower().endswith('.md'):
        rd = gh(f'repos/{o}/{r}/contents/{sub.group(2)}') or {}
    rd = rd or gh(f'repos/{o}/{r}/readme') or {}
    text = base64.b64decode(rd['content']).decode('utf-8', 'replace') if rd.get('content') else ''
    json.dump({'meta': {k: meta.get(k) for k in ('full_name', 'default_branch', 'homepage', 'topics', 'description', 'html_url')},
               'readme_path': rd.get('path'), 'readme_url': rd.get('html_url'), 'readme': text}, open(f, 'w'))


def load_cache(item):
    f = os.path.join(CACHE, f"{item['owner']}__{item['repo']}.json")
    return json.load(open(f)) if os.path.exists(f) else None


BADGE = re.compile(r'shields\.io|badge|badgen|travis-ci|circleci|codecov|coveralls|github\.com/[^)]*/workflows/|/actions/workflows/|'
                   r'logo|sponsor|backers|opencollective|buymeacoffee|ko-fi|patreon|star-history|api\.star|contrib\.rocks|'
                   r'discord|twitter|x\.com|deepwiki|trendshift|producthunt|icon|avatar|favicon|banner-?ad|readme-stats|'
                   r'img\.youtube|scarf\.sh|banner|header|mascot|brand|character|og-card|-og\.png|vercel\.com/button|deploy|gitter|hits\.|visitor|wakatime|pepy|pypi|npmjs|downloads', re.I)
GOOD = re.compile(r'demo|screen|shot|preview|example|ui|dashboard|output|result|gif|overview|architecture|diagram|flow|chart|bench|plot', re.I)


def raw_base(o, r, branch, readme_path):
    d = os.path.dirname(readme_path or '')
    return f'https://raw.githubusercontent.com/{o}/{r}/{branch}/' + (d + '/' if d else '')


def resolve(src, o, r, branch, readme_path):
    src = src.strip().strip('<>').split()[0] if src.strip() else ''
    if not src or src.startswith('data:'):
        return None
    if src.startswith('//'):
        src = 'https:' + src
    m = re.match(r'https://github\.com/([^/]+)/([^/]+)/(?:blob|raw)/([^/]+)/([^?#]+)', src, re.I)
    if m:
        return 'https://raw.githubusercontent.com/{}/{}/{}/{}'.format(*m.groups())
    if re.match(r'https?://', src):
        return src
    if src.startswith('/'):
        return f'https://raw.githubusercontent.com/{o}/{r}/{branch}{src}'
    return urljoin(raw_base(o, r, branch, readme_path), src)


def extract_media(c, o, r):
    text, branch = c['readme'], c['meta'].get('default_branch') or 'main'
    text = re.sub(r'<!--.*?-->', '', text, flags=re.S)
    srcs = []
    for m in re.finditer(r'!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)', text):
        srcs.append((m.group(1), m.group(2)))
    for m in re.finditer(r'<img\b[^>]*?\bsrc\s*=\s*["\']([^"\']+)["\'][^>]*>', text, re.I):
        alt = re.search(r'alt\s*=\s*["\']([^"\']*)', m.group(0), re.I)
        width = re.search(r'width\s*=\s*["\']?(\d+)', m.group(0), re.I)
        if width and int(width.group(1)) < 120:
            continue
        srcs.append((alt.group(1) if alt else '', m.group(1)))
    out = []
    for alt, s in srcs:
        u = resolve(s, o, r, branch, c.get('readme_path'))
        if not u or u in [x['url'] for x in out]:
            continue
        if BADGE.search(u) or BADGE.search(alt or ''):
            continue
        if not re.search(r'\.(png|jpe?g|gif|webp|svg)(\?|$)', u, re.I) and 'user-attachments' not in u and 'githubusercontent' not in u:
            continue
        if u.lower().endswith('.svg') and not GOOD.search(u + alt):
            continue
        out.append({'url': u, 'alt': alt.strip(), 'kind': 'gif' if u.lower().split('?')[0].endswith('.gif') else 'image'})
    out.sort(key=lambda x: 0 if GOOD.search(x['url'] + ' ' + x['alt']) else 1)
    return out[:3]


HEAD = re.compile(r'^(#{1,4})\s+(.*)$')
QS = re.compile(r'install|quick ?start|getting started|get started|usage|setup|how to use|run it', re.I)
QS_FALLBACK = re.compile(r'example', re.I)
QS_NOT = re.compile(r'uninstall|troubleshoot|develop|contribut|build from source', re.I)


def sections(text):
    """Yield (heading, body) pairs; fenced blocks never count as headings."""
    cur, body, fence = 'Top', [], False
    for line in text.splitlines():
        if line.lstrip().startswith(('```', '~~~')):
            fence = not fence
        m = HEAD.match(line) if not fence else None
        if m:
            yield cur, '\n'.join(body)
            cur, body = re.sub(r'[#*`\[\]]|\(.*?\)|<[^>]+>', '', m.group(2)).strip(), []
        else:
            body.append(line)
    yield cur, '\n'.join(body)


CODE = re.compile(r'^[ \t]*(```|~~~)([\w+-]*)[^\n]*\n(.*?)^[ \t]*\1[ \t]*$', re.S | re.M)
OUTPUT_LANG = {'json', 'text', 'txt', 'output', 'console-output', 'mermaid', 'log', 'yaml-output'}


def extract_quickstart(c):
    return _quickstart(c, QS) or _quickstart(c, QS_FALLBACK)


def _quickstart(c, rx):
    picked, section, langs = [], None, []
    for head, body in sections(c['readme']):
        if not rx.search(head) or QS_NOT.search(head):
            continue
        blocks = [(m.group(2).lower(), m.group(3).rstrip()) for m in CODE.finditer(body)]
        blocks = [b for b in blocks if b[0] not in OUTPUT_LANG and b[1].strip()]
        if not blocks:
            continue
        section = section or head
        if head != section and len(picked) >= 2:
            break
        for lang, code in blocks:
            lines = code.splitlines()
            room = 12 - len(picked)
            if room <= 0:
                break
            if len(lines) > room:
                if picked:
                    break
                lines = lines[:room]
            picked.extend(lines)
            langs.append(lang or 'text')
        if len(picked) >= 4:
            break
    if not picked:
        return None
    return {'section': section, 'lang': langs[0] if len(set(langs)) == 1 else 'text', 'code': '\n'.join(picked)}


def extract():
    picked, skipped = select()
    old = {}
    if os.path.exists(OUT):
        old = {x['url']: x for x in json.load(open(OUT)).get('projects', [])}
    projects, names = [], set()
    for it in picked:
        c = load_cache(it)
        if not c or not c['meta'].get('full_name'):
            skipped.append({'url': it['url'], 'reason': 'repository not reachable through the GitHub API'})
            continue
        if c['meta']['full_name'].lower() in names:
            skipped.append({'url': it['url'], 'reason': f"same repository as {c['meta']['full_name']} (redirect)"})
            continue
        if len(projects) >= LIMIT:
            break
        names.add(c['meta']['full_name'].lower())
        o, r = c['meta']['full_name'].split('/')
        readme_url = c.get('readme_url') or c['meta']['html_url']
        media = extract_media(c, o, r) if c['readme'] else []
        qs = extract_quickstart(c) if c['readme'] else None
        prev = old.get(it['url'], {})
        p = {
            'url': it['url'], 'repo': f'{o}/{r}', 'name': it['name'], 'area': it['area'], 'stars': it['stars'],
            'what': it['what'], 'homepage': c['meta'].get('homepage') or None, 'topics': c['meta'].get('topics') or [],
            'readme_url': readme_url,
            'media': [dict(m, source=readme_url) for m in media],
            'media_source': 'readme' if media else None,
            'quickstart': dict(qs, source=readme_url) if qs else None,
            'fetched': FETCHED,
        }
        for k in ('use_case', 'decision_shape', 'agent_snippet', 'media', 'media_source'):
            if k in prev and (k not in ('media', 'media_source') or prev.get('media_source') in ('screenshot', 'opengraph') and not media):
                p[k] = prev[k]
        projects.append(p)
    json.dump({'fetched': FETCHED, 'count': len(projects), 'skipped': skipped, 'projects': projects},
              open(OUT, 'w'), indent=1, ensure_ascii=False)
    print(f'{len(projects)} projects, {sum(1 for p in projects if p["media"])} with README media, '
          f'{sum(1 for p in projects if p["quickstart"])} with quickstart, {len(skipped)} skipped')


def merge(path):
    d = json.load(open(OUT))
    add = json.load(open(path))
    add = {x['url']: x for x in (add if isinstance(add, list) else add.values())}
    for p in d['projects']:
        for k, v in add.get(p['url'], {}).items():
            if k != 'url' and v:
                p[k] = v
    json.dump(d, open(OUT, 'w'), indent=1, ensure_ascii=False)


def attach_shots():
    """Projects with no README media: homepage screenshot (showcase/media/<slug>.png), else GitHub OpenGraph card."""
    d = json.load(open(OUT))
    for p in d['projects']:
        if p['media'] and p.get('media_source') == 'readme':
            continue
        f = os.path.join(SHOW, 'media', slug(p) + '.png')
        if p.get('homepage') and os.path.exists(f) and os.path.getsize(f) >= 8000:
            p['media'] = [{'url': f'showcase/media/{slug(p)}.png', 'alt': f"{p['repo']} homepage", 'kind': 'screenshot', 'source': p['homepage']}]
            p['media_source'] = 'screenshot'
        else:
            o, r = p['repo'].split('/')
            p['media'] = [{'url': f'https://opengraph.githubassets.com/1/{o}/{r}', 'alt': f"{p['repo']} GitHub card", 'kind': 'opengraph', 'source': f'https://github.com/{o}/{r}'}]
            p['media_source'] = 'opengraph'
    json.dump(d, open(OUT, 'w'), indent=1, ensure_ascii=False)


def slug(p):
    return p['repo'].replace('/', '__')


def md_media(m, rel=''):
    u = m['url'] if m['url'].startswith('http') else m['url'].removeprefix('showcase/')
    alt = re.sub(r'\s*[\u2014\u2013]\s*', ': ', m.get('alt') or 'screenshot')
    return f"![{alt}]({u})"


def render():
    d = json.load(open(OUT))
    os.makedirs(SHOW, exist_ok=True)
    by_area = {}
    for p in d['projects']:
        by_area.setdefault(p['area'], []).append(p)
    idx = ['# Showcase', '',
           f"Real use cases, quickstarts and screenshots for {d['count']} open-source projects from the catalog. "
           f"Each page copies install and usage commands from the project README. Data: [`data/showcase.json`](../data/showcase.json). "
           f"Fetched {d['fetched']}.", '',
           'A coding agent can read `data/showcase.json` and use the `agent_snippet` field of each project.', '']
    idx += ['## Areas', ''] + [f"- [{a}](#{re.sub(r'[^a-z0-9 -]', '', a.lower()).replace(' ', '-')}) ({len(v)})" for a, v in by_area.items()] + ['']
    for area, ps in by_area.items():
        idx += [f'## {area}', '', '<table>']
        for i in range(0, len(ps), 3):
            idx.append('<tr>')
            for p in ps[i:i + 3]:
                thumb = p['media'][0]['url'] if p['media'] else ''
                if thumb and not thumb.startswith('http'):
                    thumb = thumb.removeprefix('showcase/')
                img = f'<img src="{thumb}" width="240" alt="{p["repo"]}"><br>' if thumb else ''
                idx.append(f'<td width="33%" valign="top"><a href="{slug(p)}.md">{img}<b>{p["repo"]}</b></a><br>'
                           f'{(p.get("stars") or 0):,} stars</td>')
            idx.append('</tr>')
        idx += ['</table>', '']
    open(os.path.join(SHOW, 'README.md'), 'w').write('\n'.join(idx))
    for p in d['projects']:
        L = [f"# {p['repo']}", '', f"{p['name']} · {p['area']} · {(p.get('stars') or 0):,} stars", '',
             '## What it does', '', '<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->', '',
             '> ' + p['what'], '', 'From the catalog entry in `data/entries.json`.', '']
        if p.get('use_case'):
            uc = p['use_case']
            L += ['## Use case', '', uc['text'], '']
            if p.get('decision_shape'):
                L += [f"Decision shape: {p['decision_shape']}.", '']
            L += [f"Source: {uc['source']}", '']
        if p['media']:
            L += ['## Screenshots', '']
            for m in p['media']:
                L += [md_media(m, '' if m['url'].startswith('http') else '../'), '']
            src = p['media'][0].get('source')
            L += [f"Source: {src}", '']
        if p.get('quickstart'):
            q = p['quickstart']
            L += ['## Quickstart', '', f"From the README section \"{q['section']}\":", '', f"```{q['lang'] if q['lang'] != 'text' else ''}",
                  q['code'], '```', '', f"Source: {q['source']}", '']
        if p.get('agent_snippet'):
            a = p['agent_snippet']
            L += ['## For coding agents', '', a.get('note', ''), '', f"```{a.get('lang', '')}", a['code'], '```', '', f"Source: {a['source']}", '']
        L += ['## Links', '', f"- Repository: https://github.com/{p['repo']}", f"- Catalog entry: {p['url']}"]
        if p.get('homepage'):
            L.append(f"- Homepage: {p['homepage']}")
        L += [f"- Fetched: {p['fetched']}", '', '[Back to the showcase](README.md)', '']
        open(os.path.join(SHOW, f'{slug(p)}.md'), 'w').write('\n'.join(x for x in L if x is not None))
    print(f"rendered {len(d['projects'])} pages")


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'select'
    if cmd == 'select':
        picked, skipped = select()
        for p in picked:
            print(p['area'], '|', p['stars'], '|', p['url'])
        print(len(picked), 'picked;', len(skipped), 'skipped:', skipped)
    elif cmd == 'fetch':
        os.makedirs(CACHE, exist_ok=True)
        picked, _ = select()
        with ThreadPoolExecutor(8) as ex:
            list(ex.map(fetch_one, picked))
        print('fetched', len(picked))
    elif cmd == 'extract':
        extract()
    elif cmd == 'merge':
        merge(sys.argv[2])
    elif cmd == 'shots':
        attach_shots()
    elif cmd == 'render':
        render()
