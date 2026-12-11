#!/usr/bin/env node
// Added latency and cost of the rule packs on real PRs: same PR reviewed without and with all packs (SubQ Snap).
// Usage: node latency.mjs [--n 10] [--model snap|gemini|jev]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { reviewPR } = require('../../pr-review/lib/review.js');
const { listPacks } = require('../../pr-review/lib/rules.js');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const N = Number(arg('n', 10)), model = arg('model', 'snap');
const rd = (f) => { try { return fs.readFileSync(path.join(os.homedir(), 'code/scout-workspace', f), 'utf8').trim(); } catch { return ''; } };
const env = { SUBQ_API_KEY: process.env.SUBQ_API_KEY || rd('.subq-key'), OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || rd('.openrouter-key'), ...(model === 'snap' ? {} : { PR_REVIEW_PUBLIC_MODEL: model }) };
const prs = fs.readFileSync(path.join(here, '../pr-replay/fixseq.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
// take PRs with at least 12 hunks so the 20-hunk cap is exercised
const big = prs.filter((p) => (p.first_commit_files.map((f) => f.patch || '').join('\n').match(/^@@/gm) || []).length >= 12).slice(0, N);
const rows = [];
for (const p of big) {
  const pr = { repo: p.repo, number: p.number, title: p.title, body: p.body, files: p.first_commit_files.map((f) => ({ filename: f.filename, patch: f.patch })), private: false };
  const a = await reviewPR(pr, { env });
  const b = await reviewPR({ ...pr, packs: listPacks() }, { env });
  rows.push({ pr: `${p.repo}#${p.number}`, hunks: b.hunks_scanned, questions: b.rules.questions, requests: b.rules.requests, base_ms: a.latency_ms, with_ms: b.latency_ms, base_usd: a.cost_usd, with_usd: b.cost_usd, violations: b.violations.length, verdict_changed: a.verdict.label !== b.verdict.label });
  console.error(`${rows.length}/${big.length}`);
}
const med = (k) => { const s = rows.map((r) => r[k]).sort((x, y) => x - y); return s[s.length >> 1]; };
const out = { model, n: rows.length, median: { hunks: med('hunks'), questions: med('questions'), requests: med('requests'), base_ms: med('base_ms'), with_ms: med('with_ms'), added_ms: med('with_ms') - med('base_ms'), base_usd: med('base_usd'), with_usd: med('with_usd') }, max_with_ms: Math.max(...rows.map((r) => r.with_ms)), max_with_usd: Math.max(...rows.map((r) => r.with_usd)), rows };
fs.writeFileSync(path.join(here, `latency-${model}.json`), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out.median), 'max', out.max_with_ms, 'ms', out.max_with_usd);
