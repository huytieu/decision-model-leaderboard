# Hot dog or not: Gemini Decision 1 against Gemini Decision 2 on the same COCO photos.
# Usage: python3 run.py build | run | report
# build needs pyarrow and pillow, plus the two COCO val parquet shards in $HOTDOG_RAW
#   (https://huggingface.co/api/datasets/detection-datasets/coco/parquet/default/val/0.parquet and 1.parquet).
# Full-size photos stay out of git in $HOTDOG_RAW/media; the site gets 480 px WebP copies in web/assets/hotdog/.
# Keys come from env (OPENROUTER_API_KEY) and are never printed. Only POST /api/alpha/decisions is called.
import base64, collections, json, os, random, sys, threading, time
import urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RAW = os.environ.get('HOTDOG_RAW', os.path.join(HERE, 'raw'))
MEDIA = os.path.join(RAW, 'media')
THUMBS = os.path.join(ROOT, 'web', 'assets', 'hotdog')
ITEMS = os.path.join(HERE, 'items.json')
CALLS = os.path.join(HERE, 'calls.jsonl')
SEED = 42
MODELS = ['google/gemini-decision-1', 'google/gemini-decision-2']
OR_URL = 'https://openrouter.ai/api/alpha/decisions'
HEADERS = {'HTTP-Referer': 'https://github.com/huytieu/decision-model-leaderboard',
           'X-OpenRouter-Title': 'Decision Model Leaderboard', 'Content-Type': 'application/json',
           'User-Agent': 'decision-model-leaderboard/0.1'}

COCO_NAMES = ["person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light", "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch", "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse", "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier", "toothbrush"]
# class -> photos to take. Look-alikes share a bun, a tube shape or a name with a hot dog.
PLAN = [('hot dog', 20), ('sandwich', 10), ('dog', 8), ('pizza', 6), ('donut', 6), ('banana', 6), ('carrot', 4)]
SUBJECT = {'hot dog': 'hot_dog', 'sandwich': 'sandwich', 'dog': 'dog', 'pizza': 'pizza', 'donut': 'donut',
           'banana': 'produce', 'carrot': 'produce'}
Q = {
    'hotdog': {'type': 'noul', 'instructions': 'Is there a hot dog (a sausage in a bun) in the photo?'},
    'subject': {'type': 'choice', 'instructions': 'What is the main subject of the photo?',
                'criteria': {'hot_dog': 'a hot dog: a sausage in a bun', 'sandwich': 'a sandwich or burger',
                             'pizza': 'pizza', 'donut': 'a donut', 'produce': 'fruit or vegetables',
                             'dog': 'a dog, the animal', 'other': 'something else'}},
}


