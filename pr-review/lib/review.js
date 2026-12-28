'use strict';
// PR review core. Two typed decision calls per PR, both parallel. No model writes text.
const path = require('path');
const { resolveRules, fileTest } = require('./rules.js');
const { globRe } = require('./learned.js');
const { newBudget, eachInTime } = require('./budget.js');
const { qeRoute } = require('./qe-route.js');

const MAX_DIFF_CHARS = 12000;
const MAX_HUNKS = 20;
const HUNK_CHARS = 1200;
const BUG_MIN_P = 0.3;
const AREA_MIN_P = 0.25;

const RULE_MIN_P = env => Number(env.PR_REVIEW_RULE_MIN_P || 0.6);
const RULE_BUMP_P = 0.8;
const RULE_BATCH = env => Math.max(1, Number(env.PR_REVIEW_RULE_BATCH || 100));
const YOLO_MIN_P = Number(process.env.PR_REVIEW_YOLO_MIN_P || 0.6);

const VERDICTS = {
  yolo_merge: 'Safe to merge without a careful read: small, mechanical, or low-impact.',
  light_review: 'A quick skim is enough. No risky area is changed in a meaningful way.',
  deep_review: 'A reviewer should read this line by line. It changes behavior in a risky area.',
  block: 'Do not merge as is. It likely breaks behavior, security, or data.',
};

