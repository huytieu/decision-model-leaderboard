"""The directory component: search box, filters, Sponsored row, New this week, 48 server-rendered entry cards, Load more.

One component, two pages: the home page (below the hero) and /catalog/ (the first thing on the page).
build.py / home.py call section(entries, ...) to fill the {{DIRECTORY}} placeholder in web/index.html; routes.py keeps the block on
home and catalog and removes it from every other app-shell page. assets/directory.js hydrates it from /entries.json.

Inputs: the entries list, data/featured.json (Sponsored row bookings, optional), the build date.
Every number on the page is counted from the entries; the price and the review times are owner decisions (2026-12-10).
"""
import datetime, hashlib, html, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esc = lambda s: html.escape(str(s if s is not None else ''), quote=True)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:80]

PAGE = 48
FEATURED_PRICE = 49
FASTTRACK_PRICE = 29
# kind value in entries.json -> the six labels shown to visitors
KIND = {'library': 'Library', 'open-weights': 'Open-weights model', 'hosted-api': 'Hosted API', 'hosted-api + open-weights': 'Hosted API',
        'service': 'Hosted API', 'benchmark': 'Benchmark', 'dataset': 'Benchmark', 'paper': 'Paper', 'link': 'Link', 'radar blip': 'Link'}
KIND_ORDER = ['Library', 'Open-weights model', 'Hosted API', 'Benchmark', 'Paper', 'Link']
VERIFY = {'Verified': ('v-verified', '&#10003;&#10003;'), 'Checked': ('v-checked', '&#10003;'), 'Listed': ('v-listed', '&#9675;'), 'Weakened': ('v-weak', '&#9650;')}
CHECKED = ('Checked', 'Verified')


def kind_label(e):
    return KIND.get(e.get('kind'), 'Link')


def lic_label(e):
    """Open, Proprietary, or '' when the entry gives no usable licence."""
    l = str(e.get('license') or '').strip().lower()
    if not l or l.startswith('unknown') or l in ('n/a', 'service', 'per model'):
        return ''
    return 'Proprietary' if 'proprietary' in l else 'Open'


def short_stars(n):
    return f'{n / 1000:.1f}k' if n >= 1000 else str(n)


def ago(date, today):
    try:
        d = (today - datetime.date.fromisoformat(str(date)[:10])).days
    except ValueError:
        return ''
    if d <= 0:
        return 'today'
    if d < 30:
        return f'{d} day{"s" if d != 1 else ""} ago'
    if d < 365:
        m = d // 30
        return f'{m} month{"s" if m != 1 else ""} ago'
    y = d // 365
    return f'{y} year{"s" if y != 1 else ""} ago'


GH_OWNER = re.compile(r'^https?://github\.com/([A-Za-z0-9-]+)')


def avatar(e):
    """Owner avatar from GitHub, over a letter badge that shows when there is no GitHub link or the image fails."""
    letter = esc(((e.get('org') or e.get('name') or '?').strip()[:1] or '?').upper())
    m = GH_OWNER.match(e.get('url') or '')
    img = (f'<img src="https://github.com/{esc(m.group(1))}.png?size=80" alt="" width="40" height="40" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">'
           if m else '')
    return f'<span class="dav" aria-hidden="true">{letter}{img}</span>'


GH_MARK = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>'


def star_badge(n):
    """GitHub-style two-part star badge: [mark Stars | 188.4k]."""
    return f'<span class="ghb" title="{n:,} GitHub stars"><span class="l">{GH_MARK}Stars</span><span class="r">{short_stars(n)}</span></span>'


