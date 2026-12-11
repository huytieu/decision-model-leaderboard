"""Jobs: /use-cases/ (job search, 64 jobs, 61 worked examples), the 14 team pages, and the "How to use this" block on /tasks/<slug>/.

build.py calls main() after routes.main(), so these pages replace the app-shell /use-cases/ route.
shop.use_page calls howto() for the job pages. Numbers come from data/tasks.json, data/usecases.json (live answers, 2026-12-10)
and data/bench-results.json. Names and links come from data/links.json through links.py.
"""
import html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout, links

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.environ.get('SITE_DIR', os.path.join(ROOT, 'site'))
BASE = os.environ.get('SITE_URL', 'https://decision.land/')
REPO = 'https://github.com/huytieu/decision-model-leaderboard'
esc = lambda s: html.escape(str(s if s is not None else ''), quote=True)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:80]
load = lambda n, d=None: json.load(open(os.path.join(ROOT, 'data', n))) if os.path.exists(os.path.join(ROOT, 'data', n)) else d

# the four models with live answers on the site: sprite column on assets/sprites.png, short name
SPRITE = {'subq-snap-1.3': (0, 'Snap'), 'typesafe/jev-1.14': (1, 'Jev'), 'google/gemini-decision-1': (2, 'Gemini'), 'openai/gpt-6-luna-decisions': (3, 'OpenAI')}
FULL = {'subq-snap-1.3': 'SubQ Snap 1.3', 'typesafe/jev-1.14': 'Jev 1.14', 'google/gemini-decision-1': 'Gemini Decision 1', 'openai/gpt-6-luna-decisions': 'GPT-6 Luna Decisions'}
PICK_KEY = {'SubQ Snap 1.3': 'subq-snap-1.3', 'Jev 1.14': 'typesafe/jev-1.14', 'Gemini Decision 1': 'google/gemini-decision-1'}

# words a person types for the same thing; each row is one idea. Used on the page by the search box.
SYN = [
    ['refund', 'return', 'rma', 'chargeback', 'reimburse', 'exchange'],
    ['review', 'rating', 'star', 'feedback', 'testimonial', 'yelp', 'tripadvisor'],
    ['fake', 'spam', 'fraud', 'scam', 'phishing', 'bogus', 'counterfeit', 'bot', 'abuse', 'suspicious'],
    ['receipt', 'invoice', 'expense', 'bill', 'bookkeeping', 'accounting', 'accountant'],
    ['category', 'categorize', 'categorise', 'classify', 'label', 'tag', 'sort', 'bucket'],
    ['alert', 'page', 'pager', 'oncall', 'incident', 'outage', 'pagerduty', 'monitoring', 'log'],
    ['duplicate', 'dupe', 'dedupe', 'repeat', 'merge', 'same'],
    ['bug', 'defect', 'issue', 'ticket', 'finding'],
    ['email', 'mail', 'message', 'inbox', 'dm', 'chat'],
    ['complaint', 'angry', 'upset', 'escalate', 'urgent', 'priority'],
    ['resume', 'cv', 'candidate', 'applicant', 'hiring', 'recruit'],
    ['moderation', 'toxic', 'harassment', 'hate', 'nsfw', 'unsafe', 'harm'],
    ['lead', 'prospect', 'enquiry', 'inquiry', 'quote'],
    ['contract', 'clause', 'nda', 'terms', 'legal', 'agreement'],
    ['noshow', 'appointment', 'booking', 'reservation', 'cancel'],
    ['route', 'routing', 'assign', 'dispatch', 'triage', 'queue'],
    ['pii', 'privacy', 'secret', 'personal', 'gdpr', 'redact'],
    ['cost', 'cheap', 'save', 'expensive', 'budget'],
    ['photo', 'image', 'picture', 'video', 'screenshot'],
    ['shop', 'store', 'ecommerce', 'shopify', 'retail', 'order'],
]
STOP = 'a an and are as at be by can do for from has have how i in is it me my of on or our that the their this to we what when which who with you your please need want find best'.split()

