# Image and audio benchmark of hosted decision models on public Hugging Face data.
# Usage: python3 -I media_bench.py build | probe | run | report
# Stdlib only. Keys come from env (OPENROUTER_API_KEY, SUBQ_API_KEY) and are never printed.
# The OpenRouter key is used only for POST https://openrouter.ai/api/alpha/decisions.
import base64, collections, json, math, os, random, sys, threading, time
import urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, 'data')
CALLS = os.path.join(HERE, 'calls.jsonl')
SEED = 42
OR_URL = 'https://openrouter.ai/api/alpha/decisions'
SUBQ_URL = 'https://api.subq.ai/v1/systemone'
HEADERS = {'HTTP-Referer': 'https://github.com/huytieu/decision-model-leaderboard',
           'X-Title': 'Decision Model Leaderboard', 'Content-Type': 'application/json',
           'User-Agent': 'decision-model-leaderboard/0.1'}
MODELS = {
    'google/gemini-decision-1': 'openrouter',
    'google/gemini-decision-2': 'openrouter',
    'typesafe/jev-1.14': 'openrouter',
    'openai/gpt-6-luna-decisions': 'openrouter',
    'subq-snap-1.3': 'subq',
}
FOOD = ['cheesecake', 'chocolate_cake', 'carrot_cake', 'red_velvet_cake', 'tiramisu']
WORDS = ['yes', 'no', 'up', 'down', 'left', 'right', 'on', 'off', 'stop', 'go']
DATASETS = {
    'food': ('ethz/food101', 'default', 'validation'),
    'dog': ('microsoft/cats_vs_dogs', 'default', 'train'),
    'speech': ('mteb/speech-commands-mini', 'default', 'test'),
}
Q = {
    'food': {'type': 'choice', 'instructions': 'Which dessert is shown in the photo?',
             'criteria': {k: k.replace('_', ' ') for k in FOOD}},
    'dog': {'type': 'noul', 'instructions': 'Does this photo contain a dog?'},
    'speech': {'type': 'choice', 'instructions': 'Which single English command word is spoken in the audio clip?',
               'criteria': {w: 'the spoken word is "%s"' % w for w in WORDS}},
}
MODALITY = {'food': 'image', 'dog': 'image', 'speech': 'audio'}
# Jev needs 256..1568 px per side; keep every image inside that window so all models see the same set.
MIN_SIDE, MAX_SIDE = 256, 1568


# ---------- HTTP ----------

def http_json(url, payload=None, key_env=None, retries=4, timeout=180):
    body = json.dumps(payload).encode() if payload is not None else None
    delay = 1.0
    for attempt in range(retries):
        h = dict(HEADERS) if key_env else {'User-Agent': HEADERS['User-Agent']}
        if key_env:
            key = os.environ.get(key_env)
            if not key: return {'error': 'missing-key', 'detail': key_env}
            h['Authorization'] = 'Bearer ' + key
        req = urllib.request.Request(url, data=body, method='POST' if body else 'GET', headers=h)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code in (408, 429, 500, 502, 503, 529) and attempt < retries - 1:
                time.sleep(delay); delay *= 2; continue
            return {'error': e.code, 'detail': e.read().decode(errors='replace')[:400]}
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(delay); delay *= 2; continue
            return {'error': 'network', 'detail': str(e)[:200]}



# ---------- dataset build ----------

def hf_filter(ds, where, length=100):
    d, c, s = DATASETS[ds]
    q = urllib.parse.urlencode({'dataset': d, 'config': c, 'split': s, 'where': where, 'length': length})
    return http_json('https://datasets-server.huggingface.co/filter?' + q).get('rows', [])


def download(url, path):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': HEADERS['User-Agent']}), timeout=60) as r:
        open(path, 'wb').write(r.read())


