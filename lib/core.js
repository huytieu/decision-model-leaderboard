'use strict';
// Shared logic for the MCP server and the CLI: free-text matching, enriched picks, cost, replay_check.
const fs = require('fs'), path = require('path');
const { entries, tasks, usecases } = require('../index.js');
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', f), 'utf8')); } catch { return d; } };
const bench = load('bench-results.json', null);
const pricing = load('pricing.json', { models: {} });
const roomItems = load('room-items.json', { rooms: {} });
const REPO = 'https://github.com/huytieu/decision-model-leaderboard';
const REFERER = REPO;
const MIN_CONFIDENCE = 0.45;

const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const STOP = new Set('a an the and or of to for in on with is are my our which what who whom how should do does it its this that these those from by at as be can i we you they them us when then than into out up if not no any all some each per via vs'.split(' '));
const stem = w => w.replace(/(ations|ation|ings|ing|ers|er|ies|es|ed|s)$/, '') || w;
const toks = s => (String(s || '').toLowerCase().match(/[a-z0-9]+/g) || []).filter(w => !STOP.has(w) && w.length > 1).map(stem);
// Plain-language synonyms so "refund emails" reaches "support ticket" jobs and "page on-call" reaches alert triage.
const SYN = {
  refund: ['complaint', 'intent', 'ticket'], email: ['inbox', 'message', 'ticket'], mail: ['email', 'message'], alert: ['log', 'incident', 'page', 'severity'], page: ['alert', 'incident'], oncall: ['alert', 'incident'],
  incident: ['alert'], spam: ['moderat', 'phish'], phish: ['spam', 'malicious'], toxic: ['moderat', 'harm'], abuse: ['moderat', 'harm'], review: ['rubric', 'complaint'],
  dedupe: ['duplicat', 'merge'], dedup: ['duplicat', 'merge'], duplicate: ['merge', 'dedupe'], cv: ['resum', 'screen'], resume: ['screen', 'applicant'], applicant: ['resume', 'screen'],
  invoice: ['receipt', 'bookkeep'], fraud: ['order', 'gate'], pii: ['secret', 'detect'], secret: ['pii', 'detect'], lead: ['scor', 'outreach'], ticket: ['support', 'intent', 'classif'],
  essay: ['rubric', 'scor', 'quality'], sentiment: ['intent', 'classif'], categorize: ['classif', 'label'], categoriz: ['classif', 'label'], tag: ['label', 'classif'], route: ['routing', 'dispatch'], triage: ['priority', 'classif'], priority: ['triage'],
  rerank: ['relevance', 'retrieval'], search: ['relevance', 'retrieval'], rag: ['retrieval', 'relevance'], judge: ['pairwise', 'preference'], grade: ['rubric', 'scor'], injection: ['jailbreak', 'prompt'], jailbreak: ['injection'],
  flaky: ['test', 'failure'], test: ['failure', 'triage'], pr: ['review', 'risk'], commit: ['release', 'classif'], changelog: ['release', 'classif'],
};

// ---- corpus: one document per task, enriched with usecases and room items that belong to it ----
const jobSets = {};
for (const [roomId, room] of Object.entries(roomItems.rooms || {})) for (const s of room.sets || []) (jobSets[s.job] = jobSets[s.job] || []).push({ roomId, room, set: s });