const AREAS = {
  auth_permissions: { label: 'auth/permissions', q: 'Does this PR change authentication, authorization, sessions, tokens, roles, or access checks in a way that could open a hole or lock users out?', re: /auth|permission|acl|rbac|role|session|token|login|oauth|policy|guard|middleware/i },
  payments_billing: { label: 'payments/billing', q: 'Does this PR change payments, billing, pricing, invoices, or money amounts in a way that could charge the wrong amount?', re: /pay|billing|invoice|price|pricing|stripe|checkout|subscription|refund|ledger/i },
  data_migrations: { label: 'data/migrations', q: 'Does this PR change database schema, migrations, queries, or stored data in a way that could lose, corrupt, or lock data?', re: /migrat|schema|\.sql|models?\/|db\/|database|prisma|alembic|orm|repository/i },
  api_contract: { label: 'API contract', q: 'Does this PR change a public API, endpoint, exported function, message format, or config contract that callers depend on?', re: /api|route|endpoint|controller|openapi|swagger|proto|graphql|schema|sdk|public|index\.(js|ts)|types?\.d\.ts/i },
  concurrency: { label: 'concurrency', q: 'Does this PR change code that runs concurrently (threads, async, locks, queues, caches, shared state) in a way that could introduce a race or deadlock?', re: /thread|lock|mutex|async|await|queue|worker|cache|concurr|parallel|atomic|promise|goroutine/i },
  infra_config_ci: { label: 'infra/config/CI', q: 'Does this PR change infrastructure, deployment, build, CI, environment config, or feature flags in a way that could break a deploy or leak a setting?', re: /docker|\.github\/|ci\/|\.ya?ml$|terraform|k8s|helm|deploy|\.env|config|webpack|vite|makefile|nginx/i },
  dependencies: { label: 'dependencies', q: 'Does this PR add, remove, or upgrade dependencies or lockfiles in a way that could bring breaking or vulnerable code?', re: /package(-lock)?\.json|yarn\.lock|pnpm-lock|requirements|poetry\.lock|go\.(mod|sum)|cargo\.(toml|lock)|gemfile|pom\.xml|build\.gradle/i },
  ui: { label: 'UI', q: 'Does this PR change user interface code (components, styles, templates, copy) in a way users will see?', re: /\.(css|scss|less|html|vue|svelte|jsx|tsx)$|components?\/|pages?\/|views?\/|styles?\//i },
};

const BUG_TYPES = {
  missing_authz: 'A code path that acts on user data or an admin action without checking who the caller is.',
  injection: 'Untrusted input flows into a query, shell command, template, or path without escaping.',
  race_condition: 'Two concurrent actors can interleave and produce a wrong or corrupt result.',
  null_handling: 'A value that can be null, undefined, or empty is used without a check.',
  off_by_one: 'A loop bound, index, slice, or range is wrong by one.',
  breaking_api: 'A signature, response shape, or behavior that callers rely on changes.',
  unsafe_migration: 'A schema or data change that can lock a table, lose data, or cannot be rolled back.',
  error_swallowed: 'An error is caught and ignored, so a failure looks like success.',
  perf_regression: 'A change that makes a hot path slower or does repeated expensive work.',
  secret_leak: 'A secret, token, key, or personal data is logged, committed, or exposed.',
  none: 'No likely defect in this hunk.',
};

const SKILLS = {
  missing_authz: '/security-review', injection: '/security-review', secret_leak: '/security-review',
  race_condition: '/code-review (concurrency)', unsafe_migration: '/code-review (migration)',
};
const skillFor = bug => SKILLS[bug] || '/code-review';

// Routing: the SubQ key may only carry open-source/public code. Private code goes to an OpenRouter decision model.
const PRIVATE_MODELS = { gemini: 'google/gemini-decision-1', jev: 'typesafe/jev-1.14' };
function routeModel({ private: isPrivate } = {}, env = process.env) {
  if (isPrivate !== false) { // private or unknown: never SubQ
    const pick = PRIVATE_MODELS[String(env.PR_REVIEW_PRIVATE_MODEL || 'gemini').toLowerCase()] || PRIVATE_MODELS.gemini;
    return { id: pick, via: 'openrouter', url: 'https://openrouter.ai/api/alpha/decisions', keyEnv: 'OPENROUTER_API_KEY' };
  }
  // Public code may also go to an OpenRouter decision model (benchmarks, A/B).
  const pub = String(env.PR_REVIEW_PUBLIC_MODEL || '').toLowerCase();
  if (PRIVATE_MODELS[pub]) return { id: PRIVATE_MODELS[pub], via: 'openrouter', url: 'https://openrouter.ai/api/alpha/decisions', keyEnv: 'OPENROUTER_API_KEY' };
  // Snap only when a SubQ key is set; users with just an OpenRouter key get Gemini Decision.
  if (!env.SUBQ_API_KEY && env.OPENROUTER_API_KEY) return { id: PRIVATE_MODELS.gemini, via: 'openrouter', url: 'https://openrouter.ai/api/alpha/decisions', keyEnv: 'OPENROUTER_API_KEY' };
  return { id: 'subq-snap-1.3', via: 'subq', url: 'https://api.subq.ai/v1/systemone', keyEnv: 'SUBQ_API_KEY' };
}

function parseHunks(files) {
  const hunks = [];
  for (const f of files || []) {
    if (!f || !f.patch) continue;
    const lines = String(f.patch).split('\n');
    let cur = null;
    const flush = () => { if (cur) { cur.size = cur.body.filter(l => /^[+-]/.test(l)).length; cur.text = cur.header + '\n' + cur.body.join('\n'); hunks.push(cur); } };
    for (const l of lines) {
      const m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(l);
      if (m) {
        flush();
        const start = Math.max(1, +m[1]), len = m[2] === undefined ? 1 : +m[2];
        cur = { file: f.filename, start, end: Math.max(start, start + len - 1), header: l, body: [] };
      } else if (cur) cur.body.push(l);
    }
    flush();
  }
  return hunks;
}

// Up to `max` hunks: the largest hunk of each file first, then the second largest, so one file with many hunks cannot use every place.
function pickHunks(all, max = MAX_HUNKS) {
  const bySize = [...all].sort((a, b) => b.size - a.size);
  if (bySize.length <= max) return bySize;
  const taken = new Map();
  const turn = new Map(bySize.map(h => { const n = taken.get(h.file) || 0; taken.set(h.file, n + 1); return [h, n]; }));
  return bySize.sort((a, b) => turn.get(a) - turn.get(b)).slice(0, max);
}

function truncateDiff(files, cap = MAX_DIFF_CHARS) {
  const parts = []; let used = 0;
  const sorted = [...(files || [])].filter(f => f.patch);
  for (const f of sorted) {
    const head = `--- ${f.filename}\n`;
    const budget = Math.max(0, Math.min(cap - used - head.length, 3000));
    if (budget < 200) break;
    // keep hunk headers: cut the body, never the header lines
    let out = '', len = 0;
    for (const l of String(f.patch).split('\n')) {
      const isHdr = l.startsWith('@@');
      if (len + l.length + 1 > budget && !isHdr) continue;
      if (len + l.length + 1 > budget + 400) break;
      out += l.slice(0, 200) + '\n'; len += l.length + 1;
    }
    parts.push(head + out); used += head.length + out.length;
    if (used >= cap) break;
  }
  return parts.join('\n').slice(0, cap);
}

function prState({ repo, number, title, body, files }) {
  const list = (files || []).slice(0, 60).map(f => `${f.filename} (+${f.additions ?? '?'} -${f.deletions ?? '?'})`).join('\n');
  return `Pull request ${repo}#${number}\nTitle: ${title || ''}\nDescription: ${String(body || '').slice(0, 1500)}\n\nFiles changed:\n${list}\n\nDiff (truncated):\n${truncateDiff(files)}`;
}

function prQuestions() {
  const qs = {
    verdict: { type: 'choice', instructions: 'You review a pull request as a senior developer. Pick how much human review it needs before merge.', criteria: VERDICTS },
    tests_needed: { type: 'noul', instructions: 'Does this PR change behavior that needs new or updated tests, and the diff does not already include them?' },
  };
  for (const [k, a] of Object.entries(AREAS)) qs['area_' + k] = { type: 'noul', instructions: a.q };
  return qs;
}

function hunkState(hunks, idxs) {
  const ids = idxs || hunks.map((_, i) => i);
  return ids.map(i => { const h = hunks[i]; return `### H${i} ${h.file} lines ${h.start}-${h.end}\n${h.text.slice(0, HUNK_CHARS)}`; }).join('\n\n');
}
function hunkQuestions(hunks) {
  const qs = {};
  hunks.forEach((h, i) => { qs['bug_' + i] = { type: 'choice', instructions: `Look only at hunk H${i} (${h.file}, lines ${h.start}-${h.end}). Which defect is most likely in the changed lines of this hunk?`, criteria: BUG_TYPES }; });
  return qs;
}

// Rule pack questions: one yes/no (noul) question per (hunk, rule), batched into several parallel requests.
function ruleQuestion(rule, h, i) {
  return { type: 'noul', instructions: `Look only at hunk H${i} (${h.file}, lines ${h.start}-${h.end}) and only at the lines it adds (those starting with +). Ignore lines that only rename, move or reformat existing code. ${rule.question} Answer yes only if the added lines clearly show it and a senior reviewer would leave a comment about it.` };
}
function planRuleCalls(hunks, rules, ignore = [], batch = RULE_BATCH(process.env), budget = newBudget()) {
  const pairs = [], files = [...new Set(hunks.map(h => h.file))], ignored = new Set(), asked = new Map();
  // An ignore line or a rule that is too slow is named in `unmatched`. Its files stay in the review.
  const slowIgnore = eachInTime(budget, ignore, g => { const re = globRe(g); for (const f of files) if (re.test(f)) ignored.add(f); });
  const slowRules = eachInTime(budget, rules, r => { const test = fileTest(r); asked.set(r, new Set(files.filter(f => test(f)))); });
  hunks.forEach((h, i) => {
    if (ignored.has(h.file)) return;
    rules.forEach((r, j) => { if (asked.has(r) && asked.get(r).has(h.file)) pairs.push({ i, j }); });
  });
  const calls = [];
  for (let k = 0; k < pairs.length; k += batch) {
    const part = pairs.slice(k, k + batch);
    const idxs = [...new Set(part.map(p => p.i))];
    const questions = {};
    for (const p of part) questions[`rule_${p.i}_${p.j}`] = ruleQuestion(rules[p.j], hunks[p.i], p.i);
    calls.push({ state: hunkState(hunks, idxs), questions, n: part.length });
  }
  return { calls, pairs: pairs.length, unmatched: [...slowIgnore.map(g => `ignore: ${g}`), ...slowRules.map(r => r.id)] };
}

let pricing = null;
try { pricing = require('../../data/pricing.json'); } catch { pricing = { models: { 'subq-snap-1.3': { input_usd_per_1m: 0.04 }, 'typesafe/jev-1.14': { input_usd_per_1m: 0.042 }, 'google/gemini-decision-1': { input_usd_per_1m: 0.1 } } }; }

async function callModel(route, state, questions, { fetchImpl, env }) {
  const key = env[route.keyEnv];
  if (!key) throw new Error(`${route.keyEnv} is not set`);
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  if (route.via === 'openrouter') { headers['HTTP-Referer'] = 'https://decision.land/pr/'; headers['X-OpenRouter-Title'] = 'decision.land PR review'; }
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetchImpl(route.url, { method: 'POST', headers, body: JSON.stringify({ model: route.id, state, questions }), signal: AbortSignal.timeout(60000) });
    if (r.ok) return r.json();
    const status = r.status; let text = '';
    try { text = (await r.text()).slice(0, 200); } catch { /* ignore */ }
    lastErr = new Error(`decision API ${status} ${text.replace(/Bearer\s+\S+/g, 'Bearer ***')}`);
    if (![408, 429, 500, 502, 503, 529].includes(status)) break;
  }
  throw lastErr;
}

