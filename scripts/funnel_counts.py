"""Read the click counters that web/assets/track.js writes. Usage: python3 scripts/funnel_counts.py [--sources]

Each event is a public counter at abacus.jasoncameron.dev/get/decision-land/<event>.<label>.<source>.
track.js also writes <event>.<label>.all and <event>.all.all, so totals take one read each.
Abacus cannot list keys, so this script asks for known events, products and sources, one per second.
Prints price_click and waitlist by product and source, then the funnel rates from the funnel spec.
"""
import json, os, re, sys, time, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NS = 'decision-land'
SOURCES = ['direct', 'x', 'hn', 'reddit', 'github', 'linkedin', 'ai', 'search', 'directory', 'other']
OFFERS = [o['id'] for o in json.load(open(os.path.join(ROOT, 'data', 'offers.json')))['offers']]
TASKS = [re.sub(r'[^a-z0-9]+', '-', t['task'].lower()).strip('-')[:24] for t in json.load(open(os.path.join(ROOT, 'data', 'tasks.json')))]
PAGES = ['home', 'use', 'area', 'pricing', 'requests', 'bounties', 'sponsor', 'models', 'tasks', 'use-cases']
LABELS = {
    'visit': PAGES, 'return_visit': PAGES, 'price_click': OFFERS + ['my-arena'], 'waitlist': OFFERS + [o + '-email' for o in OFFERS],
    'install_copied': ['claude-code', 'codex', 'cursor', 'gemini', 'curl', 'all'], 'ask': ['all'], 'pick_shown': ['all'] + TASKS,
    'duel_watched': ['all'] + TASKS, 'card_shared': ['all', 'x', 'linkedin'], 'badge_copied': ['all'], 'star_click': ['all'],
}


def get(key, tries=6):
    """One counter. Abacus allows about one request per second per IP, so this script reads one key at a time."""
    for i in range(tries):
        try:
            with urllib.request.urlopen(f'https://abacus.jasoncameron.dev/get/{NS}/{key}', timeout=15) as r:
                return json.loads(r.read()).get('value', 0)
        except urllib.error.HTTPError as e:
            if e.code == 404: return 0  # never hit
            time.sleep(1.2 * (i + 1))
        except Exception:
            time.sleep(1.2 * (i + 1))
    return None


def main():
    events = list(LABELS) + ['install_click', 'widget_play', 'vendor_click', 'purchase']
    total = {e: get(f'{e}.all.all') for e in events}
    print('event totals')
    for e in events: print(f'  {e:16} {total[e]}')
    for ev in ('price_click', 'waitlist'):
        print(f'\n{ev} by product (by source with --sources)')
        for label in LABELS[ev]:
            v = get(f'{ev}.{label}.all')
            if not v: continue
            line = f'  {label:22} {v:5}'
            if '--sources' in sys.argv or ev == 'price_click':
                by = {s: get(f'{ev}.{label}.{s}') for s in SOURCES}
                line += '  ' + ' '.join(f'{s}={c}' for s, c in sorted(by.items(), key=lambda x: -(x[1] or 0)) if c)
            print(line)
    t = lambda e: total.get(e) or 0
    rate = lambda a, b: f'{t(a)}/{t(b)} = {t(a) / t(b):.1%}' if t(b) else f'{t(a)}/0'
    print('\nfunnel')
    print('  ask rate      ask / visit             ', rate('ask', 'visit'))
    print('  adopt rate    install_copied / pick   ', rate('install_copied', 'pick_shown'))
    print('  hero copy     install_click / visit   ', rate('install_click', 'visit'))
    print('  share rate    card_shared / duel      ', rate('card_shared', 'duel_watched'))
    print('  pay intent    price_click / pick      ', rate('price_click', 'pick_shown'))
    print('  waitlist      waitlist / price_click  ', rate('waitlist', 'price_click'))
    print('  founder buys  purchase / price_click  ', rate('purchase', 'price_click'))


if __name__ == '__main__':
    main()
