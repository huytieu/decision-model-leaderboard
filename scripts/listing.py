"""The /list/ page: how to get a project into the directory. Free route first, then Fast-track and Featured.

Owner decisions (2026-12-10): free listings are reviewed within 7 days; Fast-track is $29 for review within 48 hours plus a New this week slot;
a Featured slot is $49 per month in the Sponsored row (3 slots, rotating). Payment is by invoice or link after both sides agree; no checkout yet.
Requests that carry business details go by email, not a public issue.
"""
import html, os, sys, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout, directory

esc = lambda s: html.escape(str(s if s is not None else ''), quote=True)
EMAIL = layout.CONTACT
REPO = layout.REPO


def mailto(subject, body):
    return f'mailto:{EMAIL}?subject={urllib.parse.quote(subject)}&body={urllib.parse.quote(body)}'


def issue(template, title=''):
    q = urllib.parse.urlencode({'template': template, **({'title': title} if title else {})})
    return f'https://github.com/{REPO}/issues/new?{q}'


FAST_BODY = ('Fast-track listing, $29\n\nLink to the project:\nName:\nWhat it does (one factual sentence with a verb):\nKind (library, open-weights model, hosted API, benchmark, paper, link):\n'
             'Area:\nLicence:\nContact name:\n\nI understand nothing is charged until Decision Land replies with a payment link.\n')
FEAT_BODY = ('Featured slot in the directory, $49 per month\n\nProject name:\nLink to the project (it should already be listed, or send the listing request with this one):\n'
             'One line for the card (what it does, no marketing words):\nMonths wanted (for example 2027-01 to 2027-03):\nContact name:\n\nI accept the Sponsored label, the relevance rule and that Decision Land can refuse the ad.\n')


