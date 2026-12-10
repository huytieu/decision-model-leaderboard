"""Write web/sponsor/sample-report/index.html from results.json. Usage: python3 -I page.py"""
import json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
from shop import shell, esc  # noqa: E402

BASE = 'https://decision.land/'
NAMES = {'subq-snap-1.3': 'SubQ Snap 1.3', 'typesafe/jev-1.14': 'TypeSafe Jev 1.14', 'google/gemini-decision-1': 'Gemini Decision 1', 'openai/gpt-6-luna-decisions': 'GPT-6 Luna Decisions'}
SNAP_PRICE = 0.04  # USD per 1M input tokens, listed price; SubQ returns no cost per call
THRESH = 0.7


def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return c - h, c + h


def main():
    r = json.load(open(os.path.join(HERE, 'results.json')))
    n = r['n_items']
    ms = r['models']
    for m in ms:
        if m['cost_per_1m_decisions'] is None and m['avg_input_tokens']:
            m['cost_per_1m_decisions'] = m['avg_input_tokens'] * SNAP_PRICE  # tokens per call x $ per 1M tokens = $ per 1M calls
            m['cost_estimated'] = True
    ms.sort(key=lambda m: (-m['accuracy'], m['brier']))
    pick = ms[0]
    sw = next(s for s in pick['sweep'] if s['t'] == THRESH)
    f = lambda x, d=3: '-' if x is None else f'{x:.{d}f}'
    rows = ''
    for m in ms:
        k = round(m['accuracy'] * m['answered']); lo, hi = wilson(k, m['answered'])
        rows += (f"<tr><td>{esc(NAMES[m['model']])}</td><td>{f(m['accuracy'])}<div class=small>{lo:.2f} to {hi:.2f}</div></td><td>{f(m['brier'])}</td>"
                 f"<td>{f(m['ece10'])}</td><td>${m['cost_per_1m_decisions']:,.0f}{' (est.)' if m.get('cost_estimated') else ''}</td><td>{f(m['p50_s'], 2)}</td></tr>")
    sweep_rows = ''
    for s in pick['sweep']:
        sweep_rows += (f"<tr><td>{s['t']:.2f}</td><td><span class=bar style=\"width:{int(s['coverage'] * 120)}px\"></span> {s['coverage'] * 100:.0f}%</td>"
                       f"<td>{f(s['accuracy_kept'])}</td><td>{(1 - s['coverage']) * 100:.0f}%</td></tr>")
    other_sweeps = ''.join(f"<li>{esc(NAMES[m['model']])}: at {THRESH} it answers {next(s for s in m['sweep'] if s['t'] == THRESH)['coverage'] * 100:.0f}% "
                           f"with accuracy {f(next(s for s in m['sweep'] if s['t'] == THRESH)['accuracy_kept'])}.</li>" for m in ms[1:])
    conf = ''.join(f"<li>{esc(a)} read as {esc(b)}: {c}</li>" for a, b, c in pick['top_confusions'])
    cost_total = sum(m['cost_usd'] or 0 for m in ms)
    body = f"""<p class="small"><a href="{BASE}pricing/#private_report">Private arena report</a>, sample. Every number below comes from <a href="https://github.com/huytieu/decision-model-leaderboard/tree/main/bench/sample-report">raw calls in the repo</a>.</p>
<h1>Sample private arena report: support-ticket intent</h1>
<p class="lede">The buyer's question: which decision model should route our support messages to 27 intents, at what confidence do we trust it, and what does it cost at volume?</p>
<div class="pick"><div class="k">Pick</div><div class="v">{esc(NAMES[pick['model']])}, answer alone at confidence &ge; {THRESH}</div>
<p>At {THRESH} it answers {sw['coverage'] * 100:.0f}% of messages with accuracy {f(sw['accuracy_kept'])} on those, and sends the other {(1 - sw['coverage']) * 100:.0f}% to a bigger model or a person. Estimated cost ${pick['cost_per_1m_decisions']:,.0f} per 1M decisions.</p>
<p class="small">The top four models sit within about 2 points of each other. On 200 items that gap is inside the noise (see the intervals). Any of them works; the pick rests on accuracy first, then Brier score, then cost.</p></div>
<div class="proof">Run 2026-12-10. 200 items, 4 models, 800 calls. Results shown win or lose.</div>
<h2>Data</h2>
<p>Public stand-in for a customer's labelled items: <a href="https://huggingface.co/datasets/{esc(r['dataset'])}">{esc(r['dataset'])}</a> (CDLA-Sharing-1.0), train split, revision 430d1a8. 200 messages sampled with seed 42, 7 or 8 per intent across all 27 intents. One choice question per call, with the 27 intents as options and a one-line description each.</p>
<h2>Scoreboard</h2>
<div class=tbl><table><tr><th>Model</th><th>Accuracy (95% interval)</th><th>Brier</th><th>ECE</th><th>Cost per 1M decisions</th><th>p50 s</th></tr>{rows}</table></div>
<p class="small">Brier: multi-class, lower is better. ECE: calibration error over 10 confidence bins, lower is better. Cost: OpenRouter's billed <code>usage.cost</code> (upstream cost for the BYOK Gemini key) divided by calls. SubQ returns no cost, so Snap's figure is its listed $0.04 per 1M input tokens times its measured {pick['avg_input_tokens']:.0f} tokens per call.</p>
<h2>Threshold for the unsure band ({esc(NAMES[pick['model']])})</h2>
<p>Answer automatically when the top probability is at or above the threshold. Send the rest to a bigger model or a person.</p>
<div class=tbl><table><tr><th>Threshold</th><th>Answered alone</th><th>Accuracy on answered</th><th>Sent on</th></tr>{sweep_rows}</table></div>
<ul>{other_sweeps}</ul>
<h2>Calibration</h2>
<p>{esc(NAMES[pick['model']])} has ECE {f(pick['ece10'])}: its stated confidence is within about {pick['ece10'] * 100:.0f} points of its hit rate. The best calibrated here is {esc(NAMES[min(ms, key=lambda m: m['ece10'])['model']])} (ECE {f(min(m['ece10'] for m in ms))}), which makes its threshold the most predictable on new data.</p>
<h2>Where it errs</h2><ul>{conf}</ul>
<p>These pairs overlap in meaning. A buyer would merge them or add one sentence to each option description, then rerun.</p>
<h2>Caveats</h2>
<ul><li>Bitext messages are generated from templates. They are cleaner than real tickets, so real accuracy will be lower. A paid report runs on the buyer's own items.</li>
<li>200 items give intervals about 5 points wide. Differences under 3 points between models are not reliable.</li>
<li>The unsure band was not sent to a bigger model in this run. The accuracy of that second step is not measured here.</li>
<li>Snap's cost is an estimate from its listed price. The other three costs are billed amounts.</li>
<li>One run on one day. Model versions: those returned by the APIs on 2026-12-10.</li></ul>
<h2>Cost of this report</h2><p>${cost_total:.3f} in OpenRouter calls for the three OpenRouter models. SubQ returned no cost for the 200 Snap calls.</p>
<div class="btns"><a class="btn primary buy" data-offer="private_report" href="{BASE}pricing/#private_report">Get a report on your data, $299</a><a class="btn" href="{BASE}pricing/#my_arena" data-track="price_click" data-product="my_arena">Try My Arena, $4</a></div>
<script>document.addEventListener('click',function(e){{var a=e.target.closest&&e.target.closest('a.buy');if(a&&window.track)track('price_click',{{product:'private_report'}});}});</script>"""
    out = os.path.join(ROOT, 'web', 'sponsor', 'sample-report', 'index.html')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w').write(shell(BASE, 'Sample arena report: support intent | decision.land',
                               f"Four decision models on 200 support messages and 27 intents. Pick {NAMES[pick['model']]} at threshold {THRESH}.", 'sponsor/sample-report/', body))
    print('wrote', out, 'pick', pick['model'], 'cost', round(cost_total, 4))


if __name__ == '__main__':
    main()
