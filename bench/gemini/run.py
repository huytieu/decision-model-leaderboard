# Large multimodal run of google/gemini-decision-1 on public data.
# Usage: python3 -I run.py build | run [--conc N] | report
# Keys come from env (OPENROUTER_API_KEY) and are never printed.
# The key is used only for POST https://openrouter.ai/api/alpha/decisions.
# Media files live outside git, in $GEMINI_RUN_DIR (default: ./media-cache). build needs pyarrow for the COCO parquet shard.
import base64, collections, json, math, os, random, re, subprocess, sys, threading, time
import urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
RUN_DIR = os.environ.get('GEMINI_RUN_DIR', os.path.join(HERE, 'media-cache'))
MEDIA = os.path.join(RUN_DIR, 'media')
RAW = os.path.join(RUN_DIR, 'raw')
ITEMS = os.path.join(HERE, 'items.json')
CALLS = os.path.join(HERE, 'calls.jsonl')
SEED = 42
MODEL = 'google/gemini-decision-1'
OR_URL = 'https://openrouter.ai/api/alpha/decisions'
HEADERS = {'HTTP-Referer': 'https://github.com/huytieu/decision-model-leaderboard',
           'X-OpenRouter-Title': 'Decision Model Leaderboard', 'Content-Type': 'application/json',
           'User-Agent': 'decision-model-leaderboard/0.1'}
BUDGET_USD = float(os.environ.get('BUDGET_USD', '8'))

# ---------- labels ----------
COCO_NAMES = ["person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light", "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch", "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse", "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier", "toothbrush"]
VEHICLE = {"bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat"}
ANIMAL = {"bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe"}
FOODC = {"banana", "apple", "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake"}
DESSERTS = {'apple_pie', 'baklava', 'beignets', 'bread_pudding', 'cannoli', 'carrot_cake', 'cheesecake', 'chocolate_cake',
            'chocolate_mousse', 'churros', 'creme_brulee', 'cup_cakes', 'donuts', 'frozen_yogurt', 'ice_cream', 'macarons',
            'panna_cotta', 'red_velvet_cake', 'strawberry_shortcake', 'tiramisu', 'waffles'}
PRODUCT_CATS = ['Apparel', 'Accessories', 'Footwear', 'Personal Care']
UCF = ['ApplyEyeMakeup', 'ApplyLipstick', 'Archery', 'BabyCrawling', 'BalanceBeam', 'BandMarching',
       'BaseballPitch', 'Basketball', 'BasketballDunk', 'BenchPress']
UCF_TEXT = {'ApplyEyeMakeup': 'applying eye makeup', 'ApplyLipstick': 'applying lipstick', 'Archery': 'archery',
            'BabyCrawling': 'a baby crawling', 'BalanceBeam': 'gymnastics on a balance beam', 'BandMarching': 'a marching band',
            'BaseballPitch': 'a baseball pitch', 'Basketball': 'shooting a basketball', 'BasketballDunk': 'a basketball dunk',
            'BenchPress': 'a bench press'}
FIELDS = {'math': 'mathematics', 'cs': 'computer science', 'physics': 'physics or astronomy',
          'q-bio': 'quantitative biology', 'stat': 'statistics', 'eess': 'electrical engineering and systems science',
          'econ': 'economics', 'q-fin': 'quantitative finance'}