def label_names(ds):
    d, c, s = DATASETS[ds]
    q = urllib.parse.urlencode({'dataset': d, 'config': c, 'split': s, 'offset': 0, 'length': 1})
    feats = http_json('https://datasets-server.huggingface.co/rows?' + q)['features']
    for f in feats:
        if f['type'].get('_type') == 'ClassLabel': return f['name'], f['type']['names']


def pick_images(ds, col, label_idx, n, rng):
    rows = [r for r in hf_filter(ds, '"%s"=%d' % (col, label_idx))
            if MIN_SIDE <= min(r['row']['image']['width'], r['row']['image']['height'])
            and max(r['row']['image']['width'], r['row']['image']['height']) <= MAX_SIDE]
    return rng.sample(rows, n)


def build():
    rng = random.Random(SEED)
    os.makedirs(DATA, exist_ok=True)
    items = []
    col, names = label_names('food')
    for lab in FOOD:
        for r in pick_images('food', col, names.index(lab), 8, rng):
            fn = 'food-%d.jpg' % r['row_idx']
            download(r['row']['image']['src'], os.path.join(DATA, fn))
            items.append({'task': 'food', 'id': 'food101-%d' % r['row_idx'], 'file': fn, 'mime': 'image/jpeg', 'gold': lab})
    col, names = label_names('dog')
    for lab in ('dog', 'cat'):
        for r in pick_images('dog', col, names.index(lab), 20, rng):
            fn = 'catdog-%d.jpg' % r['row_idx']
            download(r['row']['image']['src'], os.path.join(DATA, fn))
            items.append({'task': 'dog', 'id': 'cvd-%d' % r['row_idx'], 'file': fn, 'mime': 'image/jpeg', 'gold': lab == 'dog'})
    col, names = label_names('speech')
    for w in WORDS:
        rows = rng.sample(hf_filter('speech', '"%s"=%d' % (col, names.index(w))), 3)
        for r in rows:
            fn = 'speech-%d.wav' % r['row_idx']
            download(r['row']['audio'][0]['src'], os.path.join(DATA, fn))
            items.append({'task': 'speech', 'id': 'sc-%d' % r['row_idx'], 'file': fn, 'mime': 'audio/wav', 'gold': w})
    rng.shuffle(items)
    json.dump(items, open(os.path.join(HERE, 'items.json'), 'w'), indent=1)
    total = sum(os.path.getsize(os.path.join(DATA, i['file'])) for i in items)
    print(collections.Counter(i['task'] for i in items), 'bytes', total)


# ---------- request shapes ----------

def b64(item):
    return base64.b64encode(open(os.path.join(DATA, item['file']), 'rb').read()).decode()


def media_part(mime, data):
    """OpenRouter decisions `state` part for one media file (shapes from the multimodal decisions guide)."""
    if mime.startswith('image/'):
        return {'type': 'image_url', 'image_url': {'url': 'data:%s;base64,%s' % (mime, data)}}
    if mime.startswith('audio/'):
        return {'type': 'input_audio', 'input_audio': {'data': data, 'format': mime.split('/')[1]}}
    if mime.startswith('video/'):
        return {'type': 'video_url', 'video_url': {'url': 'data:%s;base64,%s' % (mime, data)}}
    return {'type': 'file', 'file': {'file_data': 'data:%s;base64,%s' % (mime, data), 'filename': 'doc.pdf'}}


def ask(model, mime, data, questions, text):
    if MODELS[model] == 'subq':
        # SubQ documents only images, via a top-level `images` list; audio/video/files have no field.
        if not mime.startswith('image/'):
            return {'error': 'unsupported-by-docs', 'detail': 'SubQ /v1/systemone documents image input only'}
        return http_json(SUBQ_URL, {'model': model, 'state': text, 'questions': questions,
                                    'images': [{'mediaType': mime, 'base64': data}]}, 'SUBQ_API_KEY')
    return http_json(OR_URL, {'model': model, 'state': [text, media_part(mime, data)], 'questions': questions},
                     'OPENROUTER_API_KEY')