def page(base, areas):
    aopt = ''.join(f'<option>{esc(a)}</option>' for a, _, _ in areas)
    kopt = ''.join(f'<option>{esc(k)}</option>' for k in directory.KIND_ORDER)
    body = f"""<h1>List your project</h1>
<p class="lede">Listing is free and a person reviews every entry. Entries go live at <code>/models/&lt;name&gt;/</code> with a README badge. Money never changes rank, picks or wording.</p>
<ol class="lsteps"><li><b>Paste the link</b>The repo, model card or site. It must open without a login.</li><li><b>Say what it does</b>One factual sentence with a verb, a kind, an area and a licence.</li><li><b>Choose a route</b>Free, or Fast-track for speed.</li><li><b>Get the badge</b>After review you get the page link and the badge snippet.</li></ol>
<section class="lroute first" id="free"><div class="top"><h2>Free listing</h2><div class="price">$0 <small>reviewed within 7 days</small></div></div>
<p>Three ways in, all free. Use the one you have.</p>
<div class="btns"><a class="btn primary" data-track="list_issue" href="{esc(issue('add-entry.yml'))}">Open the add-entry form (GitHub)</a>
<a class="btn" data-track="list_pr" href="https://github.com/{REPO}/blob/main/CONTRIBUTING.md#entry-template">Send a pull request</a></div>
<h3>No GitHub account? Send it by email</h3>
<form class="lform" id="lform" novalidate>
<label class="wide">Link to the project<input type="url" name="url" required placeholder="https://github.com/owner/repo"></label>
<label>Name<input type="text" name="name" required></label>
<label>Licence<input type="text" name="license" placeholder="MIT, Apache-2.0, proprietary"></label>
<label class="wide">What it does<textarea name="what" required placeholder="A Python client that sends typed questions to the System One API and returns the probabilities."></textarea></label>
<label>Kind<select name="kind">{kopt}</select></label>
<label>Area (your best guess)<select name="area">{aopt}</select></label>
<div class="wide radios" role="group" aria-label="Route"><label><input type="radio" name="route" value="free" checked> Free, reviewed within 7 days</label><label><input type="radio" name="route" value="fast"> Fast-track, ${directory.FASTTRACK_PRICE}, within 48 hours</label></div>
<div class="wide"><button class="btn primary" type="submit">Write the email</button> <a class="small" href="{esc(mailto('Add: ', FAST_BODY.replace('Fast-track listing, $29', 'Free listing')))}">or open a blank template</a></div>
</form>
<div class="lthanks" id="lthanks" hidden aria-live="polite"><p><b id="lwhen"></b> Your email app opened with the message filled in. Press send.</p>
<p>When it goes live, the README badge is:</p><pre id="lbadge"></pre></div>
<p class="small">Two decision models check the area before a person merges the entry. What belongs here: decision models, and tools, benchmarks and papers built on them. Public projects only.</p></section>
<section class="lroute" id="fast"><div class="top"><h2>Fast-track listing</h2><div class="price">${directory.FASTTRACK_PRICE} <small>one-time</small></div></div>
<p>Your entry is reviewed within 48 hours and shown in the New this week strip. It never buys rank, a best pick or different wording.</p>
<div class="btns"><a class="btn y" data-track="list_fast" href="{esc(mailto('Fast-track listing: ', FAST_BODY))}">Request Fast-track by email</a>
<a class="btn" data-track="list_fast_issue" href="{esc(issue('fast-listing.yml', 'Fast listing: '))}">Use the GitHub form</a></div>
<p class="small">Status: request only. Decision Land replies with a payment link before any work starts. Nothing is charged until you agree.</p></section>
<section class="lroute" id="featured"><div class="top"><h2>Featured in the directory</h2><div class="price">${directory.FEATURED_PRICE} <small>per month</small></div></div>
<p>One of 3 slots in the Sponsored row at the top of the directory, on the home page and on /catalog/. Slots rotate. The card is labelled Sponsored, sits outside the ranked list, and never changes rank, picks or wording.</p>
<div class="btns"><a class="btn y" data-track="list_featured" href="{esc(mailto('Featured slot: ', FEAT_BODY))}">Book a featured slot by email</a></div>
<p class="small">Status: request only. Billed monthly by invoice or payment link after you agree. Looking for the office posters, shelves and signs instead? See <a href="{base}advertise/">Advertise</a>.</p></section>
<script>
(function () {{
  var f = document.getElementById('lform'); if (!f) return;
  var slug = function (s) {{ return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80); }};
  f.addEventListener('submit', function (ev) {{
    ev.preventDefault();
    var d = new FormData(f), fast = d.get('route') === 'fast';
    if (!d.get('url') || !d.get('name') || !d.get('what')) {{ var m = f.querySelector(':invalid') || f.querySelector('[required]'); if (m) m.focus(); return; }}
    var subject = (fast ? 'Fast-track listing: ' : 'Add: ') + d.get('name');
    var body = ['Route: ' + (fast ? 'Fast-track, $29 (review within 48 hours, New this week slot)' : 'Free (reviewed within 7 days)'), '', 'Link: ' + d.get('url'), 'Name: ' + d.get('name'), 'Kind: ' + d.get('kind'), 'Area: ' + d.get('area'), 'Licence: ' + d.get('license'), '', 'What it does:', d.get('what')].join('\\n');
    document.getElementById('lwhen').textContent = fast ? 'Expected review: within 48 hours after payment is agreed.' : 'Expected review: within 7 days.';
    document.getElementById('lbadge').textContent = '[![Listed on decision.land](https://img.shields.io/badge/decision.land-listed-ff4f7b?style=flat-square)]({base}models/' + slug(d.get('name')) + '/)';
    document.getElementById('lthanks').hidden = false;
    location.href = 'mailto:{EMAIL}?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }});
}})();
</script>"""
    return layout.doc_page('List your project in the directory', f'Get a decision-model project listed: free in 7 days, Fast-track ${directory.FASTTRACK_PRICE} in 48 hours, or Featured at ${directory.FEATURED_PRICE} a month.',
                           'list/', body, extra_head=f'<link rel="stylesheet" href="{base}assets/directory.css?v={directory.asset_version()}">', base=base)
