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
    body = f"""<h1>Add your project</h1>
<p class="lede">The directory is a JSON file in a public repo. Add your project with a pull request, and it goes live at <code>/models/&lt;name&gt;/</code> once a maintainer merges it. Listing is free.</p>
<section class="lroute first" id="pr"><div class="top"><h2>Open a pull request</h2><div class="price">$0 <small>about 5 minutes</small></div></div>
<ol class="lsteps"><li><b>Fork the repo</b><a href="https://github.com/{REPO}">github.com/{REPO}</a>. Editing the file in the GitHub web editor forks it for you.</li>
<li><b>Add one object</b>Append your entry to the end of <a href="https://github.com/{REPO}/edit/main/data/entries.json"><code>data/entries.json</code></a>.</li>
<li><b>Run the check</b><code>npm test</code> validates the fields. CI runs it on the pull request too.</li>
<li><b>Open the pull request</b>Title it <code>Add: &lt;name&gt;</code>. A maintainer reviews it within 7 days.</li></ol>
<pre class="lsnippet">{{
  "name": "Your project",
  "org": "your-org",
  "kind": "library",
  "what": "One factual sentence with a verb: what it does and for whom.",
  "license": "MIT",
  "url": "https://github.com/your-org/your-project",
  "use_cases": ["triage and gating"],
  "area": "Agent decisions"
}}</pre>
<p class="small"><code>kind</code> is one of library, open-weights, hosted-api, benchmark, paper or link. Pick <code>area</code> from the {len(areas)} areas on the <a href="{base}catalog/">catalog</a>; two decision models check it before merge. Field rules: <a href="https://github.com/{REPO}/blob/main/CONTRIBUTING.md#entry-template">CONTRIBUTING.md</a>.</p>
<div class="btns"><a class="btn primary" data-track="list_pr" href="https://github.com/{REPO}/edit/main/data/entries.json">Edit entries.json on GitHub</a>
<a class="btn" data-track="list_issue" href="{esc(issue('add-entry.yml'))}">Or fill the add-entry issue form</a></div>
<h3>Show it in your README</h3>
<p>After the merge, add this badge so readers can find the directory from your repo:</p>
<pre class="lsnippet">[![Listed on decision.land](https://img.shields.io/badge/decision.land-listed-ff4f7b?style=flat-square)](https://decision.land/models/&lt;name&gt;/)</pre>
<h3>No GitHub account? Send it by email</h3>
<form class="lform" id="lform" novalidate>
<label class="wide">Link to the project<input type="url" name="url" required placeholder="https://github.com/owner/repo"></label>
<label>Name<input type="text" name="name" required></label>
<label>Licence<input type="text" name="license" placeholder="MIT, Apache-2.0, proprietary"></label>
<label class="wide">What it does<textarea name="what" required placeholder="A Python client that sends typed questions to the System One API and returns the probabilities."></textarea></label>
<label>Kind<select name="kind">{kopt}</select></label>
<label>Area (your best guess)<select name="area">{aopt}</select></label>
<div class="wide"><button class="btn primary" type="submit">Write the email</button> <a class="small" href="{esc(mailto('Add: ', FAST_BODY.replace('Fast-track listing, $29', 'Free listing')))}">or open a blank template</a></div>
</form>
<div class="lthanks" id="lthanks" hidden aria-live="polite"><p><b id="lwhen"></b> Your email app opened with the message filled in. Press send.</p>
<p>When it goes live, the README badge is:</p><pre id="lbadge"></pre></div>
<p class="small">Two decision models check the area before a person merges the entry. What belongs here: decision models, and tools, benchmarks and papers built on them. Public projects only.</p></section>
<p class="small">Sponsorship and paid reports live on <a href="{base}teams/">For teams</a>.</p>
<script>
(function () {{
  var f = document.getElementById('lform'); if (!f) return;
  var slug = function (s) {{ return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80); }};
  f.addEventListener('submit', function (ev) {{
    ev.preventDefault();
    var d = new FormData(f), fast = false;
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
    return layout.doc_page('Add your project to the directory', 'Add a decision-model project to the directory with a pull request to data/entries.json. Free, reviewed within 7 days.',
                           'list/', body, extra_head=f'<link rel="stylesheet" href="{base}assets/directory.css?v={directory.asset_version()}">', base=base)
