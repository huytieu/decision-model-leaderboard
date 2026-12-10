"""Copy data/entries.json (and bench results when present) into site/ for the static page."""
import json, os, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
site = os.path.join(ROOT, 'site')
entries = [e for e in json.load(open(os.path.join(ROOT, 'data', 'entries.json'))) if e.get('verify') != 'Falsified']
json.dump(entries, open(os.path.join(site, 'entries.json'), 'w'), indent=0)
bench = os.path.join(ROOT, 'data', 'bench-results.json')
if os.path.exists(bench):
    shutil.copy(bench, os.path.join(site, 'bench-results.json'))
print(len(entries), 'entries ->', site)
