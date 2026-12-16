"""Shared site chrome for every decision.land page: header, footer, head tags, templates, redirect stubs.

Reuse from other generators:
  import layout
  layout.doc_page(title, desc, path, body, ld=None, og='home.png', extra_head='', body_end='', nav=None)
      full light page: head (canonical, og:image, summary_large_image), header, <main class="wrap">, footer.
  layout.header(base, active=None, settings=False)   the one top nav (Directory, Jobs, Play, Pricing)
  layout.footer(base, shell=False)                   the one 4-column footer
  layout.title(t)                                     page title with the single "| decision.land" suffix
  layout.head_tags(title, desc, path, og=..., md_alt=False, kind='website')  canonical + og + twitter tags
  layout.apply_shell(src)                             swap nav/footer in the big web/index.html shell, externalize CSS and JS
  layout.redirect_stub(to, label)                     meta refresh + location.replace + canonical page
  layout.write_redirects(write, tasks)                writes every stub in REDIRECTS and returns their URLs
"""
import hashlib, html, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.environ.get('SITE_DIR', os.path.join(ROOT, 'site'))
BASE = os.environ.get('SITE_URL', 'https://decision.land/')
BRAND = 'decision.land'
SUFFIX = ' | decision.land'
REPO = 'huytieu/decision-model-leaderboard'
CONTACT = 'hello@decision.land'
FONTS = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&family=Press+Start+2P&family=Silkscreen:wght@400;700&display=swap'
ICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' shape-rendering='crispEdges'%3E%3Crect x='1' y='1' width='14' height='14' fill='%231d1b2e'/%3E"
        "%3Crect x='2' y='2' width='12' height='12' fill='%23f6f9ff'/%3E%3Crect x='4' y='4' width='3' height='3' fill='%23ff4f7b'/%3E%3Crect x='9' y='9' width='3' height='3' fill='%231d1b2e'/%3E%3C/svg%3E")
esc = lambda s: html.escape(str(s if s is not None else ''), quote=True)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:80]

# key, label, url, path prefixes that light this item up
NAV = [('dir', 'Directory', 'catalog/', ('catalog/', 'area/', 'models/', 'list/')),
       ('jobs', 'Jobs', 'use-cases/', ('use-cases/', 'tasks/', 'use/')),
       ('play', 'Play', 'office/', ('office/', 'arena/', 'realm/')),
       ('pricing', 'Pricing', 'pricing/', ('pricing/', 'teams/', 'advertise/', 'apps/', 'requests/', 'sponsor/'))]
BRAND_SVG = ('<svg width="30" height="30" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="1" width="14" height="14" fill="#1d1b2e"/>'
             '<rect x="2" y="2" width="12" height="12" fill="#f6f9ff"/><rect x="4" y="4" width="3" height="3" fill="#ff4f7b"/><rect x="9" y="9" width="3" height="3" fill="#1d1b2e"/></svg>')
SETTINGS_BTN = ('<button type="button" class="btn sm icon" id="setbtn" aria-haspopup="dialog" aria-label="Sound and settings" title="Sound and settings">'
                '<svg width="18" height="18" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M1 3h1v3H1zM2 2h1v5H2zM3 3h1v3H3zM5 2h1v1H5zM6 3h1v3H6zM5 6h1v1H5zM7 1h1v1H7zM8 2h1v5H8zM7 7h1v1H7z"/></svg></button>')


def site_css_v():
    """Short content hash so a changed site.css is fetched again instead of served from cache."""
    import hashlib
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'assets', 'site.css')
    try:
        return hashlib.sha1(open(p, 'rb').read()).hexdigest()[:8]
    except OSError:
        return '0'


def title(t):
    """One brand string in every title: strip any old suffix, add ' | decision.land'."""
    t = re.sub(r'\s*\|\s*(Decision Model Leaderboard|decision\.land)\s*$', '', str(t)).strip()
    return t + SUFFIX


def nav_for(path):
    for k, _, _, prefixes in NAV:
        if any(path.startswith(p) for p in prefixes):
            return k
    return None


def header(base=BASE, active=None, settings=False, brand_text=BRAND):
    links = ''.join(f'<a href="{base}{u}" data-k="{k}"' + (' aria-current="page"' if k == active else '') + f'>{lab}</a>' for k, lab, u, _ in NAV)
    return (f'<nav class="nav" aria-label="Main"><a class="brand" href="{base}">{BRAND_SVG}<span>{brand_text}</span></a>'
            f'<div class="links">{links}</div>{STAR_LINK}{SETTINGS_BTN if settings else ""}</nav>')


