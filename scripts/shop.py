"""Pricing, request board, bounty board, /use/<task>/ and /area/<area>/ pages, offers.json.

Called from build.py. Every page is static HTML readable without JS; JS only adds click counting
(web/assets/track.js), copy buttons and the live issue lists. Offers come from data/offers.json.
"""
import html, json, os, re, sys, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout, links, jobs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = 'huytieu/decision-model-leaderboard'
EMAIL = 'hello@decision.land'
esc = lambda s: html.escape(str(s if s is not None else ''), quote=True)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:80]
FONTS = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&family=Press+Start+2P&family=Silkscreen:wght@400;700&display=swap'


def offers():
    return json.load(open(os.path.join(ROOT, 'data', 'offers.json')))


def issue_url(template, title, fields=None):
    q = {'template': template, 'title': title}
    q.update({k: v for k, v in (fields or {}).items() if v})
    return f'https://github.com/{REPO}/issues/new?' + urllib.parse.urlencode(q)


def request_link(o):
    """Prefilled request: a private mailto for offers marked private, else a GitHub issue (own form, or the waitlist form)."""
    if o.get('private'):
        return mailto(o)
    if o['template'] == 'waitlist.yml':
        return issue_url('waitlist.yml', f"Waitlist: {o['name']}", {'product': o['name']})
    return issue_url(o['template'], f"{o['name']}: ")


def mailto(o):
    q = {'subject': f"decision.land: {o['name']}"}
    if o.get('mail_body'):
        q['body'] = o['mail_body']
    return f"mailto:{EMAIL}?" + urllib.parse.urlencode(q, quote_via=urllib.parse.quote)


def price_text(o):
    p = o['price_usd']
    if isinstance(p, (int, float)):
        return f'${p:,}', o['billing']
    if p == 'poster sets':
        return 'You set it', o['billing']
    return '$' + str(p).replace('-', ' to $'), o['billing']


def shell(base, title, desc, path, body, extra_head=''):
    """Light page template; the header, footer and head tags live in layout.py."""
    return layout.doc_page(title, desc, path, body, extra_head=extra_head, base=base)


FAKE_DOOR_JS = """<script>
document.addEventListener('click', function (ev) {
  var a = ev.target.closest && ev.target.closest('a.buy');
  if (!a) return;
  ev.preventDefault();
  var id = a.getAttribute('data-offer');
  if (window.track) track('price_click', {product: id});
  var p = document.getElementById('nl-' + id);
  if (p) { p.hidden = false; p.querySelector('a').focus(); }
});
</script>"""


def offer_card(o, base):
    price, billing = price_text(o)
    lis = ''.join(f'<li>{esc(x)}</li>' for x in o.get('includes', []))
    extra = ''
    if o.get('adds_over_free'):
        extra += f'<p class="plus">{esc(o["adds_over_free"])}</p>'
    if o.get('sample'):
        extra += f'<p><a href="{esc(o["sample"])}">See a sample report</a></p>'
    if o.get('board'):
        extra += f'<p><a href="{esc(o["board"])}">Open board</a></p>'
    flag = ' flag' if o.get('flagship') else ''
    tag = '<span class="tag">Flagship</span> ' if o.get('flagship') else ''
    req = request_link(o)
    label = 'Post a bounty' if o['id'] == 'bounty' else ('Get it first' if o['template'] == 'waitlist.yml' else 'Request it')
    if o.get('checkout_url'):  # live checkout: count the click, then go straight to the payment page
        return f"""<section class="offer{' flag' if o.get('flagship') else ''}" id="{o['id']}"><div class="top"><h3>{esc(o['name'])}</h3>
<div class="price">{esc(price)} <small>{esc(billing)}</small></div></div>
<p>{esc(o['summary'])}</p><ul>{''.join(f'<li>{esc(x)}</li>' for x in o.get('includes', []))}</ul>
<div class="btns"><a class="btn primary" data-track="price_click" data-product="{o['id']}" href="{esc(o['checkout_url'])}">Buy now, {esc(price)}</a></div>
<p class="small">{esc(o.get('checkout', ''))} Prefer to ask first? <a href="{esc(req)}">Open an issue</a> or <a href="{esc(mailto(o))}">email</a>.</p></section>"""
    note = ('Not live yet. Leave your email or open an issue to get it first.' if not o.get('live')
            else 'The poster pays the contributor directly. This site holds no money. Open the form to post one.')
    return f"""<section class="offer{flag}" id="{o['id']}"><div class="top"><h3>{tag}{esc(o['name'])}</h3>
<div class="price">{esc(price)} <small>{esc(billing)}</small></div></div>
<p>{esc(o['summary'])}</p><ul>{lis}</ul>{extra}
<div class="btns"><a class="btn primary buy" data-offer="{o['id']}" href="{esc(req)}">{esc(label)}, {esc(price)}</a></div>
<div class="notlive" id="nl-{o['id']}" hidden><p><b>{esc(note)}</b></p>
<div class="btns"><a class="btn y" data-track="waitlist" data-product="{o['id']}" href="{esc(req)}">Open an issue</a>
<a class="btn" data-track="waitlist" data-product="{o['id']}-email" href="{esc(mailto(o))}">Email {EMAIL}</a></div></div></section>"""


