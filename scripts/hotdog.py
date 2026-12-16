"""The /hotdog/ page: Gemini Decision 1 against Gemini Decision 2 on 60 COCO photos, one question: is there a hot dog?

Every bar is a recorded answer from bench/hotdog/results.json (harness bench/hotdog/run.py). Photos are the 480 px
WebP copies in web/assets/hotdog/. The second table reads bench/results.json and bench/media/results.json.
"""
import html, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout

esc = lambda s: html.escape(str(s if s is not None else ''), quote=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D1, D2 = 'google/gemini-decision-1', 'google/gemini-decision-2'
# the first photos the player shows: clear cases first, then the two photos people argue about
LEAD = ['coco-319617', 'coco-83531', 'coco-118367']
TASK_NAMES = [('sentiment', 'Movie review sentiment', 'text'), ('nli', 'Entailment (MNLI)', 'text'), ('preference', 'Better of two answers', 'text'),
              ('ordinal', 'Yelp star rating', 'text'), ('safety', 'Toxic chat message', 'text'),
              ('food', 'Dessert in a photo, 5 options', 'photo'), ('dog', 'Dog in a photo', 'photo'), ('speech', 'Spoken command word, 10 options', 'audio')]
SUBJ = {'hot_dog': 'hot dog', 'sandwich': 'sandwich or burger', 'pizza': 'pizza', 'donut': 'donut', 'produce': 'fruit or vegetables', 'dog': 'dog, the animal', 'other': 'something else'}

CSS = """
.hd-h1{font-size:clamp(30px,4.4vw,48px);line-height:1.05;margin:8px 0 12px}
.hd-stage{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:0;border:3px solid var(--ink);background:var(--paper);box-shadow:var(--sh);margin:18px 0 10px}
@media (max-width:820px){.hd-stage{grid-template-columns:1fr}}
.hd-photo{position:relative;background:var(--K);aspect-ratio:4/3;overflow:hidden;border-right:3px solid var(--ink)}
@media (max-width:820px){.hd-photo{border-right:0;border-bottom:3px solid var(--ink)}}
.hd-photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;transition:opacity .18s}
.hd-count{position:absolute;left:8px;top:8px;font-family:var(--ui);font-size:12px;background:var(--paper);border:2px solid var(--ink);padding:2px 6px}
.hd-panel{padding:16px 18px;display:flex;flex-direction:column;gap:14px;min-width:0}
.hd-q{font-family:var(--px);font-size:13px;line-height:1.5;margin:0}
.hd-row{display:grid;gap:6px}
.hd-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.hd-name{font-family:var(--ui);font-size:15px}
.hd-name small{font-family:var(--mono);font-size:12px;color:var(--mute)}
.hd-stamp{font-family:var(--px);font-size:11px;padding:6px 8px;border:3px solid var(--ink);white-space:nowrap;min-width:13ch;text-align:center}
.hd-stamp.yes{background:var(--Y)}
.hd-stamp.no{background:var(--ink);color:var(--W)}
.hd-barw{display:flex;align-items:center;gap:10px}
.hd-barw>b{font-family:var(--ui);font-size:17px;min-width:4ch;text-align:right}
.hd-bar{position:relative;flex:1;height:30px;border:3px solid var(--ink);background:var(--W)}
.hd-bar i{position:absolute;left:0;top:0;bottom:0;width:0;transition:width .7s cubic-bezier(.2,.8,.2,1)}
.hd-bar.a i{background:var(--w)}
.hd-bar.b i{background:var(--U)}
.hd-bar u{position:absolute;left:50%;top:-3px;bottom:-3px;border-left:3px dashed var(--ink);opacity:.35}
.hd-sub{font-size:12px;color:var(--mute);margin:0}
.hd-label{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:3px solid var(--ink);padding-top:12px;font-family:var(--ui);font-size:14px;min-height:46px}
.hd-flag{font-family:var(--ui);font-size:12px;background:var(--P);border:2px solid var(--ink);padding:2px 6px}
.hd-ctl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 10px}
.hd-strip{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:6px;margin:0 0 26px}
.hd-strip button{position:relative;aspect-ratio:1;padding:0;border:3px solid var(--ink);background:var(--K) center/cover;cursor:pointer}
.hd-strip button[aria-current=true]{outline:4px solid var(--P);outline-offset:1px}
.hd-strip button.dis::after{content:'';position:absolute;right:-3px;top:-3px;width:12px;height:12px;background:var(--P);border:2px solid var(--ink)}
.hd-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:12px 0 18px}
@media (max-width:720px){.hd-stats{grid-template-columns:1fr}}
.hd-stats div{border:3px solid var(--ink);background:var(--paper);padding:12px;box-shadow:var(--sh)}
.hd-stats b{display:block;font-family:var(--px);font-size:22px;line-height:1.3;margin-bottom:6px}
.hd-dis{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;margin:12px 0}
.hd-dis figure{margin:0;border:3px solid var(--ink);background:var(--paper)}
.hd-dis img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border-bottom:3px solid var(--ink)}
.hd-dis figcaption{padding:8px 10px;font-size:12px}
td.n,th.n{text-align:right}
@media (prefers-reduced-motion:reduce){.hd-bar i,.hd-photo img{transition:none}}
"""

JS = """
(function(){
var D=%s,BASE=%s,i=0,timer=null,playing=false;
var $=function(id){return document.getElementById(id)};
var img=$('hd-img'),strip=$('hd-strip');
D.forEach(function(d,n){var b=document.createElement('button');b.type='button';b.style.backgroundImage='url('+BASE+'assets/hotdog/'+d[0]+'.webp)';
  b.setAttribute('aria-label','Photo '+(n+1)+', label '+d[1]);if(d[7])b.className='dis';b.onclick=function(){stop();show(n)};strip.appendChild(b)});
function stamp(el,p){el.textContent=p>=.5?'HOT DOG':'NOT HOT DOG';el.className='hd-stamp '+(p>=.5?'yes':'no')}
function count(el,p){var t0=Date.now();clearInterval(el._t);if(matchMedia('(prefers-reduced-motion:reduce)').matches){el.textContent=Math.round(p*100)+'%%';return}
  el._t=setInterval(function(){var k=Math.min(1,(Date.now()-t0)/700);el.textContent=Math.round(p*k*100)+'%%';if(k>=1)clearInterval(el._t)},33)}
function show(n){i=(n+D.length)%%D.length;var d=D[i];
  ['a','b'].forEach(function(k){$('hd-f'+k).style.width='0';$('hd-s'+k).textContent='...';$('hd-s'+k).className='hd-stamp';$('hd-p'+k).textContent=''});
  $('hd-lab').textContent='';$('hd-flag').hidden=true;
  img.style.opacity=0;var im=new Image();im.onload=function(){img.src=im.src;img.alt='COCO photo, labelled '+d[1];img.style.opacity=1;
    setTimeout(function(){[['a',d[3],d[5]],['b',d[4],d[6]]].forEach(function(r){$('hd-f'+r[0]).style.width=(r[1]*100)+'%%';count($('hd-p'+r[0]),r[1]);
      stamp($('hd-s'+r[0]),r[1]);$('hd-m'+r[0]).textContent='Main subject: '+r[2]});
      $('hd-lab').textContent='COCO label: '+(d[2]?'hot dog':'no hot dog ('+d[1]+')');$('hd-flag').hidden=!d[7]},220)};
  im.src=BASE+'assets/hotdog/'+d[0]+'.webp';
  $('hd-n').textContent=(i+1)+' / '+D.length;
  [].forEach.call(strip.children,function(b,k){b.setAttribute('aria-current',k===i)});}
function stop(){playing=false;clearInterval(timer);$('hd-play').textContent='Play'}
function play(){playing=true;$('hd-play').textContent='Pause';timer=setInterval(function(){show(i+1)},2600)}
$('hd-play').onclick=function(){playing?stop():play()};
$('hd-prev').onclick=function(){stop();show(i-1)};$('hd-next').onclick=function(){stop();show(i+1)};
show(0);if(!matchMedia('(prefers-reduced-motion:reduce)').matches&&!/[?&]still/.test(location.search))play();
})();
"""


def load():
    p = os.path.join(ROOT, 'bench', 'hotdog', 'results.json')
    return json.load(open(p)) if os.path.exists(p) else None


def other_sets():
    cells = {}
    for f in (os.path.join(ROOT, 'bench', 'results.json'), os.path.join(ROOT, 'bench', 'media', 'results.json')):
        if os.path.exists(f):
            for c in json.load(open(f)).get('cells', []):
                cells[(c['model'], c['task'])] = c
    rows = ''
    for t, name, kind in TASK_NAMES:
        a, b = cells.get((D1, t)), cells.get((D2, t))
        if not (a and b):
            continue
        hi = lambda x, y: f'<b>{x:.3f}</b>' if x > y else f'{x:.3f}'
        rows += (f'<tr><td>{esc(name)}</td><td>{kind}</td><td class="n">{b["n_items"]}</td><td class="n">{hi(a["accuracy"], b["accuracy"])}</td>'
                 f'<td class="n">{hi(b["accuracy"], a["accuracy"])}</td><td class="n">{a["brier"]:.3f}</td><td class="n">{b["brier"]:.3f}</td></tr>')
    return ('<div class="tbl"><table><tr><th>Public set</th><th>Input</th><th class="n">Items</th><th class="n">Decision 1 accuracy</th><th class="n">Decision 2 accuracy</th>'
            f'<th class="n">Decision 1 Brier</th><th class="n">Decision 2 Brier</th></tr>{rows}</table></div>')


def page(base):
    r = load()
    if not r:
        return None
    its = r['items']
    yes = lambda m: m['p'] >= .5
    dis = lambda it: yes(it['m'][0]) != it['gold']['hotdog'] and yes(it['m'][1]) != it['gold']['hotdog']
    by = {it['id']: it for it in its}
    firsts = {}
    for it in its:  # one clear look-alike per class for the opening run
        if it['cls'] in ('pizza', 'dog', 'donut') and it['cls'] not in firsts and it['m'][0]['subject'] == it['gold']['subject']:
            firsts[it['cls']] = it['id']
    lead = [LEAD[0], firsts.get('pizza'), firsts.get('dog'), firsts.get('donut'), LEAD[1], LEAD[2]]
    lead = [x for x in lead if x in by]
    order = [by[x] for x in lead] + [it for it in its if it['id'] not in lead]
    data = [[it['id'], it['cls'], int(it['gold']['hotdog']), it['m'][0]['p'], it['m'][1]['p'], SUBJ[it['m'][0]['subject']], SUBJ[it['m'][1]['subject']], int(dis(it))] for it in order]
    n = len(its)
    agree = sum(yes(it['m'][0]) == yes(it['m'][1]) for it in its)
    sure = [sum(max(it['m'][k]['p'], 1 - it['m'][k]['p']) >= .95 for it in its) for k in (0, 1)]
    ndis = sum(dis(it) for it in its)
    m1, m2 = r['models'][D1], r['models'][D2]
    row = lambda name, m: (f'<tr><td>{name}</td><td class="n">{m["answered"]}/{n}</td><td class="n">{m["hotdog_accuracy"]:.3f}</td><td class="n">{m["hotdog_brier"]:.3f}</td>'
                           f'<td class="n">{m["false_hot_dogs"]}</td><td class="n">{m["missed_hot_dogs"]}</td><td class="n">{m["subject_accuracy"]:.3f}</td><td class="n">{m["p50_s"]:.2f}</td><td class="n">${m["cost_usd"]:.4f}</td></tr>')
    figs = ''.join(f'<figure><img loading="lazy" src="{base}assets/hotdog/{it["id"]}.webp" width="{it["w"]}" height="{it["h"]}" alt="COCO photo labelled hot dog">'
                   f'<figcaption>Decision 1: {it["m"][0]["p"]:.0%} hot dog, sees {esc(SUBJ[it["m"][0]["subject"]])}.<br>Decision 2: {it["m"][1]["p"]:.0%} hot dog, sees {esc(SUBJ[it["m"][1]["subject"]])}.</figcaption></figure>'
                   for it in its if dis(it))
    bm = by.get('coco-118367')
    banh = (f'<p>One photo splits the other way. A b&aacute;nh m&igrave; in a paper tray carries the COCO label hot dog. Decision 1 answers {bm["m"][0]["p"]:.0%} hot dog and names the main subject a sandwich; '
            f'Decision 2 answers {bm["m"][1]["p"]:.0%} hot dog and names it a hot dog. It is photo 6 in the player.</p>') if bm else ''
    repo = f'https://github.com/{layout.REPO}'
    body = f"""<style>{CSS}</style>
<h1 class="hd-h1">Hot dog or not</h1>
<p class="lede">Google released Gemini Decision 2 on 2026-12-15. We sent it and Gemini Decision 1 the same {n} photos with one question: is there a hot dog? Each bar below is a recorded answer from the run on {esc(r['run'])}.</p>
<section class="hd-stage" aria-label="Photo and both models' answers">
<div class="hd-photo"><img id="hd-img" alt=""><span class="hd-count" id="hd-n"></span></div>
<div class="hd-panel">
<p class="hd-q">Is there a hot dog in the photo?</p>
<div class="hd-row"><div class="hd-top"><span class="hd-name">Gemini Decision 1 <small>2026-11-11</small></span><span class="hd-stamp" id="hd-sa">...</span></div>
<div class="hd-barw"><div class="hd-bar a"><i id="hd-fa"></i><u></u></div><b id="hd-pa"></b></div><p class="hd-sub" id="hd-ma">&nbsp;</p></div>
<div class="hd-row"><div class="hd-top"><span class="hd-name">Gemini Decision 2 <small>2026-12-15</small></span><span class="hd-stamp" id="hd-sb">...</span></div>
<div class="hd-barw"><div class="hd-bar b"><i id="hd-fb"></i><u></u></div><b id="hd-pb"></b></div><p class="hd-sub" id="hd-mb">&nbsp;</p></div>
<div class="hd-label"><span id="hd-lab"></span><span class="hd-flag" id="hd-flag" hidden>Both models overrule the label</span></div>
</div></section>
<div class="hd-ctl"><button type="button" class="btn" id="hd-prev">Previous</button><button type="button" class="btn y" id="hd-play">Play</button><button type="button" class="btn" id="hd-next">Next</button>
<span class="small">Bar length is the probability of yes. The dashed line is 50%. A pink corner marks a photo where both models overrule the label.</span></div>
<div class="hd-strip" id="hd-strip"></div>

<h2>Results</h2>
<div class="hd-stats">
<div><b>{agree} of {n}</b>photos where the two versions give the same yes or no.</div>
<div><b>{sure[1]} of {n}</b>answers from Decision 2 at 95% confidence or more. Decision 1: {sure[0]} of {n}.</div>
<div><b>{ndis} of {n}</b>photos where both versions answer no and the COCO label says hot dog.</div>
</div>
<div class="tbl"><table><tr><th>Model</th><th class="n">Answered</th><th class="n">Yes/no accuracy</th><th class="n">Brier</th><th class="n">False hot dogs</th><th class="n">Missed hot dogs</th><th class="n">Main subject accuracy</th><th class="n">p50 s</th><th class="n">Cost, {n} photos</th></tr>
{row('Gemini Decision 1', m1)}{row('Gemini Decision 2', m2)}</table></div>
<p class="small">Accuracy is measured against the COCO object labels. {n} photos is a small sample: one photo moves accuracy by about 1.7 points. The two versions ran minutes apart with the call order alternated.</p>

<h2>Disputed photos</h2>
<p>The question asks for a sausage in a bun. On these {ndis} photos the COCO annotators drew a hot dog box and both versions answered no. Sausages on a grill, a panino, a burger and a sausage taco are in the set.</p>
<div class="hd-dis">{figs}</div>
{banh}

<h2>Decision 1 and Decision 2 on the other public sets</h2>
<p>The same two versions on the eight sets behind <a href="{base}benchmark/">the benchmark</a>. Decision 2 ran on 2026-12-16 and Decision 1 on 2026-12-10, on the same items. Bold marks the higher accuracy.</p>
{other_sets()}
<p class="small">Speed: on 40 text items called back to back on 2026-12-16, median time per call through OpenRouter was 0.66 s for Decision 1 and 0.64 s for Decision 2, measured from Vietnam. Price is the same for both: $0.10 per 1M input tokens, no output charge.</p>

<h2>Request</h2>
<p>One POST carries the photo and both questions. The answer holds a probability per question and no text.</p>
<pre><code>curl https://openrouter.ai/api/alpha/decisions \\
  -H "Authorization: Bearer $OPENROUTER_API_KEY" -H "Content-Type: application/json" \\
  -d '{{"model": "google/gemini-decision-2",
       "state": ["The attached photo.", {{"type": "image_url", "image_url": {{"url": "https://example.com/lunch.jpg"}}}}],
       "questions": {{
         "hotdog":  {{"type": "noul", "instructions": "Is there a hot dog (a sausage in a bun) in the photo?"}},
         "subject": {{"type": "choice", "instructions": "What is the main subject of the photo?",
                     "criteria": {{"hot_dog": "a hot dog", "sandwich": "a sandwich or burger", "other": "something else"}}}}}}}}'</code></pre>
<p>From a coding agent: <code>npx -y decision-model-leaderboard mcp</code>, then ask for the <code>gemini</code> model. It now maps to Gemini Decision 2; <code>gemini-1</code> keeps the first version.</p>

<h2>Method</h2>
<p>{n} photos from COCO 2017 validation: 20 with a labelled hot dog that fills at least 4% of the frame, and 40 look-alikes where a sandwich, a dog, a pizza, a donut, a banana or a carrot is the main labelled object and no hot dog is labelled. Sample seed 42. Harness, items and every raw answer: <a href="{repo}/tree/main/bench/hotdog">bench/hotdog</a>.</p>
<p class="small">Photos: COCO 2017 validation, via <code>detection-datasets/coco</code> on Hugging Face. Annotations CC BY 4.0 (COCO Consortium). Images come from Flickr under the licence each photographer chose; see <a href="https://cocodataset.org/#termsofuse">the COCO terms of use</a>.</p>
<script>{JS % (json.dumps(data, separators=(',', ':')), json.dumps(base))}</script>
"""
    return layout.doc_page('Hot dog or not: Gemini Decision 1 and 2 on the same photos',
                           f'Gemini Decision 2 and Gemini Decision 1 answer "is there a hot dog?" on the same {n} COCO photos. Recorded probabilities, accuracy, confidence and cost.',
                           'hotdog/', body, base=base, nav='play')