STAR_LINK = ('<a class="ghstar" href="https://github.com/huytieu/decision-model-leaderboard" data-ev="nav_github_star" '
             'aria-label="Star Decision Land on GitHub">'
             '<img src="https://img.shields.io/github/stars/huytieu/decision-model-leaderboard?style=social&amp;label=Star" '
             'height="20" alt="Star on GitHub"></a>')


_areas = None


def areas():
    """(name, slug, count) for every area, biggest first; read once from data/entries.json."""
    global _areas
    if _areas is None:
        try:
            es = [e for e in json.load(open(os.path.join(ROOT, 'data', 'entries.json'))) if e.get('verify') != 'Falsified']
        except Exception:
            es = []
        c = {}
        for e in es:
            a = e.get('area') or 'Other'
            c[a] = c.get(a, 0) + 1
        _areas = [(a, slug(a), n) for a, n in sorted(c.items(), key=lambda x: (-x[1], x[0]))]
    return _areas


def footer(base=BASE, shell=False, fine=''):
    A = areas()
    area_links = ''.join(f'<a href="{base}area/{s}/">{esc(a)} ({n})</a>' for a, s, n in A)
    col = lambda h, links: f'<div><h2>{h}</h2><ul>' + ''.join(f'<li>{l}</li>' for l in links) + '</ul></div>'
    a = lambda u, t, ext='': f'<a href="{u if u.startswith("http") else base + u}"{ext}>{t}</a>'
    cols = (col('Directory', [a('catalog/', 'All entries'), a('list/', 'List your project'), a('advertise/', 'Advertise'),
                              f'<details><summary>Areas ({len(A)})</summary><div class="areas">{area_links}</div></details>'])
            + col('Jobs', [a('use-cases/', 'All jobs'), a('benchmark/', 'Benchmark'), a('install/', 'Install'), a('scan.md', 'scan.md')])
            + col('Play', [a('office/', 'Office'), a('arena/', 'Arena'), a('realm/', 'Realm'), a('hotdog/', 'Hot dog or not')])
            + col('About', [a('learn/', 'Learn'), a('about/', 'About'), a('pricing/', 'Pricing'), a('teams/', 'For teams and vendors'), a('requests/', 'Requests and bounties'),
                            a(f'https://github.com/{REPO}', 'GitHub', ' data-track="star_click"'), a('llms.txt', 'llms.txt'), a('.well-known/offers.json', 'offers.json')]))
    tail = (f'<p class="fine">Results are published win or lose. Money never changes rank, picks, items or wording: '
            f'<a href="https://github.com/{REPO}/blob/main/SPONSORS.md">integrity policy</a>. Contact: <a href="mailto:{CONTACT}">{CONTACT}</a>. {fine}</p>')
    cls = 'band sitefoot' if shell else 'sitefoot'
    return f'<footer class="{cls}"><div class="wrap"><div class="fcols">{cols}</div>{tail}</div></footer>'


def head_tags(ttl, desc, path, og='home.png', md_alt=False, kind='website', base=BASE):
    t, d = esc(ttl), esc(str(desc)[:300])
    img = f'{base}og/{og}'
    return (f'<title>{t}</title><meta name="description" content="{d}">'
            f'<link rel="canonical" href="{base}{path}">' + (f'<link rel="alternate" type="text/markdown" href="{base}{path}index.md">' if md_alt else '')
            + f'<meta property="og:title" content="{t}"><meta property="og:description" content="{d}"><meta property="og:url" content="{base}{path}">'
            f'<meta property="og:type" content="{kind}"><meta property="og:site_name" content="{BRAND}"><meta property="og:image" content="{img}">'
            f'<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">'
            f'<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{t}"><meta name="twitter:description" content="{d}"><meta name="twitter:image" content="{img}">')


def doc_page(ttl, desc, path, body, ld=None, og='home.png', extra_head='', body_end='', nav=None, md_alt=False, kind='website', base=BASE):
    """Light template for content pages (entries, tasks, areas, pricing, boards): about 5 KB of HTML around the body."""
    ldj = ('<script type="application/ld+json">' + json.dumps(ld).replace('</', '<\\/') + '</script>') if ld else ''
    active = nav if nav is not None else nav_for(path)
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            + head_tags(title(ttl), desc, path, og, md_alt, kind, base)
            + f'<link rel="icon" href="{ICON}"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="{FONTS}">'
            f'<link rel="stylesheet" href="{base}assets/shop.css"><link rel="stylesheet" href="{base}assets/site.css?v={site_css_v()}">{extra_head}{ldj}'
            f'<script src="{base}assets/track.js" defer></script></head><body>{header(base, active)}<main class="wrap">{body}</main>{footer(base)}{body_end}</body></html>')