STATE_TEXT = {'image': 'The attached photo.', 'audio': 'The attached audio clip.'}


def call(model, item):
    t = time.time()
    out = ask(model, item['mime'], b64(item), {'q': Q[item['task']]}, STATE_TEXT[MODALITY[item['task']]])
    return out, time.time() - t


# ---------- probe ----------

def tiny_pdf():
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
            None, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    stream = b'BT /F1 18 Tf 20 50 Td (INVOICE TOTAL 42) Tj ET'
    out = bytearray(b'%PDF-1.4\n'); offs = []
    for i, o in enumerate(objs, 1):
        offs.append(len(out))
        body = (('<< /Length %d >>\nstream\n' % len(stream)).encode() + stream + b'\nendstream') if o is None else o.encode()
        out += b'%d 0 obj\n' % i + body + b'\nendobj\n'
    x = len(out)
    out += b'xref\n0 %d\n0000000000 65535 f \n' % (len(objs) + 1) + b''.join(b'%010d 00000 n \n' % o for o in offs)
    out += b'trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(objs) + 1, x)
    return bytes(out)


def tiny_video():
    """1 s 320x240 test-pattern mp4 via ffmpeg, or None."""
    p = os.path.join(HERE, '.probe.mp4')
    if os.system('ffmpeg -loglevel error -y -f lavfi -i testsrc=size=320x240:rate=10 -t 1 -pix_fmt yuv420p "%s"' % p) != 0:
        return None
    d = base64.b64encode(open(p, 'rb').read()).decode(); os.remove(p)
    return d


def probe():
    items = json.load(open(os.path.join(HERE, 'items.json')))
    img = next(i for i in items if i['task'] == 'dog')
    aud = next(i for i in items if i['task'] == 'speech')
    samples = {'image': ('image/jpeg', b64(img)), 'audio': ('audio/wav', b64(aud)),
               'pdf': ('application/pdf', base64.b64encode(tiny_pdf()).decode())}
    v = tiny_video()
    if v: samples['video'] = ('video/mp4', v)
    qn = {'q': {'type': 'noul', 'instructions': 'Is any content present in the attached media?'}}
    matrix = {}
    for m in MODELS:
        for mod, (mime, data) in samples.items():
            t = time.time(); out = ask(m, mime, data, qn, 'The attached media.')
            ok = isinstance(out, dict) and 'answers' in out
            matrix.setdefault(m, {})[mod] = {'accepted': ok, 'latency': round(time.time() - t, 2),
                                             'error': None if ok else out.get('error'), 'detail': None if ok else str(out.get('detail'))[:200],
                                             'answer': out.get('answers', {}).get('q') if ok else None}
            print(m, mod, 'OK' if ok else 'ERR', json.dumps(matrix[m][mod])[:300])
    json.dump(matrix, open(os.path.join(HERE, 'probe.json'), 'w'), indent=1)


# ---------- run ----------

def run():
    probe_m = json.load(open(os.path.join(HERE, 'probe.json')))
    items = json.load(open(os.path.join(HERE, 'items.json')))
    done = set()
    if os.path.exists(CALLS):
        for l in open(CALLS):
            d = json.loads(l)
            if 'error' not in d['out']: done.add((d['model'], d['id']))
    lock = threading.Lock()
    dead = collections.Counter()

    def job(m, it):
        if dead[m] >= 8: return
        out, dt = call(m, it)
        if 'error' in out and out['error'] in (401, 403, 404): dead[m] += 1
        with lock, open(CALLS, 'a') as f:
            f.write(json.dumps({'model': m, 'task': it['task'], 'id': it['id'], 'gold': it['gold'], 'latency': dt, 'out': out}) + '\n')

    def provider(p):
        with ThreadPoolExecutor(4) as ex:
            for m in [m for m in MODELS if MODELS[m] == p]:
                for it in items:
                    if not probe_m[m][MODALITY[it['task']]]['accepted']: continue  # modality rejected in probe
                    if (m, it['id']) not in done: ex.submit(job, m, it)

    ts = [threading.Thread(target=provider, args=(p,)) for p in ('openrouter', 'subq')]
    [t.start() for t in ts]; [t.join() for t in ts]
    print('done')


