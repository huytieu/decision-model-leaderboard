'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { reviewPR, routeModel, parseHunks, skillFor } = require('../pr-review/lib/review.js');
const { render, conclusionFor } = require('../pr-review/lib/render.js');
const { tui } = require('../pr-review/lib/tui.js');
const rules = require('../pr-review/lib/rules.js');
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

// ---- rule packs
const RULE_PATCH = '@@ -1,2 +1,4 @@\n a\n+const url = "http://10.0.0.5:5432";\n+const key = "sk_live_abcdef";\n b\n';
const ruleFiles = [{ filename: 'src/db.ts', patch: RULE_PATCH, additions: 2, deletions: 0 }, { filename: 'package.json', patch: '@@ -1 +1 @@\n-"a": "1.0.0"\n+"a": "*"', additions: 1, deletions: 1 }];

// Answers rule questions from a table: rule index in the pack list -> p. Records every request.
function ruleFetch(calls, pFor) {
  return async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    const answers = {};
    for (const k of Object.keys(body.questions)) {
      const m = /^rule_(\d+)_(\d+)$/.exec(k);
      if (m) answers[k] = { type: 'noul', noul: pFor(+m[1], +m[2], body.questions[k].instructions) };
      else if (k === 'verdict') answers[k] = { type: 'choice', choice: 'yolo_merge', probabilities: { yolo_merge: 0.9, light_review: 0.1, deep_review: 0, block: 0 } };
      else if (k.startsWith('bug_')) answers[k] = { type: 'choice', choice: 'none', probabilities: { none: 1 } };
      else answers[k] = { type: 'noul', noul: 0.05 };
    }
    return { ok: true, status: 200, json: async () => ({ answers, usage: { input_tokens: 500 } }) };
  };
}

test('packs load and validate', () => {
  for (const name of rules.listPacks()) {
    const p = rules.loadPack(name);
    assert.ok(p.rules.length >= 6 && p.rules.length <= 10, name);
    for (const r of p.rules) { assert.ok(r.source.startsWith('http') && r.skill && r.question.endsWith('?')); assert.strictEqual(r.pack, name); }
  }
  assert.deepStrictEqual(rules.listPacks(), ['lean-architecture', 'lean-code', 'twelve-factor']);
  assert.throws(() => rules.loadPack('nope'), /unknown rule pack/);
  assert.throws(() => rules.validateRule({ id: 'x', title: 't', question: 'q?', severity: 'huge' }), /severity/);
  assert.throws(() => rules.validateRule({ id: 'x', title: 't', question: 'q?', severity: 'low', applies_to: '(' }), /regex/);
});

test('config parsing: yaml subset and json', () => {
  const y = rules.parseConfig(`# team rules
packs: [twelve-factor, "lean-code"]
ignore:
  - vendor/
  - "**/*.gen.ts"
rules:
  - id: no-moment
    title: moment import
    question: Does this hunk import moment: the date library?
    severity: low
  - id: no-print
    title: print call
    question: Does this hunk call print()?
`);
  assert.deepStrictEqual(y.packs, ['twelve-factor', 'lean-code']);
  assert.deepStrictEqual(y.ignore, ['vendor/', '**/*.gen.ts']);
  assert.strictEqual(y.rules.length, 2);
  assert.strictEqual(y.rules[0].question, 'Does this hunk import moment: the date library?');
  assert.strictEqual(y.rules[1].severity, 'medium');
  assert.strictEqual(y.rules[0].pack, 'custom');
  const j = rules.parseConfig('{"packs":["lean-code"],"rules":[{"id":"a","title":"t","question":"q?","severity":"high"}]}', '.decision-land.json');
  assert.deepStrictEqual(j.packs, ['lean-code']);
  assert.throws(() => rules.parseConfig('rules:\n  - id: x\n    title: t\n', '.decision-land.yaml'), /question/);
  assert.ok(rules.isIgnored('vendor/a/b.js', ['vendor/']) && rules.isIgnored('src/x.gen.ts', ['**/*.gen.ts']) && !rules.isIgnored('src/x.ts', ['vendor/']));
});

test('no packs by default: identical two calls, no violations', async () => {
  const calls = [];
  const r = await reviewPR({ repo: 'a/b', number: 1, title: 't', files: ruleFiles, private: true }, { fetchImpl: ruleFetch(calls, () => 0.99), env: { OPENROUTER_API_KEY: 'or' } });
  assert.strictEqual(calls.length, 2);
  assert.deepStrictEqual(r.violations, []);
  assert.strictEqual(r.rules.questions, 0);
});