def tier_card(o, status, body, button, extra=''):
    price, billing = price_text(o)
    return (f'<section class="tier" id="{o["id"]}"><div class="status">{esc(status)}</div><h2>{esc(o["name"])}</h2>'
            f'<div class="price">{esc(price)} <small>{esc(billing)}</small></div>{body}<div class="btns">{button}</div>{extra}</section>')


def free_card(base):
    return ('<section class="tier" id="free"><div class="status">Free</div><h2>Free</h2><div class="price">$0 <small>always</small></div>'
            '<p>The MCP server, the CLI, the directory, the leaderboard and a free listing for your project.</p>'
            '<p class="who">For anyone picking a model or listing a project.</p>'
            f'<div class="btns"><a class="btn" data-track="price_click" data-product="listing_free" href="{base}list/">List your project</a></div></section>')


def small_card(o, who, body, button):
    price, billing = price_text(o)
    return (f'<section class="tier" id="{o["id"]}"><div class="status">{esc(who[0])}</div><h2>{esc(o["name"])}</h2>'
            f'<div class="price">{esc(price)} <small>{esc(billing)}</small></div><p>{body}</p><p class="who">{esc(who[1])}</p><div class="btns">{button}</div></section>')


def pricing_page(base):
    of = offers()
    by = {o['id']: o for o in of['offers']}
    fnd, arena, pack = by['founder'], by['my_arena'], by['recipe_pack']
    c1 = free_card(base)
    c2 = small_card(fnd, ('Live', 'For fans who want their name on the Hall of Fame.'),
        'Your name in the Hall of Fame, a custom knight color and early access to new seasons. Cosmetic only.',
        f'<a class="btn primary" data-track="price_click" data-product="founder" href="{esc(fnd["checkout_url"])}">Buy, $15</a>')
    c3 = small_card(arena, ('Waitlist', 'For anyone who wants the pick for their own task.'),
        'Paste 10 to 50 of your items. Every decision model battles on them and you get a result card.',
        f'<a class="btn out" data-track="waitlist" data-product="my_arena" href="{esc(request_link(arena))}">Join the waitlist</a>')
    c4 = small_card(pack, ('Waitlist', 'For builders who want tested recipes to copy.'),
        '100 decision recipes as a Claude and Codex skill: question wording, thresholds and the model pick.',
        f'<a class="btn out" data-track="waitlist" data-product="recipe_pack" href="{esc(request_link(pack))}">Join the waitlist</a>')
    body = f"""<h1>Pricing</h1>
<p class="lede">Most of decision.land is free. Results are published win or lose, and money never changes rank or picks. <a href="https://github.com/{REPO}/blob/main/SPONSORS.md">Read the policy</a>.</p>
<div class="tiers four">{c1}{c2}{c3}{c4}</div>
<p class="small teamline"><a data-track="price_click" data-product="teams" href="{base}teams/">Teams and vendors: private reports, sponsored runs and placements &rarr;</a></p>"""
    return shell(base, 'Pricing | decision.land', 'Free MCP, CLI, directory and leaderboard, plus a $15 Founder Knight. Teams and vendors have private reports, sponsored runs and placements.', 'pricing/', body)


