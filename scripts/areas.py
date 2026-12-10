"""Generate areas/<slug>.md from data/entries.json and fill the generated blocks in README.md.

Each entry renders as: - [Name](url), what. [![Code](stars badge)](repo) [![Model](hf badge)](hf) [![Website](badge)](site)
Entries sort by GitHub stars, highest first. README blocks between <!-- x:start --> and <!-- x:end --> are rewritten.
"""
import datetime, json, os, re, shutil
from catalog_areas import AREAS, AREA_DESC, slug
from quality import stats as quality_stats

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('AREAS_DIR', os.path.join(ROOT, 'areas'))
CODE = 'https://img.shields.io/github/stars/{}?style=flat-square&logo=github&label=Code&color=181717'
MODEL = 'https://img.shields.io/badge/Model-8A2BE2?style=flat-square&logo=huggingface&logoColor=white'
SITE = 'https://img.shields.io/badge/Website-2EA44F?style=flat-square&logo=googlechrome&logoColor=white'
safe = lambda u: str(u).replace(' ', '%20').replace(')', '%29').replace('(', '%28')
mdname = lambda n: re.sub(r'([\[\]])', r'\\\1', n)


def load():
    return [e for e in json.load(open(os.path.join(ROOT, 'data', 'entries.json'))) if e.get('verify') != 'Falsified']


def render(e):
    s = f"- [{mdname(e['name'])}]({safe(e['url'])}), {e.get('what', '').strip()}"
    if e.get('archived'):
        s += ' Archived.'
    if e.get('repo'):
        s += f" [![Code]({CODE.format(e['repo'])})](https://github.com/{e['repo']})"
    if e.get('hf'):
        s += f" [![Model]({MODEL})]({safe(e['hf'])})"
    if e.get('website'):
        s += f" [![Website]({SITE})]({safe(e['website'])})"
    return s


def by_area(entries):
    g = {a: [] for a in AREAS}
    for e in entries:
        g.setdefault(e.get('area') or 'Domain tools', []).append(e)
    for a in g:
        g[a].sort(key=lambda e: (-(e.get('stars') or 0), e['name'].lower()))
    return g


def stats(entries):
    return {'entries': len(entries), 'areas': len(AREAS), 'code': sum(1 for e in entries if e.get('repo')),
            'hf': sum(1 for e in entries if e.get('hf')), 'checked': sum(1 for e in entries if e.get('verify') in ('Verified', 'Weakened', 'Checked'))}


def write_pages(entries):
    g = by_area(entries)
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(OUT)
    for a in AREAS:
        rows = g[a]
        body = [f'# {a}', '', f'{AREA_DESC[a]}. {len(rows)} entries, sorted by GitHub stars. [Back to the catalog](../README.md#browse-by-area).', '']
        body += [render(e) for e in rows]
        open(os.path.join(OUT, slug(a) + '.md'), 'w').write('\n'.join(body) + '\n')
    return g


AGENTS = [  # (label, pattern over name, what, url and topics)
    ('Claude Code', r'claude[- ]?code|claude[- ]skill|\bclaude plugin|anthropic skill'),
    ('Codex', r'\bcodex\b'),
    ('Cursor', r'\bcursor\b'),
    ('Gemini CLI', r'gemini[- ]cli'),
    ('OpenCode', r'\bopencode\b'),
    ('Pi', r'\bpi[- ](coding[- ]agent|extension|jev|agent)|^pi-|/pi-'),
    ('Cline', r'\bcline\b'),
    ('MCP servers', r'\bmcp\b|model context protocol'),
]


def agent_tags(e):
    t = ' '.join([e['name'], e.get('what', ''), e['url'], ' '.join(e.get('topics', []))]).lower()
    return [label for label, rx in AGENTS if re.search(rx, t)]


def today():
    return datetime.date.fromisoformat(os.environ.get('RUN_DATE') or datetime.date.today().isoformat())


def new_this_week(entries, n=12):
    cut = (today() - datetime.timedelta(days=7)).isoformat()
    rows = [e for e in entries if e.get('created_at', '') >= cut and e.get('repo')]
    rows.sort(key=lambda e: (-(e.get('stars') or 0), e['name'].lower()))
    return rows[:n], len(rows)


def fastest_growing(entries, n=12):
    def rate(e):
        age = (today() - datetime.date.fromisoformat(e['created_at'])).days
        return (e.get('stars') or 0) / max(age, 3)
    cut = (today() - datetime.timedelta(days=120)).isoformat()
    seen, rows = set(), []
    for e in entries:  # repo-root entries made in the last 120 days, one row per repo
        if e.get('created_at', '') >= cut and e.get('repo') and (e.get('stars') or 0) >= 10 and re.match(r'https://github\.com/[^/]+/[^/]+/?$', e['url']) and e['repo'] not in seen:
            seen.add(e['repo'])
            rows.append(e)
    rows.sort(key=rate, reverse=True)
    return [(e, rate(e)) for e in rows[:n]]