def questions(task, item=None):
    if task == 'coco':
        return {'person': {'type': 'noul', 'instructions': 'Is there a person in the photo?'},
                'vehicle': {'type': 'noul', 'instructions': 'Is there a vehicle (car, bus, truck, train, bicycle, motorcycle, boat or airplane) in the photo?'},
                'animal': {'type': 'noul', 'instructions': 'Is there an animal (bird, cat, dog, horse, sheep, cow, elephant, bear, zebra or giraffe) in the photo?'},
                'food': {'type': 'noul', 'instructions': 'Is there food in the photo?'}}
    if task == 'food':
        return {'dish': {'type': 'choice', 'instructions': 'Which dish is shown in the photo?',
                         'criteria': {k: k.replace('_', ' ') for k in FOOD_CLASSES}},
                'dessert': {'type': 'noul', 'instructions': 'Is the dish a dessert or sweet pastry?'}}
    if task == 'product':
        return {'category': {'type': 'choice', 'instructions': 'Which catalog category does this product belong to?',
                             'criteria': {'Apparel': 'clothing worn on the body', 'Accessories': 'bags, watches, jewellery, belts, eyewear, wallets and similar',
                                          'Footwear': 'shoes, sandals, flip flops, socks', 'Personal Care': 'cosmetics, fragrance, nail polish, skin care'}},
                'white_bg': {'type': 'noul', 'instructions': 'Is the product shot on a plain white or near-white background?'},
                'text': {'type': 'noul', 'instructions': 'Is there readable text or a printed logo on the product?'},
                'model': {'type': 'noul', 'instructions': 'Is a person or model wearing or holding the product?'}}
    if task == 'video':
        return {'action': {'type': 'choice', 'instructions': 'Which action does the video clip show?',
                           'criteria': {k: UCF_TEXT[k] for k in UCF}},
                'outdoor': {'type': 'noul', 'instructions': 'Is the clip filmed outdoors?'}}
    if task == 'pdf':
        return {'is_math': {'type': 'noul', 'instructions': 'Is this a mathematics paper?'},
                'field': {'type': 'choice', 'instructions': 'Which research field is this paper in?', 'criteria': FIELDS},
                'has_figure': {'type': 'noul', 'instructions': 'Does this first page contain a figure, chart or plot?'}}


FOOD_CLASSES = []  # filled from HF features at build time and stored in items.json meta

STATE_TEXT = {'image': 'The attached photo.', 'video': 'The attached video clip.', 'pdf': 'The attached document (first page of a paper).'}
MIME = {'image': 'image/jpeg', 'video': 'video/mp4', 'pdf': 'application/pdf'}
MODALITY = {'coco': 'image', 'food': 'image', 'product': 'image', 'video': 'video', 'pdf': 'pdf'}

# ---------- HTTP ----------

def http_get(url, timeout=120):
    req = urllib.request.Request(url, headers={'User-Agent': HEADERS['User-Agent']})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def hf_rows(ds, config, split, offset, length=1):
    q = urllib.parse.urlencode({'dataset': ds, 'config': config, 'split': split, 'offset': offset, 'length': length})
    for a in range(5):
        try:
            return json.loads(http_get('https://datasets-server.huggingface.co/rows?' + q))
        except Exception:
            time.sleep(2 * (a + 1))
    return {}


# ---------- build ----------

def build_coco(rng, n):
    import pyarrow.parquet as pq
    path = os.path.join(RAW, 'coco-val0.parquet')
    t = pq.read_table(path, columns=['image_id', 'image', 'objects'])
    idx = rng.sample(range(t.num_rows), n)
    out = []
    for i in idx:
        r = t.slice(i, 1).to_pylist()[0]
        cats = {COCO_NAMES[c] for c in r['objects']['category']}
        fn = 'coco-%d.jpg' % r['image_id']
        open(os.path.join(MEDIA, fn), 'wb').write(r['image']['bytes'])
        out.append({'task': 'coco', 'id': 'coco-%d' % r['image_id'], 'file': fn, 'gold': {
            'person': 'person' in cats, 'vehicle': bool(cats & VEHICLE), 'animal': bool(cats & ANIMAL), 'food': bool(cats & FOODC)}})
    return out


def build_parquet(task, shard, n, rng, conv, cols):
    """Sample n rows from one downloaded HF parquet shard (the datasets-server rows API rate-limits per-row sampling)."""
    import pyarrow.parquet as pq
    t = pq.read_table(os.path.join(RAW, shard), columns=cols)
    out = []
    for i in rng.sample(range(t.num_rows), t.num_rows):
        if len(out) >= n: break
        r = t.slice(i, 1).to_pylist()[0]
        it = conv(i, r)
        if not it: continue
        open(os.path.join(MEDIA, it['file']), 'wb').write(r['image']['bytes'])
        out.append(it)
    return out


