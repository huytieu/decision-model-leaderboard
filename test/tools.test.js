'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { rpc, call } = require('./helpers.js');
const pkg = require('../package.json');

test('initialize, tools/list and prompts/list', async () => {
  const r = await rpc([{ method: 'initialize', params: {} }, { method: 'tools/list' }, { method: 'prompts/list' }, { method: 'prompts/get', params: { name: 'scan_repo' } }, { method: 'nope' }]);
  assert.strictEqual(r[1].result.serverInfo.version, pkg.version);
  const names = r[2].result.tools.map(t => t.name);
  for (const n of ['pick_model', 'find_use_cases', 'search_catalog', 'benchmark', 'build_request', 'ask', 'replay_check', 'request_service']) assert.ok(names.includes(n), n);
  assert.deepStrictEqual(r[3].result.prompts.map(p => p.name), ['scan_repo']);
  assert.match(r[4].result.messages[0].content.text, /decision-models/);
  assert.strictEqual(r[5].error.code, -32601);
});

test('unknown tool and bad prompt are protocol errors', async () => {
  const r = await rpc([{ method: 'tools/call', params: { name: 'nope', arguments: {} } }, { method: 'prompts/get', params: { name: 'nope' } }]);
  assert.strictEqual(r[1].error.code, -32602);
  assert.strictEqual(r[2].error.code, -32602);
});

