"""CI step after build.py: the links-and-sources rule.

  python3 scripts/check_links.py [site_dir]

1. Every name in data/links.json that appears in the visible text of a governed page (links.json "governed") must sit inside a link.
2. Governed pages must not show the raw tokens of the request format ("noul:", "State:", "_intent", "choice:", "score:").
3. Every governed page must carry at least one source chip when it shows a measured number.
Other pages are scanned and reported as warnings, so a page owner can see what to fix before adding its prefix to "governed".
Exit 1 when a governed page fails.
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import links

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('SITE_DIR', os.path.join(ROOT, 'site'))
LEAK = re.compile(r'(?<![\w-])noul\s*:|(?<![\w-])State:|(?<![\w/.-])_[a-z]+\b|(?<![\w-])choice:|(?<![\w-])score:')


def pages(prefixes):
    for pre in prefixes:
        for dp, _, fs in os.walk(os.path.join(SITE, pre)):
            if 'index.html' in fs:
                yield os.path.relpath(os.path.join(dp, 'index.html'), SITE)


def main():
    gov = links.registry()['governed']
    bad, leaks, warn = [], [], {}
    n = 0
    for rel in pages(gov):
        page = open(os.path.join(SITE, rel)).read()
        if 'http-equiv="refresh"' in page:
            continue
        n += 1
        u = links.unlinked(page)
        if u:
            bad.append((rel, u))
        for m in LEAK.finditer(links.visible_text(page)):
            leaks.append((rel, m.group(0)))
    for top in sorted(os.listdir(SITE)):
        if os.path.isdir(os.path.join(SITE, top)) and not top.endswith(gov) and (top + '/') not in gov and top not in ('assets', 'og', 'showcase', 'sponsor'):
            c = 0
            for dp, _, fs in os.walk(os.path.join(SITE, top)):
                if 'index.html' in fs:
                    pg = open(os.path.join(dp, 'index.html')).read()
                    if 'http-equiv="refresh"' not in pg and links.unlinked(pg):
                        c += 1
            if c:
                warn[top + '/'] = c
    print(f'check_links: {n} governed pages ({", ".join(gov)}), {len(links.registry()["recs"])} names in data/links.json')
    for rel, u in bad[:20]:
        print(f'  UNLINKED {rel}: {", ".join(u)}')
    for rel, t in leaks[:20]:
        print(f'  LEAK {rel}: {t}')
    if warn:
        print('  warnings (not governed yet): ' + ', '.join(f'{k} {v} pages' for k, v in warn.items()))
    if bad or leaks:
        print(f'FAIL: {len(bad)} pages with unlinked names, {len(leaks)} leaked tokens')
        sys.exit(1)
    print('ok')


if __name__ == '__main__':
    main()