function taskText(t) {
  const sets = jobSets[slugify(t.task)] || [];
  const room = sets.map(x => `${x.room.name} ${x.set.question.instructions} ${Object.values(x.set.question.labels || {}).join(' ')} ${x.set.items.slice(0, 6).map(i => Object.values(i.f || {}).join(' ')).join(' ')}`).join(' ');
  const rec = t.recipe && t.recipe.question ? `${t.recipe.question.instructions || ''} ${Object.values(t.recipe.question.criteria || {}).join(' ')}` : '';
  return { head: `${t.task} ${(t.keywords || []).join(' ')} ${t.sector || ''}`, body: `${t.why || ''} ${rec} ${t.best || ''}`, room };
}
const docs = tasks.map(t => { const x = taskText(t); return { t, head: new Set(toks(x.head)), body: new Set(toks(x.body)), room: new Set(toks(x.room)), uc: new Set() }; });
// attach use cases to the task they overlap most
for (const u of usecases) {
  const ut = new Set(toks(`${u.title} ${u.decision} ${u.domain_name}`));
  let best = null, bs = 0;
  for (const d of docs) { let n = 0; for (const w of ut) if (d.head.has(w)) n += 2; else if (d.body.has(w)) n += 1; if (n > bs) { bs = n; best = d; } }
  if (best && bs >= 4) { for (const w of ut) best.uc.add(w); (best.ucs = best.ucs || []).push(u); }
}
const df = new Map();
for (const d of docs) for (const w of new Set([...d.head, ...d.body, ...d.room, ...d.uc])) df.set(w, (df.get(w) || 0) + 1);
const idf = w => Math.log(1 + docs.length / (1 + (df.get(w) || 0)));
const prefixHit = (w, set) => { if (set.has(w)) return true; if (w.length < 5) return false; for (const x of set) if (x.length >= 5 && (x.startsWith(w) || w.startsWith(x))) return true; return false; };

function match(query) {
  const q = [...new Set(toks(query))];
  if (!q.length) return [];
  const syn = [...new Set(q.flatMap(w => (SYN[w] || []).map(stem)))].filter(w => !q.includes(w));
  const total = q.reduce((s, w) => s + idf(w), 0) || 1;
  return docs.map(d => {
    let s = 0; const hit = [];
    for (const w of q) {
      const i = idf(w);
      if (prefixHit(w, d.head)) { s += i; hit.push(w); } else if (prefixHit(w, d.uc) || prefixHit(w, d.room)) { s += i * 0.75; hit.push(w); } else if (prefixHit(w, d.body)) { s += i * 0.5; hit.push(w); }
    }
    for (const w of syn) { const i = idf(w) * 0.6; if (prefixHit(w, d.head)) s += i * 0.7; else if (prefixHit(w, d.uc) || prefixHit(w, d.room)) s += i * 0.5; else if (prefixHit(w, d.body)) s += i * 0.3; }
    const conf = Math.min(1, s / total);
    return { t: d.t, d, confidence: +conf.toFixed(2), matched_words: hit };
  }).filter(x => x.confidence > 0).sort((a, b) => b.confidence - a.confidence || a.t.task.localeCompare(b.t.task));
}

// ---- model resolution from the free-text "best" field ----
function modelFromBest(best) {
  const s = String(best || '');
  if (/snap|subq/i.test(s)) return 'subq-snap-1.3';
  if (/jev/i.test(s)) return 'typesafe/jev-1.14';
  if (/gemini decision/i.test(s)) return 'google/gemini-decision-1';
  if (/luna/i.test(s)) return 'openai/gpt-6-luna-decisions';
  return null;
}
const SHORT = { snap: 'subq-snap-1.3', subq: 'subq-snap-1.3', jev: 'typesafe/jev-1.14', gemini: 'google/gemini-decision-1', luna: 'openai/gpt-6-luna-decisions' };
function resolveModel(m) {
  const k = String(m || 'gemini').toLowerCase().trim();
  if (pricing.models[m]) return { id: m, via: m.startsWith('subq') ? 'subq' : 'openrouter' };
  const hit = Object.keys(SHORT).find(n => k === n || (!k.includes('/') && k.includes(n)));
  if (hit) return { id: SHORT[hit], via: SHORT[hit].startsWith('subq') ? 'subq' : 'openrouter' };
  if (k.startsWith('subq')) return { id: m, via: 'subq' };
  return { id: m, via: 'openrouter' };
}

