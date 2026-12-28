'use strict';
// decision.land PR review: GitHub App webhook server. Node 22, no dependencies.
const http = require('http');
const crypto = require('crypto');
const { reviewPR } = require('./lib/review.js');
const { render } = require('./lib/render.js');
const { loadRepoConfig, resolveRules, CONFIG_NAMES } = require('./lib/rules.js');
const { parseLearned, checkFloors, applyLearned, LEARNED_FILE, MAX_RULES } = require('./lib/learned.js');
const { newBudget } = require('./lib/budget.js');
const { postConversation, PARTLY } = require('./lib/comment.js');
const { qeDispatch } = require('./lib/qe-dispatch.js');

const CHECK_NAME = 'yolo-merge';
const PR_ACTIONS = new Set(['opened', 'synchronize', 'reopened', 'ready_for_review']);
// The end is (?![\w-]) so "/yolo qe-x" and "/yolo qeue" stay plain reviews. isQe keeps the two branches below exclusive.
const QE_COMMENT = /^\s*\/yolo\s+qe(?![\w-])/i;
const isQe = body => QE_COMMENT.test(body || '');
const API = 'https://api.github.com';
// A review costs money, so a comment starts one only for the pull request's author or someone who works on the repo.
const WORKS_HERE = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);
const mayReview = ({ issue, comment }) => WORKS_HERE.has(comment.author_association) || (issue.user && issue.user.login) === comment.user.login;
// GitHub can send one delivery again. Its id is kept in memory for some hours, so the second one does nothing.
const DELIVERY_MS = 6 * 3600e3;
function seenBefore(seen, id, now) {
  for (const [k, t] of seen) if (now - t > DELIVERY_MS) seen.delete(k);
  if (!id) return false;
  if (seen.has(id)) return true;
  seen.set(id, now);
  return false;
}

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

const MAX_FILES = 300, LISTED_FILES = 3000; // files the model reads; files GitHub lists at most
// Every file GitHub lists. Path rules check all the names, and the model reads the text of the first ones.
async function prFiles(call, repo, number) {
  const files = [];
  for (let page = 1; page <= LISTED_FILES / 100; page++) {
    const rows = await call('GET', `/repos/${repo}/pulls/${number}/files?per_page=100&page=${page}`);
    files.push(...rows);
    if (rows.length < 100) break;
  }
  return files.map(f => ({ filename: f.filename, previous_filename: f.previous_filename, patch: f.patch, additions: f.additions, deletions: f.deletions }));
}

// Open pull requests at this commit into another base, one per base. The commit endpoint does not list pull requests from forks.
async function sameCommit(call, repo, sha, base) {
  const byBase = new Map();
  for (let page = 1; page <= 10; page++) {
    const rows = await call('GET', `/repos/${repo}/pulls?state=open&per_page=100&page=${page}`);
    for (const p of rows) if (p.head.sha === sha && !p.draft && p.base.ref !== base) byBase.set(p.base.ref, p);
    if (rows.length < 100) break;
  }
  return [...byBase.values()];
}