# 8x8 pixel icons per team: # ink, o pink, y yellow, b blue, g green
ICONS = {
    'marketing': ['......#.', '....###.', '.##.#o#.', '###.#o#.', '###.#o#.', '.##.###.', '..#..#..', '..#.....'],
    'sales': ['..####..', '.#yyyy#.', '#yy##yy#', '#y#yyyy#', '#yy##yy#', '#yyyy#y#', '.#yyyy#.', '..####..'],
    'seo': ['.####...', '#....#..', '#.bb.#..', '#.bb.#..', '#....#..', '.####o..', '.....oo.', '......oo'],
    'support': ['.######.', '#bbbbbb#', '#b#bb#b#', '#bbbbbb#', '#bbbbbb#', '.#####b#', '...#.###', '..##....'],
    'product': ['..####..', '.#yyyy#.', '#yyyyyy#', '########', '#y#yy#y#', '#y#yy#y#', '#yyyyyy#', '########'],
    'dev': ['........', '.#....#.', '#.#..#.#', '#..#.#.#', '#..#.#.#', '#.#..#.#', '.#....#.', '........'],
    'testing': ['..#..#..', '...##...', '.######.', '#gg##gg#', '#.gggg.#', '#.gggg.#', '.#gggg#.', '..#..#..'],
    'ops': ['...##...', '.#.##.#.', '..####..', '###..###', '###..###', '..####..', '.#.##.#.', '...##...'],
    'data': ['########', '#bb#bb#.', '########', '#..#..#.', '########', '#..#..#.', '########', '........'],
    'safety': ['########', '#gggggg#', '#gggggg#', '#gg##gg#', '#gg##gg#', '.#gggg#.', '..#gg#..', '...##...'],
    'finance': ['..####..', '.#gggg#.', '#gg##ggg', '#g#gggg#', '#gg##gg#', '#gggg#g#', '.#gggg#.', '..####..'],
    'hr': ['..####..', '.#oooo#.', '.#oooo#.', '..####..', '.######.', '#oooooo#', '#oooooo#', '#oooooo#'],
    'legal': ['...##...', '########', '...##...', '.#.##.#.', '#y#..#y#', '#y#..#y#', '.##..##.', '...##...'],
    'agents': ['...##...', '...##...', '.######.', '#bbbbbb#', '#b#bb#b#', '#bbbbbb#', '#b####b#', '.######.'],
}
ICON_COL = {'#': '#1d1b2e', 'o': '#ff4f7b', 'y': '#ffd23f', 'b': '#2f6fd6', 'g': '#2f9e44'}


def icon(domain, size=32):
    rows = ICONS.get(domain) or ICONS['data']
    rects = ''.join(f'<rect x="{x}" y="{y}" width="1" height="1" fill="{ICON_COL[c]}"/>' for y, r in enumerate(rows) for x, c in enumerate(r) if c in ICON_COL)
    return f'<svg class="jb-ico" width="{size}" height="{size}" viewBox="0 0 8 8" shape-rendering="crispEdges" role="img" aria-label="{esc(domain)} team icon">{rects}</svg>'


def sprite(m, base, px=32):
    k = SPRITE[m][0]
    s = px / 16
    return (f'<span class="jb-sp" role="img" aria-label="{esc(FULL[m])}" style="width:{px}px;height:{px}px;background:url({base}assets/sprites.png) no-repeat;'
            f'background-size:{int(256 * s)}px {int(64 * s)}px;background-position:-{int(k * 16 * s)}px -{int(16 * s)}px"></span>')


def human(k):
    return str(k).replace('_', ' ').replace('-', ' ').strip().capitalize()


def pct(x):
    return f'{round(float(x) * 100)}%'


def answer_of(a, q):
    """(picked option key, how sure, 0..1) from one live answer; None when the answer has no usable shape."""
    if not isinstance(a, dict):
        return None
    t = q.get('type')
    if 'p' in a:
        p = float(a['p'])
        return ('yes', p) if p >= 0.5 else ('no', 1 - p)
    if 'choice' in a:
        return str(a['choice']), float((a.get('probabilities') or {}).get(a['choice'], 0))
    if 'score' in a:
        i = max(0, min(len(q['criteria']) - 1, round(float(a['score'])))) if isinstance(q.get('criteria'), list) else round(float(a['score']))
        pr = a.get('probabilities')
        v = (pr.get(str(i)) if isinstance(pr, dict) else (pr[i] if isinstance(pr, list) and i < len(pr) else None))
        return str(i), float(v or 0)
    return None


