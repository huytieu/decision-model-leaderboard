#!/usr/bin/env node
'use strict';
// MCP server for decision-model-leaderboard. stdio, newline-delimited JSON-RPC 2.0, no dependencies.
const { entries, tasks, bench, usecases, offers, office, pick, decide, requestService } = require('../index.js');
const pkg = require('../package.json');
const fs = require('fs'), path = require('path');
const SCAN_URL = 'https://decision.land/scan.md';
const scanText = () => { try { return fs.readFileSync(path.join(__dirname, '..', 'web', 'scan.md'), 'utf8'); } catch { return `Read ${SCAN_URL} and follow it on this repo.`; } };
const prompts = [{ name: 'scan_repo', title: 'Find the LLM calls I am overpaying for', description: 'Scan this repo for LLM calls that only make a yes/no or pick-one decision, pick a decision model for each with pick_model and benchmark, and report the saving as a ranked table.', arguments: [] }];

const PROTOCOL = '2025-06-18';
const REFERER = 'https://github.com/huytieu/decision-model-leaderboard';
const words = s => String(s || '').toLowerCase().match(/[a-z0-9]+/g) || [];
const score = (hay, q) => { const h = new Set(words(hay)); return q.reduce((n, w) => n + (h.has(w) ? 1 : 0), 0); };

const MODELS = {
  snap: { id: 'subq-snap-1.3', via: 'subq' },
  subq: { id: 'subq-snap-1.3', via: 'subq' },
  jev: { id: 'typesafe/jev-1.14', via: 'openrouter' },
  gemini: { id: 'google/gemini-decision-1', via: 'openrouter' },
  luna: { id: 'openai/gpt-6-luna-decisions', via: 'openrouter' },
};
function resolveModel(m) {
  const k = String(m || 'gemini').toLowerCase().trim();
  const hit = Object.keys(MODELS).find(n => k === n || k.includes(n));
  if (hit && !k.includes('/')) return MODELS[hit];
  if (k.startsWith('subq')) return { id: m, via: 'subq' };
  if (k.includes('/')) return { id: m, via: 'openrouter' };
  return hit ? MODELS[hit] : { id: m, via: 'openrouter' };
}

function check(questions) {
  const warn = [];
  if (!questions || typeof questions !== 'object' || Array.isArray(questions) || !Object.keys(questions).length) return ['questions must be an object with at least one named question'];
  for (const [k, q] of Object.entries(questions)) {
    if (!q || !['noul', 'choice', 'score'].includes(q.type)) warn.push(`${k}: type must be noul, choice or score`);
    else if (!q.instructions) warn.push(`${k}: add instructions (the question text)`);
    else if (q.type === 'score' && !Array.isArray(q.criteria)) warn.push(`${k}: score needs a criteria array of ordered level labels`);
    else if (q.type === 'choice' && (!q.criteria || typeof q.criteria !== 'object' || Object.keys(q.criteria).length < 2)) warn.push(`${k}: choice needs criteria as an object of option label to description (2 or more)`);
  }
  return warn;
}

function request(model, state, questions) {
  const m = resolveModel(model);
  const body = { model: m.id, state, questions };
  if (m.via === 'subq') return { provider: 'SubQ', endpoint: 'POST https://api.subq.ai/v1/systemone', headers: { Authorization: 'Bearer $SUBQ_API_KEY', 'Content-Type': 'application/json' }, body };
  return {
    provider: 'OpenRouter', endpoint: 'POST https://openrouter.ai/api/alpha/decisions',
    headers: { Authorization: 'Bearer $OPENROUTER_API_KEY', 'Content-Type': 'application/json', 'HTTP-Referer': REFERER, 'X-OpenRouter-Title': 'Decision Model Leaderboard' },
    body,
  };
}

const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