def build():
    import io
    import pyarrow.parquet as pq
    from PIL import Image
    rng = random.Random(SEED)
    os.makedirs(MEDIA, exist_ok=True); os.makedirs(THUMBS, exist_ok=True)
    pool = collections.defaultdict(list)  # class -> [(share of the photo, shard, row)]
    for shard in ('coco-val0.parquet', 'coco-val1.parquet'):
        pf = pq.ParquetFile(os.path.join(RAW, shard))
        row = 0
        for b in pf.iter_batches(batch_size=256, columns=['image_id', 'width', 'height', 'objects']):
            for r in b.to_pylist():
                cats = [COCO_NAMES[c] for c in r['objects']['category']]
                area = collections.Counter()
                for c, a in zip(cats, r['objects']['area']):
                    area[c] += a / float(r['width'] * r['height'])
                has_hd = 'hot dog' in area
                for cls, _ in PLAN:
                    if cls not in area: continue
                    if cls != 'hot dog' and has_hd: continue          # look-alikes carry no hot dog label
                    # a look-alike must be the main subject; a hot dog only has to fill 4% of the photo
                    if area[cls] >= 0.04 if cls == 'hot dog' else (cls == max(area, key=area.get) and area[cls] >= 0.15):
                        pool[cls].append((shard, row, r['image_id']))
                row += 1
    items = []
    for cls, n in PLAN:
        pick = rng.sample(sorted(pool[cls]), min(n, len(pool[cls])))
        print(cls, 'pool', len(pool[cls]), 'taken', len(pick))
        for shard, row, iid in pick:
            items.append({'id': 'coco-%d' % iid, 'file': 'coco-%d.jpg' % iid, 'coco_class': cls, 'shard': shard, 'row': row,
                          'gold': {'hotdog': cls == 'hot dog', 'subject': SUBJECT[cls]}})
    by = collections.defaultdict(list)
    for it in items: by[it['shard']].append(it)
    for shard, its in by.items():
        t = pq.read_table(os.path.join(RAW, shard), columns=['image'])
        for it in its:
            raw = t.slice(it['row'], 1).to_pylist()[0]['image']['bytes']
            im = Image.open(io.BytesIO(raw)).convert('RGB')
            im.save(os.path.join(MEDIA, it['file']), 'JPEG', quality=90)
            im.thumbnail((480, 480))
            im.save(os.path.join(THUMBS, it['id'] + '.webp'), 'WEBP', quality=72)
            it['w'], it['h'] = im.size
            del it['shard'], it['row']
    rng.shuffle(items)
    json.dump(items, open(ITEMS, 'w'), indent=1)
    print(len(items), 'items')


def post(payload, retries=4):
    body = json.dumps(payload).encode()
    delay = 1.0
    for a in range(retries):
        req = urllib.request.Request(OR_URL, data=body, method='POST',
                                     headers=dict(HEADERS, Authorization='Bearer ' + os.environ['OPENROUTER_API_KEY']))
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code in (408, 429, 500, 502, 503, 529) and a < retries - 1:
                time.sleep(delay); delay *= 2; continue
            return {'error': e.code, 'detail': e.read().decode()[:300]}
        except Exception as e:
            if a < retries - 1:
                time.sleep(delay); delay *= 2; continue
            return {'error': 'network', 'detail': str(e)[:200]}


def run():
    items = json.load(open(ITEMS))
    done = set()
    if os.path.exists(CALLS):
        for l in open(CALLS):
            d = json.loads(l)
            if 'error' not in d['out']: done.add((d['model'], d['id']))
    lock = threading.Lock()

    def job(it):
        data = base64.b64encode(open(os.path.join(MEDIA, it['file']), 'rb').read()).decode()
        state = ['The attached photo.', {'type': 'image_url', 'image_url': {'url': 'data:image/jpeg;base64,' + data}}]
        order = MODELS if int(it['id'].split('-')[1]) % 2 else MODELS[::-1]   # alternate which model goes first
        for m in order:
            if (m, it['id']) in done: continue
            t = time.time()
            out = post({'model': m, 'state': state, 'questions': Q})
            with lock, open(CALLS, 'a') as f:
                f.write(json.dumps({'model': m, 'id': it['id'], 'gold': it['gold'], 'latency': round(time.time() - t, 3), 'out': out}) + '\n')

    with ThreadPoolExecutor(4) as ex:
        list(ex.map(job, items))
    print('done')


def answers():
    """(model, id) -> the last answered call."""
    got = {}
    for l in open(CALLS):
        d = json.loads(l)
        if 'error' not in d['out']: got[(d['model'], d['id'])] = d
    return got