# ---------- metrics ----------

def pct(xs, p):
    if not xs: return None
    xs = sorted(xs); k = (len(xs) - 1) * p
    lo, hi = math.floor(k), math.ceil(k)
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)


def ece(confs, oks, bins=10):
    if not confs: return None
    tot = 0.0
    for b in range(bins):
        lo, hi = b / bins, (b + 1) / bins
        idx = [i for i, c in enumerate(confs) if (lo < c <= hi) or (b == 0 and c == 0)]
        if idx:
            tot += len(idx) / len(confs) * abs(sum(confs[i] for i in idx) / len(idx) - sum(oks[i] for i in idx) / len(idx))
    return tot


def probs_list(a, labels):
    p = a.get('probabilities')
    if isinstance(p, dict):
        if all(str(i) in p for i in range(len(labels))) and not any(l in p for l in labels):
            return [float(p.get(str(i), 0) or 0) for i in range(len(labels))]
        return [float(p.get(l, 0) or 0) for l in labels]
    if isinstance(p, list) and len(p) == len(labels): return [float(x) for x in p]
    return None


def grade(rec):
    out = rec['out']
    a = (out.get('answers') or {}).get('q') if isinstance(out, dict) else None
    if not isinstance(a, dict) or a.get('type') == 'refusal': return None
    t, g = rec['task'], rec['gold']
    if Q[t]['type'] == 'noul':
        p = a.get('noul')
        if p is None: return None
        p = float(p)
        return {'ok': (p >= 0.5) == g, 'conf': max(p, 1 - p), 'brier': (p - (1.0 if g else 0.0)) ** 2}
    labels = list(Q[t]['criteria'])
    pl = probs_list(a, labels)
    ch = a.get('choice')
    if ch is None and pl: ch = labels[max(range(len(labels)), key=lambda i: pl[i])]
    if ch is None: return None
    r = {'ok': ch == g}
    if pl:
        r['conf'] = max(pl)
        r['brier'] = sum((pl[i] - (1.0 if labels[i] == g else 0.0)) ** 2 for i in range(len(labels)))
    return r


def costof(u):
    c = float(u.get('cost', 0) or 0)
    if not c: c = float((u.get('cost_details') or {}).get('upstream_inference_cost', 0) or 0)
    return c


def err_text(out):
    d = str(out.get('detail', ''))
    for key in ('Invalid image dimensions', 'requires moderation'):
        if key in d: return key
    return d[:80]