def card(e, today, sponsored=False):
    k = kind_label(e)
    vcls, vico = VERIFY.get(e.get('verify'), VERIFY['Listed'])
    href = e.get('url') if sponsored else f"models/{slug(e['name'])}/"
    ext = ' rel="sponsored nofollow noopener" target="_blank"' if sponsored else ''
    area = e.get('area') or 'Other'
    meta = [f'<a class="chip" href="area/{slug(area)}/">{esc(area)}</a>']
    if e.get('stars'):
        meta.append(star_badge(e["stars"]))
    if lic_label(e):
        meta.append(f'<span title="{esc(e.get("license"))}">{lic_label(e)}</span>')
    if e.get('pushed_at'):
        meta.append(f'<time datetime="{esc(e["pushed_at"])}" data-ago="{esc(e["pushed_at"])}">Updated {ago(e["pushed_at"], today)}</time>')
    flag = '<span class="spon">Sponsored</span>' if sponsored else f'<span class="vf {vcls}" title="Verification: {esc(e.get("verify") or "Listed")}">{vico} {esc(e.get("verify") or "Listed")}</span>'
    return (f'<li class="dcard{" is-spon" if sponsored else ""}"><div class="dtop"><span class="kind">{esc(k)}</span>{flag}</div>'
            f'<div class="dchead">{avatar(e)}<div class="dtitle"><h3><a class="dname" href="{esc(href)}"{ext}>{esc(e["name"])}</a></h3><p class="org">{esc(e.get("org") or "")}</p></div></div>'
            f'<p class="what">{esc(e.get("what") or "")}</p><div class="dmeta">{"".join(meta)}</div></li>')


def empty_slot(n_open):
    return (f'<li class="dcard is-empty"><div class="dtop"><span class="spon">Sponsored</span></div><h3><a class="dname" href="list/#featured">Your project here</a></h3>'
            f'<p class="what">A featured slot in this row for a month, ${FEATURED_PRICE} per month. Never changes rank or picks.</p>'
            f'<div class="dmeta"><span class="btn sm">Book a slot</span></div></li>')


def featured():
    p = os.path.join(ROOT, 'data', 'featured.json')
    try:
        return json.load(open(p)).get('sponsors', [])
    except (OSError, ValueError):
        return []


def sponsor_entry(s):
    return {'name': s['name'], 'org': s.get('org', ''), 'kind': s.get('kind', 'link'), 'what': s.get('what', ''), 'area': s.get('area', ''),
            'url': s['url'], 'verify': 'Listed'}


def new_this_week(entries, today, n=6):
    """Listings added after the launch catalog and within the last 7 days, newest first. The launch catalog (every entry added on the first date) is not new."""
    dates = sorted({str(e.get('added') or '')[:10] for e in entries if e.get('added')})
    if len(dates) < 2:
        return []
    launch = dates[0]
    cut = (today - datetime.timedelta(days=7)).isoformat()
    rows = [e for e in entries if str(e.get('added') or '')[:10] > launch and str(e.get('added'))[:10] >= cut]
    rows.sort(key=lambda e: (e['added'], e.get('stars') or 0), reverse=True)
    return rows[:n]


def sort_default(entries):
    return sorted(entries, key=lambda e: (-(e.get('stars') or 0), str(e.get('name') or '').lower()))