def teams_page(base):
    of = offers()
    by = {o['id']: o for o in of['offers']}
    mt = lambda o, label, sub=None: f'<a class="btn primary" data-track="price_click" data-product="{o["id"]}" href="{esc(mailto({**o, "name": sub or o["name"]}))}">{label}</a>'
    rep, run, feat, ads_, battle, fast, bounty = (by[k] for k in ('private_report', 'sponsor_run', 'featured_slot', 'ad_slot', 'battle_request', 'fast_listing', 'bounty'))
    cards = [
        tier_card(rep, 'Private, by email', '<p>Send 100 to 500 labelled items. Every available decision model runs on them. You get the pick, threshold, cost and calibration. Your data is deleted after.</p>',
                  mt(rep, 'Request a report'), f'<p class="small"><a href="{base}sponsor/sample-report/">See a sample report</a></p>'),
        tier_card(run, 'Private, by email', '<p>For decision-model vendors. Your model joins the next season within 7 days and runs on every battle in public, win or lose.</p>', mt(run, 'Request a run')),
        tier_card(feat, 'By email, invoiced', '<p>One of 3 rotating Sponsored slots at the top of the directory, on the home page and on /catalog/. Labelled Sponsored, never on picks.</p>',
                  mt(feat, 'Book a slot')),
        tier_card({**ads_, 'name': 'In-world ads'}, 'By email, invoiced', f'<p>Posters, shelves, signs and windows in the office and on Main Street. Always labelled Sponsored.</p>',
                  mt({**ads_, 'name': 'In-world ads'}, 'Book an ad'), f'<p class="small"><a href="{base}advertise/">See the slots and traffic</a></p>'),
        tier_card(battle, 'By email', '<p>Your use case becomes a public Arena battle next season. Results are published win or lose.</p>', mt(battle, 'Request a battle')),
        tier_card(fast, 'By email', '<p>Review within 48 hours plus a New this week slot. The free listing takes up to 7 days.</p>', mt(fast, 'Request Fast-track'),
                  f'<p class="small"><a href="{base}list/">Free listing instead</a></p>'),
        tier_card({**bounty, 'billing': 'per bounty'}, 'Public board', '<p>Pay a contributor for work you want. You set the amount and pay them directly; this site holds no money.</p>',
                  f'<a class="btn" data-track="price_click" data-product="bounty" href="{base}requests/#bounties">Open the bounty board</a>'),
    ]
    body = f"""<h1>For teams and vendors</h1>
<p class="lede">Private reports, sponsored runs and paid placements. Paid placements are booked by email and invoiced. Nothing is charged until you agree. Results stay win or lose, and money never changes rank, picks, items or wording. <a href="https://github.com/{REPO}/blob/main/SPONSORS.md">Read the policy</a>.</p>
<div class="tiers teams">{''.join(cards)}</div>
<p class="small">Questions: <a href="mailto:{EMAIL}">{EMAIL}</a>. Self-serve items are on <a href="{base}pricing/">Pricing</a>. For agents: <a href="{base}.well-known/offers.json">/.well-known/offers.json</a>.</p>"""
    return shell(base, 'For teams and vendors | decision.land', 'Private arena reports ($299), sponsored runs ($750), directory and in-world placements, battle requests and bounties. Booked by email and invoiced.', 'teams/', body)


BOARD_JS = """<script>
(function () {
  var REPO = '%s';
  function load(el) {
    var label = el.getAttribute('data-label'), empty = el.getAttribute('data-empty') || '';
    fetch('https://api.github.com/repos/' + REPO + '/issues?state=open&per_page=100&labels=' + encodeURIComponent(label))
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        rows = rows.filter(function (i) { return !i.pull_request; });
        if (!rows.length) { el.innerHTML = empty; return; }
        rows.sort(function (a, b) { return (b.reactions['+1'] || 0) - (a.reactions['+1'] || 0); });
        var ol = document.createElement('ol'); ol.className = 'board';
        rows.forEach(function (i) {
          var li = document.createElement('li'), v = document.createElement('span'), a = document.createElement('a');
          v.className = 'votes'; v.textContent = (i.reactions['+1'] || 0) + ' votes';
          a.href = i.html_url; a.textContent = i.title;
          li.appendChild(v); li.appendChild(a);
          var m = /###\\s*Amount[^\\n]*\\n+\\s*([^\\n]+)/i.exec(i.body || '');
          if (label === 'bounty' && m) { var b = document.createElement('b'); b.textContent = ' ' + m[1]; li.appendChild(b); }
          ol.appendChild(li);
        });
        el.innerHTML = ''; el.appendChild(ol);
      }).catch(function () {});
  }
  Array.prototype.forEach.call(document.querySelectorAll('.live[data-label]'), load);
  var tabs = document.querySelectorAll('[data-tab-link]');
  function show() {
    var h = location.hash === '#bounties' ? 'bounties' : 'requests';
    Array.prototype.forEach.call(document.querySelectorAll('section[data-tab]'), function (s) { s.hidden = s.getAttribute('data-tab') !== h; });
    Array.prototype.forEach.call(tabs, function (t) { t.setAttribute('aria-current', t.getAttribute('data-tab-link') === h ? 'page' : 'false'); });
  }
  if (tabs.length) { document.documentElement.className += ' tabs-js'; show(); addEventListener('hashchange', show); }
})();
</script>""" % REPO