const code = s => `\`${String(s).replace(/[`\r\n]/g, ' ').slice(0, 200)}\``;
// What the review did not cover, for the check and the comment. `partly` means a green check would claim too much.
function coverage(files, { later, allListed, hasRules, readFailed, badConfig, tooBig, dropped, bad, unmatched }) {
  const names = [LEARNED_FILE, ...CONFIG_NAMES];
  // A rename lists the old name in previous_filename.
  const edited = [...new Set([...files, ...later].flatMap(f => [f.filename, f.previous_filename]).filter(n => names.includes(n)))];
  // GitHub sends no patch for a very large file. A binary file has no changed lines, so it does not count here.
  const unread = files.filter(f => !f.patch && f.additions + f.deletions > 0).map(f => f.filename);
  const full = later.length > 0;
  const notes = [];
  if (edited.length) {
    const used = readFailed || badConfig || tooBig.length ? 'The review did not use the rules from this pull request.'
      : hasRules ? 'The review used the rules on the base branch.'
        : `The base branch has no rules yet. ${edited.length > 1 ? 'These files count after they merge.' : 'This file counts after it merges.'}`;
    notes.push(`This pull request changes ${edited.map(code).join(', ')}. ${used}`);
  }
  if (badConfig) notes.push(`${code(badConfig.name)} on the base branch is not valid, so the review ignored it: ${code(badConfig.error)}. Fix that file on the base branch.`);
  if (readFailed) notes.push('The review could not read all rules on the base branch, so some may not have applied. Comment `/yolo` to run it again.');
  if (tooBig.length) notes.push(`GitHub sends no text for a file over 1 MB, so the review did not use ${tooBig.map(code).join(', ')} on the base branch. Make that file smaller.`);
  if (dropped) notes.push(`${code(LEARNED_FILE)} on the base branch has more than ${MAX_RULES} rules, so the review did not use the last ${dropped}.`);
  const some = list => `${list.slice(0, 3).map(code).join(', ')}${list.length > 3 ? ` and ${list.length - 3} more` : ''}`;
  if (bad.length) notes.push(`The review did not use ${some(bad)} in ${code(LEARNED_FILE)} on the base branch. Write a rule as ${code('- block: db/**  # note')}, with quotes round a path that has a space.`);
  if (unmatched.length) notes.push(`The review stopped matching rules on the base branch, because a pattern was too slow or too large. It did not check ${some(unmatched)}. A path rule that was not checked counts as met. Start with the first one and make its pattern simpler.`);
  if (full) notes.push(`The review reads the text of ${MAX_FILES} files at most. For the other ${later.length} files it checked only the path rules.`);
  if (!allListed) notes.push(`GitHub lists ${LISTED_FILES} files at most, so the review cannot see every file. Each path rule counts as met.`);
  if (unread.length) notes.push(`GitHub sent no diff for ${unread.length} changed file${unread.length > 1 ? 's' : ''}, so the review did not read ${unread.slice(0, 3).map(code).join(', ')}${unread.length > 3 ? ' and more' : ''}.`);
  return { notes, partly: !!(readFailed || badConfig || tooBig.length || dropped || bad.length || unmatched.length || full || !allListed || unread.length) };
}

async function judge(call, { repo, number, title, body, base, isPrivate }, { env, fetchImpl, budget }) {
  const listed = await prFiles(call, repo, number), files = listed.slice(0, MAX_FILES), later = listed.slice(MAX_FILES);
  const allListed = listed.length < LISTED_FILES;
  // Team rules come from the base branch, so a pull request cannot loosen the rules it is judged by. With no base ref
  // GitHub answers from the default branch. Absent files mean no rules. A failed read also means no rules, never the head's.
  const at = base ? `?ref=${encodeURIComponent(base)}` : '';
  let hasRules = false, readFailed = false;
  const tooBig = [];
  const getText = async n => {
    try {
      const f = await call('GET', `/repos/${repo}/contents/${n}${at}`);
      // Over 1 MB GitHub answers with a size and no content. An empty file has size 0.
      if (f && !f.content && f.size > 0) tooBig.push(n);
      if (!f || !f.content) return null;
      hasRules = true;
      return Buffer.from(f.content, f.encoding || 'base64').toString('utf8');
    } catch (e) {
      if (/ 404$/.test(e.message)) return null;
      readFailed = true;
      console.log(`rules read failed ${repo}#${number} ${n}: ${String(e.message).slice(0, 200)}`);
      return null;
    }
  };
  let { config, name, error } = await loadRepoConfig(getText, budget);
  // A pack name that does not exist drops the config too. It must not stop the review.
  try { resolveRules({ config }); } catch (e) { config = null; error = String(e.message); }
  if (error) console.log(`config ignored ${repo}#${number}: ${error}`);
  const text = await getText(LEARNED_FILE);
  let learned = parseLearned('');
  const read = budget.run(() => { learned = parseLearned(text); });
  if (!read) learned.floors.push({ level: 'deep_review', rule: LEARNED_FILE, glob: LEARNED_FILE, test: () => true }); // its rules are not known
  // Floors first, so a slow pattern of another kind cannot use up their time.
  const floors = checkFloors(learned, listed, budget, allListed);
  const result = applyLearned(await reviewPR({ repo, number, title, body, files, private: isPrivate, config }, { env, fetchImpl, budget }), listed, learned, budget, floors);
  const unmatched = result.unmatched || [];
  const out = render(result, { repo, number });
  const { notes, partly } = coverage(files, { later, allListed, hasRules, readFailed, tooBig, dropped: learned.dropped, bad: learned.bad, unmatched, badConfig: error ? { name, error } : null });
  if (partly && out.conclusion === 'success') { out.conclusion = 'neutral'; out.title = PARTLY; }
  if (notes.length) out.summary = `${notes.join('\n\n')}\n\n${out.summary}`;
  return { result, out, notes, files, handoff: learned.handoff };
}