test('applies_to filter and batching', async () => {
  const calls = [];
  const env = { OPENROUTER_API_KEY: 'or', PR_REVIEW_RULE_BATCH: '5' };
  const r = await reviewPR({ repo: 'a/b', number: 1, title: 't', files: ruleFiles, private: true, packs: ['twelve-factor'] }, { fetchImpl: ruleFetch(calls, () => 0.1), env, experimental: true });
  const ruleCalls = calls.filter(c => Object.keys(c.questions).some(k => k.startsWith('rule_')));
  const pack = rules.loadPack('twelve-factor').rules;
  const man = pack.filter(x => x.applies_to && new RegExp(x.applies_to, 'i').test('package.json')).length;
  const code = pack.filter(x => !x.applies_to || new RegExp(x.applies_to, 'i').test('src/db.ts')).length;
  assert.ok(man >= 1 && code >= 1);
  assert.strictEqual(r.rules.questions, man + code);
  assert.strictEqual(ruleCalls.length, Math.ceil((man + code) / 5));
  assert.ok(ruleCalls.every(c => Object.keys(c.questions).length <= 5));
  // the manifest-only rule is never asked about the .ts hunk, and a code rule is never asked about package.json
  const asked = ruleCalls.flatMap(c => Object.entries(c.questions).map(([k, q]) => q.instructions));
  assert.ok(asked.every(q => !(q.includes('src/db.ts') && q.includes('latest, *, a git branch'))));
  assert.ok(asked.every(q => !(q.includes('package.json') && q.includes('literal string'))));
});

test('violations, verdict bump on high rule, experimental never bumps', async () => {
  const calls = [];
  const pack = rules.loadPack('twelve-factor').rules;
  const secretIdx = pack.findIndex(r => r.id === 'tf-secret-in-code');
  const env = { OPENROUTER_API_KEY: 'or' };
  const hot = (hi, ri, instr) => (instr.includes('src/db.ts') && ri === secretIdx ? 0.93 : instr.includes('src/db.ts') && ri === secretIdx + 1 ? 0.7 : 0.1);
  const r = await reviewPR({ repo: 'a/b', number: 1, title: 't', files: ruleFiles, private: true, packs: ['twelve-factor'] }, { fetchImpl: ruleFetch(calls, hot), env, experimental: true });
  assert.strictEqual(r.violations.length, 2);
  assert.deepStrictEqual(r.violations.map(v => v.rule), ['tf-secret-in-code', 'tf-config-in-code']);
  assert.strictEqual(r.violations[0].file, 'src/db.ts');
  assert.strictEqual(r.violations[0].pack, 'twelve-factor');
  assert.strictEqual(r.verdict.label, 'deep_review');
  assert.strictEqual(r.verdict.bumped_by, 'tf-secret-in-code');
  // below PR_REVIEW_RULE_MIN_P nothing shows; below 0.8 no bump
  const r2 = await reviewPR({ repo: 'a/b', number: 1, title: 't', files: ruleFiles, private: true, packs: ['twelve-factor'] }, { fetchImpl: ruleFetch([], (hi, ri, i) => (ri === secretIdx && i.includes('src/db.ts') ? 0.7 : 0.1)), env });
  assert.strictEqual(r2.violations.length, 1);
  assert.strictEqual(r2.verdict.label, 'yolo_merge');
  const r3 = await reviewPR({ repo: 'a/b', number: 1, title: 't', files: ruleFiles, private: true, packs: ['twelve-factor'] }, { fetchImpl: ruleFetch([], () => 0.9), env: { ...env, PR_REVIEW_RULE_MIN_P: '0.95' } });
  assert.strictEqual(r3.violations.length, 0);
  // config: custom rule and ignore
  const cfg = rules.parseConfig('ignore: [src/]\nrules:\n  - id: c1\n    title: custom thing\n    question: Is it custom?\n    severity: high\n');
  const calls4 = [];
  const r4 = await reviewPR({ repo: 'a/b', number: 1, title: 't', files: ruleFiles, private: true, config: cfg }, { fetchImpl: ruleFetch(calls4, () => 0.95), env });
  assert.deepStrictEqual(r4.violations.map(v => [v.rule, v.file]), [['c1', 'package.json']]);
  assert.strictEqual(r4.verdict.label, 'deep_review');
});