def board_section(tab, title, lede, label, form, form_label, offer_id, empty):
    of = {o['id']: o for o in offers()['offers']}[offer_id]
    gh = f'https://github.com/{REPO}/issues?q=' + urllib.parse.quote(f'is:issue is:open label:{label} sort:reactions-+1-desc')
    form_url = esc(issue_url(form, of['name'] + ': '))
    return f"""<section data-tab="{tab}" id="{tab}"><h2>{esc(title)}</h2><p class="lede">{lede}</p>
<div class="btns"><a class="btn primary" data-track="price_click" data-product="{offer_id}" href="{form_url}">{esc(form_label)}</a>
<a class="btn" href="{esc(gh)}">All open items on GitHub</a></div>
<div id="live-{tab}" class="live" data-label="{label}" data-empty="{esc(empty.replace('FORM', form_url))}"><p>The list loads from GitHub. Without JavaScript, use <a href="{esc(gh)}">the GitHub list</a>, sorted by thumbs-up votes.</p></div></section>"""


def requests_page(base):
    """One board for battle requests and bounties (the old /bounties/ redirects to #bounties)."""
    req = board_section('requests', 'Battle requests',
        'Battles people asked for. A <a href="/teams/#battle_request">battle request</a> ($99) adds your use case as a public Arena battle next season. Vote for the ones you want with a thumbs-up on the issue.',
        'battle-request', 'battle-request.yml', 'Request a battle, $99', 'battle_request',
        '<p>No open requests yet. <a href="FORM">Ask for the first battle</a>.</p>')
    bnt = board_section('bounties', 'Bounties',
        'Post a bounty on a benchmark or integration you want. You set the amount and pay the contributor yourself when the work merges. This site takes no cut and holds no money.',
        'bounty', 'bounty.yml', 'Post a bounty', 'bounty',
        '<p>No open bounties yet. <a href="FORM">Post the first one</a>.</p>')
    body = f"""<h1>Requests and bounties</h1>
<p class="tablinks"><a data-tab-link="requests" href="#requests">Requests</a> <a data-tab-link="bounties" href="#bounties">Bounties</a></p>
{req}{bnt}
<p class="small">Vote with a thumbs-up reaction on the issue. The most-voted items go first. Pricing: <a href="{base}pricing/">all offers</a>.</p>{BOARD_JS}"""
    return shell(base, 'Requests and bounties | decision.land', 'Battles people asked for and bounties on benchmarks and integrations, in one board. Vote with a thumbs-up.', 'requests/', body)


INSTALL = [
    ('claude-code', 'Claude Code', 'claude mcp add decision-models -- npx -y decision-model-leaderboard mcp'),
    ('codex', 'Codex', 'codex mcp add decision-models -- npx -y decision-model-leaderboard mcp'),
    ('cursor', 'Cursor', '{"mcpServers":{"decision-models":{"command":"npx","args":["-y","decision-model-leaderboard","mcp"]}}}'),
    ('gemini', 'Gemini CLI', 'gemini extensions install https://github.com/huytieu/decision-model-leaderboard'),
]
COPY_JS = """<script>
document.addEventListener('click', function (ev) {
  var b = ev.target.closest && ev.target.closest('button.copy');
  if (!b) return;
  var t = document.getElementById(b.getAttribute('data-for')).textContent;
  (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { b.textContent = 'Copied'; }).catch(function () {});
  if (window.track) track(b.getAttribute('data-ev') || 'install_copied', {tab: b.getAttribute('data-tab'), product: b.getAttribute('data-product')});
});
</script>"""

BENCH_FOR = [('moderation', 'safety'), ('preference', 'preference'), ('claim', 'nli'), ('ordinal', 'ordinal'), ('sentiment', 'sentiment')]
NAMES = {'subq-snap-1.3': 'SubQ Snap 1.3', 'typesafe/jev-1.14': 'TypeSafe Jev 1.14', 'google/gemini-decision-1': 'Gemini Decision 1', 'openai/gpt-6-luna-decisions': 'GPT-6 Luna Decisions'}


def install_block(task_name, curl_body):
    out = '<h2>Give this to your agent</h2>'
    for k, name, cmd in INSTALL + [('curl', 'curl', curl_body)]:
        out += (f'<details><summary>{esc(name)}</summary><pre id="i-{k}">{esc(cmd)}</pre>'
                f'<button class="copy" type="button" data-for="i-{k}" data-tab="{k}">Copy</button></details>')
    return out


SIZE = {'smb': 'small businesses', 'enterprise': 'large companies', 'any': 'businesses of any size'}


BASE_FOR_LINKS = os.environ.get('SITE_URL', 'https://decision.land/')


def recipe_html(t):
    r = t.get('recipe')
    if not r:
        return ''
    note = '<p class="small">Question type <code>noul</code> is a yes/no check: it returns the probability of yes.</p>' if (r.get('question') or {}).get('type') == 'noul' else ''
    return ('<h2>Recipe</h2>' + note + '<div class=tbl><table>'
            f"<tr><th>Question</th><td><pre>{esc(json.dumps(r.get('question'), indent=1))}</pre></td></tr>"
            f"<tr><th>Threshold</th><td>{links.link_names(r.get('threshold'), BASE_FOR_LINKS)}</td></tr><tr><th>Cascade</th><td>{links.link_names(r.get('cascade'), BASE_FOR_LINKS)}</td></tr></table></div>")


