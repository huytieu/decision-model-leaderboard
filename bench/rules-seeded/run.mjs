#!/usr/bin/env node
// Seeded-violation benchmark for the rule packs. For every rule and model: recall on seeded positives, false alarms on
// real (clean-control) hunks. Usage:
//   node run.mjs [--models snap,gemini,jev] [--rules id,id] [--batch 40] [--concurrency 4] [--budget 3] [--apply-status] [--report-only]
// Keys: SUBQ_API_KEY / OPENROUTER_API_KEY from env or ~/code/scout-workspace/.{subq,openrouter}-key. Keys are never printed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { callModel, usageCost, routeModel, planRuleCalls } = require('../../pr-review/lib/review.js');
const { loadPack, listPacks, appliesTo } = require('../../pr-review/lib/rules.js');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1] ?? true); };
const flag = (n) => process.argv.includes('--' + n);
const MODELS = String(arg('models', 'snap,gemini,jev')).split(',');
const ONLY = arg('rules', null) && String(arg('rules')).split(',');
const BATCH = Number(arg('batch', 100));
const CONC = Number(arg('concurrency', 4));
const BUDGET = Number(arg('budget', 3));
const MIN_P = 0.6, MIN_RECALL = 0.6, MAX_FA = 0.1;

const readKey = (f) => { try { return fs.readFileSync(path.join(os.homedir(), 'code/scout-workspace', f), 'utf8').trim(); } catch { return ''; } };
const env = { SUBQ_API_KEY: process.env.SUBQ_API_KEY || readKey('.subq-key'), OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || readKey('.openrouter-key') };
const ROUTES = {
  snap: routeModel({ private: false }, {}),
  gemini: routeModel({ private: false }, { PR_REVIEW_PUBLIC_MODEL: 'gemini' }),
  jev: routeModel({ private: false }, { PR_REVIEW_PUBLIC_MODEL: 'jev' }),
};
const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const controls = readJsonl(path.join(here, 'controls.jsonl'));
const positives = readJsonl(path.join(here, 'positives.jsonl'));
const hunks = [...controls, ...positives].map((h) => ({ id: h.id, file: h.file, start: h.start, end: h.end, text: h.text }));
const allRules = () => listPacks().flatMap((n) => loadPack(n).rules);
const qh = (r) => crypto.createHash('sha1').update(r.question).digest('hex').slice(0, 8);
const resFile = (m) => path.join(here, `results-${m}.jsonl`);
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

let spent = 0;
async function runModel(m, rules) {
  const route = ROUTES[m];
  const have = new Set(readJsonl(resFile(m)).map((r) => `${r.hunk}|${r.rule}|${r.qh}`));
  const todo = rules.filter((r) => hunks.some((h) => appliesTo(r, h.file) && !have.has(`${h.id}|${r.id}|${qh(r)}`)));
  if (!todo.length) return;
  const plan = planRuleCalls(hunks, todo, [], BATCH);
  process.stderr.write(`${m}: ${todo.length} rules, ${plan.pairs} questions, ${plan.calls.length} requests\n`);
  const out = fs.createWriteStream(resFile(m), { flags: 'a' });
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(CONC, plan.calls.length) }, async () => {
    while (next < plan.calls.length) {
      if (spent > BUDGET) throw new Error('budget exceeded');
      const c = plan.calls[next++];
      const t0 = Date.now();
      try {
        const res = await callModel(route, c.state, c.questions, { fetchImpl: fetch, env });
        const ms = Date.now() - t0;
        spent += usageCost(res, route.id);
        for (const [k, a] of Object.entries(res.answers || {})) {
          const mm = /^rule_(\d+)_(\d+)$/.exec(k);
          if (!mm) continue;
          out.write(JSON.stringify({ hunk: hunks[+mm[1]].id, rule: todo[+mm[2]].id, qh: qh(todo[+mm[2]]), p: typeof a.noul === 'number' ? a.noul : null, req_ms: ms, n_q: c.n }) + '\n');
        }
      } catch (e) { process.stderr.write(`\n${m} request failed: ${String(e.message).slice(0, 100)}\n`); }
      process.stderr.write(`\r${m} ${++done}/${plan.calls.length} $${spent.toFixed(4)}`);
    }
  }));
  await new Promise((r) => out.end(r));
  process.stderr.write('\n');
}