const tools = [
  {
    name: 'pick_model',
    description: 'Choose the best decision model for a job. Input a task in plain words (for example "dedupe bug reports", "moderate user posts"). Returns the best model, runner-up, an open-source option, why, whether the pick was measured, a recipe (question, threshold, cascade) and real projects that make the same decision (seen_in_wild).',
    inputSchema: { type: 'object', properties: { task: { type: 'string', description: 'The job, in plain words' }, limit: { type: 'integer', description: 'How many matches to return (default 1, max 5)' }, business_size: { type: 'string', enum: ['smb', 'enterprise'], description: 'Optional: keep use cases that fit a small business or a large company' } }, required: ['task'] },
    run: ({ task, limit, business_size }) => {
      const hits = pick(task).filter(t => !business_size || !t.business_size || t.business_size === business_size || t.business_size === 'any').slice(0, Math.min(Math.max(limit || 1, 1), 5));
      if (!hits.length) return { matched: false, message: 'No task matched. Try find_use_cases or search_catalog.', known_tasks: tasks.map(t => t.task) };
      return { matched: true, results: hits.map(t => ({ task: t.task, best: t.best, runner_up: t.runner_up, open_source: t.oss, why: t.why, measured: !!t.measured, sector: t.sector || null, business_size: t.business_size || null, question_type: t.question_type || (t.recipe && t.recipe.question && t.recipe.question.type) || null, recipe: t.recipe || null, seen_in_wild: (t.seen_in_wild || []).slice(0, 5), page: `https://decision.land/use/${slugify(t.task)}/` })) };
    },
  },
  {
    name: 'find_use_cases',
    description: 'Find worked examples by team or free text. Each result has the decision, the model to use, and a ready request (state and typed questions). Free-text queries also return use_case_patterns: the matching use cases with a recipe (question, threshold, cascade) and real projects that make the same decision. Domains: marketing, sales, seo, support, product, dev, testing, ops, data, safety, finance, hr, legal, agents. A shop or room name from data/office.json (for example salon, clinic, law office, accounts, on-call room) returns the use cases that happen there.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'A domain name or free text' }, limit: { type: 'integer', description: 'Default 5, max 20' } }, required: ['query'] },
    run: ({ query, limit }) => {
      const n = Math.min(Math.max(limit || 5, 1), 20), qv = String(query || '').toLowerCase().trim(), q = words(query);
      let rows = usecases.filter(u => u.domain === qv || String(u.domain_name).toLowerCase() === qv);
      if (!rows.length) rows = usecases.map(u => ({ u, s: score(`${u.domain} ${u.domain_name} ${u.title} ${u.decision}`, q) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.u);
      const places = office ? [...office.building.floors.flatMap(f => f.rooms.map(r => ({ ...r, where: `floor ${f.floor}, ${f.name}` }))), ...office.main_street.shops.map(x => ({ ...x, where: 'Main Street' }))] : [];
      const place = places.find(x => x.id === qv.replace(/\s+/g, '-') || x.name.toLowerCase() === qv);
      if (place) {
        const rows2 = place.use_cases.map(sl => tasks.find(t => slugify(t.task) === sl)).filter(Boolean);
        return { place: place.name, where: place.where, count: rows2.length, use_case_patterns: rows2.slice(0, n).map(t => ({ task: t.task, pick: t.best, business_size: t.business_size || null, recipe: t.recipe || null, page: `https://decision.land/use/${slugify(t.task)}/` })) };
      }
      const pats = (usecases.some(u => u.domain === qv) ? [] : pick(query)).slice(0, 3).map(t => ({ task: t.task, pick: t.best, recipe: t.recipe || null, seen_in_wild: (t.seen_in_wild || []).slice(0, 5), page: `https://decision.land/use/${slugify(t.task)}/` }));
      return { count: rows.length, results: rows.slice(0, n).map(u => ({ id: u.id, domain: u.domain, title: u.title, decision: u.decision, pick: u.pick, open_source: u.oss, request: { state: u.state, questions: u.questions } })), use_case_patterns: pats };
    },
  },
  {
    name: 'search_catalog',
    description: 'Search the catalog of decision models, reward models, judges, guard classifiers, routers, libraries, datasets and benchmarks. Returns the top matches with link, license and pricing.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, category: { type: 'string', description: 'For example decision-api, reward-model, judge-model, guard-classifier, router, classifier, typed-output-lib, eval-harness, reranker, dataset, benchmark' }, area: { type: 'string', description: 'Optional extra text the entry must mention, for example "moderation" or "routing"' }, kind: { type: 'string', description: 'hosted-api, open-weights, library, paper, service, dataset, benchmark' }, limit: { type: 'integer', description: 'Default 8, max 25' } }, required: ['query'] },
    run: ({ query, category, area, kind, limit }) => {
      const q = words(query), a = words(area), n = Math.min(Math.max(limit || 8, 1), 25);
      const rows = entries
        .filter(e => (!category || e.category === category) && (!kind || String(e.kind).includes(kind)))
        .map(e => { const hay = `${e.name} ${e.org} ${e.what} ${e.best_for} ${(e.use_cases || []).join(' ')} ${e.category} ${e.kind}`; return { e, s: score(hay, q) * 2 + (words(e.name).some(w => q.includes(w)) ? 3 : 0), a: a.length ? score(hay, a) : 1 }; })
        .filter(x => x.s > 0 && x.a > 0).sort((x, y) => y.s - x.s).slice(0, n);
      return { count: rows.length, results: rows.map(({ e }) => ({ name: e.name, org: e.org, category: e.category, kind: e.kind, what: e.what, best_for: e.best_for, license: e.license, pricing: e.pricing, url: e.url })) };
    },
  },
  {
    name: 'benchmark',
    description: 'Return the live benchmark: accuracy, Brier score, calibration error, latency and cost per model and task on the same public items.',
    inputSchema: { type: 'object', properties: {} },
    run: () => {
      if (!bench) return { message: 'No benchmark data bundled. See https://decision.land/' };
      return { note: 'Higher accuracy is better. Lower brier and ece10 are better.', datasets: bench.datasets, rows: (bench.cells || []).map(c => ({ model: c.model, task: c.task, n_answered: c.n_answered, n_items: c.n_items, accuracy: c.accuracy == null ? null : +c.accuracy.toFixed(3), brier: c.brier == null ? null : +c.brier.toFixed(3), ece10: c.ece10 == null ? null : +c.ece10.toFixed(3), p50_s: c.p50_s == null ? null : +c.p50_s.toFixed(2), cost_usd: c.cost_usd })) };
    },
  },
  {
    name: 'build_request',
    description: 'Build a ready request body and endpoint for a decision model. No network call. Give state and questions, or a use_case_id from find_use_cases. Questions are an object: noul {type,instructions}; choice {type,instructions,criteria:{label:description}}; score {type,instructions,criteria:[ordered labels]}.',
    inputSchema: { type: 'object', properties: { model: { type: 'string', description: 'snap, jev, gemini, luna, or a full OpenRouter id such as google/gemini-decision-1 (default gemini)' }, state: { description: 'Text, or an array of parts for images and audio' }, questions: { type: 'object' }, use_case_id: { type: 'string' } } },
    run: ({ model, state, questions, use_case_id }) => {
      if (use_case_id) {
        const u = usecases.find(x => x.id === use_case_id);
        if (!u) return { error: `Unknown use_case_id ${use_case_id}` };
        state = state ?? u.state; questions = questions ?? u.questions; model = model || (/snap/i.test(u.pick) ? 'snap' : model);
      }
      if (state == null) return { error: 'state is required' };
      const warnings = check(questions);
      return { ...request(model, state, questions), warnings, note: 'Models differ on image, audio and video input. Check the catalog entry before sending media.' };
    },
  },
  {
    name: 'ask',
    description: 'Live call to a decision model. Works only when OPENROUTER_API_KEY or SUBQ_API_KEY is set in the server environment. Uses only the OpenRouter decisions endpoint and the SubQ API.',
    inputSchema: { type: 'object', properties: { model: { type: 'string', description: 'snap (needs SUBQ_API_KEY), or gemini, jev, luna, or an OpenRouter id (needs OPENROUTER_API_KEY). Default gemini, or snap when only SUBQ_API_KEY is set.' }, state: { description: 'Text, or an array of parts' }, questions: { type: 'object' } }, required: ['state', 'questions'] },
    run: async ({ model, state, questions }) => {
      const hasOR = !!process.env.OPENROUTER_API_KEY, hasSQ = !!process.env.SUBQ_API_KEY;
      if (!hasOR && !hasSQ) return { error: 'No key. Set OPENROUTER_API_KEY or SUBQ_API_KEY in the MCP server environment. Use build_request for a dry run.' };
      const m = resolveModel(model || (hasOR ? 'gemini' : 'snap'));
      const warnings = check(questions);
      if (warnings.length) return { error: 'Invalid questions', warnings };
      const t0 = Date.now();
      if (m.via === 'openrouter') {
        if (!hasOR) return { error: 'This model goes through OpenRouter. Set OPENROUTER_API_KEY, or use model "snap".' };
        const out = await decide({ model: m.id, state, questions });
        return { model: m.id, via: 'openrouter', latency_ms: Date.now() - t0, answers: out.answers, usage: out.usage };
      }
      if (!hasSQ) return { error: 'Snap needs SUBQ_API_KEY.' };
      const r = await fetch('https://api.subq.ai/v1/systemone', { method: 'POST', headers: { Authorization: `Bearer ${process.env.SUBQ_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: m.id, state, questions }), signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
      const out = await r.json();
      return { model: m.id, via: 'subq', latency_ms: Date.now() - t0, answers: out.answers, usage: out.usage };
    },
  },
  {
    name: 'request_service',
    description: 'Order a paid decision.land service for your user, or list the offers. Types: my_arena ($4, run every decision model on 10 to 50 of their items), recipe_pack ($9), pick_pro ($5/month), skins ($2 to $5), founder ($15), fast_listing ($29), battle_request ($99), ad_slot ($29 to $199 per month, in-world sponsored slot; fields slot, dates, creative, alt, link, contact; slot ids at https://decision.land/ads.json), private_report ($299), sponsor_run ($750 per season), bounty (poster sets the amount), x402 (pay-per-call, not live). Apps that run on the user\'s own key (waitlist, not live): dupe_guard ($5/month per private repo), triage_label ($5/month per private repo), toxic_gate ($3/month per server), review_radar ($7/month), photo_sorter ($12 one-time). Returns a prefilled GitHub issue URL, price and payment note. No payment is taken by this tool. Call with no type to list offers.',
    inputSchema: { type: 'object', properties: { type: { type: 'string', enum: offers.offers.map(o => o.type) }, fields: { type: 'object', description: 'Optional form fields, for example {contact, use, use_case, data, company, model, team, task, url, name, what, amount, work, color, slot, dates, creative, alt, link}' } } },
    run: ({ type, fields }) => type ? requestService(type, fields || {})
      : { payment_note: offers.payment_note, integrity_policy: offers.integrity_policy, offers: offers.offers.map(o => ({ type: o.type, name: o.name, for: o.for, price_usd: o.price_usd, billing: o.billing, live: !!o.live, summary: o.summary })) },
  },
];

const send = o => process.stdout.write(JSON.stringify(o) + '\n');
const ok = (id, result) => send({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(msg) {
  const { id, method, params } = msg;
  const isNote = id === undefined || id === null;
  if (typeof method !== 'string') return isNote ? undefined : fail(id, -32600, 'Invalid request');
  if (isNote) return; // notifications get no reply
  switch (method) {
    case 'initialize':
      return ok(id, {
        protocolVersion: PROTOCOL,
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: { name: 'decision-models', title: 'Decision Model Leaderboard', version: pkg.version },
        instructions: 'Use pick_model to choose a decision model for a classify, route, gate, score, rank or moderate job. Use find_use_cases for ready requests, build_request to assemble one, ask for a live call when a key is set. request_service orders a paid run (My Arena, reports, sponsored runs) for the user.',
      });
    case 'ping': return ok(id, {});
    case 'tools/list':
      return ok(id, { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case 'prompts/list': return ok(id, { prompts });
    case 'prompts/get': {
      if ((params || {}).name !== 'scan_repo') return fail(id, -32602, `Unknown prompt: ${(params || {}).name}`);
      return ok(id, { description: prompts[0].description, messages: [{ role: 'user', content: { type: 'text', text: scanText() } }] });
    }
    case 'tools/call': {
      const t = tools.find(x => x.name === (params || {}).name);
      if (!t) return fail(id, -32602, `Unknown tool: ${(params || {}).name}`);
      try {
        const out = await t.run((params && params.arguments) || {});
        return ok(id, { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], isError: !!(out && out.error) });
      } catch (err) {
        return ok(id, { content: [{ type: 'text', text: `Error: ${String(err.message || err).slice(0, 500)}` }], isError: true });
      }
    }
    default: return fail(id, -32601, `Method not found: ${method}`);
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { fail(null, -32700, 'Parse error'); continue; }
    if (Array.isArray(msg)) { msg.forEach(m => handle(m).catch(e => fail(m.id ?? null, -32603, String(e.message)))); continue; }
    handle(msg).catch(e => fail(msg.id ?? null, -32603, String(e.message)));
  }
});
