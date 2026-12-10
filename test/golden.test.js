'use strict';
// Golden outputs for 10 free-text queries. Regenerate after a data change: UPDATE_GOLDEN=1 node --test test/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const core = require('../lib/core.js');
const FILE = path.join(__dirname, 'golden.json');
const QUERIES = ['refund emails', 'which alerts should page on-call', 'dedupe bug reports', 'is this review spam', 'grade essays 1 to 5', 'screen resumes against must-haves', 'route prompt to cheap or strong model', 'flag prompt injection', 'order fraud check', 'xyzzy plugh frobnicate'];
const summarize = q => {
  const r = core.pickModel({ task: q, limit: 3 });
  if (!r.matched) return { matched: false };
  return { matched: true, top3: r.results.map(p => ({ task: p.task, confidence: p.match_confidence, model: p.model.id, evidence: p.evidence, accuracy: p.accuracy.value, n: p.accuracy.n, cost_usd: p.cost_per_1m_calls_usd.usd, p50: p.latency_p50_s.value })) };
};
const actual = Object.fromEntries(QUERIES.map(q => [q, summarize(q)]));
if (process.env.UPDATE_GOLDEN) fs.writeFileSync(FILE, JSON.stringify(actual, null, 1) + '\n');
const golden = JSON.parse(fs.readFileSync(FILE, 'utf8'));
for (const q of QUERIES) test(`golden: ${q}`, () => assert.deepStrictEqual(actual[q], golden[q]));
test('golden: expected top task for the e2e-scan queries', () => {
  assert.match(actual['which alerts should page on-call'].top3[0].task, /alert triage/i);
  assert.match(actual['dedupe bug reports'].top3[0].task, /Duplicate/i);
  assert.strictEqual(actual['xyzzy plugh frobnicate'].matched, false);
});