// ---- measured numbers ----
const BENCH_TASK = { // job slug -> public-benchmark task that stands in for it, with the reason
  'sentiment-and-intent-classification-at-volume': ['sentiment', 'SST-2 sentiment'],
  'standard-harm-moderation-fixed-categories': ['safety', 'toxic-chat'],
  'custom-policy-text-moderation': ['safety', 'toxic-chat'],
  'pairwise-preference-judging-a-vs-b': ['preference', 'RewardBench'],
  'claim-verification-against-a-source': ['nli', 'MNLI'],
  'ordinal-quality-scoring-1-to-5-rubric': ['ordinal', 'Yelp 5-star'],
};
const cells = (bench && bench.cells) || [];
const cell = (model, task) => cells.find(c => c.model === model && c.task === task);
const median = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const argmax = p => Object.entries(p).sort((a, b) => b[1] - a[1])[0][0];

function roomStats(slug, model) {
  const rows = (jobSets[slug] || []).map(x => {
    let n = 0, ok = 0; const lat = [];
    for (const it of x.set.items) {
      const a = it.answers && it.answers[model];
      if (it.ref == null || !a || !a.probs) continue;
      n++; if (String(argmax(a.probs)) === String(it.ref)) ok++; if (a.latency_s != null) lat.push(a.latency_s);
    }
    const ds = [...new Set(x.set.items.map(i => i.dataset).filter(Boolean))];
    return { n, ok, lat, ds, room: x.room.name, roomId: x.roomId };
  }).filter(r => r.n > 0);
  if (!rows.length) return null;
  const n = rows.reduce((s, r) => s + r.n, 0), ok = rows.reduce((s, r) => s + r.ok, 0);
  const ds = [...new Set(rows.flatMap(r => r.ds))];
  return { n, accuracy: +(ok / n).toFixed(3), p50_s: median(rows.flatMap(r => r.lat)), dataset: ds.length ? ds.join('; ') : 'written examples with reference answers', room: rows[0].room, roomId: rows[0].roomId };
}

function measuredFor(task, model) {
  const slug = slugify(task.task);
  if (!model) return null;
  const rs = roomStats(slug, model);
  if (rs) return { accuracy: rs.accuracy, n: rs.n, metric: 'agreement with the reference answer, argmax of returned probabilities', dataset: rs.dataset, source: `https://decision.land/use/${slug}/`, p50_s: rs.p50_s, basis: 'measured on this job' };
  const bt = BENCH_TASK[slug], c = bt && cell(model, bt[0]);
  if (c && c.accuracy != null) return { accuracy: +c.accuracy.toFixed(3), n: c.n_answered, metric: 'accuracy on public items', dataset: `${bt[1]} (proxy for this job, not the job itself)`, source: `${REPO}/blob/main/bench/results.md`, p50_s: c.p50_s == null ? null : +c.p50_s.toFixed(2), basis: 'measured on a public proxy task' };
  return null;
}

function avgTokens(model, task) {
  const bt = BENCH_TASK[slugify(task.task)];
  const c = bt && cell(model, bt[0]);
  if (c && c.input_tokens && c.n_items) return { tokens: Math.round(c.input_tokens / c.n_items), basis: `measured mean input tokens per call on ${bt[1]}` };
  const mine = cells.filter(x => x.model === model && x.input_tokens && x.n_items);
  if (mine.length) return { tokens: Math.round(mine.reduce((s, x) => s + x.input_tokens, 0) / mine.reduce((s, x) => s + x.n_items, 0)), basis: 'measured mean input tokens per call across the five public benchmark tasks; your inputs will differ, replace with your own average' };
  return null;
}