def options_of(q):
    t, c = q.get('type'), q.get('criteria')
    if t == 'noul':
        return [('yes', 'Yes', ''), ('no', 'No', '')]
    if t == 'score' and isinstance(c, list):
        return [(str(i), str(x).capitalize(), '') for i, x in enumerate(c)]
    if isinstance(c, dict):
        return [(str(k), human(k), str(v)) for k, v in c.items()]
    return []


def card(u, base, job_slug, job_title):
    """One worked example. Reads left to right as: who (team icon), the input as it looks, the question with its options,
    what each model picked and how sure it was, the pick, the open-source alternative."""
    live = {m: r for m, r in (u.get('live') or {}).items() if m in SPRITE and r and 'error' not in r}
    inputs = ''.join(f'<div class="jb-in"><span class="jb-tab">{esc(human(k))}</span><p>{links.link_names(v, base)}</p></div>' for k, v in u['state'].items())
    qs = ''
    agree = []
    for k, q in u['questions'].items():
        opts = options_of(q)
        got = {m: answer_of((r.get('answers') or {}).get(k), q) for m, r in live.items()}
        got = {m: g for m, g in got.items() if g}
        picked = {}
        for m, (o, s) in got.items():
            picked.setdefault(o, []).append(m)
        agree.append(len({o for o, s in got.values()}) <= 1 and len(got) > 1)
        chips = ''.join(f'<li class="jb-opt{" on" if o in picked else ""}" title="{esc(d)}"><span class="jb-ol">{esc(lab)}</span>'
                        + (f'<span class="jb-who">{"".join(sprite(m, base, 24) for m in picked.get(o, []))}</span>' if o in picked else '') + '</li>'
                        for o, lab, d in opts)
        bars = ''.join(f'<li>{sprite(m, base, 24)}<span class="jb-mn">{links.name_link(SPRITE[m][1], base)}</span><span class="jb-bar" role="img" aria-label="{pct(s)} sure"><i style="width:{round(s * 100)}%"></i></span>'
                       f'<b>{pct(s)} sure</b><span class="jb-at">{esc(next((x[1] for x in opts if x[0] == o), o))}</span></li>' for m, (o, s) in got.items())
        qs += (f'<div class="jb-q"><p class="jb-qt"><span>Question</span> {esc(q["instructions"])}</p><ul class="jb-opts">{chips}</ul>'
               f'<ul class="jb-bars" aria-label="How sure each model is">{bars}</ul></div>')
    pm = PICK_KEY.get(u['pick'])
    same = all(agree) and agree
    note = ('Both models gave the same answer.' if same else 'The two models answered differently here, so check this one by hand.') if len(live) > 1 and agree else ''
    win = (f'<div class="jb-win">{sprite(pm, base, 32) if pm else icon(u["domain"], 32)}<div><span class="jb-wl">Pick for this job</span>'
           f'<b>{links.link_names(u["pick"], base)}</b></div><span class="jb-note">{esc(note)}</span></div>')
    oss = str(u.get('oss') or '')
    ol = links.link_names(oss, base)
    recs = links.names_in(oss)
    ext = ''
    if recs and recs[0]['official']:
        o = recs[0]['official']
        label = 'Hugging Face' if 'huggingface.co' in o else ('GitHub' if 'github.com' in o else 'Official page')
        ext = f' <a class="jb-ext" href="{esc(o)}" rel="noopener" target="_blank">{label}</a>'
    osshtml = f'<p class="jb-oss"><span>Open source</span> {ol}{ext}</p>'
    src = links.chip(f'{REPO}/blob/main/data/usecases.json', f'live run {u.get("run_date") or ""}'.strip(), 'Live answers from data/usecases.json')
    return (f'<article class="jb-card" id="ex-{esc(u["id"])}" data-team="{esc(u["domain"])}" data-job="{esc(job_slug)}">'
            f'<header><span class="jb-ic">{icon(u["domain"])}</span><div><span class="jb-team">{esc(u["domain_name"])}</span>'
            f'<h3>{esc(u["title"])}</h3></div></header><p class="jb-dec">{esc(u["decision"])}</p>{inputs}{qs}{win}{osshtml}'
            f'<footer><a href="{base}tasks/{esc(job_slug)}/">Job page: {esc(job_title)} &rarr;</a>{src}</footer></article>')


def norm(s):
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]', ' ', str(s).lower().replace('on-call', 'oncall').replace('no-show', 'noshow'))).strip()


