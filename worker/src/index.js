// decision.land paid API over x402 (HTTP 402). Design draft: not deployed.
// GET  /             offers and prices (free)
// POST /pick         {task}                         -> best model for a task from the static table      $0.01
// POST /arena        {items:[{state,gold}], question} -> live run of every decision model on <= 20 items $0.05
// GET  /stats        paid calls and unique payers per day (free)
// Flow: no X-PAYMENT header -> 402 with payment requirements. Client signs a USDC transfer (EIP-3009)
// and retries with X-PAYMENT (base64 JSON). Worker asks the facilitator to /verify, runs the call,
// then /settle, and returns X-PAYMENT-RESPONSE. Calls are counted by unique payer address, because
// most x402 volume comes from scripts that loop one wallet.

const USDC = { base: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 'base-sepolia': '0x036CbD53842c5426634e7929541eC2318f3dCF7e' };
const MODELS = [
  { id: 'subq-snap-1.3', via: 'subq' }, { id: 'typesafe/jev-1.14', via: 'openrouter' },
  { id: 'google/gemini-decision-1', via: 'openrouter' }, { id: 'openai/gpt-6-luna-decisions', via: 'openrouter' },
];
const TASKS_URL = 'https://decision.land/tasks.json';
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', ...h } });
const atomic = usd => String(Math.round(Number(usd) * 1e6)); // USDC has 6 decimals

function requirements(env, url, usd, description) {
  return {
    scheme: 'exact', network: env.NETWORK, maxAmountRequired: atomic(usd), resource: url, description,
    mimeType: 'application/json', payTo: env.PAY_TO, maxTimeoutSeconds: 120, asset: USDC[env.NETWORK],
    extra: { name: 'USD Coin', version: '2' },
  };
}

async function facilitator(env, path, payment, req) {
  const r = await fetch(`${env.FACILITATOR}/${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ x402Version: 1, paymentPayload: payment, paymentRequirements: req }),
  });
  return r.ok ? r.json() : { isValid: false, success: false, invalidReason: `facilitator ${r.status}` };
}

async function count(env, payer) {
  if (!env.LEDGER) return;
  const day = new Date().toISOString().slice(0, 10), p = String(payer || 'unknown').toLowerCase();
  const calls = Number((await env.LEDGER.get(`calls:${day}`)) || 0) + 1;
  await env.LEDGER.put(`calls:${day}`, String(calls));
  if (!(await env.LEDGER.get(`payer:${day}:${p}`))) {
    await env.LEDGER.put(`payer:${day}:${p}`, '1', { expirationTtl: 60 * 60 * 24 * 400 });
    await env.LEDGER.put(`payers:${day}`, String(Number((await env.LEDGER.get(`payers:${day}`)) || 0) + 1));
  }
  if (!(await env.LEDGER.get(`seen:${p}`))) await env.LEDGER.put(`seen:${p}`, day); // first-seen date, for repeat-payer rate
}

async function ask(env, m, state, questions) {
  const or = m.via === 'openrouter';
  const r = await fetch(or ? 'https://openrouter.ai/api/alpha/decisions' : 'https://api.subq.ai/v1/systemone', {
    method: 'POST',
    headers: { authorization: `Bearer ${or ? env.OPENROUTER_API_KEY : env.SUBQ_API_KEY}`, 'content-type': 'application/json', 'HTTP-Referer': 'https://decision.land', 'X-OpenRouter-Title': 'Decision Model Leaderboard' },
    body: JSON.stringify({ model: m.id, state, questions: { q: questions } }),
  });
  return r.ok ? (await r.json()).answers?.q : { error: r.status };
}

async function runPick(body) {
  const tasks = await (await fetch(TASKS_URL, { cf: { cacheTtl: 3600 } })).json();
  const q = String(body.task || '').toLowerCase().match(/[a-z0-9]+/g) || [];
  const scored = tasks.map(t => ({ t, s: q.filter(w => `${t.task} ${(t.keywords || []).join(' ')}`.toLowerCase().includes(w)).length })).sort((a, b) => b.s - a.s);
  const t = scored[0]?.s ? scored[0].t : null;
  return t ? { task: t.task, best: t.best, runner_up: t.runner_up, open_source: t.oss, why: t.why, measured: !!t.measured } : { matched: false };
}

async function runArena(env, body) {
  const items = (body.items || []).slice(0, 20), question = body.question;
  if (!items.length || !question?.type) return { error: 'Send items:[{state, gold}] (1 to 20) and question:{type, instructions, criteria}' };
  const out = [];
  for (const m of MODELS) {
    let hits = 0, answered = 0;
    const answers = await Promise.all(items.map(it => ask(env, m, it.state, question)));
    answers.forEach((a, i) => {
      if (!a || a.error) return; answered++;
      const pick = a.type === 'noul' ? a.noul >= 0.5 : (a.choice ?? a.score);
      if (items[i].gold !== undefined && String(pick) === String(items[i].gold)) hits++;
    });
    out.push({ model: m.id, answered, accuracy: answered ? hits / answered : null });
  }
  out.sort((a, b) => (b.accuracy ?? -1) - (a.accuracy ?? -1));
  return { pick: out[0]?.model, models: out, note: 'Small samples are noisy. Use 50+ items before you trust a gap under 5 points.' };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,x-payment', 'access-control-expose-headers': 'x-payment-response' } });
    if (url.pathname === '/') return json({ offers: 'https://decision.land/.well-known/offers.json', paid: { '/pick': env.PRICE_PICK_USD, '/arena': env.PRICE_ARENA_USD }, protocol: 'x402' });
    if (url.pathname === '/stats') {
      const day = url.searchParams.get('day') || new Date().toISOString().slice(0, 10);
      return json({ day, paid_calls: Number((await env.LEDGER?.get(`calls:${day}`)) || 0), unique_payers: Number((await env.LEDGER?.get(`payers:${day}`)) || 0) });
    }
    const route = { '/pick': [env.PRICE_PICK_USD, 'decision.land: best decision model for a task'], '/arena': [env.PRICE_ARENA_USD, 'decision.land: every decision model on up to 20 items'] }[url.pathname];
    if (!route || request.method !== 'POST') return json({ error: 'not found' }, 404);
    if (!env.PAY_TO) return json({ error: 'Payments are not configured yet. See https://decision.land/pricing/' }, 503);
    const req = requirements(env, url.toString(), route[0], route[1]);
    const header = request.headers.get('x-payment');
    if (!header) return json({ x402Version: 1, error: 'X-PAYMENT header is required', accepts: [req] }, 402);
    let payment;
    try { payment = JSON.parse(atob(header)); } catch { return json({ x402Version: 1, error: 'bad X-PAYMENT', accepts: [req] }, 402); }
    const v = await facilitator(env, 'verify', payment, req);
    if (!v.isValid) return json({ x402Version: 1, error: v.invalidReason || 'payment invalid', accepts: [req] }, 402);
    const body = await request.json().catch(() => ({}));
    const result = url.pathname === '/pick' ? await runPick(body) : await runArena(env, body);
    if (result.error) return json(result, 400); // not settled: the caller is not charged for a bad request
    const s = await facilitator(env, 'settle', payment, req);
    if (!s.success) return json({ x402Version: 1, error: s.errorReason || 'settlement failed', accepts: [req] }, 402);
    await count(env, v.payer || s.payer || payment?.payload?.authorization?.from);
    return json(result, 200, { 'x-payment-response': btoa(JSON.stringify({ success: true, transaction: s.transaction, network: s.network, payer: s.payer })) });
  },
};