def section(entries, areas, today=None, version=''):
    today = today or datetime.date.today()
    ranked = sort_default(entries)
    spons = [sponsor_entry(s) for s in featured()][:3]
    # rotate the booked sponsors by day so no booking always leads
    if len(spons) > 1:
        r = today.toordinal() % len(spons)
        spons = spons[r:] + spons[:r]
    srow = ''.join(card(e, today, True) for e in spons) + ('' if len(spons) >= 3 else empty_slot(3 - len(spons)))
    fresh = new_this_week(entries, today)
    if fresh:
        nrow = f'<ul class="dgrid dsmall">{"".join(card(e, today) for e in fresh)}</ul>'
    else:
        nrow = ('<p class="dnone">No new listings this week. Add yours: open a pull request that adds one entry to '
                '<code>data/entries.json</code>. <a href="list/">How to add a project</a></p>')
    kinds = {k: 0 for k in KIND_ORDER}
    for e in entries:
        kinds[kind_label(e)] += 1
    kopt = '<option value="">All kinds</option>' + ''.join(f'<option value="{esc(k)}">{esc(k)} ({n:,})</option>' for k, n in kinds.items() if n)
    aopt = '<option value="">All areas</option>' + ''.join(f'<option value="{esc(s)}">{esc(a)} ({n})</option>' for a, s, n in areas)
    varied = len({str(e.get('added') or '')[:10] for e in entries}) > 1
    sopt = ('<option value="stars">Most stars</option><option value="updated">Recently updated</option>'
            + ('<option value="newest">Newest listings</option>' if varied else '') + '<option value="name">Name</option>')
    cfg = json.dumps({'page': PAGE, 'kinds': KIND, 'total': len(entries)}, separators=(',', ':'))
    css = 'assets/directory.css' + (f'?v={version}' if version else '')
    js = 'assets/directory.js' + (f'?v={version}' if version else '')
    first = ranked[:PAGE]
    return (f'<!--DIR--><link rel="stylesheet" href="{css}">'
            f'<section class="band" id="directory" data-on="home catalog" aria-labelledby="dir-h"><div class="wrap">'
            f'<div class="dhead"><div><h2 id="dir-h" class="dh">Directory</h2>'
            f'<p class="dcount" id="dcount">{len(entries):,} open decision projects in {len(areas)} areas</p></div>'
            f'<a class="btn primary" href="list/">List your project, free</a></div>'
            f'<form class="dfilters" role="search" id="dform" onsubmit="return false">'
            f'<label class="dsearch"><span class="sr">Search the directory</span><input type="search" id="dq" placeholder="Search name, org or what it does" autocomplete="off"></label>'
            f'<label><span class="sr">Kind</span><select id="dkind">{kopt}</select></label>'
            f'<label><span class="sr">Area</span><select id="darea">{aopt}</select></label>'
            f'<label><span class="sr">Licence</span><select id="dlic"><option value="">Any licence</option><option value="open">Open licence</option></select></label>'
            f'<label><span class="sr">Sort</span><select id="dsort">{sopt}</select></label>'
            f'<label class="chk"><input type="checkbox" id="dchk"> Checked entries only</label></form>'
            f'<div class="drow" id="dspons"><h3>Sponsored</h3><ul class="dgrid dsmall">{srow}</ul>'
            f'<p class="dnote">Sponsored cards sit outside the ranked list and never change rank, picks or wording.</p></div>'
            f'<div class="drow" id="dnew"><h3>New this week</h3>{nrow}</div>'
            f'<ul class="dgrid" id="dgrid">{"".join(card(e, today) for e in first)}</ul>'
            f'<p class="dstatus" id="dstatus" aria-live="polite">Showing {len(first)} of {len(entries):,} entries, most GitHub stars first</p>'
            f'<div class="dfoot"><button type="button" class="btn" id="dmore">Load more</button>'
            f'<a class="btn y dhome" href="catalog/">Open the full directory</a></div>'
            f'<script type="application/json" id="dcfg">{cfg}</script></div></section>'
            f'<!--DIR-ALL-->'
            f'<script src="{js}" defer></script><!--/DIR-->')


def all_by_area(entries):
    """A closed list of every name, linked to its profile: the crawler fallback that /library/ used to hold."""
    by = {}
    for e in entries:
        by.setdefault(e.get('area') or 'Other', []).append(e)
    out = [f'<section class="band" id="dall" data-on="catalog"><div class="wrap"><details><summary>All {len(entries):,} names by area</summary>']
    for a in sorted(by):
        es = sorted(by[a], key=lambda e: -(e.get('stars') or 0))
        out.append(f'<h3>{esc(a)} ({len(es)})</h3><p class="dlist">' + ', '.join(f'<a href="models/{slug(e["name"])}/">{esc(e["name"])}</a>' for e in es) + '</p>')
    out.append('</details></div></section>')
    return ''.join(out)


def asset_version():
    h = hashlib.sha1()
    for f in ('directory.css', 'directory.js'):
        p = os.path.join(ROOT, 'web', 'assets', f)
        if os.path.exists(p):
            h.update(open(p, 'rb').read())
    return h.hexdigest()[:8]