function score(rules) {
  const byModel = {};
  for (const m of MODELS) {
    const recs = readJsonl(resFile(m));
    const latest = new Map();
    for (const r of recs) latest.set(`${r.hunk}|${r.rule}`, r);
    const P = new Map(); // current question text only
    for (const r of rules) for (const h of hunks) { const rec = latest.get(`${h.id}|${r.id}`); if (rec && rec.qh === qh(r)) P.set(`${h.id}|${r.id}`, rec.p); }
    const per = {};
    for (const r of rules) {
      const pos = positives.filter((h) => h.rule === r.id), ctl = controls.filter((h) => appliesTo(r, h.file));
      const pp = pos.map((h) => P.get(`${h.id}|${r.id}`)).filter((x) => x != null), cp = ctl.map((h) => P.get(`${h.id}|${r.id}`)).filter((x) => x != null);
      per[r.id] = {
        n_pos: pp.length, n_ctl: cp.length,
        recall: pp.length ? pp.filter((p) => p >= MIN_P).length / pp.length : null,
        false_alarm: cp.length ? cp.filter((p) => p >= MIN_P).length / cp.length : null,
        mean_p_pos: pp.length ? pp.reduce((a, b) => a + b, 0) / pp.length : null,
        mean_p_ctl: cp.length ? cp.reduce((a, b) => a + b, 0) / cp.length : null,
      };
    }
    byModel[m] = { per, median_request_ms: median(recs.map((r) => r.req_ms)) };
  }
  return byModel;
}

const rules = allRules().filter((r) => !ONLY || ONLY.includes(r.id));
if (!flag('report-only')) for (const m of MODELS) await runModel(m, rules);

const everyRule = allRules();
const byModel = score(everyRule);
const summary = { generated_at: new Date().toISOString(), thresholds: { violation_p: MIN_P, min_recall: MIN_RECALL, max_false_alarm: MAX_FA }, n_controls: controls.length, n_positives: positives.length, models: {}, rules: {}, packs: {}, spent_usd_this_run: +spent.toFixed(4) };
for (const m of MODELS) summary.models[m] = { id: ROUTES[m].id, median_request_ms: byModel[m].median_request_ms };
for (const r of everyRule) {
  const row = { pack: r.pack, title: r.title, severity: r.severity, models: {} };
  let best = null;
  for (const m of MODELS) {
    const s = byModel[m].per[r.id];
    row.models[m] = { recall: s.recall, false_alarm: s.false_alarm, mean_p_pos: s.mean_p_pos, mean_p_ctl: s.mean_p_ctl, n_pos: s.n_pos, n_ctl: s.n_ctl };
    if (s.recall == null) continue;
    const sc = s.recall - (s.false_alarm || 0);
    if (!best || sc > best.score) best = { model: m, score: sc, ...s };
  }
  row.best_model = best && best.model;
  row.recall_best = best && best.recall; row.false_alarm_best = best && best.false_alarm;
  row.experimental = !best || best.recall < MIN_RECALL || (best.false_alarm || 0) > MAX_FA;
  summary.rules[r.id] = row;
}
for (const pack of listPacks()) {
  const rs = Object.values(summary.rules).filter((r) => r.pack === pack);
  const avg = (f) => { const v = rs.map(f).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  summary.packs[pack] = { n_rules: rs.length, recall_best_avg: avg((r) => r.recall_best), false_alarm_best_avg: avg((r) => r.false_alarm_best), experimental: rs.filter((r) => r.experimental).length, by_model: {} };
  for (const m of MODELS) summary.packs[pack].by_model[m] = { recall_avg: avg((r) => r.models[m].recall), false_alarm_avg: avg((r) => r.models[m].false_alarm) };
}
fs.writeFileSync(path.join(here, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');

if (flag('apply-status')) {
  for (const pack of listPacks()) {
    const f = path.join(here, '../../pr-review/rules', pack + '.json');
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const r of j.rules) {
      const s = summary.rules[r.id];
      if (s.experimental) r.status = 'experimental'; else delete r.status;
    }
    fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n');
  }
}
const f2 = (x) => (x == null ? ' n/a' : x.toFixed(2));
console.log(`rule${' '.repeat(28)} best   recall  FA   ` + MODELS.map((m) => `${m}(R/FA)`).join('  '));
for (const [id, r] of Object.entries(summary.rules)) console.log(`${id.padEnd(32)} ${String(r.best_model).padEnd(6)} ${f2(r.recall_best)}   ${f2(r.false_alarm_best)}  ${MODELS.map((m) => `${f2(r.models[m].recall)}/${f2(r.models[m].false_alarm)}`).join('  ')}${r.experimental ? '  EXPERIMENTAL' : ''}`);
console.log(JSON.stringify(summary.packs, null, 1));
console.log(`spent this run: $${spent.toFixed(4)}`);
