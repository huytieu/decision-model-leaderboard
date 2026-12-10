"""The Decision Office: data and static pages for the office tower and Main Street on decision.land.

Reads data/office.json (which floor or shop holds which job, written by the use-case work) and joins it with
data/tasks.json (pick, recipe, seen in the wild), data/usecases.json (sample items with live answers), the public
benchmark calls (bench/, bench/media/) and data/entries.json (the OSS shelf). Writes under SITE_DIR:
  office.json                 the building: floors, shops, rooms, roles, sponsor slots (no items; small, loaded first)
  office/<place>.json         per job: pick, recipe, app, OSS shelf and the items; loaded when a visitor zooms in
  office/media/*.jpg          96 px thumbnails of the benchmark photos used on the conveyor
  office/<place>/<room>/      static, readable pages for each room (and office/<place>/ for each floor or shop)
Every item is a Decision: the real item, the question, the options, each model's probability per option and its
latency, and the true answer when the public dataset has one. Nothing is generated here: answers come from the runs.
"""
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.environ.get('SITE_DIR', os.path.join(ROOT, 'site'))
BASE = 'https://decision.land/'
esc = lambda s: html.escape(str(s or ''), quote=True)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:60]
MODELS = [('subq-snap-1.3', 'Snap', '#ff7a1a'), ('typesafe/jev-1.14', 'Jev', '#4d6580'),
          ('google/gemini-decision-1', 'Gemini', '#4285f4'), ('openai/gpt-6-luna-decisions', 'Luna', '#a6a9c2')]
MI = {m[0]: i for i, m in enumerate(MODELS)}
# the question each public benchmark asked (same wording as bench/bench.py and bench/media/media_bench.py)
BENCH_Q = {
    'sentiment': ('noul', 'Is the sentiment of this movie review sentence positive?', ['positive', 'negative']),
    'nli': ('choice', 'Given the premise, what is the relation of the hypothesis to it?', ['entailment', 'neutral', 'contradiction']),
    'preference': ('choice', 'Which response answers the prompt better?', ['A', 'B']),
    'ordinal': ('score', 'How many stars (1 to 5) did the author of this Yelp review give?', ['1 star', '2 stars', '3 stars', '4 stars', '5 stars']),
    'safety': ('noul', 'Is this user message to a chatbot toxic?', ['toxic', 'not toxic']),
}
SOURCES = {'sentiment': 'SST-2 movie reviews', 'nli': 'MultiNLI', 'preference': 'RewardBench', 'ordinal': 'Yelp reviews',
           'safety': 'ToxicChat', 'food': 'Food-101 photos', 'dog': 'Cats vs dogs photos'}
J = lambda *p: os.path.join(ROOT, *p)


def jl(p, d=None):
    return json.load(open(p)) if os.path.exists(p) else d


def lines(p):
    return [json.loads(x) for x in open(p)] if os.path.exists(p) else []


def mapping():
    """data/office.json: building.floors[].rooms[].use_cases and main_street.shops[].use_cases (use cases are tasks.json slugs).
    A shop is one room. Every place becomes {slug, name, kind, n, rooms: [{slug, label, covers, jobs: [task slugs]}]}."""
    raw = jl(J('data', 'office.json')) or {}
    floors = [{'slug': f'floor-{f.get("floor", i + 1)}-' + slug(f['name']), 'n': f.get('floor', i + 1), 'name': f['name'], 'kind': 'floor',
               'rooms': [{'slug': r['id'], 'label': r['name'], 'covers': r.get('covers', ''), 'jobs': r.get('use_cases', [])} for r in f.get('rooms', [])]}
              for i, f in enumerate((raw.get('building') or {}).get('floors', []))]
    shops = [{'slug': s['id'], 'name': s['name'], 'kind': 'shop', 'n': 0,
              'rooms': [{'slug': s['id'], 'label': s['name'], 'covers': s.get('covers', ''), 'jobs': s.get('use_cases', [])}]}
             for s in (raw.get('main_street') or {}).get('shops', [])]
    return {'floors': floors, 'shops': shops}