test('a failed rule request does not fail the review', async () => {
  let n = 0;
  const f = async (url, init) => {
    const body = JSON.parse(init.body);
    if (Object.keys(body.questions).some(k => k.startsWith('rule_'))) return { ok: false, status: 400, text: async () => 'bad', json: async () => ({}) };
    n++;
    return ruleFetch([], () => 0)(url, init);
  };
  const r = await reviewPR({ repo: 'a/b', number: 1, title: 't', files: ruleFiles, private: true, packs: ['lean-code'] }, { fetchImpl: f, env: { OPENROUTER_API_KEY: 'or' } });
  assert.strictEqual(r.violations.length, 0);
  assert.ok(r.rules.failed >= 1 && n === 2);
});

const vio = [
  { rule: 'tf-config-in-code', pack: 'twelve-factor', title: 'config in code', severity: 'medium', file: 'src/db.ts', lines: '1-4', start: 14, end: 20, p: 0.91, skill: 'read it from env or config' },
  { rule: 'lc-dead-code', pack: 'lean-code', title: 'dead code', severity: 'low', file: 'src/a.ts', lines: '3-9', start: 3, end: 9, p: 0.66, skill: 'delete it', status: 'experimental' },
];
test('render and tui show violations', () => {
  const res = { ...base, verdict: { label: 'deep_review', p: 0.8, dist: { yolo_merge: 0, light_review: 0.1, deep_review: 0.8, block: 0.1 }, bumped_by: 'x' }, hotspots: [], violations: vio, rules: { packs: ['twelve-factor', 'lean-code'], rules: 18 } };
  const out = render(res, { repo: 'a/b', number: 7 });
  assert.match(out.summary, /### Rules\n- breaks config in code \(twelve-factor\) · `src\/db.ts:1-4` · 91% · medium · fix: read it from env or config/);
  assert.match(out.summary, /breaks dead code \(experimental\) \(lean-code\)/);
  assert.match(out.summary, /### Why NO YOLO[\s\S]*- breaks config in code \(twelve-factor\): src\/db.ts:14 \(91%\)/);
  assert.match(out.title, /2 rule violations/);
  const json = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(out.summary)[1]);
  assert.strictEqual(json.violations[0].rule, 'tf-config-in-code');
  assert.strictEqual(json.violations[1].status, 'experimental');
  assert.strictEqual(out.annotations.length, 2);
  assert.strictEqual(out.annotations[0].title, 'breaks config in code · 91%');
  const t = tui(res, { repo: 'a/b', number: 7 });
  assert.match(t, /Rules/);
  assert.match(t, /0\.91  config in code \(twelve-factor\)  src\/db\.ts:14  .{1,3}fix: read it from env or config/);
  assert.match(t, /dead code \(lean-code\) \[experimental\]/);
  // no packs and no violations: no Rules section
  assert.ok(!render({ ...base, verdict: res.verdict, hotspots: [] }).summary.includes('### Rules'));
});

test('experimental rules are off by default and tests/scripts skip production rules', () => {
  const { resolveRules, appliesTo, loadPack } = require('../pr-review/lib/rules.js');
  const all = loadPack('twelve-factor').rules;
  const on = resolveRules({ packs: ['twelve-factor'] }).rules;
  assert.ok(on.length < all.length && on.every(r => r.status !== 'experimental'));
  assert.strictEqual(resolveRules({ packs: ['twelve-factor'], experimental: true }).rules.length, all.length);
  const cfg = all.find(r => r.id === 'tf-config-in-code'), secret = all.find(r => r.id === 'tf-secret-in-code');
  assert.ok(appliesTo(cfg, 'src/db.ts'));
  assert.ok(!appliesTo(cfg, 'tests/db.test.ts'));
  assert.ok(!appliesTo(cfg, 'scripts/release.py'));
  assert.ok(appliesTo(secret, 'tests/db.test.ts')); // a leaked key in a test is still leaked
});

test('plugins/yolo-merge matches the root skill and command, with no MCP server (run scripts/sync_plugin.py)', () => {
  const fs = require('fs'), path = require('path');
  const R = path.join(__dirname, '..'), P = path.join(R, 'plugins', 'yolo-merge');
  for (const f of ['skills/yolo-merge/SKILL.md', 'commands/yolo.md'])
    assert.strictEqual(fs.readFileSync(path.join(P, f), 'utf8'), fs.readFileSync(path.join(R, 'plugins-src', 'yolo-merge', f), 'utf8'), f);
  assert.ok(!fs.existsSync(path.join(P, '.mcp.json')));
  assert.ok(!fs.existsSync(path.join(P, 'skills', 'decision-models')));
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [fs.readFileSync(path.join(d, e.name), 'utf8')]);
  const all = walk(path.join(P, 'skills', 'yolo-merge')).join('') + fs.readFileSync(path.join(P, 'commands', 'yolo.md'), 'utf8');
  assert.ok(!/mcp add|GitHub App|free for|npx|npm|curl |https?:\/\/|www\.|\.(com|land|ai|dev|io)\b|\$[A-Z_]{3,}|```bash/i.test(all + fs.readFileSync(path.join(P, 'README.md'), 'utf8')), 'directory plugin: no commands, variables or web addresses in plugin text');
});

test('public PR with only an OpenRouter key routes to OpenRouter', () => {
  const { routeModel } = require('../pr-review/lib/review.js');
  assert.strictEqual(routeModel({ private: false }, { OPENROUTER_API_KEY: 'x' }).via, 'openrouter');
  assert.strictEqual(routeModel({ private: false }, { SUBQ_API_KEY: 'y', OPENROUTER_API_KEY: 'x' }).via, 'subq');
});

test('learned rules raise the verdict floor and drop ignored hotspots', () => {
  const { parseLearned, applyLearned } = require('../pr-review/lib/learned.js');
  const L = parseLearned('handoff: claude\n- deep: src/billing/**  # reverted a1b2\n- ignore: injection in test/**\nprose line ignored');
  assert.equal(L.handoff, 'claude');
  const r = applyLearned({ verdict: { label: 'light_review', p: 0.6, dist: { deep_review: 0.2 } }, hotspots: [{ file: 'test/a.js', bug_type: 'injection' }, { file: 'src/x.js', bug_type: 'injection' }] },
    [{ filename: 'src/billing/pay.ts' }], L);
  assert.equal(r.verdict.label, 'deep_review');
  assert.equal(r.hotspots.length, 1);
  const lower = applyLearned({ verdict: { label: 'block', p: 0.9, dist: {} }, hotspots: [] }, [{ filename: 'docs/a.md' }], parseLearned('- skim: docs/**'));
  assert.equal(lower.verdict.label, 'block');
});

test('summary comment carries marker, agent prompt and optional handoff tag; inline only on touched lines', () => {
  const { summaryComment, inlineComments, MARKER } = require('../pr-review/lib/comment.js');
  const result = { verdict: { label: 'block', p: 0.9, dist: { block: 0.9 } }, areas: [{ area: 'auth/permissions', p: 0.95, file: 'a.js' }], hotspots: [{ file: 'a.js', start: 2, end: 9, bug_type: 'missing_authz_check', p: 0.8, skill: '/security-review' }], tests_needed: 0.7, latency_ms: 400, model: 'm' };
  const plain = summaryComment(result, { repo: 'o/r', number: 4 });
  assert.ok(plain.startsWith(MARKER) && plain.includes('Prompt for a coding agent') && !plain.includes('@claude'));
  assert.ok(summaryComment(result, { repo: 'o/r', number: 4, handoff: 'claude' }).includes('\n@claude yolo-merge flagged PR #4'));
  const inl = inlineComments(result, [{ filename: 'a.js', patch: '@@ -1,2 +1,4 @@\n ctx\n+add2\n+add3\n ctx4' }]);
  assert.deepEqual(inl.map(c => c.line), [3]);
  assert.equal(inlineComments(result, [{ filename: 'b.js', patch: '@@ -1 +1 @@\n+x' }]).length, 0);
});

test('conversation tags the agent once per PR and skips inline notes already posted', async () => {
  const { postConversation, MARKER } = require('../pr-review/lib/comment.js');
  const result = { verdict: { label: 'block', p: 0.9, dist: { block: 0.9 } }, areas: [{ area: 'auth/permissions', p: 0.95, file: 'a.js' }], hotspots: [{ file: 'a.js', start: 2, end: 3, bug_type: 'missing_authz_check', p: 0.8, skill: '/security-review' }], tests_needed: 0.2, latency_ms: 400, model: 'm' };
  const files = [{ filename: 'a.js', patch: '@@ -1,2 +1,4 @@\n ctx\n+add2\n+add3\n ctx4' }];
  const run = async (issueComments, reviewComments) => {
    const calls = [];
    const call = async (m, p, b) => { calls.push([m, p, b]); if (m === 'GET' && p.includes('/issues/')) return issueComments; if (m === 'GET') return reviewComments; return {}; };
    const out = await postConversation(call, { repo: 'o/r', number: 4, sha: 's', result, files, handoff: 'claude' });
    return { out, calls };
  };
  const first = await run([], []);
  assert.equal(first.out.tagged, true);
  assert.ok(first.calls.some(([m, p, b]) => m === 'POST' && p.endsWith('/comments') && b.body.includes('\n@claude ')));
  const second = await run([{ id: 9, body: MARKER + '\n...\n@claude yolo-merge flagged' }], [{ path: 'a.js', body: '**Possible missing authz check** (80%) ...\n\n<sub>yolo-merge · x</sub>' }]);
  assert.equal(second.out.tagged, false);
  assert.equal(second.out.comment, 'updated');
  assert.equal(second.out.inline, 0);
  assert.ok(!second.calls.some(([m, p]) => m === 'POST'));
});

test('a /yolo PR comment starts a review; other comments and bots do not', async () => {
  const { handleEvent } = require('../pr-review/server.js');
  const base = { action: 'created', installation: { id: 1 }, repository: { full_name: 'o/r', private: false }, issue: { number: 4, pull_request: {} } };
  const env = { APP_ID: '1', PRIVATE_KEY: require('crypto').generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }) };
  const seen = [];
  const fetchImpl = async (url, opts) => { seen.push(`${opts.method || 'GET'} ${url}`); return { ok: true, status: 200, json: async () => url.includes('access_tokens') ? { token: 't' } : { number: 4, title: 't', body: '', head: { sha: 's' } } }; };
  const log = () => {};
  assert.deepEqual(await handleEvent('issue_comment', { ...base, comment: { body: 'looks good', user: { type: 'User' } } }, { env, fetchImpl, log }), { skipped: true });
  assert.deepEqual(await handleEvent('issue_comment', { ...base, comment: { body: '/yolo', user: { type: 'Bot' } } }, { env, fetchImpl, log }), { skipped: true });
  await handleEvent('issue_comment', { ...base, comment: { body: '/yolo please', user: { type: 'User' } } }, { env, fetchImpl, log });
  assert.ok(seen.some(s => s.includes('/repos/o/r/pulls/4')) && seen.some(s => s.includes('check-runs')));
});

test('QE route picks the playbook from file paths, wider route when unsure', () => {
  const { qeRoute } = require('../pr-review/lib/qe-route.js');
  assert.strictEqual(qeRoute(['web/src/components/Card.tsx', 'web/src/card.css']).route, 'frontend');
  assert.strictEqual(qeRoute(['src/service/orders.java', 'db/changelog/001.sql']).route, 'backend');
  assert.strictEqual(qeRoute(['web/src/Card.tsx', 'api/openapi.yaml']).route, 'full');
  assert.strictEqual(qeRoute(['web/src/Card.tsx', 'lib/unknown.rb']).route, 'full'); // unplaced file counts as backend
  assert.strictEqual(qeRoute(['tests/orders.test.js']).route, 'test');
  assert.strictEqual(qeRoute(['README.md', '.github/ISSUE_TEMPLATE/bug.yml']).route, 'docs');
  assert.strictEqual(qeRoute(['package-lock.json']).route, 'backend');
  // review findings: type beats folder, folder rules only for scripts
  assert.strictEqual(qeRoute(['src/main/java/acme/web/OrderController.java']).route, 'backend');
  assert.strictEqual(qeRoute(['requirements.txt', 'docs/openapi.yaml']).route, 'backend');
  assert.strictEqual(qeRoute(['web/src/vite-env.d.ts', 'frontend/src/schemas/form.ts', 'web/components/SwaggerViewer.tsx']).route, 'frontend');
  assert.strictEqual(qeRoute(['frontend/locales/en.yml', 'frontend/src/pages/MigrationWizard.tsx']).route, 'frontend');
  assert.strictEqual(qeRoute(['.github/workflows/ui.yml']).route, 'backend');
  assert.strictEqual(qeRoute([{ filename: 'src/App.vue' }]).route, 'frontend');
});
