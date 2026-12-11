#!/usr/bin/env python3
"""Invite listed projects to check, claim and badge their decision.land entry.

  python3 scripts/invite.py curate            # pick targets, find a published business address, write the queue
  python3 scripts/invite.py preview [N]       # print the next N emails
  python3 scripts/invite.py send [N]          # send the next N through Resend (default 10, max 25 a day)

Rules, so this stays an invite and not spam:
- One email per organisation, ever. The log (outside this public repo) is checked before every send.
- Only role addresses (hello@, contact@, team@ ...) published on the project's own site, on its own domain.
  Never an address taken from GitHub, Hugging Face or a commit.
- Every email names the real listing and how to opt out; a reply "no" is recorded by hand in the log as optout.
The queue and log live in INVITE_DIR (default: the vault project folder), never in this repo.
"""
import json, os, re, sys, time, html, datetime, urllib.request, urllib.parse
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'https://decision.land/'
INVITE_DIR = os.path.expanduser(os.environ.get('INVITE_DIR', '~/vault/04-projects/decision-models-atlas/invites'))
QUEUE, LOG = os.path.join(INVITE_DIR, 'queue.json'), os.path.join(INVITE_DIR, 'sent.jsonl')
KEY_FILE = os.path.expanduser(os.environ.get('RESEND_KEY_FILE', '~/vault/.claude/settings/resend-api-key.secret'))
FROM, REPLY_TO = 'Huy Tieu <hello@decision.land>', 'hello@decision.land'
DAILY_CAP = 25
ROLE = ('hello', 'hi', 'contact', 'info', 'team', 'partners', 'partnerships', 'business', 'founders', 'sales')
SKIP_HOSTS = ('github.com', 'github.io', 'huggingface.co', 'hf.co', 'arxiv.org', 'pypi.org', 'readthedocs', 'x.com', 'twitter.com',
              'reddit.com', 'vercel.app', 'netlify.app', 'medium.com', 'substack.com', 'npmjs.com', 'openrouter.ai')
BIG = ('google', 'openai', 'microsoft', 'nvidia', 'amazon', 'meta', 'apple', 'hugging face', 'stanford', 'snowflake', 'databricks',
       'langchain', 'vercel', 'cloudflare', 'ibm', 'salesforce', 'uk ai security')
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:80]
EMAIL_RE = re.compile(r'(?:mailto:)?([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})')


def root_domain(host):
    parts = host.lower().split(':')[0].split('.')
    return '.'.join(parts[-3:]) if len(parts) > 2 and parts[-2] in ('co', 'com', 'org', 'ac') and len(parts[-1]) == 2 else '.'.join(parts[-2:])


def fetch(url):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; decision-land-directory)'})
        with urllib.request.urlopen(req, timeout=12) as r:
            return r.read(400_000).decode('utf-8', 'replace')
    except Exception:
        return ''


def find_contact(site):
    u = urllib.parse.urlparse(site if '://' in site else 'https://' + site)
    dom = root_domain(u.netloc)
    origin = f'{u.scheme}://{u.netloc}'
    found = {}
    for path in ('', '/contact', '/about', '/llms.txt', '/contact-us'):
        page = html.unescape(fetch(origin + path))
        for m in EMAIL_RE.findall(page):
            local, _, d = m.lower().partition('@')
            if root_domain(d) == dom and local in ROLE:
                found.setdefault(m.lower(), origin + path)
        if found:
            break
    if not found:
        return None
    best = min(found, key=lambda e: ROLE.index(e.split('@')[0]))
    return {'email': best, 'source': found[best]}


def sent_orgs():
    if not os.path.exists(LOG):
        return set()
    return {json.loads(l)['org_key'] for l in open(LOG) if l.strip()}