def build_video(rng, per_class):
    tar = os.path.join(RAW, 'ucf.tar.gz')
    xdir = os.path.join(RAW, 'ucf')
    if not os.path.isdir(xdir):
        os.makedirs(xdir); subprocess.run(['tar', '-xzf', tar, '-C', xdir], check=True)
    clips = collections.defaultdict(list)
    for root, _, files in os.walk(xdir):
        for f in files:
            m = re.match(r'v_(\w+?)_g\d+_c\d+\.avi$', f)
            if m and m.group(1) in UCF: clips[m.group(1)].append(os.path.join(root, f))
    out = []
    for c in UCF:
        for p in rng.sample(sorted(clips[c]), min(per_class, len(clips[c]))):
            base = os.path.basename(p)[:-4]
            fn = base + '.mp4'
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', p, '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                            '-an', '-movflags', '+faststart', os.path.join(MEDIA, fn)], check=True)
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', '1', '-i', os.path.join(MEDIA, fn), '-frames:v', '1',
                            os.path.join(MEDIA, base + '.thumb.jpg')], check=True)
            out.append({'task': 'video', 'id': base, 'file': fn, 'gold': {'action': c}})
    return out


def oai_records(set_, from_, limit):
    recs, token = [], None
    while len(recs) < limit:
        q = {'verb': 'ListRecords', 'resumptionToken': token} if token else {'verb': 'ListRecords', 'set': set_, 'metadataPrefix': 'arXiv', 'from': from_}
        x = http_get('https://oaipmh.arxiv.org/oai?' + urllib.parse.urlencode(q), timeout=180).decode()
        for rec in re.findall(r'<arXiv .*?</arXiv>', x, re.S):
            g = lambda tag: (re.search(r'<%s>(.*?)</%s>' % (tag, tag), rec, re.S) or [None, None])[1]
            recs.append({'id': g('id'), 'categories': (g('categories') or '').split(), 'license': g('license') or '', 'title': re.sub(r'\s+', ' ', g('title') or '')})
        m = re.search(r'<resumptionToken[^>]*>([^<]+)</resumptionToken>', x)
        if not m: break
        token = m.group(1)
    return recs


def build_pdf(rng, n_math, n_other):
    ok = lambda r: 'creativecommons.org/licenses/by/' in r['license'] or 'publicdomain/zero' in r['license']
    math_recs = [r for r in oai_records('math', '2026-11-25', 1500) if ok(r) and r['categories'][0].startswith('math.')]
    other = []
    for s in ('cs', 'physics', 'q-bio'):
        other += [r for r in oai_records(s, '2026-11-25', 600) if ok(r) and not r['categories'][0].startswith('math')]
    picks = rng.sample(math_recs, n_math) + rng.sample(other, n_other)
    out = []
    for r in picks:
        aid = r['id']; safe = aid.replace('/', '_')
        full = os.path.join(RAW, 'arxiv-%s.pdf' % safe)
        try:
            if not os.path.exists(full):
                open(full, 'wb').write(http_get('https://arxiv.org/pdf/%s' % aid)); time.sleep(3)
            fn = 'arxiv-%s.p1.pdf' % safe
            subprocess.run(['qpdf', '--empty', '--pages', full, '1', '--', os.path.join(MEDIA, fn)], check=True)
            subprocess.run(['pdftoppm', '-jpeg', '-r', '40', '-singlefile', os.path.join(MEDIA, fn),
                            os.path.join(MEDIA, 'arxiv-%s.thumb' % safe)], check=True)
        except Exception as e:
            print('pdf skip', aid, e); continue
        prim = r['categories'][0]
        field = prim.split('.')[0]
        if field not in FIELDS: field = 'physics'  # astro-ph, cond-mat, hep-*, gr-qc, quant-ph, nlin
        out.append({'task': 'pdf', 'id': 'arxiv-' + aid, 'file': fn, 'gold': {'is_math': field == 'math', 'field': field},
                    'meta': {'primary': prim, 'license': r['license'], 'title': r['title']}})
    return out


