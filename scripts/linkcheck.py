"""Check every entry url. Marks an entry dead after 3 failed weekly runs in a row."""
import json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EP, SP = os.path.join(ROOT, 'data', 'entries.json'), os.path.join(ROOT, 'data', 'state.json')


def ok(url):
    for method in ('HEAD', 'GET'):
        try:
            req = urllib.request.Request(url, method=method, headers={'User-Agent': 'Mozilla/5.0 decision-models-atlas'})
            with urllib.request.urlopen(req, timeout=20) as r:
                if r.status < 400:
                    return True
        except Exception:
            pass
    return False


def main():
    entries, state = json.load(open(EP)), json.load(open(SP))
    with ThreadPoolExecutor(8) as ex:
        results = list(ex.map(lambda e: ok(e['url']), entries))
    for e, good in zip(entries, results):
        n = 0 if good else state['fails'].get(e['url'], 0) + 1
        state['fails'][e['url']] = n
        e['link_status'] = 'dead' if n >= 3 else ('flaky' if n else 'ok')
    json.dump(entries, open(EP, 'w'), indent=1)
    json.dump(state, open(SP, 'w'), indent=1)
    print(sum(1 for e in entries if e['link_status'] != 'ok'), 'links not ok')


if __name__ == '__main__':
    main()