def build_index(tasks, usecases, ex_job):
    ex_by_job = {}
    for u in usecases:
        ex_by_job.setdefault(ex_job[u['id']], []).append(u)
    idx = []
    aka = load('job-synonyms.json', {})
    for t in tasks:
        exs = ex_by_job.get(t['task'], [])
        extra = ' '.join(' '.join([u['title'], u['decision'], ' '.join(map(str, u['state'].values())), ' '.join(q['instructions'] for q in u['questions'].values())]) for u in exs)
        idx.append({'s': slug(t['task']), 't': t['task'], 'sec': (t.get('sector') or '').title(),
                    'a': norm(aka.get(t['task'], '')), 'k': norm(' '.join(t.get('keywords') or [])), 'x': norm(extra), 'w': norm(t['why'] + ' ' + t['task'] + ' ' + (t.get('sector') or ''))})
    return idx


SEARCH_JS = r"""
(function () {
  var D = JSON.parse(document.getElementById('jb-data').textContent), SYN = D.syn, STOP = {};
  D.stop.forEach(function (w) { STOP[w] = 1; });
  var q = document.getElementById('jb-q'), out = document.getElementById('jb-out'), jobs = document.getElementById('jb-jobs'), cards = document.getElementById('jb-cards'), msg = document.getElementById('jb-msg');
  function norm(s) { return String(s).toLowerCase().replace(/on-call/g, 'oncall').replace(/no-show/g, 'noshow').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stem(w) { if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y'; if (w.length > 4 && /(ing|ed|es)$/.test(w)) return w.replace(/(ing|ed|es)$/, ''); if (w.length > 3 && /s$/.test(w)) return w.slice(0, -1); return w; }
  function toks(s) { return norm(s).split(' ').filter(function (w) { return w && !STOP[w]; }).map(stem); }
  var group = {};
  SYN.forEach(function (g, i) { g.forEach(function (w) { (group[stem(w)] = group[stem(w)] || []).push(i); }); });
  var N = D.jobs.length, DF = {};
  D.jobs.forEach(function (j) { j.tt = toks(j.t); j.at = toks(j.a); j.as = ' ' + j.at.join(' ') + ' '; j.kt = toks(j.k); j.xt = toks(j.x); j.wt = toks(j.w); j.all = {}; j.tt.concat(j.at, j.kt, j.xt, j.wt).forEach(function (w) { j.all[w] = 1; }); for (var w in j.all) DF[w] = (DF[w] || 0) + 1; });
  function idf(w) { return Math.max(0.35, Math.log((N + 1) / ((DF[w] || 0) + 0.5))); }
  function has(arr, w) { return arr.indexOf(w) >= 0; }
  function pre(arr, w) { return w.length >= 4 && arr.some(function (a) { return a.indexOf(w) === 0 || (w.indexOf(a) === 0 && a.length >= 4); }); }
  function score(j, qt) {
    var s = 0;
    qt.forEach(function (w) {
      var own = 0;
      if (has(j.tt, w)) own = 6; else if (has(j.at, w)) own = 6; else if (has(j.kt, w)) own = 5; else if (has(j.xt, w)) own = 4; else if (has(j.wt, w)) own = 2; else if (pre(j.tt.concat(j.at, j.kt, j.xt), w)) own = 2;
      own *= idf(w);
      if (!own && group[w]) {
        group[w].forEach(function (g) { SYN[g].forEach(function (x) { var sx = stem(x); if (sx === w) return; var v = has(j.tt, sx) ? 3 : has(j.at, sx) ? 3 : has(j.kt, sx) ? 2.5 : has(j.xt, sx) ? 2 : 0; v *= idf(sx); if (v > own) own = v; }); });
      }
      s += own;
    });
    for (var i = 0; i + 1 < qt.length; i++) if (j.as.indexOf(' ' + qt[i] + ' ' + qt[i + 1] + ' ') >= 0) s += 8;
    return s;
  }
  function tri(s) { s = '  ' + norm(s) + ' '; var o = {}; for (var i = 0; i < s.length - 2; i++) o[s.substr(i, 3)] = 1; return o; }
  function sim(a, b) { var n = 0, m = 0; for (var k in a) { m++; if (b[k]) n++; } return m ? n / m : 0; }
  function run() {
    var v = q.value, qt = toks(v), res = [], near = false;
    if (!qt.length) { jobs.querySelectorAll('li').forEach(function (li) { li.hidden = false; li.style.order = ''; }); cards.querySelectorAll('.jb-card').forEach(function (c) { c.hidden = false; }); msg.hidden = true; cards.setAttribute('data-collapsed', '1'); allb.hidden = false; document.getElementById('jb-cnt').textContent = D.jobs.length + ' jobs'; return; }
    D.jobs.forEach(function (j) { var s = score(j, qt); if (s > 0) res.push([s, j]); });
    res.sort(function (a, b) { return b[0] - a[0]; });
    if (!res.length || res[0][0] < 5) {
      near = true; res = []; var tq = tri(v);
      D.jobs.forEach(function (j) { res.push([sim(tq, tri(j.t + ' ' + j.k + ' ' + j.w)), j]); });
    }
    res.sort(function (a, b) { return b[0] - a[0]; });
    var keep = {}, ord = 0, cut = near ? 0 : res[0][0] * 0.4;
    res.slice(0, near ? 3 : 15).forEach(function (r) { if (r[0] >= cut) keep[r[1].s] = ord++; });
    jobs.querySelectorAll('li').forEach(function (li) { var k = li.getAttribute('data-s'); li.hidden = !(k in keep); li.style.order = (k in keep) ? keep[k] : ''; });
    cards.querySelectorAll('.jb-card').forEach(function (c) { c.hidden = !(c.getAttribute('data-job') in keep); });
    cards.removeAttribute('data-collapsed'); allb.hidden = true;
    msg.hidden = false;
    msg.textContent = near ? 'No job matches "' + v.trim() + '". These 3 are the nearest. Try other words, or ask your agent: pick_model with your own sentence.' : Object.keys(keep).length + ' job' + (Object.keys(keep).length === 1 ? '' : 's') + ' for "' + v.trim() + '"';
    document.getElementById('jb-cnt').textContent = Object.keys(keep).length + ' of ' + D.jobs.length + ' jobs';
    if (window.track) { clearTimeout(run.t); run.t = setTimeout(function () { track('job_search', {hit: near ? 'near' : 'match'}); }, 800); }
  }
  q.addEventListener('input', run);
  document.querySelectorAll('[data-q]').forEach(function (b) { b.addEventListener('click', function () { q.value = b.getAttribute('data-q'); run(); q.focus(); }); });
  var chips = document.getElementById('jb-teams'), allb = document.getElementById('jb-all');
  cards.setAttribute('data-collapsed', '1'); allb.hidden = false;
  allb.addEventListener('click', function () { cards.removeAttribute('data-collapsed'); allb.hidden = true; });
  chips.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    chips.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    var t = b.getAttribute('data-t');
    cards.querySelectorAll('.jb-card').forEach(function (c) { c.setAttribute('data-off', t !== 'all' && c.getAttribute('data-team') !== t ? '1' : ''); });
    if (t !== 'all') { cards.removeAttribute('data-collapsed'); allb.hidden = true; } else { cards.setAttribute('data-collapsed', '1'); allb.hidden = false; }
  });
  var p = new URLSearchParams(location.search).get('q'); if (p) { q.value = p; run(); }
  var form = document.getElementById('jb-form'); form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
})();
"""