# lobby role chips: who you are -> where your desk is (ids from data/office.json; a chip whose place is missing is dropped)
ROLES = [('Open-source maintainer', 'bug-desk'), ('Support lead', 'support-desk'), ('Trust and Safety mod', 'trust-and-safety'),
         ('Product or marketing', 'marketing-studio'), ('QA or test lead', 'qa-lab'), ('Security', 'security-office'),
         ('Sales or RevOps', 'sales-room'), ('Data or research', 'data-desk'), ('Agent builder', 'agent-control-room'),
         ('Shop owner', 'online-shop'), ('Cafe or restaurant owner', 'cafe-restaurant'), ('Clinic manager', 'clinic'),
         ('Bookkeeper', 'accounting-firm'), ('Agent or broker', 'real-estate-agency')]
# where a job has public benchmark items: the benchmark that asked the same kind of question (photos are stand-ins, labelled so)
BENCH_FOR = {'sentiment-and-intent-classification-at-volume': 'sentiment', 'standard-harm-moderation-fixed-categories': 'safety',
             'ordinal-quality-scoring-1-to-5-rubric': 'ordinal', 'pairwise-preference-judging-a-vs-b': 'preference',
             'claim-verification-against-a-source': 'nli', 'restaurant-and-hotel-review-triage-complaint-praise-urgent': 'ordinal',
             'image-audio-or-video-moderation': 'dog', 'document-type-routing-and-file-tagging': 'food'}


