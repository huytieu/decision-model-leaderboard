#!/usr/bin/env node
'use strict';
// MCP server for decision-model-leaderboard. stdio, newline-delimited JSON-RPC 2.0, no dependencies.
const { entries, tasks, bench, usecases, offers, office, pick, decide, requestService } = require('../index.js');
const pkg = require('../package.json');
const core = require('../lib/core.js');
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
  'gemini-1': { id: 'google/gemini-decision-1', via: 'openrouter' },
  gemini: { id: 'google/gemini-decision-2', via: 'openrouter' },
  luna: { id: 'openai/gpt-6-luna-decisions', via: 'openrouter' },
  openai: { id: 'openai/gpt-6-luna-decisions', via: 'openrouter' },
  chatgpt: { id: 'openai/gpt-6-luna-decisions', via: 'openrouter' },
  gpt: { id: 'openai/gpt-6-luna-decisions', via: 'openrouter' },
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
    description: 'Choose the decision model for a job described in plain words (for example "refund emails", "which alerts should page on-call"). Returns the top 3 matches with match_confidence. Each has: model id and provider, endpoint, a ready request (curl and JSON body) and the response shape, threshold, measured accuracy with n and source link, cost per 1M calls (estimate from the vendor price page plus measured tokens, or null with a reason), latency p50, an open-source alternative with link, and a flag measured vs vendor numbers. Below the confidence threshold it returns matched:false, "no measured match"; never invent numbers then.',
    inputSchema: { type: 'object', properties: { task: { type: 'string', description: 'The job, in plain words' }, limit: { type: 'integer', description: 'How many matches to return (default 1, max 5)' }, business_size: { type: 'string', enum: ['smb', 'enterprise'], description: 'Optional: keep use cases that fit a small business or a large company' } }, required: ['task'] },
    run: args => core.pickModel(args || {}),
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
    description: 'Return the live benchmark: accuracy, Brier score, calibration error, latency, measured input tokens and cost per model and task on the same public items. cost_usd is what the vendor billed (null when the vendor sends no cost); cost_estimate_usd is tokens times the vendor list price with a price_source link.',
    inputSchema: { type: 'object', properties: {} },
    run: () => core.benchmarkTable(),
  },
  {
    name: 'build_request',
    description: 'Build a ready request body and endpoint for a decision model. No network call. Give state and questions, or a use_case_id from find_use_cases. Questions are an object: noul {type,instructions}; choice {type,instructions,criteria:{label:description}}; score {type,instructions,criteria:[ordered labels]}.',
    inputSchema: { type: 'object', properties: { model: { type: 'string', description: 'snap, jev, gemini (Gemini Decision 2), gemini-1, openai (GPT-6 Luna Decisions), or a full OpenRouter id such as google/gemini-decision-2 (default gemini)' }, state: { description: 'Text, or an array of parts for images and audio' }, questions: { type: 'object' }, use_case_id: { type: 'string' } } },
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
    name: 'replay_check',
    description: 'Return the steps and a ready Python script that replays N of the user\'s own inputs through their current LLM and the picked decision model, then reports agreement, the share that would fall back, and a file of disagreements to read by hand. Makes no network call: the script runs on the user\'s machine with the user\'s keys. Run it before switching any call site.',
    inputSchema: { type: 'object', properties: { task: { type: 'string', description: 'The job in plain words; used to pick the model and the question' }, model: { type: 'string', description: 'Override: snap, jev, gemini, openai (GPT-6 Luna Decisions) or an OpenRouter id' }, n: { type: 'integer', description: 'Inputs to replay, 20 to 500, default 50' }, threshold: { type: 'number', description: 'Fallback threshold on the top probability, default 0.6' }, current_model: { type: 'string', description: 'Name of the LLM now in use, for the notes' }, language: { type: 'string', enum: ['python'] } } },
    run: args => core.replayCheck(args || {}),
  },
  {
    name: 'request_service',
    description: 'Order a decision.land offer for your user, or list the offers. Self-serve (https://decision.land/pricing/): founder ($15, live checkout), my_arena ($4, waitlist: every decision model on 10 to 50 of their items), recipe_pack ($9, waitlist). Teams and vendors (https://decision.land/teams/): private_report ($299), sponsor_run ($750 per season), featured_slot ($49/month), ad_slot ($29 to $199 per month; slot ids at https://decision.land/ads.json), fast_listing ($29), battle_request ($99), bounty (poster sets the amount). Waitlist apps that run on the user\'s own key: dupe_guard, triage_label, toxic_gate, review_radar, photo_sorter. Private offers return a prefilled email to hello@decision.land, never a public GitHub issue; the others return a prefilled GitHub issue URL. Every result has the price and payment note. No payment is taken by this tool. Call with no type to list offers.',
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
        instructions: 'Use pick_model to choose a decision model for a classify, route, gate, score, rank or moderate job. Use find_use_cases for ready requests, build_request to assemble one, replay_check to test a pick on the user\'s own inputs before switching, ask for a live call when a key is set. request_service starts an order or request (My Arena, reports, sponsored runs) for the user.',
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