def report():
    items = json.load(open(ITEMS))
    got = answers()
    res = {'run': os.environ.get('RUN_DATE', time.strftime('%Y-%m-%d')), 'questions': Q, 'models': {}, 'items': []}
    for m in MODELS:
        n = hd_ok = sub_ok = 0; brier = 0.0; lat = []; cost = 0.0; fp = fn = 0
        for it in items:
            d = got.get((m, it['id']))
            if not d: continue
            a = d['out']['answers']; n += 1
            p = float(a['hotdog']['noul']); g = it['gold']['hotdog']
            hd_ok += (p >= 0.5) == g; brier += (p - (1.0 if g else 0.0)) ** 2
            fp += (p >= 0.5) and not g; fn += (p < 0.5) and g
            sub_ok += a['subject']['choice'] == it['gold']['subject']
            lat.append(d['latency'])
            u = d['out'].get('usage', {})
            cost += u.get('cost') or (u.get('cost_details') or {}).get('upstream_inference_cost') or 0
        lat.sort()
        res['models'][m] = {'answered': n, 'hotdog_accuracy': round(hd_ok / n, 4), 'hotdog_brier': round(brier / n, 4),
                            'false_hot_dogs': fp, 'missed_hot_dogs': fn, 'subject_accuracy': round(sub_ok / n, 4),
                            'p50_s': round(lat[len(lat) // 2], 2), 'cost_usd': round(cost, 5)}
    for it in items:
        row = {'id': it['id'], 'cls': it['coco_class'], 'w': it['w'], 'h': it['h'], 'gold': it['gold'], 'm': []}
        for m in MODELS:
            d = got.get((m, it['id']))
            if not d: row['m'].append(None); continue
            a = d['out']['answers']
            pr = a['subject'].get('probabilities') or {}
            row['m'].append({'p': round(float(a['hotdog']['noul']), 3), 'subject': a['subject']['choice'],
                             'ps': round(float(pr.get(a['subject']['choice'], 0)), 3), 'lat': d['latency']})
        res['items'].append(row)
    json.dump(res, open(os.path.join(HERE, 'results.json'), 'w'), indent=1)
    L = ['# Hot dog or not: Gemini Decision 1 against Gemini Decision 2', '',
         'Run %s. %d COCO 2017 validation photos: %d with a labelled hot dog that fills at least 4%% of the frame and %d look-alikes '
         '(sandwich, dog the animal, pizza, donut, banana, carrot) with no hot dog label. Each call sends one photo and both questions. '
         'Both models go through OpenRouter `POST /api/alpha/decisions`. Gold comes from the COCO object labels. Harness: `bench/hotdog/run.py`; raw calls: `calls.jsonl`.' % (res['run'], len(items), sum(i['gold']['hotdog'] for i in items), sum(not i['gold']['hotdog'] for i in items)), '',
         '| Model | Answered | Hot dog yes/no accuracy | Brier | False hot dogs | Missed hot dogs | Main subject accuracy | p50 s | Cost USD |', '|---|---|---|---|---|---|---|---|---|']
    for m, r in res['models'].items():
        L.append('| %s | %d/%d | %.3f | %.3f | %d | %d | %.3f | %.2f | %.4f |' % (m, r['answered'], len(items), r['hotdog_accuracy'], r['hotdog_brier'],
                                                                           r['false_hot_dogs'], r['missed_hot_dogs'], r['subject_accuracy'], r['p50_s'], r['cost_usd']))
    L += ['', 'Questions:', '', '- `hotdog` (noul): ' + Q['hotdog']['instructions'], '- `subject` (choice): ' + Q['subject']['instructions'] + ' Options: ' + ', '.join(Q['subject']['criteria']) + '.', '',
          'This is a small sample: one photo moves accuracy by about 1.7 points. The two models ran minutes apart with the call order alternated, so the latency columns are comparable.', '',
          'Photos: COCO 2017 validation via `detection-datasets/coco` on Hugging Face. Annotations CC BY 4.0 (COCO Consortium); images come from Flickr under the licence each photographer chose, see https://cocodataset.org/#termsofuse.']
    open(os.path.join(HERE, 'results.md'), 'w').write('\n'.join(L) + '\n')
    print('\n'.join(L[2:7]))


if __name__ == '__main__':
    {'build': build, 'run': run, 'report': report}[sys.argv[1]]()