def wild_html(t):
    w = t.get('seen_in_wild') or []
    if not w:
        return ''
    return ('<h2>Seen in the wild</h2><p class="small">Projects from the catalog that make this decision. Patterns come from their catalog entries and READMEs, sorted by a decision-model pass and checked by hand.</p><ul>'
            + ''.join(f"<li><a href=\"{esc(x['url'])}\" rel=nofollow>{esc(x['name'])}</a>: {links.link_names(x['how'], BASE_FOR_LINKS)}</li>" for x in w) + '</ul>')


def usecase_md(t):
    out = ''
    r = t.get('recipe')
    if r:
        out += f"\n## Recipe\n\n- Question: `{json.dumps(r.get('question'))}`\n- Threshold: {r.get('threshold')}\n- Cascade: {r.get('cascade')}\n"
    if t.get('seen_in_wild'):
        out += '\n## Seen in the wild\n\n' + ''.join(f"- [{x['name']}]({x['url']}): {x['how']}\n" for x in t['seen_in_wild'])
    return out


def use_page(base, t, bench):
    s = slug(t['task'])
    path = f'tasks/{s}/'
    bt = next((b for k, b in BENCH_FOR if k in t['task'].lower()), None)
    rows = ''
    if bt and bench:
        cells = sorted([c for c in bench.get('cells', []) if c['task'] == bt], key=lambda c: -(c.get('accuracy') or 0))
        f = lambda x, d=3: '-' if x is None else f'{x:.{d}f}'
        rows = ''.join(f"<tr><td>{links.name_link(NAMES.get(c['model'], c['model']), base)}</td><td>{f(c.get('accuracy'))}</td><td>{f(c.get('brier'))}</td><td>{f(c.get('ece10'))}</td><td>{f(c.get('p50_s'), 2)}</td></tr>" for c in cells)
        rows = (f"<h2>Numbers</h2><p>Benchmark task <code>{bt}</code>, 60 public items, run 2026-12-10. Higher accuracy is better; lower Brier and ECE are better.</p>"
                f"<div class=tbl><table><tr><th>Model</th><th>Accuracy</th><th>Brier</th><th>ECE</th><th>p50 s</th></tr>{rows}</table></div>")
    duel_file = os.path.join(ROOT, 'web', 'assets', 'duels', s + '.gif')
    duel = (f'<img src="{base}assets/duels/{s}.gif" alt="Duel replay for {esc(t["task"])}" loading="lazy">' if os.path.exists(duel_file)
            else f'<p>Duel replay for this task: watch the battles in the <a href="{base}#arena" data-track="duel_watched" data-product="{s}">Arena</a>.</p>')
    rq = (t.get('recipe') or {}).get('question')
    req = {'model': 'google/gemini-decision-1', 'state': '<your item>', 'questions': {'q': rq or {'type': 'noul', 'instructions': f'<your question about: {t["task"]}>'}}}
    curl = ("curl https://openrouter.ai/api/alpha/decisions -H \"Authorization: Bearer $OPENROUTER_API_KEY\" "
            "-H 'Content-Type: application/json' -d '" + json.dumps(req) + "'")
    q = f"Best decision model for {t['task'].lower()}"
    body = f"""<h1>{esc(q)}</h1>
<div class="pick"><div class="k">Pick</div><div class="v">{links.sourced(t['best'], base)}</div>
<div class="k">Runner-up</div><div>{links.sourced(t['runner_up'], base)}</div><div class="k">Open source</div><div>{links.sourced(t['oss'], base)}</div>
{f'<div class="k">Who runs it</div><div>{esc(t["sector"])}, {SIZE.get(t.get("business_size"), "")}</div>' if t.get('sector') else ''}<p class="small">{'Measured on this benchmark.' if t.get('measured') else 'From vendor docs and public benchmarks; not yet measured here.'}</p>
<div class="btns"><a class="btn primary" href="#how">How to use this</a><a class="btn" href="{base}#arena" data-track="duel_watched" data-product="{s}">Watch the duel</a>
<a class="btn" href="{base}pricing/#my_arena" data-track="price_click" data-product="my_arena">Run on my data, $4</a></div></div>
{jobs.howto(t, base, bench)}
<div class="proof">Last run 2026-12-10. 60 public items per battle. Results published win or lose.</div>
{recipe_html(t)}{wild_html(t)}{rows}<h2>Duel</h2><div class="duel">{duel}</div>
<h2>Run it on your own items</h2><p><a href="{base}pricing/#my_arena">My Arena</a>: paste 10 to 50 of your items and every decision model battles on them, $4. Or ask from the terminal: <code>npx -y decision-model-leaderboard pick "{esc(t['task'].lower())}"</code></p>
{COPY_JS}"""
    ld = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': f'What is the best decision model for {t["task"].lower()}?',
          'acceptedAnswer': {'@type': 'Answer', 'text': f"{t['best']}. Runner-up: {t['runner_up']}. Open source: {t['oss']}. {t['why']}"}}]}
    head = '<script type="application/ld+json">' + json.dumps(ld).replace('</', '<\\/') + '</script>'
    md = f"# {q}\n\n" + (f"- Sector: {t['sector']} ({SIZE.get(t.get('business_size'), '')})\n" if t.get('sector') else '') + f"- Pick: {t['best']}\n- Runner-up: {t['runner_up']}\n- Open source: {t['oss']}\n- Why: {t['why']}\n- Run on your own items: {base}pricing/#my_arena\n" + usecase_md(t)
    return path, shell(base, f'{q} | decision.land', f"{t['best']}. {t['why']}", path, body, head + f'<link rel="stylesheet" href="{base}assets/jobs.css">'), md


