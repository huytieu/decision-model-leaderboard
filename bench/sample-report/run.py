"""Sample private arena report: 200 support-ticket messages, 27 intents, four hosted decision models.

Usage: python3 -I run.py probe | run | report
Keys come from OPENROUTER_API_KEY and SUBQ_API_KEY and are never printed.
"""
import json, os, sys, time, math, threading, collections
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import clients  # noqa: E402

MODELS = {'google/gemini-decision-1': 'openrouter', 'typesafe/jev-1.14': 'openrouter',
          'openai/gpt-6-luna-decisions': 'openrouter', 'subq-snap-1.3': 'subq'}
INTENTS = {
    'cancel_order': 'Wants to cancel an order', 'change_order': 'Wants to change or add items in an existing order',
    'change_shipping_address': 'Wants to change the shipping address', 'check_cancellation_fee': 'Asks about the fee for cancelling',
    'check_invoice': 'Wants to see or check an invoice', 'check_payment_methods': 'Asks which payment methods are accepted',
    'check_refund_policy': 'Asks about the refund policy', 'complaint': 'Wants to file a complaint',
    'contact_customer_service': 'Wants to reach customer service', 'contact_human_agent': 'Wants to talk to a human agent',
    'create_account': 'Wants to open a new account', 'delete_account': 'Wants to close or delete an account',
    'delivery_options': 'Asks about delivery or shipping options', 'delivery_period': 'Asks when an order will arrive',
    'edit_account': 'Wants to edit account details', 'get_invoice': 'Wants to download or receive an invoice',
    'get_refund': 'Wants a refund', 'newsletter_subscription': 'Wants to subscribe or unsubscribe from the newsletter',
    'payment_issue': 'Reports a problem with a payment', 'place_order': 'Wants to place a new order',
    'recover_password': 'Wants to recover or reset a password', 'registration_problems': 'Has trouble signing up',
    'review': 'Wants to leave a review or feedback', 'set_up_shipping_address': 'Wants to add a shipping address',
    'switch_account': 'Wants to switch to another account or plan', 'track_order': 'Wants to track an order',
    'track_refund': 'Wants to know the status of a refund'}
Q = {'type': 'choice', 'instructions': 'Which intent does this customer support message express?', 'criteria': INTENTS}
CALLS = os.path.join(HERE, 'calls.jsonl')


def items():
    return json.load(open(os.path.join(HERE, 'items.json')))['items']


def call(model, it):
    t = time.time()
    if MODELS[model] == 'subq':
        out = clients.Snap.ask(it['state'], {'q': Q}, model=model)
    else:
        out = clients.ask(it['state'], {'q': Q}, model=model)
    return out, time.time() - t


def probe():
    it = items()[0]
    for m in MODELS:
        out, dt = call(m, it)
        print(m, round(dt, 2), json.dumps(out)[:600])


def run():
    done = set()
    if os.path.exists(CALLS):
        for l in open(CALLS):
            d = json.loads(l)
            if 'error' not in d['out']: done.add((d['model'], d['id']))
    lock = threading.Lock()

    def job(m, it):
        out, dt = call(m, it)
        with lock, open(CALLS, 'a') as f:
            f.write(json.dumps({'model': m, 'id': it['id'], 'gold': it['gold'], 'latency': dt, 'out': out}) + '\n')

    with ThreadPoolExecutor(8) as ex:
        for m in MODELS:
            for it in items():
                if (m, it['id']) not in done: ex.submit(job, m, it)
    print('openrouter', clients.USAGE, 'subq', clients.Snap.USAGE)


def cost(u):
    c = float(u.get('cost', 0) or 0)
    return c or float((u.get('cost_details') or {}).get('upstream_inference_cost', 0) or 0)