def build():
    rng = random.Random(SEED)
    os.makedirs(MEDIA, exist_ok=True)
    feats = json.loads(http_get('https://datasets-server.huggingface.co/info?dataset=ethz/food101'))['dataset_info']['default']['features']
    names = feats['label']['names']
    FOOD_CLASSES[:] = names
    items = []
    items += build_coco(rng, 900)
    print('coco', len(items))
    items += build_parquet('food', 'food-val0.parquet', 500, rng,
                           lambda i, r: {'task': 'food', 'id': 'food101-val0-%d' % i, 'file': 'food-%d.jpg' % i,
                                         'gold': {'dish': names[r['label']], 'dessert': names[r['label']] in DESSERTS}}, ['image', 'label'])
    print('food', len(items))
    items += build_parquet('product', 'fashion0.parquet', 650, rng,
                           lambda i, r: {'task': 'product', 'id': 'fashion-%d' % r['id'], 'file': 'fashion-%d.jpg' % r['id'],
                                         'gold': {'category': r['masterCategory']}, 'meta': {'articleType': r['articleType']}}
                           if r['masterCategory'] in PRODUCT_CATS else None, ['id', 'image', 'masterCategory', 'articleType'])
    print('product', len(items))
    items += build_video(rng, 15)
    print('video', len(items))
    items += build_pdf(rng, 25, 25)
    print('pdf', len(items))
    rng.shuffle(items)
    json.dump({'food_classes': names, 'items': items}, open(ITEMS, 'w'), indent=0)
    print(collections.Counter(i['task'] for i in items))


# ---------- calls ----------

def load_items():
    d = json.load(open(ITEMS))
    FOOD_CLASSES[:] = d['food_classes']
    return d['items']


def media_part(mod, data):
    if mod == 'image':
        return {'type': 'image_url', 'image_url': {'url': 'data:image/jpeg;base64,' + data}}
    if mod == 'video':
        return {'type': 'video_url', 'video_url': {'url': 'data:video/mp4;base64,' + data}}
    return {'type': 'file', 'file': {'file_data': 'data:application/pdf;base64,' + data, 'filename': 'page1.pdf'}}


def request_body(it):
    mod = MODALITY[it['task']]
    data = base64.b64encode(open(os.path.join(MEDIA, it['file']), 'rb').read()).decode()
    return {'model': MODEL, 'state': [STATE_TEXT[mod], media_part(mod, data)], 'questions': questions(it['task'])}


