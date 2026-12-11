#!/usr/bin/env python3
"""Find open-source builders who recently shipped something with a decision model, and invite them to list it.

  python3 scripts/builders.py find         # GitHub code search -> new repos not in the directory -> owner contact
  python3 scripts/builders.py preview [N]  # print the next N emails
  python3 scripts/builders.py send [N]     # send through Resend (shares invite.py's log, cap and opt-out)

Channels (GitHub's terms ban unsolicited email to addresses taken from GitHub):
- email only to an address published on the owner's own website (the profile's blog link), never a GitHub or commit email;
- otherwise the owner's X handle goes to the X list for a reviewed mention, and nothing is sent automatically.
Needs gh (authenticated) for code search.
"""
import json, os, re, subprocess, sys, datetime, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import invite

ROOT = invite.ROOT
OUT = os.path.join(invite.INVITE_DIR, 'builders.json')
SIGNALS = ['"api.subq.ai"', '"alpha/decisions"', '"v1/systemone"', '"gemini-decision"', '"decisions-api"', '"jev-1"', '"subq-snap"',
           '"responses.decide"', '"decisions.create"', '"System One" decision']
HOST_RE = re.compile(r'(github\.com|github\.io|linkedin\.com|x\.com|twitter\.com|medium\.com|substack\.com|bsky\.app|youtube\.com)', re.I)


def gh_api(path, *fields):
    args = ['gh', 'api', '-X', 'GET', path] + [a for f in fields for a in ('-f', f)]
    r = subprocess.run(args, capture_output=True, text=True, timeout=60)
    return json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else {}


def listed():
    s = set()
    for e in json.load(open(os.path.join(ROOT, 'data/entries.json'))):
        for u in [e.get('url', ''), e.get('repo', '')] + (e.get('alt_urls') or []):
            m = re.search(r'github\.com/([^/]+/[^/#?]+)', u or '')
            if m:
                s.add(m.group(1).lower().removesuffix('.git'))
    return s


def personal_contact(site):
    """Any address on the owner's own site domain (a person publishing their own contact), role addresses first."""
    u = urllib.parse.urlparse(site if '://' in site else 'https://' + site)
    if not u.netloc or HOST_RE.search(u.netloc):
        return None
    dom, origin = invite.root_domain(u.netloc), f'{u.scheme}://{u.netloc}'
    for path in ('', '/contact', '/about'):
        for m in invite.EMAIL_RE.findall(invite.html.unescape(invite.fetch(origin + path))):
            local, _, d = m.lower().partition('@')
            if invite.root_domain(d) == dom and not local.startswith(('noreply', 'no-reply', 'privacy', 'abuse', 'security', 'dmca')):
                return {'email': m.lower(), 'source': origin + path}
    return None


def find():
    since = (datetime.date.today() - datetime.timedelta(days=30)).isoformat()
    have, seen, out = listed(), set(), []
    for q in SIGNALS:
        res = gh_api('search/code', f'q={q}', 'per_page=50')
        for it in res.get('items', []):
            full = it['repository']['full_name']
            if full.lower() in have or full in seen:
                continue
            seen.add(full)
            repo = gh_api(f'repos/{full}')
            if not repo or repo.get('fork') or repo.get('archived') or (repo.get('pushed_at') or '') < since:
                continue
            owner = gh_api(f"users/{repo['owner']['login']}")
            c = personal_contact(owner.get('blog') or '') or (personal_contact(repo.get('homepage') or '') if repo.get('homepage') else None)
            row = {'org_key': 'gh:' + full.lower(), 'repo': full, 'url': repo['html_url'], 'stars': repo.get('stargazers_count', 0),
                   'description': (repo.get('description') or '')[:200], 'pushed_at': repo.get('pushed_at'), 'owner': owner.get('name') or owner.get('login'),
                   'x': owner.get('twitter_username'), 'signal': q, **(c or {})}
            out.append(row)
            print(('+ ' if c else ('x ' if row['x'] else '- ')) + full + (f"  {c['email']}" if c else (f"  @{row['x']}" if row['x'] else '')), flush=True)
    os.makedirs(invite.INVITE_DIR, exist_ok=True)
    json.dump(sorted(out, key=lambda r: -r['stars']), open(OUT, 'w'), indent=1)
    print(f"{len(out)} new builders: {sum(1 for r in out if r.get('email'))} with a site email, {sum(1 for r in out if r['x'] and not r.get('email'))} X only -> {OUT}")


def compose(t, total):
    name = t['repo'].split('/')[1]
    subject = f"{name}: list it on decision.land"
    first = (t['owner'] or '').split(' ')[0] or 'there'
    text = f"""Hi {first},

I saw {t['url']}, which uses a decision model. I run decision.land, the open directory of decision models and the projects built on them: {total:,} listed so far, from TypeSafe Jev and SubQ Snap to the gateways, agents and apps built on them.

{name} isn't listed yet. You can add it for free in about a minute: {invite.BASE}list/
Listed projects get their own page next to the models they use, and a README badge. If you want it reviewed within 48 hours with a New this week slot, the Fast-track route is $29.

I found this address on {t['source']}. If you don't want email from decision.land, reply "no" and we won't write again.

Huy Tieu
decision.land
"""
    return subject, text


def queue_items():
    done = invite.sent_orgs()
    return [t for t in json.load(open(OUT)) if t.get('email') and t.get('approved') and t['org_key'] not in done]


if __name__ == '__main__':
    cmd, n = (sys.argv[1:] + ['preview'])[0], int((sys.argv[2:] + ['3'])[0])
    if cmd == 'find':
        find()
    elif cmd == 'preview':
        total = invite.total_entries()
        for t in queue_items()[:n]:
            s, b = compose(t, total)
            print(f"To: {t['email']}\nSubject: {s}\n\n{b}\n{'=' * 60}")
    elif cmd == 'send':
        invite.send(n, items=queue_items(), composer=compose)
