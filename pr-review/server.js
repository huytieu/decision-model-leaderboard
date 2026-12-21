'use strict';
// decision.land PR review: GitHub App webhook server. Node 22, no dependencies.
const http = require('http');
const crypto = require('crypto');
const { reviewPR } = require('./lib/review.js');
const { render } = require('./lib/render.js');
const { loadRepoConfig } = require('./lib/rules.js');
const { parseLearned, applyLearned, LEARNED_FILE } = require('./lib/learned.js');
const { postConversation } = require('./lib/comment.js');
const { qeDispatch } = require('./lib/qe-dispatch.js');

const CHECK_NAME = 'yolo-merge';
const PR_ACTIONS = new Set(['opened', 'synchronize', 'reopened', 'ready_for_review']);
// The end is (?![\w-]) so "/yolo qe-x" and "/yolo qeue" stay plain reviews. isQe keeps the two branches below exclusive.
const QE_COMMENT = /^\s*\/yolo\s+qe(?![\w-])/i;
const isQe = body => QE_COMMENT.test(body || '');
const API = 'https://api.github.com';

function verifySignature(secret, rawBody, header) {
  if (!secret || !header || !String(header).startsWith('sha256=')) return false;
  const want = Buffer.from('sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex'));
  const got = Buffer.from(String(header));
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

const b64u = b => Buffer.from(b).toString('base64url');
function appJwt(appId, pem, now = Math.floor(Date.now() / 1000)) {
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ iat: now - 60, exp: now + 540, iss: String(appId) }));
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), pem.replace(/\\n/g, '\n'));
  return `${head}.${body}.${b64u(sig)}`;
}