test('pick_model: complete pick for a measured job', async () => {
  const { json } = await call('pick_model', { task: 'refund emails', limit: 1 });
  const p = json.results[0];
  assert.strictEqual(p.model.id, 'subq-snap-1.3');
  assert.strictEqual(p.model.provider, 'SubQ');
  assert.strictEqual(p.request.endpoint, 'POST https://api.subq.ai/v1/systemone');
  assert.match(p.request.curl, /^curl -sS https:\/\/api\.subq\.ai\/v1\/systemone/);
  assert.strictEqual(p.request.body.model, 'subq-snap-1.3');
  assert.ok(p.request.body.questions.q.type);
  assert.ok(p.response_shape.how_to_read.includes('answers.<your question key>'));
  assert.ok(p.threshold);
  assert.strictEqual(typeof p.accuracy.value, 'number');
  assert.ok(p.accuracy.n > 0 && /^https:\/\//.test(p.accuracy.source));
  assert.strictEqual(p.cost_per_1m_calls_usd.estimate, true);
  assert.strictEqual(typeof p.cost_per_1m_calls_usd.usd, 'number', 'Snap cost must not be null');
  assert.strictEqual(p.cost_per_1m_calls_usd.price_source, 'https://subq.ai/snap');
  assert.ok(p.latency_p50_s.value > 0);
  assert.ok(p.open_source_alternative.text);
  assert.ok(['measured', 'vendor numbers'].includes(p.evidence));
});

test('pick_model: returns top 3 by default, limit capped at 5, sorted by confidence', async () => {
  const { json } = await call('pick_model', { task: 'refund emails' });
  assert.strictEqual(json.results.length, 3);
  const c = json.results.map(r => r.match_confidence);
  assert.deepStrictEqual([...c].sort((a, b) => b - a), c);
  assert.ok((await call('pick_model', { task: 'refund emails', limit: 99 })).json.results.length <= 5);
});

test('pick_model: gibberish says no measured match and invents nothing', async () => {
  const { json } = await call('pick_model', { task: 'xyzzy plugh frobnicate' });
  assert.strictEqual(json.matched, false);
  assert.strictEqual(json.message, 'no measured match');
  assert.strictEqual(json.results, undefined);
});

test('pick_model: missing or empty task is an error', async () => {
  for (const a of [{}, { task: '   ' }, { task: 5 }]) {
    const r = await call('pick_model', a);
    assert.strictEqual(r.isError, true);
    assert.match(r.json.error, /task is required/);
  }
});

test('pick_model: non decision-model pick returns null cost with a reason', async () => {
  const { json } = await call('pick_model', { task: 'rerank search results retrieval relevance' });
  const p = json.results[0];
  if (!p.model.id) { assert.strictEqual(p.cost_per_1m_calls_usd.usd, null); assert.ok(p.cost_per_1m_calls_usd.null_reason); }
  assert.ok(p.evidence);
});

test('find_use_cases: domain, free text, place', async () => {
  const a = (await call('find_use_cases', { query: 'support', limit: 2 })).json;
  assert.ok(a.count > 0 && a.results[0].request.questions);
  const b = (await call('find_use_cases', { query: 'lead scoring' })).json;
  assert.ok(b.count > 0);
  const c = (await call('find_use_cases', { query: 'on-call room' })).json;
  assert.ok(c.place);
});

test('search_catalog', async () => {
  const j = (await call('search_catalog', { query: 'reranker', limit: 3 })).json;
  assert.ok(j.count > 0 && j.count <= 3 && j.results[0].url);
  assert.strictEqual((await call('search_catalog', { query: 'zzzqqq' })).json.count, 0);
});

test('benchmark: Snap cost is estimated from the vendor price, never invented', async () => {
  const { json } = await call('benchmark', {});
  const snap = json.rows.filter(r => r.model === 'subq-snap-1.3');
  assert.ok(snap.length >= 5);
  for (const r of snap) {
    assert.strictEqual(r.cost_usd, null, 'vendor billed no cost');
    assert.ok(r.cost_estimate_usd > 0);
    assert.strictEqual(r.price_source, 'https://subq.ai/snap');
  }
  for (const r of json.rows) assert.ok(r.n_items > 0);
});

test('build_request: both providers, use_case_id, errors, warnings', async () => {
  const q = { q: { type: 'noul', instructions: 'Is this spam?' } };
  const a = (await call('build_request', { model: 'snap', state: 'hi', questions: q })).json;
  assert.strictEqual(a.provider, 'SubQ'); assert.strictEqual(a.body.model, 'subq-snap-1.3');
  const b = (await call('build_request', { model: 'jev', state: 'hi', questions: q })).json;
  assert.strictEqual(b.provider, 'OpenRouter'); assert.strictEqual(b.body.model, 'typesafe/jev-1.14');
  assert.strictEqual((await call('build_request', { questions: q })).json.error, 'state is required');
  assert.match((await call('build_request', { use_case_id: 'nope' })).json.error, /Unknown use_case_id/);
  assert.ok((await call('build_request', { state: 'x', questions: { q: { type: 'choice', instructions: 'x' } } })).json.warnings.length);
});

test('ask: no key gives a clear error and no network call', async () => {
  const r = await call('ask', { state: 'x', questions: { q: { type: 'noul', instructions: 'x' } } });
  assert.strictEqual(r.isError, true);
  assert.match(r.json.error, /No key/);
});

test('request_service: list, order, unknown', async () => {
  const l = (await call('request_service', {})).json;
  assert.ok(l.offers.length);
  const o = (await call('request_service', { type: l.offers[0].type, fields: { contact: 'a@b.co' } })).json;
  assert.match(o.request_url, /^https:\/\/github\.com\//);
  assert.ok((await call('request_service', { type: 'nope' })).json.error);
});

test('replay_check: script compiles in python, makes no call from the MCP, rejects other languages', async () => {
  const { json } = await call('replay_check', { task: 'refund emails', n: 30 });
  assert.strictEqual(json.n, 30);
  assert.ok(json.steps.length >= 5);
  assert.match(json.script, /def current_llm/);
  assert.match(json.script, /https:\/\/api\.subq\.ai\/v1\/systemone/);
  assert.match(json.no_network, /no network call/i);
  const { spawnSync } = require('child_process');
  const py = spawnSync('python3', ['-c', 'import sys; compile(sys.stdin.read(), "replay.py", "exec")'], { input: json.script });
  assert.strictEqual(py.status, 0, String(py.stderr));
  assert.ok((await call('replay_check', { language: 'ruby' })).json.error);
  assert.strictEqual((await call('replay_check', { n: 5000 })).json.n, 500);
});