function usageCost(out, modelId) {
  const u = (out && out.usage) || {};
  if (typeof u.cost === 'number' && u.cost > 0) return u.cost;
  const p = pricing.models[modelId];
  return p && u.input_tokens ? (u.input_tokens * p.input_usd_per_1m) / 1e6 : 0;
}

const noulP = a => (a && typeof a.noul === 'number' ? a.noul : 0);
function choiceDist(a, labels) {
  const probs = (a && a.probabilities) || {};
  const dist = {};
  for (const l of labels) dist[l] = +(+probs[l] || 0).toFixed(4);
  if (a && a.choice && !(a.choice in probs) && labels.includes(a.choice)) dist[a.choice] = dist[a.choice] || 1;
  return dist;
}
const argmax = dist => Object.entries(dist).sort((a, b) => b[1] - a[1])[0] || ['', 0];

function topFileFor(areaKey, files) {
  // Point at production code: tests, scripts and docs only when nothing else matches.
  const { NON_PROD } = require('./rules.js');
  const size = f => (f.additions || 0) + (f.deletions || 0) || (f.patch ? f.patch.split('\n').length : 0);
  const all = [...(files || [])].sort((a, b) => size(b) - size(a));
  const prod = all.filter(f => !NON_PROD.test(f.filename));
  const re = AREAS[areaKey].re;
  const named = list => list.find(f => re.test(f.filename));
  // The model gives no file for an area. When no name fits, the largest file is only a guess, so name none.
  const pick = named(prod) || named(all) || (all.length === 1 ? all[0] : null);
  return pick ? pick.filename : null;
}

