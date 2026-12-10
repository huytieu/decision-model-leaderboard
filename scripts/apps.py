"""/apps/ and /apps/<slug>/ landing pages for the single-job apps in data/offers.json (offers with an "app" block).

Each app runs on the buyer's own model key (or an open model) and is sold as software with a license key.
Not live yet: "Get it first" counts a price_click and opens the waitlist issue form. Called from shop.build.
"""
import os
from shop import esc, shell, request_link, mailto, price_text, offers, EMAIL, ROOT

TERMS = ('Runs on your own OpenRouter or Gemini key, or an open model you host. You pay the model vendor directly. '
         'We sell the software and a license key, never model access.')


def apps():
    return [o for o in offers()['offers'] if o.get('app')]


def gif(base, a, eager=False):
    s = a['app']['slug']
    if not os.path.exists(os.path.join(ROOT, 'web', 'assets', 'apps', s + '.gif')):
        return ''
    return (f'<img src="{base}assets/apps/{s}.gif" width="640" height="360" alt="{esc(a["name"])} demo: {esc(a["app"]["job"])}"'
            + ('>' if eager else ' loading="lazy">'))


def get_btn(a, price):
    return (f'<a class="btn primary" data-track="price_click" data-product="{a["id"]}" href="{esc(request_link(a))}">'
            f'Get it first, {esc(price)}</a>')


def replay_block(a):
    r = a['app'].get('replay')
    if not r:
        return ''
    return (f'<h2>Measured</h2><p>Replay on {r["pairs"]} pairs from the public <code>{esc(r["dataset"])}</code> dataset '
            f'(half labelled duplicates, half hard near misses), {esc(r["model"])}, run {esc(r["run"])}.</p>'
            f'<div class="tbl"><table><tr><th>Threshold</th><th>Precision</th><th>Recall</th><th>AUC</th><th>Cost per 1,000 pairs</th></tr>'
            f'<tr><td>{r["threshold"]}</td><td>{r["precision"]:.2f}</td><td>{r["recall"]:.2f}</td><td>{r["auc"]:.3f}</td>'
            f'<td>${r["cost_per_1k_pairs_usd"]:.3f}</td></tr></table></div>')


def app_page(base, a):
    s = a['app']['slug']
    path = f'apps/{s}/'
    price, billing = price_text(a)
    lis = ''.join(f'<li>{esc(x)}</li>' for x in a.get('includes', []))
    res = a['app'].get('results')
    res_link = f'<p><a href="{esc(res)}">Benchmark run behind these numbers</a></p>' if res else ''
    body = f"""<p class="small"><a href="{base}apps/">Apps</a> / {esc(a['name'])}</p>
<h1>{esc(a['name'])}</h1>
<p class="lede">{esc(a['app']['job'])}</p>
<div class="duel app-demo">{gif(base, a, eager=True)}</div>
<section class="offer flag" id="{a['id']}"><div class="top"><h3>{esc(a['name'])}</h3>
<div class="price">{esc(price)} <small>{esc(billing)}</small></div></div>
<p>{esc(a['summary'])}</p><ul>{lis}</ul>
<div class="btns">{get_btn(a, price)}
<a class="btn" data-track="waitlist" data-product="{a['id']}-email" href="{esc(mailto(a))}">Email {EMAIL}</a></div>
<p class="small">Not live yet. The button opens a short waitlist form on GitHub. No payment is taken. We build the apps with the most requests first.</p></section>
<div class="pick"><div class="k">Runs on</div><div>{esc(a['app']['runs_on'])}</div>
<div class="k">Model</div><div>{esc(a['app']['model'])}</div>
<div class="k">Your data</div><p>{esc(TERMS)}</p></div>
{replay_block(a)}{res_link}
<p><a href="{base}apps/">All apps</a> · <a href="{base}pricing/">Pricing</a></p>"""
    md = (f"# {a['name']}\n\n{a['app']['job']}\n\n- Price: {price} {billing}\n- Runs on: {a['app']['runs_on']}\n- Model: {a['app']['model']}\n"
          f"- Status: not live, waitlist: {request_link(a)}\n- {TERMS}\n\n{a['summary']}\n\n" + '\n'.join(f'- {x}' for x in a.get('includes', [])) + '\n')
    return path, shell(base, f"{a['name']}: {a['app']['job']} | decision.land", a['summary'], path, body), md


def index_page(base, items):
    cards = ''
    for a in items:
        price, billing = price_text(a)
        u = f"{base}apps/{a['app']['slug']}/"
        cards += f"""<section class="offer app-card"><a href="{u}">{gif(base, a)}</a>
<div class="top"><h3><a href="{u}">{esc(a['name'])}</a></h3><div class="price">{esc(price)} <small>{esc(billing)}</small></div></div>
<p>{esc(a['app']['job'])}</p><div class="btns">{get_btn(a, price)}<a class="btn" href="{u}">Details</a></div></section>"""
    body = f"""<h1>Apps</h1>
<p class="lede">Small apps that each do one decision job. Every app asks a decision model a typed question and acts on the probability it returns.</p>
<div class="proof">{esc(TERMS)}</div>
<div class="apps">{cards}</div>"""
    md = '# Apps\n\n' + TERMS + '\n\n' + '\n'.join(f"- [{a['name']}]({base}apps/{a['app']['slug']}/index.md): {a['app']['job']} {price_text(a)[0]} {price_text(a)[1]}" for a in items) + '\n'
    return shell(base, 'Apps: one decision job each | decision.land', 'Small apps that each do one decision job on your own model key: Dupe Guard, Triage Label, Toxic Gate, Review Radar, Photo Sorter.', 'apps/', body), md


def build(base, write):
    items = apps()
    html_, md = index_page(base, items)
    write('apps/index.html', html_); write('apps/index.md', md)
    urls = [base + 'apps/']
    for a in items:
        path, page, amd = app_page(base, a)
        write(path + 'index.html', page); write(path + 'index.md', amd)
        urls.append(base + path)
    llms = ['', '## Apps (waitlist, run on your own key)', '', TERMS, '']
    llms += [f"- [{a['name']}]({base}apps/{a['app']['slug']}/index.md): {a['app']['job']} {price_text(a)[0]} {price_text(a)[1]}." for a in items]
    return urls, llms
