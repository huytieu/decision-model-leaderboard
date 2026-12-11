'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { reviewPR, routeModel, parseHunks, skillFor } = require('../pr-review/lib/review.js');
const { render, conclusionFor } = require('../pr-review/lib/render.js');
const { verifySignature, appJwt } = require('../pr-review/server.js');

const PATCH = '@@ -1,3 +1,6 @@\n a\n+const q = "SELECT * FROM u WHERE id=" + id;\n+db.run(q);\n+x();\n b\n@@ -20,2 +23,2 @@\n-old\n+new\n';
const files = [{ filename: 'src/auth/login.js', patch: PATCH, additions: 4, deletions: 1 }, { filename: 'package.json', patch: '@@ -1 +1 @@\n-a\n+b', additions: 1, deletions: 1 }];

function mockFetch(calls) {
  return async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body, auth: init.headers.Authorization });
    const answers = {};
    for (const [k, q] of Object.entries(body.questions)) {
      if (k === 'verdict') answers[k] = { type: 'choice', choice: 'deep_review', probabilities: { yolo_merge: 0.02, light_review: 0.1, deep_review: 0.78, block: 0.1 } };
      else if (k === 'area_auth_permissions') answers[k] = { type: 'noul', noul: 0.9 };
      else if (k.startsWith('area_') || k === 'tests_needed') answers[k] = { type: 'noul', noul: k === 'tests_needed' ? 0.7 : 0.05 };
      else answers[k] = { type: 'choice', choice: k === 'bug_0' ? 'injection' : 'none', probabilities: k === 'bug_0' ? { injection: 0.8, none: 0.2 } : { none: 0.95, null_handling: 0.05 } };
    }
    return { ok: true, status: 200, json: async () => ({ answers, usage: { input_tokens: 1000, output_tokens: 0 } }) };
  };
}

test('routing: public to SubQ, private and unknown to OpenRouter', () => {
  assert.strictEqual(routeModel({ private: false }).via, 'subq');
  assert.strictEqual(routeModel({ private: true }).via, 'openrouter');
  assert.strictEqual(routeModel({}).via, 'openrouter');
  assert.strictEqual(routeModel({ private: true }, { PR_REVIEW_PRIVATE_MODEL: 'jev' }).id, 'typesafe/jev-1.14');
});

test('private PR never reaches the SubQ endpoint', async () => {
  const calls = [];
  await reviewPR({ repo: 'a/b', number: 1, title: 't', files, private: true }, { fetchImpl: mockFetch(calls), env: { SUBQ_API_KEY: 'sq', OPENROUTER_API_KEY: 'or' } });
  assert.ok(calls.length === 2 && calls.every(c => c.url.includes('openrouter.ai')) && calls.every(c => c.auth === 'Bearer or'));
});

test('reviewPR: two parallel calls, verdict, hotspots, skill map', async () => {
  const calls = [];
  const r = await reviewPR({ repo: 'a/b', number: 7, title: 't', body: 'b', files, private: false }, { fetchImpl: mockFetch(calls), env: { SUBQ_API_KEY: 'sq' } });
  assert.strictEqual(calls.length, 2);
  assert.ok(calls[0].url.includes('subq.ai'));
  assert.strictEqual(r.verdict.label, 'deep_review');
  assert.strictEqual(r.areas[0].area, 'auth/permissions');
  assert.strictEqual(r.hotspots.length, 1);
  assert.strictEqual(r.hotspots[0].skill, '/security-review');
  assert.strictEqual(r.hotspots[0].file, 'src/auth/login.js');
  assert.strictEqual(r.tests_needed, 0.7);
  assert.ok(r.cost_usd > 0);
  assert.strictEqual(skillFor('race_condition'), '/code-review (concurrency)');
  assert.strictEqual(skillFor('off_by_one'), '/code-review');
});

test('parseHunks reads new-file line ranges', () => {
  const h = parseHunks(files);
  assert.deepStrictEqual(h.slice(0, 2).map(x => [x.start, x.end]), [[1, 6], [23, 24]]);
});

test('conclusion mapping', () => {
  assert.deepStrictEqual(conclusionFor('yolo_merge'), { conclusion: 'success', title: 'YOLO · merge it' });
  assert.strictEqual(conclusionFor('light_review').conclusion, 'neutral');
  assert.strictEqual(conclusionFor('deep_review').title, 'NO YOLO · read it line by line');
  assert.strictEqual(conclusionFor('block').conclusion, 'failure');
});

const base = { latency_ms: 2100, cost_usd: 0.00004, model: 'subq-snap-1.3', hunks_scanned: 2, areas: [{ area: 'auth/permissions', p: 0.9, file: 'src/auth/login.js' }, { area: 'UI', p: 0.05, file: null }], tests_needed: 0.7 };

test('render NO YOLO', () => {
  const out = render({ ...base, verdict: { label: 'deep_review', p: 0.78, dist: { yolo_merge: 0.02, light_review: 0.1, deep_review: 0.78, block: 0.1 } }, hotspots: [{ file: 'src/auth/login.js', lines: '1-6', start: 1, end: 6, bug_type: 'injection', p: 0.8, skill: '/security-review' }] }, { repo: 'a/b', number: 7 });
  assert.strictEqual(out.conclusion, 'failure');
  assert.strictEqual(out.title, 'NO YOLO · read it line by line · auth/permissions 90%, 1 hotspot, no tests');
  assert.match(out.summary, /### Why NO YOLO\n- auth\/permissions risk 90% in src\/auth\/login.js\n- injection at src\/auth\/login.js:1 \(80%\)\n- tests likely needed \(70%\)/);
  assert.match(out.summary, /skill: \/security-review {2}files: src\/auth\/login.js:L1-L6/);
  assert.match(out.summary, /```json/);
  assert.match(out.summary, /Investigate PR #7 in a\/b/);
  assert.match(out.summary, /https:\/\/decision.land\/pr\//);
  assert.ok(!out.summary.includes('UI  '));
  assert.ok(!out.summary.includes('—'));
  assert.strictEqual(out.annotations[0].path, 'src/auth/login.js');
  const json = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(out.summary)[1]);
  assert.strictEqual(json.hotspots[0].skill, '/security-review');
});

test('render YOLO', () => {
  const out = render({ ...base, areas: [], tests_needed: 0.1, verdict: { label: 'yolo_merge', p: 0.9, dist: { yolo_merge: 0.9, light_review: 0.1, deep_review: 0, block: 0 } }, hotspots: [] });
  assert.strictEqual(out.conclusion, 'success');
  assert.strictEqual(out.title, 'YOLO · merge it');
  assert.match(out.summary, /No area stands out/);
  assert.deepStrictEqual(out.annotations, []);
});

test('webhook signature', () => {
  const body = Buffer.from('{"a":1}');
  const sig = 'sha256=' + crypto.createHmac('sha256', 's3').update(body).digest('hex');
  assert.ok(verifySignature('s3', body, sig));
  assert.ok(!verifySignature('s3', body, sig.slice(0, -1) + '0'));
  assert.ok(!verifySignature('s3', body, undefined));
  assert.ok(!verifySignature('', body, sig));
});

test('app JWT is RS256 and verifies', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwt = appJwt(123, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const [h, p, s] = jwt.split('.');
  assert.strictEqual(JSON.parse(Buffer.from(h, 'base64url')).alg, 'RS256');
  assert.strictEqual(JSON.parse(Buffer.from(p, 'base64url')).iss, '123');
  assert.ok(crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), publicKey, Buffer.from(s, 'base64url')));
});