def post(body, timeout=180):
    h = dict(HEADERS); h['Authorization'] = 'Bearer ' + os.environ['OPENROUTER_API_KEY']
    req = urllib.request.Request(OR_URL, data=json.dumps(body).encode(), method='POST', headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, {'error': e.code, 'detail': e.read().decode(errors='replace')[:500]}
    except Exception as e:
        return 0, {'error': 'network', 'detail': str(e)[:200]}


VERBOSE = '-v' in sys.argv


def line(rec):
    """One terminal line per call: time, task, id, latency, top answers."""
    if rec['status'] != 200:
        return '%s %-7s %-28s %5.2fs  ERR %s' % (time.strftime('%H:%M:%S', time.localtime(rec['t_end'])), rec['task'], rec['id'][:28], rec['latency'], rec['status'])
    parts = []
    for k, a in rec['out']['answers'].items():
        parts.append('%s=%s' % (k, ('%.2f' % a['noul']) if a['type'] == 'noul' else a.get('choice')))
    return '%s %-7s %-28s %5.2fs  %s' % (time.strftime('%H:%M:%S', time.localtime(rec['t_end'])), rec['task'], rec['id'][:28], rec['latency'], ' '.join(parts))


def call_cost(out):
    u = out.get('usage') or {}
    c = u.get('cost') or 0
    up = (u.get('cost_details') or {}).get('upstream_inference_cost') or 0
    return max(float(c), float(up))


def is_geo(out):
    return 'location is not supported' in str(out.get('detail', ''))


def run(conc=16, retry_geo_delay=20):
    items = load_items()
    done = set(); spent = 0.0
    if os.path.exists(CALLS):
        for l in open(CALLS):
            d = json.loads(l); spent += d.get('cost', 0)
            if d['status'] == 200: done.add(d['id'])
    order = {'coco': 0, 'food': 0, 'product': 0, 'video': 1, 'pdf': 2}
    todo = sorted([i for i in items if i['id'] not in done], key=lambda i: order[i['task']])  # images, then video, then PDF
    print('todo', len(todo), 'spent so far %.4f' % spent, flush=True)
    lock = threading.Lock(); state = {'spent': spent, 'n': 0, 'stop': False}
    t0 = time.time()

    def job(it, attempt=1):
        if state['stop']: return
        body = request_body(it)
        ts = time.time(); status, out = post(body); te = time.time()
        rec = {'id': it['id'], 'task': it['task'], 'attempt': attempt, 't_start': ts, 't_end': te, 'latency': te - ts,
               'status': status, 'bytes': os.path.getsize(os.path.join(MEDIA, it['file'])),
               'n_questions': len(body['questions']), 'cost': call_cost(out) if status == 200 else 0.0, 'out': out}
        with lock:
            state['spent'] += rec['cost']; state['n'] += 1
            with open(CALLS, 'a') as f: f.write(json.dumps(rec) + '\n')
            if VERBOSE: print(line(rec), flush=True)
            if state['n'] % 100 == 0:
                el = time.time() - t0
                print('%5d calls  %.1f/min  $%.4f' % (state['n'], state['n'] / el * 60, state['spent']), flush=True)
            if state['spent'] >= BUDGET_USD:
                state['stop'] = True; print('BUDGET CAP REACHED', flush=True)
        if status != 200 and attempt == 1 and (is_geo(out) or status in (0, 408, 429, 500, 502, 503, 504)):
            time.sleep(retry_geo_delay if is_geo(out) else 5)
            job(it, 2)

    with ThreadPoolExecutor(conc) as ex:
        list(ex.map(job, todo))
    print('done %d calls in %.1fs, spent $%.4f' % (state['n'], time.time() - t0, state['spent']), flush=True)


# ---------- report ----------

def pct(xs, p):
    if not xs: return None
    xs = sorted(xs); k = (len(xs) - 1) * p
    lo, hi = math.floor(k), math.ceil(k)
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)


def grade(task, q, ans, gold):
    if q not in gold: return None
    g = gold[q]
    if ans['type'] == 'noul':
        return (ans['noul'] >= 0.5) == bool(g)
    return ans.get('choice') == g


def final_calls():
    """Last record per item (the retry if there was one) plus all attempts."""
    allr = [json.loads(l) for l in open(CALLS)]
    last = {}
    for r in allr: last[r['id']] = r
    return allr, last