def area_page(base, area, items):
    s = slug(area)
    path = f'area/{s}/'
    items = sorted(items, key=lambda e: -(e.get('stars') or 0))
    rows = ''
    for i, e in enumerate(items):
        ms = slug(e['name'])
        badge = f'[![Listed on decision.land](https://img.shields.io/badge/decision.land-listed-ff4f7b?style=flat-square)]({base}models/{ms}/)'
        rows += (f"<tr><td><a href=\"{base}models/{ms}/\">{esc(e['name'])}</a><div class=small>{esc(str(e.get('what', ''))[:160])}</div></td>"
                 f"<td>{esc(e.get('stars') or '')}</td><td><details><summary>Badge</summary><pre id=\"b{i}\">{esc(badge)}</pre>"
                 f"<button class=\"copy\" type=\"button\" data-for=\"b{i}\" data-ev=\"badge_copied\" data-product=\"{esc(ms[:24])}\">Copy</button></details></td></tr>")
    body = (f"<h1>{esc(area)}</h1><p class=lede>{len(items)} projects, sorted by GitHub stars. Listed projects can add the badge to their README.</p>"
            f"<div class=tbl><table><tr><th>Project</th><th>Stars</th><th>Badge</th></tr>{rows}</table></div>"
            f"<p>Missing a project? <a href=\"https://github.com/{REPO}/issues/new?template=add-entry.yml\">Add it for free</a>, or use the <a href=\"{base}teams/#fast_listing\">48-hour fast track</a>.</p>{COPY_JS}")
    md = f'# {area}\n\n' + '\n'.join(f"- [{e['name']}]({base}models/{slug(e['name'])}/index.md): {str(e.get('what', ''))[:140]}" for e in items) + '\n'
    return path, shell(base, f'{area}: {len(items)} decision-model projects | decision.land', f'{len(items)} projects in {area}.', path, body), md


def traffic():
    """Visits and picks from the track.js counters, GitHub stars and npm downloads. Any failure gives None."""
    import urllib.request
    def get(url, key, headers=None):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'decision-land-build', **(headers or {})})
            with urllib.request.urlopen(req, timeout=10) as r:
                return json.loads(r.read()).get(key)
        except Exception:
            return None
    gh = {'Authorization': 'Bearer ' + os.environ['GITHUB_TOKEN']} if os.environ.get('GITHUB_TOKEN') else None
    ab = 'https://abacus.jasoncameron.dev/get/decision-land/'
    return {'visits': get(ab + 'visit.all.all', 'value'), 'picks': get(ab + 'pick_shown.all.all', 'value'),
            'stars': get(f'https://api.github.com/repos/{REPO}', 'stargazers_count', gh),
            'npm_week': get('https://api.npmjs.org/downloads/point/last-week/decision-model-leaderboard', 'downloads'),
            'since': '2026-12-10'}


MOCK = {  # pixel mockups, 4x scale: (width, height, frame colour, label)
    'lobby_screen': (256, 128, '#1d1b2e', 'LOBBY SCREEN'), 'main_street_billboard': (384, 128, '#7a4b22', 'BILLBOARD'),
    'floor_sign': (192, 64, '#2f6fd6', 'FLOOR SIGN'), 'room_poster': (128, 192, '#a8235a', 'POSTER'),
    'room_shelf': (192, 96, '#7a4b22', 'SHELF'), 'shop_window': (192, 128, '#2f9e44', 'SHOP WINDOW')}