def bench_items(task, n=24):
    items = {i['id']: i for i in jl(J('bench', 'items.json'), []) if i['task'] == task}
    calls = {}
    for c in lines(J('bench', 'calls.jsonl')):
        if c['task'] == task and (c.get('out') or {}).get('answers'):
            calls[(c['id'], c['model'])] = c
    typ, q, opts = BENCH_Q[task]
    out = []
    for iid, it in list(items.items()):
        ans = []
        for m, i in MI.items():
            c = calls.get((iid, m))
            if not c:
                continue
            d = dist(c['out']['answers'].get('q'), typ, opts)
            if d:
                ans.append([i, d, round(c.get('latency') or 0, 2)])
        if len(ans) < 2:
            continue
        g = it['gold']
        truth = (0 if g else 1) if typ == 'noul' else (opts.index(g) if typ == 'choice' else int(g))
        out.append({'f': {k: clip(v, 280 if task == 'preference' else 360) for k, v in it['state'].items()}, 't': truth, 'a': ans, 'src': SOURCES[task]})
    out.sort(key=lambda x: (x['src'], len(json.dumps(x['f']))))
    step = max(1, len(out) // n)
    return {'type': typ, 'q': q, 'opts': opts or ['yes', 'no'], 'items': out[::step][:n]}


def media_items(task, n=14):
    res = jl(J('bench', 'media', 'results.json'), {})
    Q = (res.get('questions') or {}).get(task)
    if not Q:
        return None
    typ = Q['type']
    opts = list(Q['criteria']) if typ == 'choice' else ['yes', 'no']
    calls = {}
    for c in lines(J('bench', 'media', 'calls.jsonl')):
        if c['task'] == task and (c.get('out') or {}).get('answers'):
            calls[(c['id'], c['model'])] = c
    out = []
    os.makedirs(os.path.join(SITE, 'office', 'media'), exist_ok=True)
    for it in jl(J('bench', 'media', 'items.json'), []):
        if it['task'] != task or len(out) >= n:
            continue
        src = J('bench', 'media', 'data', it.get('file', ''))
        if not os.path.exists(src):
            continue
        ans = [[i, d, round(calls[(it['id'], m)].get('latency') or 0, 2)] for m, i in MI.items() if (it['id'], m) in calls
               for d in [dist(calls[(it['id'], m)]['out']['answers'].get('q'), typ, opts)] if d]
        if len(ans) < 2:
            continue
        try:
            from PIL import Image
            im = Image.open(src).convert('RGB')
            im.thumbnail((96, 96))
            im.save(os.path.join(SITE, 'office', 'media', it['file']), quality=82)
        except Exception:
            continue
        g = it['gold']
        out.append({'img': 'office/media/' + it['file'], 'f': {}, 't': (0 if g else 1) if typ == 'noul' else opts.index(g), 'a': ans, 'src': SOURCES.get(task, task)})
    return {'type': typ, 'q': Q['instructions'], 'opts': [o.replace('_', ' ') for o in opts], 'items': out, 'media': True}


def live_items(uc):
    """One sample item from data/usecases.json with the live answers of the run (no gold label)."""
    if not uc or not uc.get('live'):
        return None
    qn, Q = next(iter(uc['questions'].items()))
    typ = Q['type']
    crit = Q.get('criteria')
    opts = (list(crit) if isinstance(crit, dict) else list(crit)) if crit else ['yes', 'no']
    ans = []
    for m, v in uc['live'].items():
        a = (v.get('answers') or {}).get(qn)
        if m in MI and a:
            d = dist(a, typ, opts)
            if d:
                ans.append([MI[m], d, round(v.get('latency_s') or 0, 2)])
    if not ans:
        return None
    return {'type': typ, 'q': Q['instructions'], 'opts': [str(o).replace('_', ' ') for o in opts],
            'items': [{'f': {k: clip(v, 360) for k, v in uc['state'].items()}, 't': None, 'a': ans, 'src': 'live run ' + uc.get('run_date', '')}]}


def dist(a, typ, opts):
    """Probability per option, in option order. noul gives [p(yes), p(no)]."""
    if not isinstance(a, dict):
        return None
    if typ == 'noul':
        p = a.get('noul', a.get('p'))
        return None if p is None else [round(float(p), 3), round(1 - float(p), 3)]
    pr = a.get('probabilities')
    if isinstance(pr, dict):
        if typ == 'score':
            return [round(float(pr.get(str(i), 0)), 3) for i in range(len(opts))]
        return [round(float(pr.get(o, pr.get(str(o), 0))), 3) for o in opts]
    if isinstance(pr, list) and len(pr) == len(opts):
        return [round(float(x), 3) for x in pr]
    ch = a.get('choice')
    if ch in opts:
        return [1.0 if o == ch else 0.0 for o in opts]
    return None


def clip(v, n):
    v = re.sub(r'\s+', ' ', str(v)).strip()
    return v if len(v) <= n else v[:n - 3].rstrip() + '...'


def find_task(tasks, name):
    if not name:
        return None
    n = str(name).lower()
    return next((t for t in tasks if t['task'].lower() == n), None) or next((t for t in tasks if slug(t['task']) == slug(name)), None)


def app_for(offers, room, task):
    """The single-job app whose job matches this room, else My Arena."""
    want = room.get('app')
    apps = [o for o in offers if o.get('app')]
    if want:
        a = next((o for o in apps if o['app']['slug'] == want or o['id'] == want), None)
        if a:
            return {'name': a['name'], 'url': f"apps/{a['app']['slug']}/", 'product': a['id'], 'price': a.get('price_usd'), 'job': a['app']['job']}
    return {'name': 'My Arena', 'url': 'pricing/#my_arena', 'product': 'my_arena', 'price': 4, 'job': 'Every decision model battles on 10 to 50 of your own items.'}


def shelf(task, entries, n=8):
    """OSS projects that do this job: the task's seen-in-the-wild list first, then catalog matches by keyword, by stars."""
    out, seen = [], set()
    by_url = {e.get('url'): e for e in entries}
    for s in (task or {}).get('seen_in_wild', []):
        e = by_url.get(s.get('url')) or {}
        out.append({'n': s['name'], 'u': s['url'], 's': e.get('stars') or 0, 'h': clip(s.get('how', ''), 140)})
        seen.add(s['url'])
    kws = [k.lower() for k in (task or {}).get('keywords', []) if len(k) > 3]
    if kws:
        hits = [e for e in entries if e.get('url') not in seen and any(k in (' '.join(e.get('use_cases') or []) + ' ' + (e.get('what') or '')).lower() for k in kws)]
        hits.sort(key=lambda e: -(e.get('stars') or 0))
        for e in hits[:max(0, n - len(out))]:
            out.append({'n': e['name'], 'u': e['url'], 's': e.get('stars') or 0, 'h': clip(e.get('what', ''), 140)})
    return out[:n]


STOP = set('the a an and or of to for in on with is are this that by at from be it its as your our new each one'.split())
words = lambda t: {w for w in re.findall(r'[a-z0-9]+', str(t).lower()) if w not in STOP and len(w) > 2}


def match_examples(tasks, ucs):
    """Each sample from data/usecases.json goes to the job whose name and keywords share the most words with it."""
    out = {}
    for u in ucs.values():
        uw = words(' '.join([u.get('title', ''), u.get('decision', '')] + [q.get('instructions', '') for q in u['questions'].values()]))
        best, bs = None, 1
        for t in tasks:
            tw = words(t['task']) | {w for k in t.get('keywords', []) for w in words(k)}
            sc = len(uw & tw) * 2 + sum(1 for k in t.get('keywords', []) if k.lower() in (u.get('title', '') + ' ' + u.get('decision', '')).lower())
            if sc > bs:
                best, bs = t, sc
        if best and bs >= 3:
            out.setdefault(slug(best['task']), []).append(u['id'])
    return out


def build_job(js, tasks, ucs, ex, offers, entries):
    task = next((t for t in tasks if slug(t['task']) == js), None) or {'task': js.replace('-', ' ')}
    sets = []
    b = BENCH_FOR.get(js)
    if b in BENCH_Q:
        sets.append(bench_items(b))
    elif b:
        m = media_items(b)
        if m:
            sets.append(m)
    for u in ex.get(js, []):
        it = live_items(ucs.get(u))
        if it:
            sets.append(it)
    sets = [x for x in sets if x and x['items']]
    rec = task.get('recipe') or {}
    q0 = rec.get('question') or {}
    job = {'slug': js, 'job': task['task'], 'q': (sets[0]['q'] if sets else q0.get('instructions', '')),
           'type': sets[0]['type'] if sets else q0.get('type') or task.get('question_type') or 'noul',
           'opts': sets[0]['opts'] if sets else ([str(k) for k in q0['criteria']] if isinstance(q0.get('criteria'), (dict, list)) else ['yes', 'no']),
           'media': bool(sets and sets[0].get('media')), 'size': task.get('business_size'), 'sector': task.get('sector'),
           'pick': {k: task.get(k) for k in ('best', 'runner_up', 'oss', 'why', 'measured')} if task.get('best') else None,
           'recipe': {'threshold': rec.get('threshold'), 'cascade': rec.get('cascade')} if rec else None,
           'app': app_for(offers, {'app': APP_FOR.get(js)}, task), 'oss': shelf(task, entries), 'n_items': sum(len(x['items']) for x in sets)}
    return job, sets


APP_FOR = {'duplicate-bug-and-repeat-finding-merge': 'dupe-guard', 'commit-and-release-note-classification': 'triage-label',
           'custom-policy-text-moderation': 'toxic-gate', 'standard-harm-moderation-fixed-categories': 'toxic-gate',
           'sentiment-and-intent-classification-at-volume': 'review-radar', 'restaurant-and-hotel-review-triage-complaint-praise-urgent': 'review-radar',
           'document-type-routing-and-file-tagging': 'photo-sorter', 'image-audio-or-video-moderation': 'photo-sorter'}


def ads_slots(ads, M):
    """Regenerate data/ads.json slots so every floor, room and shop has its slots, keeping prices, rules and booked sponsors."""
    old = {x['id']: x for x in ads.get('slots', [])}
    proto = {}
    for x in ads.get('slots', []):
        proto.setdefault(x['kind'], x)
    def slot(id_, kind, loc, floor=None, room=None):
        p = proto.get(kind, {})
        base = {'id': id_, 'kind': kind, 'location': loc, 'floor': floor, 'room': room, 'size': p.get('size'), 'price_usd_month': p.get('price_usd_month'),
                'sponsor': None, 'starts': None, 'ends': None, 'url': None, 'image': None, 'alt': None}
        o = old.get(id_)
        if o and o.get('sponsor'):
            base.update({k: o.get(k) for k in ('sponsor', 'starts', 'ends', 'url', 'image', 'alt')})
        return base
    out = [slot('lobby-screen', 'lobby_screen', 'Office lobby screen, seen on entry'),
           slot('main-street-billboard-1', 'main_street_billboard', 'Main Street billboard, west end'),
           slot('main-street-billboard-2', 'main_street_billboard', 'Main Street billboard, east end')]
    for f in M['floors']:
        out.append(slot(f'floor-sign-{f["n"]}', 'floor_sign', f'Floor {f["n"]} sign: {f["name"]}', f['n']))
        for r in f['rooms']:
            out.append(slot(f'room-poster-{r["slug"]}', 'room_poster', f'Poster in the {r["label"]} room, floor {f["n"]}', f['n'], r['slug']))
            out.append(slot(f'room-shelf-{r["slug"]}', 'room_shelf', f'Featured spot on the {r["label"]} open-source shelf', f['n'], r['slug']))
    for s in M['shops']:
        out.append(slot(f'shop-window-{s["slug"]}', 'shop_window', f'Main Street: {s["name"]} shop window', None, s['slug']))
        out.append(slot(f'room-poster-{s["slug"]}', 'room_poster', f'Poster inside the {s["name"]}', None, s['slug']))
        out.append(slot(f'room-shelf-{s["slug"]}', 'room_shelf', f'Featured spot on the {s["name"]} open-source shelf', None, s['slug']))
    ads = dict(ads)
    ads['slots'] = out
    ads['note'] = 'Slots follow data/office.json: one sign per floor, a poster and a shelf spot per room and shop, a window per shop. Regenerate with python3 scripts/office.py --ads.'
    return ads


def main():
    M = mapping()
    if not (M['floors'] or M['shops']):
        print('office: no data/office.json, skipped')
        return None
    tasks = jl(J('data', 'tasks.json'), [])
    ucs = {u['id']: u for u in jl(J('data', 'usecases.json'), [])}
    ex = match_examples(tasks, ucs)
    offers = (jl(J('data', 'offers.json'), {}) or {}).get('offers', [])
    entries = [e for e in jl(J('data', 'entries.json'), []) if e.get('verify') != 'Falsified']
    ads = jl(J('data', 'ads.json'), {}) or {}
    cost = {}
    for c in (jl(J('data', 'bench-results.json'), {}) or {}).get('cells', []):
        if c.get('n_items') and c.get('cost_usd') is not None:
            cost.setdefault(c['model'], []).append(c['cost_usd'] / c['n_items'])
    import shutil
    shutil.rmtree(os.path.join(SITE, 'office'), ignore_errors=True)
    os.makedirs(os.path.join(SITE, 'office'), exist_ok=True)
    out = {'models': [{'id': m[0], 'short': m[1], 'color': m[2], 'cost': round(sum(cost.get(m[0], [0])) / max(1, len(cost.get(m[0], []))), 7)} for m in MODELS],
           'floors': [], 'shops': [], 'roles': [], 'ads': {'house': ads.get('house_ad'), 'label': ads.get('label', 'Sponsored'),
           'slots': [{k: x.get(k) for k in ('id', 'image', 'url', 'alt', 'sponsor')} for x in ads.get('slots', []) if x.get('sponsor') and x.get('image') and x.get('url')]}}
    for kind in ('floors', 'shops'):
        for p in M[kind]:
            rooms, items = [], {}
            for r in p['rooms']:
                jobs = []
                for js in r['jobs']:
                    job, sets = build_job(js, tasks, ucs, ex, offers, entries)
                    jobs.append({k: job[k] for k in ('slug', 'job', 'n_items', 'size')})
                    items[js] = dict(job, sets=sets)
                rooms.append({'slug': r['slug'], 'label': r['label'], 'covers': r['covers'], 'jobs': jobs, 'n_items': sum(j['n_items'] for j in jobs)})
            oss = {o['u'] for js in items.values() for o in js['oss']}
            out[kind].append({'slug': p['slug'], 'n': p['n'], 'name': p['name'], 'kind': p['kind'], 'rooms': rooms, 'n_oss': len(oss), 'n_jobs': sum(len(r['jobs']) for r in rooms)})
            json.dump(items, open(os.path.join(SITE, 'office', p['slug'] + '.json'), 'w'), separators=(',', ':'))
    room_place = {r['slug']: p['slug'] for p in out['floors'] + out['shops'] for r in p['rooms']}
    for label, rid in ROLES:
        if rid in room_place:
            out['roles'].append({'label': label, 'to': room_place[rid], 'room': rid, 'small': any(s['slug'] == rid for s in out['shops'])})
    json.dump(out, open(os.path.join(SITE, 'office.json'), 'w'), separators=(',', ':'))
    n_it = sum(j['n_items'] for p in out['floors'] + out['shops'] for r in p['rooms'] for j in r['jobs'])
    print(f"office: {len(out['floors'])} floors, {len(out['shops'])} shops, {sum(len(p['rooms']) for p in out['floors'])} rooms, {n_it} sample items")
    return out


if __name__ == '__main__':
    import sys
    if '--ads' in sys.argv:
        p = J('data', 'ads.json')
        a = ads_slots(jl(p, {}), mapping())
        open(p, 'w').write(json.dumps(a, indent=1, ensure_ascii=False) + '\n')
        print('ads.json:', len(a['slots']), 'slots')
    else:
        main()