# ---------- the big app shell (web/index.html): same header and footer, CSS and JS served as cached files ----------
def apply_shell(src, base=BASE, site=SITE):
    """Return (src, head_links). Swaps nav and footer for the shared ones, moves the quality note to the About band,
    and cuts the inline <style> and main <script> out into assets/app.<hash>.css|js so each page's HTML stops carrying them."""
    m = re.search(r'<nav class="nav" aria-label="Sections">.*?</nav>', src, re.S)
    if m:
        src = src.replace(m.group(0), header(base, None, settings=True), 1)
    m = re.search(r'<footer class="band">(.*?)</footer>', src, re.S)
    if m:
        inner = m.group(1)
        q = re.search(r'<p><!-- quality:start -->.*?<!-- quality:end --></p>', inner, re.S)
        rest = inner.replace(q.group(0), '') if q else inner
        rest = re.sub(r'<nav class="flinks".*?</nav>', '', rest, flags=re.S)
        rest = re.sub(r'^<div class="wrap">|</div>$', '', rest.strip()).strip()
        src = src.replace(m.group(0), footer(base, shell=True, fine=rest), 1)
        if q:
            src = src.replace('<section class="band" id="fame"', f'<section class="band" id="quality" data-on="about"><div class="wrap"><h2>Data quality</h2>{q.group(0)}</div></section><section class="band" id="fame"', 1)
    os.makedirs(os.path.join(site, 'assets'), exist_ok=True)
    links = ''
    st = max(re.findall(r'<style>(.*?)</style>', src, re.S), key=len, default='')
    if len(st) > 5000:
        css = re.sub(r'url\((["\']?)assets/', r'url(\1', st)
        name = f'app.{hashlib.sha1(css.encode()).hexdigest()[:8]}.css'
        open(os.path.join(site, 'assets', name), 'w').write(css)
        src = src.replace(f'<style>{st}</style>', '\x00SPLIT', 1)
        links = f'<link rel="stylesheet" href="{base}assets/{name}"><link rel="stylesheet" href="{base}assets/site.css?v={site_css_v()}">'
    sc = max(re.findall(r'<script>(.*?)</script>', src, re.S), key=len, default='')
    if len(sc) > 5000:
        name = f'app.{hashlib.sha1(sc.encode()).hexdigest()[:8]}.js'
        open(os.path.join(site, 'assets', name), 'w').write(sc)
        src = src.replace(f'<script>{sc}</script>', f'<script src="{base}assets/{name}"></script>', 1)
    return src, links


# ---------- redirect stubs ----------
def redirect_stub(to, label='the new page', base=BASE):
    """Static hosting has no 301: meta refresh, location.replace and a canonical to the target."""
    clean = re.split(r'[?#]', to)[0]
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>Moved{SUFFIX}</title><link rel="canonical" href="{base}{clean}"><meta http-equiv="refresh" content="0; url={base}{to}">'
            f'<script>location.replace({json.dumps(base + to)}+location.hash.replace(/^#$/,""))</script></head>'
            f'<body><p>This page moved to <a href="{base}{to}">{esc(label)}</a>.</p></body></html>')


REDIRECTS = [('projects/', 'catalog/'), ('library/', 'catalog/'), ('models/', 'catalog/'), ('area/', 'catalog/'),
             ('use/', 'use-cases/'), ('tasks/', 'use-cases/'), ('quests/', 'use-cases/'), ('survival/', 'arena/#survival'),
             ('tutorial/', 'office/#tutorial'), ('bounties/', 'requests/#bounties'), ('sponsor/', 'teams/')]
ARENA_TASKS = ['sentiment', 'nli', 'preference', 'ordinal', 'safety']


def all_redirects(tasks):
    r = list(REDIRECTS)
    r += [(f'use/{slug(t["task"])}/', f'tasks/{slug(t["task"])}/') for t in tasks]
    r += [(f'arena/{t}/', f'arena/?task={t}') for t in ARENA_TASKS]
    return r


def write_redirects(write, tasks, base=BASE):
    rs = all_redirects(tasks)
    for frm, to in rs:
        write(frm + 'index.html', redirect_stub(to, base + to, base))
        md = os.path.join(SITE, frm, 'index.md')  # a stale markdown twin of a moved page is a duplicate
        if os.path.exists(md):
            os.remove(md)
    return {base + f for f, _ in rs}