KIND = {
    'room_shelf': ('Room shelf featured spot', 'One box on the shelf of a room, first in line, with your label. The room is the catalog area your tool belongs to.'),
    'room_poster': ('Room poster', 'A poster on the wall of one room. Visitors read it while they browse that area.'),
    'floor_sign': ('Floor sign', 'The sign by the stairs on one floor. Every visitor to that floor passes it.'),
    'lobby_screen': ('Lobby screen', 'The screen in the office lobby. Every visitor who enters the building sees it.'),
    'main_street_billboard': ('Main Street billboard', 'A billboard on Main Street, the road from the spawn point to the office.'),
    'shop_window': ('Shop window', 'A window display in one Main Street shop.')}


def mock_svg(kind):
    w, h, frame, label = MOCK[kind]
    inner = f'<rect x="8" y="8" width="{w - 16}" height="{h - 16}" fill="#ffe7a8"/>'
    if kind == 'room_shelf':
        inner = (f'<rect x="8" y="{h - 28}" width="{w - 16}" height="12" fill="#b07a42"/>'
                 + ''.join(f'<rect x="{16 + i * 36}" y="{h - 60}" width="28" height="32" fill="{c}"/>' for i, c in enumerate(['#c9cde0', '#ff4f7b', '#c9cde0', '#c9cde0', '#c9cde0']))
                 + f'<rect x="48" y="{h - 64}" width="36" height="40" fill="none" stroke="#ffd23f" stroke-width="4"/>')
    text = '' if kind == 'room_shelf' else f'<text x="{w / 2}" y="{h / 2 + 6}" text-anchor="middle" font-family="Silkscreen,monospace" font-size="{18 if w > 150 else 12}" fill="#1d1b2e">YOUR TOOL HERE</text>'
    tag = f'<rect x="{w - 92}" y="0" width="92" height="18" fill="#1d1b2e"/><text x="{w - 46}" y="13" text-anchor="middle" font-family="Silkscreen,monospace" font-size="10" fill="#f6f9ff">SPONSORED</text>'
    return (f'<svg viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-label="{label} mockup" shape-rendering="crispEdges" style="max-width:100%;height:auto">'
            f'<rect width="{w}" height="{h}" fill="{frame}"/>{inner}{text}{tag}</svg>')


def advertise_page(base, ads, t):
    by = {}
    for sl in ads['slots']:
        by.setdefault(sl['kind'], []).append(sl)
    order = ['room_shelf', 'room_poster', 'floor_sign', 'lobby_screen', 'main_street_billboard', 'shop_window']
    cards = []
    for k in order:
        sl = by.get(k, [])
        if not sl: continue
        name, what = KIND[k]
        book = mailto({'name': f'Ad booking {sl[0]["id"]}'})
        cards.append(f'<section class="offer" id="{k}"><div class="top"><h3>{esc(name)}</h3><div class="price">${sl[0]["price_usd_month"]} <small>per month</small></div></div>'
                  f'<p>{esc(what)}</p><div class="duel" style="background:#f6f9ff">{mock_svg(k)}</div>'
                  f'<p class="small">Creative: {esc(sl[0]["size"])}.</p>'
                  f'<div class="btns"><a class="btn primary" data-track="waitlist" data-product="ad_{k}" href="{esc(book)}">Book a {esc(name.lower())}, ${sl[0]["price_usd_month"]}/mo</a></div></section>')
    feat = (f'<section class="offer flag" id="featured"><div class="top"><h3>Featured in the directory</h3><div class="price">$49 <small>per month</small></div></div>'
            f'<p>One of 3 slots in the Sponsored row at the top of the directory, on the home page and on /catalog/. Slots rotate.</p>'
            f'<div class="btns"><a class="btn primary" data-track="waitlist" data-product="ad_featured" href="{base}teams/#featured_slot">Book a featured slot, $49/mo</a></div></section>')
    cards.insert(0, feat)
    v, p, st, npm = t.get('visits'), t.get('picks'), t.get('stars'), t.get('npm_week')
    num = lambda x: 'not available' if x is None else f'{x:,}'
    small = (v or 0) < 5000
    traffic_html = (f"<p>{'New site, numbers are small. ' if small else ''}Counts at the last build, counted from {t['since']}:</p>"
                    f"<div class=tbl><table><tr><th>Measure</th><th>Count</th></tr><tr><td>Page visits (all pages)</td><td>{num(v)}</td></tr>"
                    f"<tr><td>Picks shown</td><td>{num(p)}</td></tr><tr><td>GitHub stars</td><td>{num(st)}</td></tr>"
                    f"<tr><td>npm downloads, last 7 days</td><td>{num(npm)}</td></tr></table></div>"
                    f"<p class=small>Visits come from public no-cookie counters, so they include bots that run JavaScript. We do not sell impressions: the price is per month, whatever the traffic.</p>")
    rules = ''.join(f'<li>{esc(r)}</li>' for r in ads['rules'])
    body = f"""<h1>Advertise</h1>
<div class="offer flag"><h2>Just want your project listed?</h2><p>Listing in the directory is free and reviewed within 7 days. Ads are for a place at the top.</p>
<div class="btns"><a class="btn primary" href="{base}list/">List your project, free</a></div></div>
<p class="lede">Rent a Sponsored place in the directory, or a sign, poster, shelf or window in the office building and on Main Street, where visitors look for the right decision model for a job.</p>
<div class="proof">Paid placements are booked by email and invoiced: use the button on any slot, or email <a href="mailto:{layout.CONTACT}?subject=decision.land%20ad">{layout.CONTACT}</a>. Decision Land replies with an invoice before the slot goes live, billed monthly. All paid offers are on <a href="{base}teams/">For teams and vendors</a>. {esc(ads['launch_offer'])} Sponsored slots never touch picks, results or rankings.</div>
<h2>Slots</h2><div class="cols"><div>{''.join(cards[0::2])}</div><div>{''.join(cards[1::2])}</div></div>
<h2>Rules</h2><ul>{rules}</ul>
<p>Empty slots show a house ad, "Your tool here", that links to this page.</p>
<h2>Traffic</h2>{traffic_html}
<p class="small">Slot ids and status, machine-readable: <a href="{base}ads.json">/ads.json</a>. Agents can book with the MCP tool <code>request_service</code>, type <code>ad_slot</code>.</p>"""
    return shell(base, 'Advertise | decision.land', 'A Sponsored place in the directory ($49 a month) or a sign, poster or shelf in the office, from $29 a month. Always labelled, never on picks or results.', 'advertise/', body)