async function runLimited(tasks, limit) {
  const res = new Array(tasks.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, async () => { while (next < tasks.length) { const k = next++; res[k] = await tasks[k](); } }));
  return res;
}

async function reviewPR(pr, opts = {}) {
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const env = opts.env || process.env;
  const t0 = Date.now();
  const route = routeModel(pr, env);
  if (route.via === 'subq' && pr.private !== false) throw new Error('refusing to send non-public code to SubQ');
  const files = pr.files || [];
  const allHunks = parseHunks(files), hunks = pickHunks(allHunks);

  const { rules, ignore, packs, empty } = resolveRules({ config: opts.config || pr.config, packs: opts.packs || pr.packs, experimental: opts.experimental });
  const plan = planRuleCalls(hunks, rules, ignore, RULE_BATCH(env), opts.budget);
  const calls = [callModel(route, prState(pr), prQuestions(), { fetchImpl, env })];
  if (hunks.length) calls.push(callModel(route, hunkState(hunks), hunkQuestions(hunks), { fetchImpl, env }));
  // Rule calls never fail the review: a failed batch is counted and skipped.
  const tRules = Date.now();
  const ruleP = runLimited(plan.calls.map(c => async () => {
    try { const out = await callModel(route, c.state, c.questions, { fetchImpl, env }); return { out, ms: Date.now() - tRules }; } catch (e) { return { error: String(e.message).slice(0, 120) }; }
  }), 6);
  const [[prOut, hunkOut], ruleOuts] = await Promise.all([Promise.all(calls), ruleP]);

  const pa = (prOut && prOut.answers) || {};
  const dist = choiceDist(pa.verdict, Object.keys(VERDICTS));
  let [label, p] = argmax(dist);
  // A coin-flip yolo is not a GO without a look: yolo needs a clear margin, else light review.
  if (label === 'yolo_merge' && p < YOLO_MIN_P) { label = 'light_review'; p = dist.light_review; }
  const areas = Object.keys(AREAS)
    .map(k => ({ area: AREAS[k].label, key: k, p: +noulP(pa['area_' + k]).toFixed(3), file: topFileFor(k, files) }))
    .sort((a, b) => b.p - a.p);

  const hotspots = [];
  const ha = (hunkOut && hunkOut.answers) || {};
  hunks.forEach((h, i) => {
    const d = choiceDist(ha['bug_' + i], Object.keys(BUG_TYPES));
    const best = Object.entries(d).filter(([k]) => k !== 'none').sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= BUG_MIN_P) hotspots.push({ file: h.file, lines: `${h.start}-${h.end}`, start: h.start, end: h.end, bug_type: best[0], p: +best[1].toFixed(3), skill: skillFor(best[0]) });
  });
  hotspots.sort((a, b) => b.p - a.p);

  const violations = [];
  const minP = RULE_MIN_P(env);
  for (const ro of ruleOuts) {
    const ans = (ro.out && ro.out.answers) || {};
    for (const [qk, a] of Object.entries(ans)) {
      const m = /^rule_(\d+)_(\d+)$/.exec(qk);
      if (!m) continue;
      const p = noulP(a), h = hunks[+m[1]], r = rules[+m[2]];
      if (!h || !r || p < minP) continue;
      const v = { rule: r.id, pack: r.pack, title: r.title, severity: r.severity, file: h.file, lines: `${h.start}-${h.end}`, start: h.start, end: h.end, p: +p.toFixed(3), skill: r.skill || '/code-review' };
      if (r.status) v.status = r.status;
      violations.push(v);
    }
  }
  violations.sort((a, b) => b.p - a.p);
  // A confident high-severity violation of a proven rule means a human should read the PR.
  const bump = violations.find(v => v.severity === 'high' && v.p >= RULE_BUMP_P && v.status !== 'experimental');
  let bumped_by = null;
  if (bump && (label === 'yolo_merge' || label === 'light_review')) { label = 'deep_review'; p = Math.max(dist.deep_review || 0, bump.p); bumped_by = bump.rule; }
  const ruleDone = ruleOuts.filter(r => r.out);

  return {
    verdict: { label, p, dist, ...(bumped_by ? { bumped_by } : {}) },
    areas, hotspots,
    violations,
    unmatched: plan.unmatched,
    rules: { packs, empty, rules: rules.length, questions: plan.pairs, requests: plan.calls.length, failed: ruleOuts.length - ruleDone.length, latency_ms: ruleDone.length ? Math.max(...ruleDone.map(r => r.ms)) : 0, cost_usd: +ruleDone.reduce((s, r) => s + usageCost(r.out, route.id), 0).toFixed(6) },
    tests_needed: +noulP(pa.tests_needed).toFixed(3),
    qe_route: qeRoute(files),
    hunks_scanned: hunks.length,
    hunks_total: allHunks.length,
    latency_ms: Date.now() - t0,
    cost_usd: +(usageCost(prOut, route.id) + usageCost(hunkOut, route.id) + ruleDone.reduce((s, r) => s + usageCost(r.out, route.id), 0)).toFixed(6),
    model: route.id,
  };
}

module.exports = { reviewPR, callModel, usageCost, routeModel, parseHunks, truncateDiff, skillFor, prQuestions, hunkQuestions, planRuleCalls, AREAS, BUG_TYPES, VERDICTS, AREA_MIN_P, BUG_MIN_P };
