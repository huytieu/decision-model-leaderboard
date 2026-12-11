// Rule packs on natural public PRs: how often each rule fires, and a sample of fired violations with their hunk text
// for an independent judge. Usage: node run.mjs [--limit N]   (Snap; PR_REVIEW_PUBLIC_MODEL=gemini|jev for OpenRouter)
import fs from 'fs'; import os from 'os'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { reviewPR, parseHunks } = require('../../pr-review/lib/review.js');
const here = path.dirname(new URL(import.meta.url).pathname);
const limit = Number(process.argv[process.argv.indexOf('--limit') + 1]) || 0;
for (const [k, f] of [['SUBQ_API_KEY', '.subq-key'], ['OPENROUTER_API_KEY', '.openrouter-key']]) {
  if (!process.env[k]) try { process.env[k] = fs.readFileSync(path.join(os.homedir(), 'code/scout-workspace', f), 'utf8').trim(); } catch { /* none */ }
}
const model = process.env.PR_REVIEW_PUBLIC_MODEL || 'snap';
let prs = fs.readFileSync(path.join(here, '../pr-replay/fixseq.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
  .map(r => ({ repo: r.repo, number: r.number, title: r.title, body: (r.body || '').slice(0, 2000), files: r.first_commit_files, private: false }));
if (limit) prs = prs.slice(0, limit);
const packs = ['twelve-factor', 'lean-code', 'lean-architecture'];
const out = []; let i = 0;
async function worker() {
  while (i < prs.length) {
    const pr = prs[i++];
    try {
      const r = await reviewPR(pr, { packs });
      const hunks = parseHunks(pr.files);
      const vs = r.violations.map(v => ({ ...v, hunk: (hunks.find(h => h.file === v.file && h.start === v.start) || {}).text || '' }));
      out.push({ repo: pr.repo, number: pr.number, violations: vs, cost_usd: r.cost_usd, latency_ms: r.latency_ms });
    } catch (e) { out.push({ repo: pr.repo, number: pr.number, error: String(e.message).slice(0, 200) }); }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
fs.writeFileSync(path.join(here, `results-${model}.jsonl`), out.map(o => JSON.stringify(o)).join('\n') + '\n');
const ok = out.filter(o => !o.error);
const byRule = {};
for (const o of ok) for (const v of o.violations) (byRule[v.rule] ||= []).push(v);
const summary = {
  model, n_prs: ok.length, errors: out.length - ok.length,
  prs_with_violation: ok.filter(o => o.violations.length).length,
  violations_per_pr: +(ok.reduce((a, o) => a + o.violations.length, 0) / ok.length).toFixed(2),
  by_rule: Object.fromEntries(Object.entries(byRule).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => [k, v.length])),
  cost_usd: +ok.reduce((a, o) => a + (o.cost_usd || 0), 0).toFixed(4),
};
fs.writeFileSync(path.join(here, `summary-${model}.json`), JSON.stringify(summary, null, 2));
// Judge sample: up to 4 per rule, highest p first.
const sample = Object.values(byRule).flatMap(v => v.slice(0, 4));
fs.writeFileSync(path.join(here, `judge-sample-${model}.jsonl`), sample.map(v => JSON.stringify(v)).join('\n') + '\n');
console.log(JSON.stringify(summary, null, 2));