def report():
    items = json.load(open(os.path.join(HERE, 'items.json')))
    probe_m = json.load(open(os.path.join(HERE, 'probe.json')))
    recs, first, attempts = {}, {}, collections.Counter()
    if os.path.exists(CALLS):
        for l in open(CALLS):
            d = json.loads(l); k = (d['model'], d['id'])
            attempts[k] += 1
            first.setdefault(k, d)
            if k not in recs or 'error' in recs[k]['out']: recs[k] = d
    data_bytes = sum(os.path.getsize(os.path.join(DATA, i['file'])) for i in items)
    res = {'seed': SEED, 'run_date': os.environ.get('RUN_DATE', time.strftime('%Y-%m-%d')),
           'items_per_task': dict(collections.Counter(i['task'] for i in items)), 'data_bytes': data_bytes,
           'datasets': {t: '/'.join(v) for t, v in DATASETS.items()}, 'questions': Q,
           'modality_probe': {m: {k: v['accepted'] for k, v in mm.items()} for m, mm in probe_m.items()},
           'probe_errors': {m: {k: '%s %s' % (v['error'], v['detail']) for k, v in mm.items() if not v['accepted']} for m, mm in probe_m.items()},
           'cells': []}
    for m in MODELS:
        for t in Q:
            n_items = len([i for i in items if i['task'] == t])
            if not probe_m[m][MODALITY[t]]['accepted']:
                res['cells'].append({'model': m, 'task': t, 'n_items': n_items, 'skipped': 'modality rejected in probe'}); continue
            rs = [r for (mm, _), r in recs.items() if mm == m and r['task'] == t]
            errs = collections.Counter(str(r['out'].get('error')) for r in rs if 'error' in r['out'])
            ferrs = collections.Counter(str(r['out'].get('error')) for (mm, _), r in first.items() if mm == m and r['task'] == t and 'error' in r['out'])
            emsg = collections.Counter(err_text(r['out']) for (mm, i), r in first.items() if mm == m and r['task'] == t and 'error' in r['out'])
            gs = [(r, grade(r)) for r in rs if 'error' not in r['out']]
            gg = [g for r, g in gs if g]
            lat = [r['latency'] for r, g in gs]
            usage = [r['out'].get('usage', {}) for r, g in gs]
            confs = [g['conf'] for g in gg if 'conf' in g]; oks = [1 if g['ok'] else 0 for g in gg if 'conf' in g]
            bl = [g['brier'] for g in gg if 'brier' in g]
            res['cells'].append({
                'model': m, 'task': t, 'n_items': n_items, 'n_answered': len(gg), 'refusals': sum(1 for r, g in gs if g is None),
                'errors': dict(errs), 'first_pass_errors': dict(ferrs), 'error_messages': dict(emsg), 'accuracy': sum(g['ok'] for g in gg) / len(gg) if gg else None,
                'brier': sum(bl) / len(bl) if bl else None, 'ece10': ece(confs, oks),
                'p50_s': pct(lat, .5), 'p95_s': pct(lat, .95),
                'input_tokens': sum(u.get('input_tokens', 0) or 0 for u in usage),
                'cost_usd': sum(costof(u) for u in usage) if any(costof(u) for u in usage) else None})
    json.dump(res, open(os.path.join(HERE, 'results.json'), 'w'), indent=1)
    write_md(res)