// Two quick pushes give two reviews of one pull request at the same time. There is one summary comment, and the newest review that
// finishes writes it: a review waits for each later one, and writes only when all of them failed. Writes go one after another.
const lines = new Map(); // repo#number -> { last, running, writing }
async function writeInTurn(line, me, write) {
  let failed = false;
  for (let n = me.next; n; n = n.next) { if (await n.finished) return { skipped: 'a newer review writes' }; failed = true; }
  line.writing = line.writing.then(() => write(failed)).catch(e => ({ error: String(e.message).slice(0, 120) }));
  return line.writing;
}

const STRICT = { success: 0, neutral: 1, failure: 2 };
async function reviewAndReport(call, pr, deps) {
  const key = `${pr.repo}#${pr.number}`, line = lines.get(key) || { last: null, running: 0, writing: Promise.resolve() }, me = { next: null };
  let finish; me.finished = new Promise(r => { finish = r; });
  if (line.last) line.last.next = me;
  line.last = me; line.running++; lines.set(key, line);
  try {
    const out = await runReview(call, pr, deps, write => writeInTurn(line, me, write));
    finish(true);
    return out;
  } finally {
    finish(false); // no effect after finish(true)
    if (--line.running === 0) lines.delete(key);
  }
}

async function runReview(call, pr, deps, inTurn) {
  deps = { ...deps, budget: newBudget() }; // one for the whole review, other pull requests at this commit included
  const { repo, number, sha, base, isPrivate } = pr;
  const check = await call('POST', `/repos/${repo}/check-runs`, { name: CHECK_NAME, head_sha: sha, status: 'in_progress', started_at: new Date().toISOString(), output: { title: 'Reviewing', summary: 'A decision model is reading the diff.' } });
  try {
    const [{ result, out, notes, files, handoff }, others] = await Promise.all([judge(call, pr, deps), sameCommit(call, repo, sha, base).catch(e => {
      console.log(`same commit lookup failed ${repo}#${number}: ${String(e.message).slice(0, 200)}`);
      return null;
    })]);
    // Without that list a stricter verdict can stay hidden, so the check never claims a clean pass.
    if (!others) {
      const why = 'GitHub did not list the other pull requests at this commit, so the review did not check them. Comment `/yolo` to run it again.';
      notes.push(why);
      out.summary = `${why}\n\n${out.summary}`;
      if (out.conclusion === 'success') { out.conclusion = 'neutral'; out.title = PARTLY; }
    }
    // GitHub shows one check per commit, on every pull request at that commit, so the check carries the strictest verdict.
    let shown = out;
    for (const p of others || []) {
      const other = (await judge(call, { repo, number: p.number, title: p.title, body: p.body, base: p.base.ref, isPrivate }, deps)).out;
      if (STRICT[other.conclusion] <= STRICT[shown.conclusion]) continue;
      const why = `Pull request #${p.number} has the same commit and a stricter verdict. GitHub shows one check per commit, so the check shows that verdict. When #${p.number} closes, comment \`/yolo\` to run it again.`;
      shown = { ...other, summary: `${why}\n\n${other.summary}` };
      notes.push(why);
    }
    await call('PATCH', `/repos/${repo}/check-runs/${check.id}`, { status: 'completed', conclusion: shown.conclusion, completed_at: new Date().toISOString(), output: { title: shown.title, summary: shown.summary, annotations: shown.annotations.slice(0, 50) } });
    // Conversation output is best effort: installs without pull_requests: write still get the check.
    const convo = await inTurn(laterFailed => postConversation(call, { repo, number, sha, result, files, checkUrl: check.html_url, handoff, notes: laterFailed ? [`This verdict is for commit ${code(String(sha).slice(0, 7))}. A later review did not finish. Comment \`/yolo\` to run it again.`, ...notes] : notes, partly: out.title === PARTLY, app: check.app && check.app.slug }));
    return { repo, number, conclusion: shown.conclusion, convo };
  } catch (e) {
    await call('PATCH', `/repos/${repo}/check-runs/${check.id}`, { status: 'completed', conclusion: 'neutral', completed_at: new Date().toISOString(), output: { title: 'Review unavailable', summary: 'The review did not finish. Comment `/yolo` or push again to retry.\n\n' + FOOTER_LINK } }).catch(() => {});
    throw e;
  }
}
const FOOTER_LINK = '[decision.land / pr-review](https://decision.land/pr/)';