function gh(token, fetchImpl = fetch) {
  const call = async (method, p, body) => {
    const r = await fetchImpl(API + p, { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'decision-land-pr-review', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(`GitHub ${method} ${p} ${r.status}`);
    return r.status === 204 ? null : r.json();
  };
  return call;
}

async function installationToken(env, installationId, fetchImpl = fetch) {
  const r = await fetchImpl(`${API}/app/installations/${installationId}/access_tokens`, { method: 'POST', headers: { Authorization: `Bearer ${appJwt(env.APP_ID, env.PRIVATE_KEY)}`, Accept: 'application/vnd.github+json', 'User-Agent': 'decision-land-pr-review' } });
  if (!r.ok) throw new Error(`installation token ${r.status}`);
  return (await r.json()).token;
}

async function prFiles(call, repo, number) {
  const files = [];
  for (let page = 1; page <= 3; page++) {
    const rows = await call('GET', `/repos/${repo}/pulls/${number}/files?per_page=100&page=${page}`);
    files.push(...rows);
    if (rows.length < 100) break;
  }
  return files.map(f => ({ filename: f.filename, patch: f.patch, additions: f.additions, deletions: f.deletions }));
}

async function reviewAndReport(call, { repo, number, title, body, sha, isPrivate }, { env, fetchImpl }) {
  const check = await call('POST', `/repos/${repo}/check-runs`, { name: CHECK_NAME, head_sha: sha, status: 'in_progress', started_at: new Date().toISOString(), output: { title: 'Reviewing', summary: 'A decision model is reading the diff.' } });
  try {
    const files = await prFiles(call, repo, number);
    // Team rules: .decision-land.yaml at the PR head, read through the contents API. Absent file means no packs.
    const { config, error } = await loadRepoConfig(async n => {
      const f = await call('GET', `/repos/${repo}/contents/${n}?ref=${sha}`);
      return f && f.content ? Buffer.from(f.content, f.encoding || 'base64').toString('utf8') : null;
    });
    if (error) console.log(`config ignored ${repo}#${number}: ${error}`);
    const getText = async n => { const f = await call('GET', `/repos/${repo}/contents/${n}?ref=${sha}`); return f && f.content ? Buffer.from(f.content, f.encoding || 'base64').toString('utf8') : null; };
    const learned = parseLearned(await getText(LEARNED_FILE).catch(() => null));
    const result = applyLearned(await reviewPR({ repo, number, title, body, files, private: isPrivate, config }, { env, fetchImpl }), files, learned);
    const out = render(result, { repo, number });
    const annotations = out.annotations;
    await call('PATCH', `/repos/${repo}/check-runs/${check.id}`, { status: 'completed', conclusion: out.conclusion, completed_at: new Date().toISOString(), output: { title: out.title, summary: out.summary, annotations: annotations.slice(0, 50) } });
    // Conversation output is best effort: installs without pull_requests: write still get the check.
    const convo = await postConversation(call, { repo, number, sha, result, files, checkUrl: check.html_url, handoff: learned.handoff })
      .catch(e => ({ error: String(e.message).slice(0, 120) }));
    return { repo, number, conclusion: out.conclusion, convo };
  } catch (e) {
    await call('PATCH', `/repos/${repo}/check-runs/${check.id}`, { status: 'completed', conclusion: 'neutral', completed_at: new Date().toISOString(), output: { title: 'Review unavailable', summary: 'The decision model call failed. Push again to retry.\n\n' + FOOTER_LINK } }).catch(() => {});
    throw e;
  }
}
const FOOTER_LINK = '[decision.land / pr-review](https://decision.land/pr/)';

async function handleEvent(event, payload, { env = process.env, fetchImpl = fetch, log = console.log, clock = Date.now, qeState } = {}) {
  const jobs = [];
  const inst = payload.installation && payload.installation.id;
  if (event === 'pull_request' && PR_ACTIONS.has(payload.action) && !payload.pull_request.draft) {
    const pr = payload.pull_request;
    jobs.push({ inst, repo: payload.repository.full_name, number: pr.number, title: pr.title, body: pr.body, sha: pr.head.sha, isPrivate: !!payload.repository.private });
  } else if (event === 'issue_comment' && payload.action === 'created' && payload.issue && payload.issue.pull_request
    && !isQe(payload.comment.body) && /^\s*(\/yolo|@yolo-merge-check)\b/i.test(payload.comment.body || '') && payload.comment.user.type !== 'Bot') {
    // On-demand run: "/yolo" (or a mention) as a PR comment reviews the PR's current head.
    const token = await installationToken(env, inst, fetchImpl);
    const call = gh(token, fetchImpl);
    const pr = await call('GET', `/repos/${payload.repository.full_name}/pulls/${payload.issue.number}`);
    jobs.push({ inst, repo: payload.repository.full_name, number: pr.number, title: pr.title, body: pr.body, sha: pr.head.sha, isPrivate: !!payload.repository.private, token });
  } else if (event === 'issue_comment' && payload.action === 'created' && payload.issue && payload.issue.pull_request
    && isQe(payload.comment.body) && payload.comment.user.type !== 'Bot') {
    // "/yolo qe" hands the PR to the QE factory. Off unless QE_ENABLED=1; the module checks the repo list and the author's permission.
    return qeDispatch(payload, { env, fetchImpl, log, clock, state: qeState, gh, installationToken });
  } else if ((event === 'installation' && payload.action === 'created') || (event === 'installation_repositories' && payload.action === 'added')) {
    const repos = payload.repositories || payload.repositories_added || [];
    const token = await installationToken(env, inst, fetchImpl);
    const call = gh(token, fetchImpl);
    for (const r of repos) {
      const open = await call('GET', `/repos/${r.full_name}/pulls?state=open&per_page=30`).catch(() => []);
      for (const pr of open) if (!pr.draft) jobs.push({ inst, repo: r.full_name, number: pr.number, title: pr.title, body: pr.body, sha: pr.head.sha, isPrivate: r.private !== false, token });
    }
  } else return { skipped: true };

  const results = [];
  const queue = [...jobs];
  const worker = async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      try {
        const token = j.token || await installationToken(env, j.inst, fetchImpl);
        results.push(await reviewAndReport(gh(token, fetchImpl), j, { env, fetchImpl }));
      } catch (e) { log(`review failed ${j.repo}#${j.number}: ${String(e.message).slice(0, 200)}`); }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { reviewed: results };
}

function createServer(env = process.env, deps = {}) {
  return http.createServer((req, res) => {
    if (req.method === 'GET' && (req.url === '/' || req.url === '/health')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, name: CHECK_NAME })); }
    if (req.method !== 'POST' || !req.url.startsWith('/webhook') && req.url !== '/') { res.writeHead(404); return res.end(); }
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > 25e6) req.destroy(); else chunks.push(c); });
    req.on('end', () => {
      const raw = Buffer.concat(chunks);
      if (!verifySignature(env.WEBHOOK_SECRET, raw, req.headers['x-hub-signature-256'])) { res.writeHead(401); return res.end('bad signature'); }
      res.writeHead(202); res.end('accepted');
      let payload; try { payload = JSON.parse(raw.toString('utf8')); } catch { return; }
      handleEvent(req.headers['x-github-event'], payload, { env, ...deps }).catch(e => console.log('event failed: ' + String(e.message).slice(0, 200)));
    });
  });
}

if (require.main === module) {
  const port = +process.env.PORT || 3000;
  createServer().listen(port, () => console.log(`pr-review listening on ${port}`));
}

module.exports = { verifySignature, appJwt, handleEvent, createServer, reviewAndReport, CHECK_NAME };