function costPer1M(model, tokens) {
  const p = pricing.models[model];
  if (!p) return { usd: null, estimate: true, null_reason: 'No vendor price confirmed for this model.', price_source: null };
  if (!tokens) return { usd: null, estimate: true, null_reason: 'No measured token count for this model.', price_per_1m_input_tokens: p.input_usd_per_1m, price_source: p.price_url };
  const usd = +(tokens.tokens * p.input_usd_per_1m).toFixed(2); // tokens/call x $/1M tokens x 1M calls / 1M
  return { usd, estimate: true, formula: `${tokens.tokens} input tokens x $${p.input_usd_per_1m} per 1M tokens x 1M calls (output is free)`, avg_input_tokens: tokens.tokens, tokens_basis: tokens.basis, price_per_1m_input_tokens: p.input_usd_per_1m, price_source: p.price_url, price_quote: p.price_quote, price_checked: pricing.checked, free_tier: p.free_tier || null };
}

// ---- request example (matches bench/clients.py) ----
function requestFor(modelId, state, questions) {
  const m = resolveModel(modelId), p = pricing.models[m.id];
  const body = { model: m.id, state, questions };
  const sq = m.via === 'subq';
  const url = sq ? 'https://api.subq.ai/v1/systemone' : 'https://openrouter.ai/api/alpha/decisions';
  const env = sq ? 'SUBQ_API_KEY' : 'OPENROUTER_API_KEY';
  const headers = sq ? { Authorization: `Bearer $${env}`, 'Content-Type': 'application/json' } : { Authorization: `Bearer $${env}`, 'Content-Type': 'application/json', 'HTTP-Referer': REFERER, 'X-OpenRouter-Title': 'Decision Model Leaderboard' };
  const hs = Object.entries(headers).map(([k, v]) => `-H '${k}: ${v}'`).join(' ');
  const json = JSON.stringify(body);
  return { provider: sq ? 'SubQ' : 'OpenRouter', endpoint: `POST ${url}`, headers, body, curl: `curl -sS ${url} ${hs} -d '${json.replace(/'/g, "'\\''")}'`, key_env: env, model_name: p ? p.name : m.id };
}
function responseShape(qkey, q) {
  const type = q && q.type;
  const one = type === 'noul' ? { type: 'noul', noul: 0.97 } : type === 'score' ? { type: 'score', score: 3.74, legend: { 0: 'level 0 label' }, probabilities: { 0: 0.01, 1: 0.2 }, confidence: 0.79 } : { type: 'choice', choice: 'A', probabilities: { A: 0.97, B: 0.03 }, confidence: 0.94 };
  return { verified_against: 'bench/calls.jsonl (real SubQ and OpenRouter responses)', example: { model: '<model id>', answers: { [qkey]: one }, usage: { input_tokens: 116, output_tokens: 0 } }, how_to_read: 'The result is under answers.<your question key>, not under a "decisions" key. noul: answers.<key>.noul is P(true). choice: .choice is the argmax label, .probabilities maps label to p. score: .score is the expected level, .probabilities maps level index to p. A refusal comes back as type "refusal". Model ids may carry a date suffix in the response.' };
}