async function handleEvent(event, payload, { env = process.env, fetchImpl = fetch, log = console.log, clock = Date.now, qeState } = {}) {
  const jobs = [];
  const inst = payload.installation && payload.installation.id;
  // A new base branch brings its own rules, so the old verdict no longer holds. Other edits (title, text) change nothing here.
  const rebased = payload.action === 'edited' && payload.changes && payload.changes.base;
  if (event === 'pull_request' && (PR_ACTIONS.has(payload.action) || rebased) && !payload.pull_request.draft) {
    const pr = payload.pull_request;
    jobs.push({ inst, repo: payload.repository.full_name, number: pr.number, title: pr.title, body: pr.body, sha: pr.head.sha, base: pr.base && pr.base.ref, isPrivate: !!payload.repository.private });
  } else if (event === 'issue_comment' && payload.action === 'created' && payload.issue && payload.issue.pull_request
    && !isQe(payload.comment.body) && /^\s*(\/yolo|@yolo-merge-check)\b/i.test(payload.comment.body || '') && payload.comment.user.type !== 'Bot') {
    if (!mayReview(payload)) return { skipped: true };
    // On-demand run: "/yolo" (or a mention) as a PR comment reviews the PR's current head.
    const token = await installationToken(env, inst, fetchImpl);
    const call = gh(token, fetchImpl);
    const pr = await call('GET', `/repos/${payload.repository.full_name}/pulls/${payload.issue.number}`);
    jobs.push({ inst, repo: payload.repository.full_name, number: pr.number, title: pr.title, body: pr.body, sha: pr.head.sha, base: pr.base && pr.base.ref, isPrivate: !!payload.repository.private, token });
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
      for (const pr of open) if (!pr.draft) jobs.push({ inst, repo: r.full_name, number: pr.number, title: pr.title, body: pr.body, sha: pr.head.sha, base: pr.base && pr.base.ref, isPrivate: r.private !== false, token });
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
  const seen = new Map(), clock = deps.clock || Date.now;
  return http.createServer((req, res) => {
    if (req.method === 'GET' && (req.url === '/' || req.url === '/health')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, name: CHECK_NAME })); }
    if (req.method !== 'POST' || !req.url.startsWith('/webhook') && req.url !== '/') { res.writeHead(404); return res.end(); }
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > 25e6) req.destroy(); else chunks.push(c); });
    req.on('end', () => {
      const raw = Buffer.concat(chunks);
      if (!verifySignature(env.WEBHOOK_SECRET, raw, req.headers['x-hub-signature-256'])) { res.writeHead(401); return res.end('bad signature'); }
      const delivery = req.headers['x-github-delivery'], again = seenBefore(seen, delivery, clock());
      res.writeHead(202); res.end(again ? 'already handled' : 'accepted');
      if (again) return;
      let payload; try { payload = JSON.parse(raw.toString('utf8')); } catch { return; }
      handleEvent(req.headers['x-github-event'], payload, { env, ...deps }).catch(e => { seen.delete(delivery); console.log('event failed: ' + String(e.message).slice(0, 200)); }); // nothing ran, so a new try may
    });
  });
}

if (require.main === module) {
  const port = +process.env.PORT || 3000;
  createServer().listen(port, () => console.log(`pr-review listening on ${port}`));
}

module.exports = { verifySignature, appJwt, handleEvent, createServer, reviewAndReport, CHECK_NAME };