def curate():
    entries = [e for e in json.load(open(os.path.join(ROOT, 'data/entries.json'))) if not e.get('archived') and not e.get('falsified_reason')]
    by_area = defaultdict(list)
    for e in entries:
        by_area[e.get('area') or e.get('category')].append(e)
    orgs = defaultdict(list)
    for e in entries:
        site = e.get('website') or (e.get('url') if not any(h in e.get('url', '') for h in SKIP_HOSTS) else '')
        if not site or any(h in site for h in SKIP_HOSTS):
            continue
        org = (e.get('org') or e['name']).strip()
        if any(b in org.lower() for b in BIG):
            continue
        orgs[org.lower()].append((e, site))
    done = sent_orgs()
    decisionish = lambda e: 'decision' in (e.get('category', '') + e.get('area', '') + e.get('kind', '')).lower() or e.get('kind') in ('hosted-api', 'service', 'open-weights')
    ranked = sorted(orgs.items(), key=lambda kv: (not any(decisionish(e) for e, _ in kv[1]), -max(e.get('stars') or 0 for e, _ in kv[1])))
    queue = []
    for key, items in ranked:
        if key in done:
            continue
        e, site = max(items, key=lambda p: (decisionish(p[0]), p[0].get('stars') or 0))
        c = find_contact(site)
        print(('+ ' if c else '- ') + e['name'] + (f"  {c['email']}" if c else ''), flush=True)
        if not c:
            continue
        area = e.get('area') or e.get('category') or ''
        peers = [p['name'] for p in sorted(by_area.get(area, []), key=lambda p: -(p.get('stars') or 0)) if (p.get('org') or '').lower() != key][:2]
        queue.append({'org_key': key, 'org': e.get('org') or e['name'], 'name': e['name'], 'listing': f"{BASE}models/{slug(e['name'])}/",
                      'area': area, 'peers': peers, 'others': [x['name'] for x, _ in items if x is not e][:3], **c})
    os.makedirs(INVITE_DIR, exist_ok=True)
    json.dump(queue, open(QUEUE, 'w'), indent=1)
    print(f'{len(queue)} targets with a published address -> {QUEUE}')


def compose(t, total):
    badge = f"[![Listed on decision.land](https://img.shields.io/badge/decision.land-listed-ff4f7b?style=flat-square)]({t['listing']})"
    others = f" ({', '.join(t['others'])} too)" if t['others'] else ''
    subject = f"{t['name']} is listed on decision.land"
    text = f"""Hi {t['name'].split(' (')[0]} team,

{t['name']} is listed in the decision.land directory{others}:
{t['listing']}

It sits under {t['area'] or 'its area'}. The directory lists {total:,} projects for AI judgment calls, from TypeSafe Jev, SubQ Snap and Gemini Decision to the routers, classifiers and evals around them. Builders use it to pick a model for a yes/no, scoring or routing call.

Three things you can do, all free:
1. Check the entry. Reply with a correction, or reply to claim it.
2. Add the badge to your README:
{badge}
3. List your other projects: {BASE}list/

If you want more reach, the same page has a Featured slot ($49 a month, labelled Sponsored).

I found this address on {t['source']}. If you don't want email from decision.land, reply "no" and we won't write again.

Huy Tieu
decision.land
"""
    return subject, text


def queue_items():
    done = sent_orgs()
    return [t for t in json.load(open(QUEUE)) if t.get('approved') and t['org_key'] not in done]


def total_entries():
    return len(json.load(open(os.path.join(ROOT, 'data/entries.json'))))


def send(n, items=None, composer=None):
    today = datetime.date.today().isoformat()
    sent_today = sum(1 for l in open(LOG) if today in l) if os.path.exists(LOG) else 0
    n = min(n, DAILY_CAP - sent_today)
    if n <= 0:
        return print(f'daily cap {DAILY_CAP} reached')
    key, total = open(KEY_FILE).read().strip(), total_entries()
    for t in (items if items is not None else queue_items())[:n]:
        subject, text = (composer or compose)(t, total)
        body = json.dumps({'from': FROM, 'to': [t['email']], 'reply_to': REPLY_TO, 'subject': subject, 'text': text,
                           'headers': {'List-Unsubscribe': f'<mailto:{REPLY_TO}?subject=no>'}}).encode()
        req = urllib.request.Request('https://api.resend.com/emails', data=body, method='POST',
                                     headers={'Authorization': f'Bearer {key}', 'Content-Type': 'application/json', 'User-Agent': 'decision-land-invite'})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                rid = json.load(r).get('id')
        except urllib.error.HTTPError as e:
            print(f"FAIL {t.get('org') or t.get('repo')}: {e.code} {e.read()[:200]!r}")
            continue
        with open(LOG, 'a') as f:
            f.write(json.dumps({'at': datetime.datetime.now().isoformat(timespec='seconds'), 'org_key': t['org_key'], 'org': t.get('org') or t.get('repo'),
                                'email': t['email'], 'listing': t.get('listing') or t.get('url'), 'resend_id': rid, 'status': 'sent'}) + '\n')
        print(f"sent {t.get('org') or t.get('repo')} <{t['email']}> {rid}")
        time.sleep(1.2)


if __name__ == '__main__':
    cmd, n = (sys.argv[1:] + ['preview'])[0], int((sys.argv[2:] + ['3'])[0])
    if cmd == 'curate':
        curate()
    elif cmd == 'preview':
        total = total_entries()
        for t in queue_items()[:n]:
            s, b = compose(t, total)
            print(f"To: {t['email']}\nSubject: {s}\n\n{b}\n{'=' * 60}")
    elif cmd == 'send':
        send(n)