function ossAlt(t) {
  const s = String(t.oss || '');
  if (!s) return { text: null, url: null, null_reason: 'No open-source alternative recorded for this job.' };
  const lower = s.toLowerCase();
  const hit = entries.filter(e => e.url && e.name && e.name.length >= 4 && lower.includes(e.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
  const urls = s.match(/https?:\/\/\S+/);
  if (urls) return { text: s, url: urls[0] };
  return hit ? { text: s, url: hit.url, matched_entry: hit.name } : { text: s, url: null, null_reason: 'No catalog entry with a link matched the names in this text; search_catalog may find one.' };
}

function exampleQuestion(t) {
  const q = t.recipe && t.recipe.question;
  if (!q) return null;
  const out = { type: q.type, instructions: q.instructions };
  if (q.criteria) out.criteria = q.criteria;
  return out;
}

function buildPick(m, opts = {}) {
  const t = m.t, slug = slugify(t.task);
  const modelId = modelFromBest(t.best);
  const nonDecision = !modelId;
  const usedModel = modelId || 'google/gemini-decision-1';
  const q = exampleQuestion(t);
  const qkey = 'q';
  const questions = q ? { [qkey]: q } : { [qkey]: { type: 'noul', instructions: 'State the yes/no question here.' } };
  const state = '<the item to decide on: text, or an array of parts>';
  const meas = measuredFor(t, modelId);
  const tokens = modelId ? avgTokens(modelId, t) : null;
  const evidence = meas ? 'measured' : 'vendor numbers';
  const ev = meas ? meas.basis : (t.measured ? 'The pick text cites a benchmark but no per-item rows are bundled for it. Treat as vendor or secondary numbers.' : 'No measured rows for this job on this model. Numbers in the pick text are vendor-reported or editorial.');
  const unc = m.confidence < 0.6;
  const small = meas && meas.n < 30 ? ` Small sample (n=${meas.n}): treat as a smoke test, not a guarantee.` : '';
  return {
    task: t.task, match_confidence: m.confidence, matched_words: m.matched_words,
    model: { id: modelId, name: modelId ? (pricing.models[modelId] || {}).name || modelId : null, provider: modelId ? requestFor(modelId, state, questions).provider : null, note: nonDecision ? 'The pick for this job is not a decision-model API in the benchmark. See "best". The request below uses Gemini Decision 1 only as a template for the call shape.' : undefined },
    best: t.best, runner_up: t.runner_up,
    request: requestFor(usedModel, state, questions),
    response_shape: responseShape(qkey, questions[qkey]),
    threshold: t.recipe && t.recipe.threshold ? { text: t.recipe.threshold, cascade: t.recipe.cascade || null } : { text: null, null_reason: 'No measured threshold for this job. Start at argmax with p >= 0.6 and replay_check on your own data.' },
    accuracy: meas ? { value: meas.accuracy, n: meas.n, metric: meas.metric, dataset: meas.dataset, source: meas.source, basis: meas.basis } : { value: null, n: null, null_reason: 'No measured accuracy for this job and model.', source: `https://decision.land/use/${slug}/` },
    cost_per_1m_calls_usd: modelId ? costPer1M(modelId, tokens) : { usd: null, estimate: true, null_reason: 'No decision-model price: the pick is not a decision-model API in the benchmark.', price_source: null },
    latency_p50_s: meas && meas.p50_s != null ? { value: +Number(meas.p50_s).toFixed(2), basis: meas.basis } : (modelId && cells.find(c => c.model === modelId) ? { value: median(cells.filter(c => c.model === modelId).map(c => c.p50_s)) && +median(cells.filter(c => c.model === modelId).map(c => c.p50_s)).toFixed(2), basis: 'median of the five public benchmark tasks, not this job' } : { value: null, null_reason: 'No latency measured for this model.' }),
    open_source_alternative: ossAlt(t),
    evidence, evidence_note: ev + small,
    why: t.why, measured: !!meas, sector: t.sector || null, business_size: t.business_size || null,
    open_source: t.oss, question_type: t.question_type || (t.recipe && t.recipe.question && t.recipe.question.type) || null,
    recipe: t.recipe || null, seen_in_wild: (t.seen_in_wild || []).slice(0, 5),
    example_use_cases: ((m.d.ucs) || []).slice(0, 3).map(u => ({ id: u.id, title: u.title })),
    page: `https://decision.land/use/${slug}/`,
    next: 'Call replay_check with this task to get the script that compares your current LLM with this model on your own inputs before you switch.',
    low_confidence: unc || undefined,
  };
}

function pickModel({ task, limit, business_size } = {}) {
  if (typeof task !== 'string' || !task.trim()) return { error: 'task is required: describe the job in plain words, for example "refund emails" or "which alerts should page on-call".' };
  const n = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 5) : 3;
  let hits = match(task);
  if (business_size) hits = hits.filter(h => !h.t.business_size || h.t.business_size === business_size || h.t.business_size === 'any');
  const top = hits.slice(0, n);
  const strong = top.filter(h => h.confidence >= MIN_CONFIDENCE);
  if (!top.length || top[0].confidence < MIN_CONFIDENCE) {
    return { matched: false, message: 'no measured match', note: `No job in the catalog matches "${task}" with confidence >= ${MIN_CONFIDENCE}. Do not invent an accuracy or threshold. Say "no measured match", then either run replay_check on your own inputs with a general decision model, or try find_use_cases / search_catalog.`, closest: top.map(h => ({ task: h.t.task, confidence: h.confidence, page: `https://decision.land/use/${slugify(h.t.task)}/` })), known_tasks: tasks.map(t => t.task) };
  }
  return { matched: true, confidence_threshold: MIN_CONFIDENCE, results: strong.map(h => buildPick(h)), cost_note: 'Costs are estimates: measured mean input tokens times the vendor list price (see price_source on each). They ignore free tiers and volume deals.' };
}

function benchmarkTable() {
  if (!bench) return { message: 'No benchmark data bundled. See https://decision.land/' };
  const r3 = x => x == null ? null : +x.toFixed(3);
  return {
    note: 'Higher accuracy is better. Lower brier and ece10 are better. cost_usd is what the vendor billed in the run (null when the vendor returned no cost field, as SubQ does). cost_estimate_usd is measured input tokens times the vendor list price, see price_source.',
    datasets: bench.datasets, pricing_checked: pricing.checked,
    rows: cells.map(c => {
      const p = pricing.models[c.model];
      const est = p && c.input_tokens ? +(c.input_tokens * p.input_usd_per_1m / 1e6).toFixed(6) : null;
      return { model: c.model, task: c.task, n_answered: c.n_answered, n_items: c.n_items, accuracy: r3(c.accuracy), brier: r3(c.brier), ece10: r3(c.ece10), p50_s: c.p50_s == null ? null : +c.p50_s.toFixed(2), input_tokens: c.input_tokens || null,
        cost_usd: c.cost_usd, cost_estimate_usd: est, cost_estimate_per_1m_calls_usd: est == null ? null : +(est / c.n_items * 1e6).toFixed(2), price_source: p ? p.price_url : null, cost_null_reason: c.cost_usd == null && est == null ? 'No vendor price confirmed.' : undefined };
    }),
  };
}

// ---- replay_check ----
function replayCheck({ task, n, current_model, model, threshold, language } = {}) {
  const N = Number.isInteger(n) ? Math.min(Math.max(n, 20), 500) : 50;
  let q = null, modelId = null, jobName = null, thr = null;
  if (task) { const h = match(task)[0]; if (h && h.confidence >= MIN_CONFIDENCE) { jobName = h.t.task; q = exampleQuestion(h.t); modelId = modelFromBest(h.t.best); } }
  const m = resolveModel(model || modelId || 'gemini');
  thr = Number.isFinite(threshold) ? threshold : 0.6;
  const question = q || { type: 'noul', instructions: 'REPLACE: the yes/no question your current LLM answers.' };
  const lang = String(language || 'python').toLowerCase();
  if (lang !== 'python') return { error: 'Only python is supported for the replay script. Pass language "python" or omit it.' };
  const req = requestFor(m.id, '<item>', { q: question });
  const url = req.endpoint.replace('POST ', ''), keyEnv = req.key_env;
  const isNoul = question.type === 'noul';
  const code = `#!/usr/bin/env python3
"""Replay ${N} of your own inputs through your current LLM and ${req.model_name}, then compare. Generated by decision-model-leaderboard replay_check.
Runs on YOUR keys, from YOUR machine. Nothing here calls decision.land.
Usage: ${keyEnv}=... python3 replay.py inputs.jsonl   (one JSON object per line: {"text": "..."})"""
import json, os, random, sys, time, urllib.request

N = ${N}
THRESHOLD = ${thr}   # below this top probability, a real system would fall back to the current LLM
QUESTION = ${JSON.stringify(question, null, 2).replace(/\n/g, '\n')}
URL = "${url}"
KEY = os.environ["${keyEnv}"]
MODEL = "${m.id}"
HEADERS = {"Authorization": "Bearer " + KEY, "Content-Type": "application/json"${m.via === 'subq' ? '' : `, "HTTP-Referer": "${REFERER}", "X-OpenRouter-Title": "Decision Model Leaderboard"`}}

def current_llm(text):
    """REPLACE: call your existing LLM exactly as production does and return its answer as a label.
    For a yes/no question return True/False. For choice return the option label. Keep your real prompt."""
    raise NotImplementedError("wire this to your current model call")

def decision_model(text):
    body = json.dumps({"model": MODEL, "state": text, "questions": {"q": QUESTION}}).encode()
    for attempt in range(4):
        try:
            req = urllib.request.Request(URL, data=body, headers=HEADERS, method="POST")
            with urllib.request.urlopen(req, timeout=60) as r:
                a = json.loads(r.read())["answers"]["q"]
            break
        except Exception as e:
            if attempt == 3: raise
            time.sleep(2 ** attempt)
    if a.get("type") == "refusal": return None, 0.0
${isNoul ? `    p = float(a["noul"]); return (p >= 0.5), max(p, 1 - p)` : `    probs = a["probabilities"]; label = a.get("choice") or max(probs, key=probs.get); return label, float(probs[label])`}

rows = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
random.seed(1); random.shuffle(rows); rows = rows[:N]
agree = fallback = compared = 0; skipped_agree = skipped_n = 0; diffs = []
for r in rows:
    text = r["text"]
    cur = current_llm(text)
    label, conf = decision_model(text)
    compared += 1
    same = label == cur
    agree += same
    if conf < THRESHOLD: fallback += 1
    else:
        skipped_n += 1; skipped_agree += same
    if not same: diffs.append({"text": text[:200], "current": cur, "decision_model": label, "confidence": round(conf, 3)})
print(f"inputs compared:                 {compared}")
print(f"agreement, all items:            {agree}/{compared} = {agree/compared:.1%}")
print(f"would fall back (p < {THRESHOLD}):       {fallback}/{compared} = {fallback/compared:.1%}")
if skipped_n: print(f"agreement, items that skip fallback: {skipped_agree}/{skipped_n} = {skipped_agree/skipped_n:.1%}")
json.dump(diffs, open("disagreements.json", "w"), indent=2)
print(f"{len(diffs)} disagreements written to disagreements.json: read them by hand before deciding who is right.")
`;
  return {
    task: jobName, no_network: 'This tool makes no network call. The script runs on the user\'s machine with the user\'s own keys.',
    model: m.id, n: N, threshold: thr,
    steps: [
      `Export ${N} or more real inputs the current LLM call receives, one JSON object per line: {"text": "..."}. Remove personal data first.`,
      `Save the script below as replay.py. Replace current_llm() with your production call${current_model ? ` (${current_model})` : ''}, same prompt and temperature.`,
      `Run: ${keyEnv}=... python3 replay.py inputs.jsonl`,
      'Read disagreements.json by hand. A disagreement is not an error until you decide which side is right.',
      'Switch only when agreement on the items that skip fallback is at least 95% (raise the bar for money, safety or customer-facing calls) and the hand-read disagreements favour or tie the decision model. Keep the old call as the fallback for p below the threshold.',
      'Re-run the replay after every model version change.',
    ],
    decision_rule: 'Switch when agreement on non-fallback items >= 95% and the fallback share leaves a real saving after counting the fallback calls at the old price.',
    language: 'python', script_filename: 'replay.py', script: code,
  };
}

module.exports = { match, pickModel, buildPick, benchmarkTable, replayCheck, requestFor, resolveModel, pricing, slugify, MIN_CONFIDENCE, modelFromBest, costPer1M };