def short(e):
    w = e.get('what', '').strip()
    return f"[{mdname(e['name'])}]({safe(e['url'])}), {w}"


def write_agents_page(entries):
    groups = {label: [] for label, _ in AGENTS}
    for e in entries:
        for t in agent_tags(e):
            groups[t].append(e)
    body = ['# Find by coding agent', '', 'Entries whose name, description or GitHub topics name a coding agent. One entry can sit under several agents. '
            '[Back to the catalog](../README.md#find-by-coding-agent).', '']
    for label, _ in AGENTS:
        rows = sorted(groups[label], key=lambda e: (-(e.get('stars') or 0), e['name'].lower()))
        body += [f'## {label}', '', f'{len(rows)} entries, sorted by GitHub stars.', ''] + [render(e) for e in rows] + ['']
    open(os.path.join(OUT, 'coding-agents.md'), 'w').write('\n'.join(body))
    return {label: len(v) for label, v in groups.items()}


def quality_line(q):
    return (f"**Quality, {q['date']}:** {q['entries']:,} entries. {q['links_pct']}% of links opened when checked on {q['date']}; dead ones were dropped. "
            f"{q['source_n']:,} entries ({q['source_pct']}%) were checked against their source. "
            f"Areas were set by two decision models, Gemini Decision 1 and Jev 1.14, which agreed on {q['agree_pct']}% of {q['voted']:,} entries.")


def block(text, name, content):
    pat = re.compile(rf'(<!-- {name}:start -->\n).*?(<!-- {name}:end -->)', re.S)
    return pat.sub(lambda m: m.group(1) + content + '\n' + m.group(2), text) if pat.search(text) else text


def update_readme(entries, g):
    p = os.path.join(ROOT, 'README.md')
    t = open(p).read()
    st = stats(entries)
    badge = lambda label, val, color, logo: f'![{label}](https://img.shields.io/badge/{label.replace(" ", "%20")}-{val}-{color}?style=flat-square&logo={logo}&logoColor=white)'
    t = block(t, 'badges', ' '.join([badge('entries', st['entries'], '8A2BE2', 'bookstack'), badge('areas', st['areas'], '0EA5E9', 'googlemaps'),
                                     badge('with code', st['code'], '181717', 'github'), badge('on Hugging Face', st['hf'], 'FFD21E', 'huggingface'),
                                     badge('checked', st['checked'], '2EA44F', 'checkmarx')]))
    rows = ['| Area | Entries | What is in it |', '|---|---|---|'] + [f"| [{a}](areas/{slug(a)}.md) | {len(g[a])} | {AREA_DESC[a]} |" for a in AREAS]
    t = block(t, 'areas', '\n'.join(rows))
    q = quality_stats()
    t = block(t, 'quality', quality_line(q))
    new, n_new = new_this_week(entries)
    t = block(t, 'new', (f'{n_new} entries are repos created in the last 7 days. The {len(new)} with the most stars:\n\n' + '\n'.join('- ' + short(e) for e in new)) if new else 'No new repos this week.')
    t = block(t, 'trending', '| Repo | Stars | Stars per day since creation | Area |\n|---|---|---|---|\n' + '\n'.join(
        f"| [{mdname(e['name'])}]({safe(e['url'])}) | {e['stars']:,} | {r:.0f} | {e['area']} |" for e, r in fastest_growing(entries)))
    counts = write_agents_page(entries)
    t = block(t, 'agents', ' · '.join(f'[{label}](areas/coding-agents.md#{slug(label)}) ({n})' for label, n in counts.items()))
    w = os.path.join(ROOT, 'web', 'index.html')
    if os.path.exists(w):
        src = open(w).read()
        open(w, 'w').write(block(src, 'quality', re.sub(r'\*\*(.*?)\*\*', r'<strong>\1</strong>', quality_line(q))))
    t = block(t, 'entries-line', f"- [`data/entries.json`](data/entries.json): {st['entries']} entries. {st['checked']} were checked against their source or opened and matched (`verify: Checked`); the rest come from community lists and carry `verify: Listed`.")
    open(p, 'w').write(t)
    return st


def main():
    entries = load()
    g = write_pages(entries)
    st = update_readme(entries, g)
    print(st)


if __name__ == '__main__':
    main()