def report():
    items = {i['id']: i for i in load_items()}
    allr, last = final_calls()
    res = {'model': MODEL, 'tasks': {}, 'attempts': len(allr)}
    for task in ['coco', 'food', 'product', 'video', 'pdf']:
        rs = [r for r in last.values() if r['task'] == task]
        ok = [r for r in rs if r['status'] == 200]
        lat = [r['latency'] for r in allr if r['task'] == task and r['status'] == 200]
        qs = {}
        for q in questions(task) if task != 'food' else ['dish', 'dessert']:
            g = [grade(task, q, r['out']['answers'][q], items[r['id']]['gold']) for r in ok if q in r['out'].get('answers', {})]
            g2 = [x for x in g if x is not None]
            yes = [r['out']['answers'][q].get('noul') for r in ok if q in r['out'].get('answers', {}) and r['out']['answers'][q]['type'] == 'noul']
            qs[q] = {'labelled': len(g2), 'accuracy': (sum(g2) / len(g2)) if g2 else None,
                     'yes_rate': (sum(1 for y in yes if y >= 0.5) / len(yes)) if yes else None}
        errs = collections.Counter()
        for r in allr:
            if r['task'] == task and r['status'] != 200:
                errs['geo' if is_geo(r['out']) else str(r['status'])] += 1
        tok = [r['out'].get('usage', {}).get('input_tokens', 0) for r in ok]
        res['tasks'][task] = {'items': len(rs), 'answered': len(ok), 'questions_per_call': len(questions(task) if task != 'food' else ['d', 'd']),
                              'p50': pct(lat, .5), 'p95': pct(lat, .95), 'mean_input_tokens': (sum(tok) / len(tok)) if tok else None,
                              'cost': sum(r['cost'] for r in allr if r['task'] == task), 'errors': dict(errs), 'questions': qs}
    ok_all = [r for r in allr if r['status'] == 200]
    t0 = min(r['t_start'] for r in allr); t1 = max(r['t_end'] for r in allr)
    res['wall_s'] = t1 - t0
    res['items_per_min'] = len([r for r in last.values() if r['status'] == 200]) / (t1 - t0) * 60
    res['p50'] = pct([r['latency'] for r in ok_all], .5); res['p95'] = pct([r['latency'] for r in ok_all], .95)
    res['cost'] = sum(r['cost'] for r in allr)
    res['answered'] = sum(1 for r in last.values() if r['status'] == 200)
    res['items'] = len(last)
    res['decisions'] = sum(len(r['out'].get('answers', {})) for r in ok_all)
    json.dump(res, open(os.path.join(HERE, 'results.json'), 'w'), indent=1)
    write_md(res)
    print(json.dumps(res, indent=1)[:3000])


def fmt(x, d=3):
    return '-' if x is None else ('%.*f' % (d, x))


