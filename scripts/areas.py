"""Generate areas/<slug>.md from data/entries.json and fill the generated blocks in README.md.

Each entry renders as: - [Name](url), what. [![Code](stars badge)](repo) [![Model](hf badge)](hf) [![Website](badge)](site)
Entries sort by GitHub stars, highest first. README blocks between <!-- x:start --> and <!-- x:end --> are rewritten.
"""
import json, os, re, shutil
from catalog_areas import AREAS, AREA_DESC, slug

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
            'hf': sum(1 for e in entries if e.get('hf')), 'checked': sum(1 for e in entries if e.get('verify') in ('Verified', 'Weakened'))}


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
    t = block(t, 'entries-line', f"- [`data/entries.json`](data/entries.json): {st['entries']} entries. {st['checked']} were checked against their source; the rest come from community lists and carry `verify: Listed`.")
    open(p, 'w').write(t)
    return st


def main():
    entries = load()
    g = write_pages(entries)
    st = update_readme(entries, g)
    print(st)


if __name__ == '__main__':
    main()