def llms_lines(base):
    of = offers()
    out = ['', '## Offers (request-only, no payment taken online yet)', '',
           f"Machine-readable: {base}.well-known/offers.json. MCP tool: `request_service` returns a prefilled request URL, price and payment note. Pricing page: {base}pricing/. Teams and vendors page (private report, sponsored run, placements; booked by email and invoiced): {base}teams/. Results are published win or lose; money never changes rank or picks.", '']
    for o in of['offers']:
        p, b = price_text(o)
        buy = f" Buy: {o['checkout_url']}" if o.get('checkout_url') else ''
        out.append(f"- {o['name']} (`{o['type']}`), {p} {b}: {o['summary']}{buy} Request: {request_link(o)}")
    return out


def build(site, base, entries, tasks, bench, write):
    """Write pages under site/, return the new URLs for the sitemap."""
    of = offers()
    write('.well-known/offers.json', json.dumps({**of, 'offers': [{**o, 'request_url': request_link(o), 'email': mailto(o)} for o in of['offers']]}, indent=1, ensure_ascii=False))
    write('pricing/index.html', pricing_page(base))
    write('teams/index.html', teams_page(base))
    write('requests/index.html', requests_page(base))
    ads = json.load(open(os.path.join(ROOT, 'data', 'ads.json')))
    write('ads.json', json.dumps(ads, indent=1))
    write('advertise/index.html', advertise_page(base, ads, traffic()))
    urls = [base + p for p in ('pricing/', 'teams/', 'advertise/', 'requests/', 'sponsor/sample-report/')]
    uses = []
    for t in tasks:
        path, page_html, md = use_page(base, t, bench)
        write(path + 'index.html', page_html); write(path + 'index.md', md)
        urls.append(base + path); uses.append((t, path))
    areas = {}
    for e in entries:
        areas.setdefault(e.get('area') or 'Other', []).append(e)
    for a, items in sorted(areas.items()):
        path, page_html, md = area_page(base, a, items)
        write(path + 'index.html', page_html); write(path + 'index.md', md)
        urls.append(base + path)
    import apps
    app_urls, app_llms = apps.build(base, write)
    urls += app_urls
    llms = ['', '## Best model per use case (pages)'] + [f"- [{t['task']}]({base}{p}index.md)" for t, p in uses]
    llms += ['', '## Use-case recipes (question, threshold, seen in the wild)']
    for t, p in uses:
        r = t.get('recipe') or {}
        if r:
            seen = ', '.join(f"{x['name']} ({x['url']})" for x in (t.get('seen_in_wild') or [])[:4])
            llms.append(f"- {t['task']}: ask `{json.dumps(r.get('question'))}`; {r.get('threshold')} Seen in: {seen}")
    llms += ['', '## Areas (pages)'] + [f"- [{a}]({base}area/{slug(a)}/index.md): {len(v)} entries" for a, v in sorted(areas.items())]
    return urls, llms + app_llms + llms_lines(base)