def write_md(res):
    L = ['# gemini-decision-1 large multimodal run', '',
         'One model, `google/gemini-decision-1`, called only through OpenRouter `POST /api/alpha/decisions`. '
         'Each call sends one media file and several questions. Harness: `bench/gemini/run.py`; raw calls: `calls.jsonl`; items and gold labels: `items.json`.', '',
         'Items: %d. Answered: %d. Decisions returned: %d. Attempts (with retries): %d. Wall time: %.0f s. Throughput: %.0f items per minute. '
         'p50 latency %.2f s, p95 %.2f s. Cost: $%.4f.' % (res['items'], res['answered'], res['decisions'], res['attempts'], res['wall_s'],
                                                           res['items_per_min'], res['p50'], res['p95'], res['cost']), '',
         '| Task | Items | Answered | Questions per call | p50 s | p95 s | Mean input tokens | Cost USD | Errors |', '|---|---|---|---|---|---|---|---|---|']
    for t, d in res['tasks'].items():
        L.append('| %s | %d | %d | %d | %s | %s | %s | %.4f | %s |' % (t, d['items'], d['answered'], d['questions_per_call'], fmt(d['p50'], 2), fmt(d['p95'], 2),
                                                                     fmt(d['mean_input_tokens'], 0), d['cost'], json.dumps(d['errors']) if d['errors'] else '0'))
    L += ['', '## Accuracy per question', '', '| Task | Question | Labelled items | Accuracy | Yes rate |', '|---|---|---|---|---|']
    for t, d in res['tasks'].items():
        for q, s in d['questions'].items():
            L.append('| %s | %s | %d | %s | %s |' % (t, q, s['labelled'], fmt(s['accuracy']), fmt(s['yes_rate'])))
    L += ['', 'Questions without gold labels (product white_bg, text, model; video outdoor; pdf has_figure) show only the yes rate.']
    L += ['', '## Datasets and licences', '',
          '| Task | Source | Licence | Items |', '|---|---|---|---|',
          '| coco | `detection-datasets/coco` val shard 0 (parquet) | COCO: annotations CC BY 4.0; images under their Flickr licences | 900 |',
          '| food | `ethz/food101` validation shard 0 (34 of 101 classes present; question lists all 101) | HF card: unknown | 500 |',
          '| product | `ashraq/fashion-product-images-small` train shard 0, masterCategory in Apparel/Accessories/Footwear/Personal Care | HF card: none; Kaggle source lists MIT (not verified) | 650 |',
          '| video | `sayakpaul/ucf101-subset` (AVI converted to H.264 MP4, no audio) | Apache-2.0 | 150 |',
          '| pdf | arXiv OAI-PMH listings from 2026-11-25, page 1 cut with qpdf; 25 primary math, 25 cs/physics/q-bio/stat | CC BY 4.0 (47), CC0 (3), checked per paper | 50 |']
    if os.path.exists(SWEEP):
        sw = [json.loads(l) for l in open(SWEEP)]
        L += ['', '## Questions per call (sweep.jsonl, kind=questions)', '', '12 COCO images per row, sequential calls.', '',
              '| Questions | OK | Median input tokens | Mean cost per call | p50 s |', '|---|---|---|---|---|']
        for k in sorted({r['n_questions'] for r in sw if r['kind'] == 'questions'}):
            rs = [r for r in sw if r['kind'] == 'questions' and r['n_questions'] == k and r['status'] == 200]
            L.append('| %d | %d | %d | %.6f | %.2f |' % (k, len(rs), sorted(r['input_tokens'] for r in rs)[len(rs) // 2], sum(r['cost'] for r in rs) / len(rs), pct([r['latency'] for r in rs], .5)))
        L += ['', '## Throughput by concurrency (sweep.jsonl, kind=conc)', '', 'Same 240 COCO images, 4 questions each, no retries. The first concurrency-16 pass hit a local network failure (13 resets or timeouts); the row uses the second pass (later records).', '',
              '| Concurrency | OK | Items per minute | p50 s | p95 s | Errors |', '|---|---|---|---|---|---|']
        for conc in (4, 16, 32, 64):
            rs = [r for r in sw if r['kind'] == 'conc' and r['conc'] == conc]
            if conc == 16: rs = rs[-240:]
            ok = [r for r in rs if r['status'] == 200]
            wall = max(r['t_end'] for r in rs) - min(r['t_start'] for r in rs)
            errs = collections.Counter('geo' if 'location is not supported' in (r['err'] or '') else str(r['status']) for r in rs if r['status'] != 200)
            L.append('| %d | %d/%d | %.0f | %.2f | %.2f | %s |' % (conc, len(ok), len(rs), len(ok) / wall * 60, pct([r['latency'] for r in ok], .5), pct([r['latency'] for r in ok], .95), json.dumps(dict(errs)) if errs else '0'))
        lo = [r for r in sw if r['kind'] == 'lowres' and r['status'] == 200]
        if lo:
            items = {i['id']: i for i in load_items()}
            acc = sum(sum((r['answers'][q]['noul'] >= .5) == items[r['id']]['gold'][q] for q in items[r['id']]['gold']) for r in lo) / (4 * len(lo))
            L += ['', '## Image detail low (sweep.jsonl, kind=lowres)', '',
                  'First 200 COCO items again with `image_url.detail = "low"`: %d answered, mean input tokens %.0f, mean cost $%.7f, accuracy %.4f over %d labelled answers, p50 %.2f s.'
                  % (len(lo), sum(r['input_tokens'] for r in lo) / len(lo), sum(r['cost'] for r in lo) / len(lo), acc, 4 * len(lo), pct([r['latency'] for r in lo], .5))]
        L += ['', 'Geo errors: HTTP 400 "User location is not supported for the API use." appeared on 2 sweep calls at concurrency 64 and on no main-run call. They are counted apart from model errors.']
    open(os.path.join(HERE, 'results.md'), 'w').write('\n'.join(L) + '\n')


# ---------- extra measurements ----------
SWEEP = os.path.join(HERE, 'sweep.jsonl')


def sweep(levels=(4, 16, 32, 64), n=240):
    """Throughput at several concurrency levels on the same COCO images (repeat calls, separate file)."""
    items = [i for i in load_items() if i['task'] == 'coco'][:n]
    for conc in levels:
        recs, lock = [], threading.Lock()
        t0 = time.time()

        def job(it):
            body = request_body(it); ts = time.time(); st, out = post(body); te = time.time()
            r = {'kind': 'conc', 'conc': conc, 'id': it['id'], 't_start': ts, 't_end': te, 'latency': te - ts, 'status': st,
                 'cost': call_cost(out) if st == 200 else 0.0, 'err': None if st == 200 else str(out.get('detail'))[:300]}
            with lock:
                recs.append(r)
                with open(SWEEP, 'a') as f: f.write(json.dumps(r) + '\n')
        with ThreadPoolExecutor(conc) as ex: list(ex.map(job, items))
        ok = [r for r in recs if r['status'] == 200]
        print('conc %3d  %d/%d ok  %.0f items/min  p50 %.2f  p95 %.2f' % (conc, len(ok), len(recs), len(ok) / (time.time() - t0) * 60,
              pct([r['latency'] for r in ok], .5), pct([r['latency'] for r in ok], .95)), flush=True)


def qscale(counts=(1, 4, 16, 64, 256, 1000), n=12):
    """Latency and tokens as the number of questions on one image grows. Extra questions are real COCO class checks, repeated with suffixes."""
    items = [i for i in load_items() if i['task'] == 'coco'][:n]
    base = [('has_%s' % c.replace(' ', '_'), 'Is there a %s in the photo?' % c) for c in COCO_NAMES]
    for k in counts:
        lat = []
        for it in items:
            qs = {}
            for j in range(k):
                key, txt = base[j % len(base)]
                if j >= len(base): key = '%s_%d' % (key, j // len(base))
                qs[key] = {'type': 'noul', 'instructions': txt}
            body = request_body(it); body['questions'] = qs
            ts = time.time(); st, out = post(body); te = time.time()
            u = out.get('usage', {}) if st == 200 else {}
            r = {'kind': 'questions', 'n_questions': k, 'id': it['id'], 'latency': te - ts, 'status': st, 'input_tokens': u.get('input_tokens'),
                 'cost': call_cost(out) if st == 200 else 0.0, 'n_answers': len(out.get('answers', {})) if st == 200 else 0,
                 'err': None if st == 200 else str(out.get('detail'))[:300]}
            with open(SWEEP, 'a') as f: f.write(json.dumps(r) + '\n')
            if st == 200: lat.append(r['latency'])
        print('q=%4d  ok %d/%d  p50 %.2f s' % (k, len(lat), len(items), pct(lat, .5) or -1), flush=True)


def lowres(n=200):
    """Same COCO images and questions with image_url detail=low, to compare tokens, cost and accuracy."""
    items = [i for i in load_items() if i['task'] == 'coco'][:n]
    lock = threading.Lock()

    def job(it):
        body = request_body(it); body['state'][1]['image_url']['detail'] = 'low'
        ts = time.time(); st, out = post(body); te = time.time()
        r = {'kind': 'lowres', 'id': it['id'], 'latency': te - ts, 'status': st, 'cost': call_cost(out) if st == 200 else 0.0,
             'input_tokens': (out.get('usage') or {}).get('input_tokens'), 'answers': out.get('answers'),
             'err': None if st == 200 else str(out.get('detail'))[:300]}
        with lock, open(SWEEP, 'a') as f: f.write(json.dumps(r) + '\n')
    with ThreadPoolExecutor(16) as ex: list(ex.map(job, items))
    print('lowres done', flush=True)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'report'
    if cmd == 'build': build()
    elif cmd == 'run':
        conc = int(sys.argv[sys.argv.index('--conc') + 1]) if '--conc' in sys.argv else 16
        run(conc)
    elif cmd == 'sweep': sweep()
    elif cmd == 'qscale': qscale()
    elif cmd == 'lowres': lowres()
    else: report()