def parse(rec):
    a = ((rec['out'] or {}).get('answers') or {}).get('q')
    if not isinstance(a, dict) or a.get('type') == 'refusal': return None
    labels = list(INTENTS)
    p = a.get('probabilities') or {}
    if isinstance(p, dict) and p and all(k.isdigit() for k in p):
        p = {labels[int(k)]: float(v) for k, v in p.items() if int(k) < len(labels)}
    p = {k: float(v) for k, v in p.items()} if isinstance(p, dict) else {}
    ch = a.get('choice')
    if isinstance(ch, int) or (isinstance(ch, str) and ch.isdigit()): ch = labels[int(ch)]
    if ch is None and p: ch = max(p, key=p.get)
    if ch is None: return None
    conf = p.get(ch) if p else None
    return {'pick': ch, 'conf': conf, 'p_gold': p.get(rec['gold'], 0.0) if p else None, 'probs': bool(p),
            'brier': sum((p.get(l, 0.0) - (1.0 if l == rec['gold'] else 0.0)) ** 2 for l in labels) if p else None}


def report():
    its = {i['id']: i for i in items()}
    recs = {}
    for l in open(CALLS):
        d = json.loads(l)
        k = (d['model'], d['id'])
        if k not in recs or 'error' in recs[k]['out']: recs[k] = d
    res = {'dataset': json.load(open(os.path.join(HERE, 'items.json')))['dataset'], 'n_items': len(its), 'question': Q, 'models': []}
    for m in MODELS:
        rs = [recs[(m, i)] for i in its if (m, i) in recs]
        errs = collections.Counter(str(r['out'].get('error')) for r in rs if 'error' in r['out'])
        g = [(r, parse(r)) for r in rs if 'error' not in r['out']]
        ok = [(r, x) for r, x in g if x]
        acc = sum(x['pick'] == r['gold'] for r, x in ok) / len(ok) if ok else None
        withc = [(r, x) for r, x in ok if x['conf'] is not None]
        e = 0.0
        for b in range(10):
            bin_ = [(r, x) for r, x in withc if (b / 10 < x['conf'] <= (b + 1) / 10) or (b == 0 and x['conf'] == 0)]
            if bin_:
                e += len(bin_) / len(withc) * abs(sum(x['conf'] for _, x in bin_) / len(bin_) - sum(x['pick'] == r['gold'] for r, x in bin_) / len(bin_))
        # threshold sweep: answer when conf >= t, send the rest to a bigger model
        sweep = []
        for t in [0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.99]:
            kept = [(r, x) for r, x in withc if x['conf'] >= t]
            sweep.append({'t': t, 'coverage': len(kept) / len(withc) if withc else 0,
                          'accuracy_kept': sum(x['pick'] == r['gold'] for r, x in kept) / len(kept) if kept else None})
        c = sum(cost(r['out'].get('usage', {})) for r, _ in g)
        toks = sum((r['out'].get('usage') or {}).get('input_tokens', 0) or 0 for r, _ in g)
        lat = sorted(r['latency'] for r, _ in g)
        conf_m = collections.Counter((r['gold'], x['pick']) for r, x in ok if x['pick'] != r['gold']).most_common(5)
        res['models'].append({'model': m, 'answered': len(ok), 'errors': dict(errs), 'accuracy': acc,
                              'brier': sum(x['brier'] for _, x in withc if x['brier'] is not None) / len(withc) if withc and withc[0][1]['brier'] is not None else None,
                              'ece10': e if withc else None, 'sweep': sweep, 'cost_usd': c or None, 'input_tokens': toks,
                              'avg_input_tokens': toks / len(g) if g else None,
                              'cost_per_1m_decisions': (c / len(g) * 1e6) if c and g else None,
                              'p50_s': lat[len(lat) // 2] if lat else None, 'top_confusions': [[a, b, n] for (a, b), n in conf_m]})
    json.dump(res, open(os.path.join(HERE, 'results.json'), 'w'), indent=1)
    for m in res['models']:
        print({k: m[k] for k in ('model', 'answered', 'errors', 'accuracy', 'brier', 'ece10', 'cost_usd', 'cost_per_1m_decisions', 'p50_s', 'avg_input_tokens')})
        print('  sweep', [(s['t'], round(s['coverage'], 2), s['accuracy_kept'] and round(s['accuracy_kept'], 3)) for s in m['sweep']])
        print('  confusions', m['top_confusions'])


if __name__ == '__main__':
    {'probe': probe, 'run': run, 'report': report}[sys.argv[1]]()