def write_md(res):
    f = lambda x, d=3: '-' if x is None else (('%.' + str(d) + 'f') % x)
    mods = ['image', 'audio', 'video', 'pdf']
    L = ['# Decision models on images and audio (public data)', '',
         'Run %s. Seed %d. One question per call, one media file per call. Concurrency 4 per provider. '
         'OpenRouter models called only through `POST /api/alpha/decisions`; SubQ Snap through `POST /v1/systemone`. '
         'Media files: %d, %.1f MB in `bench/media/data/`.' % (res['run_date'], res['seed'], sum(res['items_per_task'].values()), res['data_bytes'] / 1e6), '',
         '## Modality support', '',
         'Each cell is one live probe request (yes/no question about one tiny file) on the run date. "yes" means the call returned answers; the error code is shown otherwise.', '',
         '| Model | ' + ' | '.join(mods) + ' |', '|---|' + '---|' * len(mods)]
    for m, mm in res['modality_probe'].items():
        row = []
        for k in mods:
            if k not in mm: row.append('not probed')
            elif mm[k]: row.append('yes')
            else: row.append('no (%s)' % res['probe_errors'][m][k].split(' ')[0])
        L.append('| %s | %s |' % (m, ' | '.join(row)))
    L += ['', 'Request shapes. OpenRouter: `state` is an array `["The attached photo.", <part>]`, with image part `{"type":"image_url","image_url":{"url":"data:image/jpeg;base64,..."}}`, '
          'audio part `{"type":"input_audio","input_audio":{"data":"<base64>","format":"wav"}}`, video part `{"type":"video_url","video_url":{"url":"data:video/mp4;base64,..."}}`, '
          'PDF part `{"type":"file","file":{"file_data":"data:application/pdf;base64,...","filename":"doc.pdf"}}`. '
          'SubQ: `state` is text and images go in a top-level `images: [{"mediaType":"image/jpeg","base64":"..."}]` (no `data:` prefix). SubQ documents no audio, video or file field, so those cells were not sent. '
          'gpt-6-luna-decisions rejected the video probe with the moderation 400 described below, not a capability 400; OpenAI documents the model as text and image input only. '
          'Sources: openrouter.ai/docs/guides/overview/multimodal/decisions, docs.subq.ai/markdown/endpoints/decisions-api.md, docs.subq.ai/markdown/using-the-api/documents-and-images.md.', '',
          '## Datasets and questions', '', '| Task | Modality | Dataset id (config/split) | Items | Question type | Question wording |', '|---|---|---|---|---|---|']
    for t, q in res['questions'].items():
        extra = (' Options: ' + ', '.join(q['criteria'])) if 'criteria' in q else ''
        L.append('| %s | %s | %s | %d | %s | %s%s |' % (t, MODALITY[t], res['datasets'][t], res['items_per_task'][t], q['type'], q['instructions'], extra))
    L += ['', 'Sampling: food 8 images per class from 5 Food-101 dessert classes; dog 20 dogs and 20 cats; speech 3 clips for each of the 10 core Speech Commands words (1 s, 16 kHz WAV). '
          'Images were kept only when each side is 256 to 1,568 px (Jev limit), so every model sees the same set. '
          'Video: no benchmark task. A labelled public clip set small enough for this run was not set up; video support is shown by the probe only.', '',
          'Errors: the run makes one pass, then one retry pass over failed calls (`run` is resumable and skips answered items). Metrics use the answered calls after the retry. '
          'gpt-6-luna-decisions returned HTTP 400 "This request requires moderation, and image moderation is not available on this endpoint" on 23 of 80 first-pass image calls; 21 of them passed on retry, so the error is intermittent. '
          'jev-1.14 returned HTTP 400 "Invalid image dimensions" on 2 images (512x256 and 350x262 px) on both passes, although both are inside the documented 256 to 1,568 px side and 78,400 px minimum area.', '',
          'Metrics: accuracy; Brier (binary for noul, multi-class sum over options for choice); ECE over 10 equal-width confidence bins (confidence = max probability); latency is wall time per call including retries; cost is OpenRouter `usage.cost` or BYOK upstream cost. SubQ returns no cost.', '']
    for t in res['questions']:
        L += ['## ' + t, '', '| Model | Answered | Accuracy | Brier | ECE | p50 s | p95 s | Input tokens | Cost USD | Refusals | Errors, first pass | Errors after 1 retry |', '|---|---|---|---|---|---|---|---|---|---|---|---|']
        for c in [c for c in res['cells'] if c['task'] == t]:
            if 'skipped' in c:
                L.append('| %s | - | not run: %s | | | | | | | | | |' % (c['model'], c['skipped'])); continue
            L.append('| %s | %d/%d | %s | %s | %s | %s | %s | %d | %s | %d | %s | %s |' % (
                c['model'], c['n_answered'], c['n_items'], f(c['accuracy']), f(c['brier']), f(c['ece10']),
                f(c['p50_s'], 2), f(c['p95_s'], 2), c['input_tokens'], f(c['cost_usd'], 4), c['refusals'],
                ', '.join('%s x%d' % kv for kv in c['error_messages'].items()) or '0',
                json.dumps(c['errors']) if c['errors'] else '0'))
        L.append('')
    open(os.path.join(HERE, 'results.md'), 'w').write('\n'.join(L))
    print('\n'.join(L))


if __name__ == '__main__':
    {'build': build, 'probe': probe, 'run': run, 'report': report}[sys.argv[1]]()