EXAMPLE_QUERIES = ['refund emails', 'fake reviews', 'receipt category', 'which alerts page on-call', 'duplicate bug reports', 'resume screening']


def job_rows(tasks, base):
    li = ''
    for t in tasks:
        s = slug(t['task'])
        pick = re.split(r',| \(| on | for | with ', t['best'])[0]
        li += (f'<li data-s="{s}"><a href="{base}tasks/{s}/"><b>{esc(t["task"])}</b><span class="jb-sec">{esc((t.get("sector") or "").title())}</span></a>'
               f'<span class="jb-pk">Pick: {links.link_names(pick, base)}</span></li>')
    return li


def teams_of(usecases):
    d = {}
    for u in usecases:
        d.setdefault((u['domain'], u['domain_name']), []).append(u)
    return d


def page_css():
    return f'<link rel="stylesheet" href="{BASE}assets/jobs.css">'


def index_page(tasks, usecases, ex_job, jt):
    idx = build_index(tasks, usecases, ex_job)
    teams = teams_of(usecases)
    chips = '<button type="button" class="btn sm" data-t="all" aria-pressed="true">All teams</button>' + ''.join(
        f'<button type="button" class="btn sm" data-t="{esc(d)}" aria-pressed="false">{esc(n)} ({len(v)})</button>' for (d, n), v in teams.items())
    cards = ''.join(card(u, BASE, slug(ex_job[u['id']]), ex_job[u['id']]).replace('class="jb-card"', 'class="jb-card jb-more"' if i >= 6 else 'class="jb-card"', 1) for i, u in enumerate(usecases))
    ex_chips = ''.join(f'<button type="button" class="jb-eq" data-q="{esc(x)}">{esc(x)}</button>' for x in EXAMPLE_QUERIES)
    data = json.dumps({'jobs': idx, 'syn': SYN, 'stop': STOP}, separators=(',', ':')).replace('</', '<\\/')
    body = f"""<h1>Find the model for your job</h1>
<p class="lede">{len(tasks)} jobs a decision model can take over, each with the model to pick and how to start. Type what you do in your own words.</p>
<form id="jb-form" class="jb-search" role="search"><label for="jb-q" class="jb-lab">Your job</label>
<input id="jb-q" type="search" autocomplete="off" placeholder="Sort refund emails, flag fake reviews, group duplicate bugs..." enterkeyhint="search">
<div class="jb-eqs">Try: {ex_chips}</div></form>
<p id="jb-msg" class="jb-msg" aria-live="polite" hidden></p>
<h2>Jobs <small id="jb-cnt">{len(tasks)} jobs</small></h2>
<ul class="jb-jobs" id="jb-jobs">{job_rows(tasks, BASE)}</ul>
<h2>Worked examples <small>{len(usecases)} examples across {len(teams)} teams, answers from a live run</small></h2>
<p class="small">Each example is a real input with the real answers two models gave. Every card links to its job page.</p>
<div class="jb-teams" id="jb-teams" role="group" aria-label="Filter by team">{chips}</div>
<div class="jb-cards" id="jb-cards">{cards}</div>
<p class="jb-allwrap"><button type="button" class="btn" id="jb-all" hidden>Show all {len(usecases)} examples</button></p>
<script type="application/json" id="jb-data">{data}</script><script>{SEARCH_JS}</script>"""
    ld = {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': 'Find the model for your job', 'description': f'{len(tasks)} jobs with the best decision model for each.'}
    return layout.doc_page('Jobs: find the decision model for your job', f'{len(tasks)} jobs, each with the decision model to pick and how to start. Search in your own words. {len(usecases)} worked examples with live answers.',
                           'use-cases/', body, ld=ld, extra_head=page_css(), base=BASE)


def team_page(d, dname, items, ex_job):
    cards = ''.join(card(u, BASE, slug(ex_job[u['id']]), ex_job[u['id']]) for u in items)
    q = f'How can {dname.lower()} teams use decision models?'
    ans = ' '.join(f"{u['title']}: {u['decision']} Recommended: {u['pick']}." for u in items)
    ld = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': ans}}]}
    body = (f'<p class="small"><a href="{BASE}use-cases/">All jobs</a> / {esc(dname)}</p><h1>Decision models for {esc(dname.lower())}</h1>'
            f'<p class="lede">{len(items)} worked examples, each run live on 2026-12-10. Every card links to its job page.</p><div class="jb-cards">{cards}</div>')
    return layout.doc_page(f'Decision models for {dname.lower()}: {len(items)} examples', ans[:300], f'use-cases/{d}/', body, ld=ld, extra_head=page_css(), md_alt=True, base=BASE)


def example_md(u, ex_job):
    return (f"## {u['title']}\n\n{u['decision']}\n\n- Model: {u['pick']}\n- Open source: {u['oss']}\n- Job page: {BASE}tasks/{slug(ex_job[u['id']])}/\n"
            f"- Request: `{json.dumps({'state': u['state'], 'questions': u['questions']})}`\n")


def main(write=None):
    tasks, usecases = load('tasks.json', []), load('usecases.json', [])
    ex_job = {k: v for k, v in load('example-jobs.json', {}).items() if not k.startswith('_')}
    titles = {t['task'] for t in tasks}
    for u in usecases:
        if ex_job.get(u['id']) not in titles:
            raise SystemExit(f"data/example-jobs.json: no job for example {u['id']}")
    if write is None:
        def write(path, text):
            fp = os.path.join(SITE, path)
            os.makedirs(os.path.dirname(fp), exist_ok=True)
            open(fp, 'w').write(text)
    write('use-cases/index.html', index_page(tasks, usecases, ex_job, None))
    for (d, dname), items in teams_of(usecases).items():
        write(f'use-cases/{d}/index.html', team_page(d, dname, items, ex_job))
        q = f'How can {dname.lower()} teams use decision models?'
        write(f'use-cases/{d}/index.md', f'# {q}\n\n' + '\n'.join(example_md(u, ex_job) for u in items))
    print(f'jobs: /use-cases/ with {len(tasks)} jobs, {len(usecases)} examples, {len(teams_of(usecases))} team pages')


# ---------- "How to use this" on /tasks/<slug>/ ----------
ENDPOINT = {  # the request shape in bench/clients.py: POST {model, state, questions} with a bearer key
    'subq-snap-1.3': ('https://api.subq.ai/v1/systemone', 'SUBQ_API_KEY', 'subq-snap-1.3'),
    'google/gemini-decision-1': ('https://openrouter.ai/api/alpha/decisions', 'OPENROUTER_API_KEY', 'google/gemini-decision-1'),
    'typesafe/jev-1.14': ('https://openrouter.ai/api/alpha/decisions', 'OPENROUTER_API_KEY', 'typesafe/jev-1.14'),
    'openai/gpt-6-luna-decisions': ('https://openrouter.ai/api/alpha/decisions', 'OPENROUTER_API_KEY', 'openai/gpt-6-luna-decisions'),
}
SNAP_PER_1M = 0.04  # USD per 1M input tokens, from data/proof.json


def model_for(best):
    if best.startswith(('SubQ Snap', 'Snap')):
        return 'subq-snap-1.3'
    if best.startswith('Gemini Decision'):
        return 'google/gemini-decision-1'
    if best.startswith('Jev'):
        return 'typesafe/jev-1.14'
    if best.startswith('GPT-6 Luna'):
        return 'openai/gpt-6-luna-decisions'
    return None


def cost_line(model, bench):
    """Cost per 1,000 calls for the model, from data/bench-results.json: Snap bills input tokens at $0.04 per 1M, others use the run's billed cost."""
    cells = [c for c in (bench or {}).get('cells', []) if c['model'] == model and c.get('n_items')]
    if not cells:
        return None
    if model == 'subq-snap-1.3':
        per = sum(c['input_tokens'] for c in cells) / sum(c['n_items'] for c in cells) * SNAP_PER_1M / 1e6
    else:
        c2 = [c for c in cells if c.get('cost_usd') is not None]
        if not c2:
            return None
        per = sum(c['cost_usd'] for c in c2) / sum(c['n_items'] for c in c2)
    return per * 1000, sum(c['n_items'] for c in cells), len(cells)


def example_state(t):
    ex = {u['id']: u for u in load('usecases.json', [])}
    for k, v in load('example-jobs.json', {}).items():
        if v == t['task'] and k in ex:
            return ex[k]
    return None


def howto(t, base, bench):
    s = slug(t['task'])
    mk = model_for(t['best'])
    key = mk or 'subq-snap-1.3'
    url, env, mid = ENDPOINT[key]
    r = t.get('recipe') or {}
    question = r.get('question') or {'type': 'noul', 'instructions': f'<your question about: {t["task"]}>'}
    ex = example_state(t)
    state = ' / '.join(map(str, ex['state'].values())) if ex else '<your item>'
    qs = {'q': question}
    thr = r.get('threshold') or ''
    prompt = (f'Use the decision-models MCP tool pick_model for this job: "{t["task"]}". '
              f'Find where my code makes this decision with a chat model, replace it with a call to the pick it returns, '
              f'ask this question: {question.get("instructions")} '
              + (f'Use this rule: {thr} ' if thr else '') + 'Below the threshold, fall back to the current model. Show me the diff before you edit anything.')
    mcp = 'claude mcp add decision-models -- npx -y decision-model-leaderboard mcp'
    py = (f'import json, os, urllib.request\n\n'
          f'body = {json.dumps({"model": mid, "state": state, "questions": qs}, indent=2, ensure_ascii=False)}\n\n'
          f'req = urllib.request.Request(\n    "{url}",\n    data=json.dumps(body).encode(),\n'
          f'    headers={{"Authorization": "Bearer " + os.environ["{env}"], "Content-Type": "application/json"}},\n)\n'
          f'answer = json.load(urllib.request.urlopen(req))["answers"]["q"]\n'
          f'print(answer)  # {"noul" if question.get("type") == "noul" else question.get("type")} answer: read it against the threshold below')
    ts = (f'const res = await fetch("{url}", {{\n  method: "POST",\n  headers: {{ Authorization: `Bearer ${{process.env.{env}}}`, "Content-Type": "application/json" }},\n'
          f'  body: JSON.stringify({json.dumps({"model": mid, "state": state, "questions": qs}, ensure_ascii=False)}),\n}});\n'
          f'const answer = (await res.json()).answers.q;\nconsole.log(answer);')
    other = ''
    if not mk:
        other = (f'<p class="small">The pick for this job, {links.sourced(t["best"], base)}, has its own interface. The snippets call {links.name_link("SubQ Snap 1.3", base)} with the same question shape, so you can compare the pick against it on your own items.</p>')
    c = cost_line(key, bench)
    cost = ''
    if c:
        per1k, n, cells = c
        cost = (f'<li><b>Cost.</b> About ${per1k:.2f} per 1,000 calls for {links.name_link(FULL[key], base)}, averaged over {n} items in {cells} public benchmark tasks '
                f'{links.chip(links.BENCH_URL, "bench", "data/bench-results.json, run 2026-12-10")}. Your items may be longer or shorter, and cost scales with their length.</li>')
    why = (f'<li><b>Why this one.</b> {links.sourced(t["why"], base)}</li>')
    noc = ('<p>The pick for this job is <b>' + links.sourced(t['best'], base) + '</b>. Start from that product instead of the decision API; see its page for setup.</p>' if not mk else
           '<p>No no-code route for this job yet. Today you need a coding agent (first tab) or a few lines of code (second tab).</p>')
    fb = (f'<p class="small">Want it checked on your own data first? <a href="{base}pricing/#private_report">Request the private arena report, $299</a>.</p>')
    tabs = (f'<section class="jb-how" id="how"><h2>How to use this</h2><ul class="jb-why">{why}{cost}</ul>{other}'
            f'<div class="jb-tabs"><input type="radio" name="hw" id="hw1" checked><label for="hw1">In my agent</label>'
            f'<input type="radio" name="hw" id="hw2"><label for="hw2">In code</label><input type="radio" name="hw" id="hw3"><label for="hw3">No code</label>'
            f'<div class="jb-pane" data-p="1"><p>Paste this into Claude Code, Cursor, Codex or any agent that has the MCP server. Install it once (<a href="{base}install/">all 9 agents</a>):</p>'
            f'<pre id="hw-mcp">{esc(mcp)}</pre><button class="copy" type="button" data-for="hw-mcp" data-ev="howto_copied" data-tab="mcp" data-product="{esc(s[:24])}">Copy</button>'
            f'<p>Then ask:</p><pre class="wrap" id="hw-prompt">{esc(prompt)}</pre><button class="copy" type="button" data-for="hw-prompt" data-ev="howto_copied" data-tab="prompt" data-product="{esc(s[:24])}">Copy</button></div>'
            f'<div class="jb-pane" data-p="2"><p>One POST with the item and the question. The request shape is the one our benchmark uses (<code>bench/clients.py</code>). {("Get a key from " + links.name_link("SubQ" if env == "SUBQ_API_KEY" else "OpenRouter", base) + ", then set <code>" + env + "</code>.")}</p>'
            f'<h3>Python</h3><pre id="hw-py">{esc(py)}</pre><button class="copy" type="button" data-for="hw-py" data-ev="howto_copied" data-tab="python" data-product="{esc(s[:24])}">Copy</button>'
            f'<h3>TypeScript</h3><pre id="hw-ts">{esc(ts)}</pre><button class="copy" type="button" data-for="hw-ts" data-ev="howto_copied" data-tab="ts" data-product="{esc(s[:24])}">Copy</button>'
            f'<p class="small">Then act on the answer: {links.link_names(thr, base) if thr else "choose a threshold on your own items."}</p></div>'
            f'<div class="jb-pane" data-p="3">{noc}</div></div>{fb}</section>')
    return tabs
