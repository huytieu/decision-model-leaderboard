"""Fetch and parse the community lists about decision models (Jev, System One). Stdlib only.

parse_text() turns one markdown list into entry dicts: name, url (normalized), desc, section, list,
plus hf, website and gh when the list carries Model, Website or stars badges.
"""
import json, os, re, urllib.request

LISTS = [
    'OmniJev/awesome-jev-gallery',
    'andyrewlee/awesome-system-one',
    'AnotiaWang/awesome-decision-models',
    'cobanov/awesome-jev',
    'yibie/awesome-jev',
    'v-modal/awesome-jev-tools',
]
CATEGORY_DIRS = {'yibie/awesome-jev': 'categories'}  # lists whose category files carry entries the README lacks
SKIP_SECTIONS = re.compile(r'^(contents|contributing|license|submission format|how to contribute|inclusion criteria|why this list|goal of this list|news|start here|acknowledgements|current coverage|browse by category|find by coding agent|curation is not endorsement)', re.I)
BADGE_LINK = re.compile(r'\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)')
ENTRY = re.compile(r'^- \[((?:[^\[\]]|\[[^\]]*\])+)\]\((https?://[^)\s]+)\)(.*)$')


def get(url, timeout=30):
    h = {'User-Agent': 'decision-models-atlas/0.1'}
    if os.environ.get('GITHUB_TOKEN') and 'api.github.com' in url:
        h['Authorization'] = 'Bearer ' + os.environ['GITHUB_TOKEN']
    req = urllib.request.Request(url, headers=h)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode('utf-8', 'replace')


def norm_url(u):
    u = u.strip().rstrip('.,;)')
    u = re.sub(r'^http://', 'https://', u)
    m = re.match(r'https://(?:www\.)?github\.com/([^/#?\s]+)/([^/#?\s]+)', u, re.I)
    if m:
        repo = re.sub(r'\.git$', '', m.group(2))
        rest = u[m.end():].rstrip('/')
        return f'https://github.com/{m.group(1)}/{repo}' + (rest if rest not in ('', '/') else '')
    m = re.match(r'https://([^/]+)(.*)', u)
    if m:
        host = m.group(1).lower()
        host = host[4:] if host.startswith('www.') else host
        return 'https://' + host + re.sub(r'\.git$', '', m.group(2)).rstrip('/')
    return u


def gh_repo(u):
    m = re.match(r'https://github\.com/([^/#?\s]+)/([^/#?\s]+)', u, re.I)
    return f'{m.group(1)}/{re.sub(r"[.]git$", "", m.group(2))}' if m else None


def parse_text(lst, text, forced_section=None):
    out, top, sec = [], '', ''
    for line in text.splitlines():
        h = re.match(r'^(#{2,3}) (.*)', line)
        if h:
            if len(h.group(1)) == 2:
                top = sec = h.group(2).strip()
            else:
                sec = top + ' / ' + h.group(2).strip()
            continue
        if forced_section:
            sec = forced_section
        if SKIP_SECTIONS.match(re.sub(r'^[^\w]+', '', sec)):
            continue
        m = ENTRY.match(line)
        if not m:
            continue
        name, url, rest = m.groups()
        if re.search(r'shields\.io|awesome\.re', url) or url.startswith('#'):
            continue
        code = re.search(r'img\.shields\.io/github/stars/([^/\s?]+/[^/\s?]+)', rest)
        hfm = re.search(r'\[!\[[^\]]*Model[^\]]*\]\([^)]*\)\]\((https?://[^)\s]+)\)', rest)
        web = re.search(r'\[!\[Website\]\([^)]*\)\]\((https?://[^)\s]+)\)', rest)
        d = BADGE_LINK.sub('', rest)
        d = re.sub(r'!\[[^\]]*\]\([^)]*\)', '', d)
        d = re.sub(r'`\{[^}]*\}`', '', d)
        d = re.sub(r'^\s*(,|-|:)\s*', '', d).strip()
        d = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', d)
        out.append({'name': name.strip(), 'url': norm_url(url), 'desc': d, 'section': sec, 'list': lst,
                    'hf': hfm.group(1) if hfm else None, 'website': web.group(1) if web else None,
                    'gh': code.group(1) if code else None})
    return out


def fetch_all():
    """Yield (list, parsed entries) for every list, including category files where a list has them."""
    result = []
    for lst in LISTS:
        text = get(f'https://raw.githubusercontent.com/{lst}/HEAD/README.md')
        result += parse_text(lst, text)
        if lst in CATEGORY_DIRS:
            files = json.loads(get(f'https://api.github.com/repos/{lst}/contents/{CATEGORY_DIRS[lst]}'))
            for f in files:
                if not f['name'].endswith('.md'):
                    continue
                t = get(f['download_url'])
                title = re.match(r'#\s+(.*)', t)
                result += parse_text(lst, t, forced_section=title.group(1).strip() if title else None)
    return result
