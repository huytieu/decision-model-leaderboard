'use strict';
// QE dispatch: a "/yolo qe" PR comment starts one QE factory run as a workflow_dispatch on a fresh CI machine.
// Limits live in module memory, so run exactly one server instance. Design: pr-review/qe/APP-TRIGGER.md. Node 22, no dependencies.

const NAME = 'yolo-merge QE';
const REFUSAL = 'yolo-merge QE refusal';
const WRITERS = new Set(['admin', 'maintain', 'write']);
const iso = ms => new Date(ms).toISOString();
const keyRepo = key => key.slice(0, key.lastIndexOf('#'));
const newState = () => ({ active: new Map(), daily: new Map() });
const defaultState = newState();

function config(env) {
  const int = (v, d, min) => { const n = parseInt(v, 10); return Number.isInteger(n) && n >= min ? n : d; };
  return {
    repos: String(env.QE_ALLOWED_REPOS || '').split(/[,\s]+/).map(s => s.toLowerCase()).filter(Boolean),
    dispatchRepo: env.QE_DISPATCH_REPO || 'huytieu/decision-model-leaderboard',
    workflow: env.QE_WORKFLOW || 'qe.yml',
    ref: env.QE_DISPATCH_REF || 'main',
    daily: int(env.QE_DAILY_CAP, 3, 0),
    parallel: int(env.QE_MAX_PARALLEL, 2, 0),
    staleMin: int(env.QE_STALE_MINUTES, 105, 1), // qe.yml budget: factory job 90 minutes plus report job 10
  };
}

// One synchronous step: decide and reserve together, so two comments in the same tick cannot both pass.
// An entry older than the stale limit does not count. A refusal consumes nothing.
// evicted: stale entries of other PRs, dropped here. The caller closes their checks if still open.
function decide(state, key, cfg, now, inst) {
  const stale = e => now - e.startedAt > cfg.staleMin * 60000;
  const live = [...state.active].filter(([, e]) => !stale(e));
  const mine = state.active.get(key);
  if (mine && !stale(mine)) return { refuse: 'active', since: mine.startedAt, blockers: [[key, mine]] };
  const today = iso(now).slice(0, 10), dkey = `${keyRepo(key)}|${today}`;
  for (const k of state.daily.keys()) if (!k.endsWith('|' + today)) state.daily.delete(k);
  if ((state.daily.get(dkey) || 0) >= cfg.daily) return { refuse: 'daily' };
  if (live.length >= cfg.parallel) return { refuse: 'parallel', blockers: live };
  const evicted = [];
  for (const [k, e] of state.active) if (stale(e) && k !== key) { state.active.delete(k); evicted.push([k, e]); }
  const entry = { checkRunId: null, startedAt: now, inst };
  state.active.set(key, entry);
  state.daily.set(dkey, (state.daily.get(dkey) || 0) + 1);
  return { entry, dkey, replaced: mine, evicted };
}

// An entry keeps the installation that made its check, so a check in another install is read with that install's token.
const checkRun = (callFor, k, e) => callFor(e.inst).then(call => call('GET', `/repos/${keyRepo(k)}/check-runs/${e.checkRunId}`)).catch(() => null);

// Close a check that is still open. A completed check holds a verdict and is never overwritten; one that cannot be read is left alone.
async function closeOpen(callFor, k, e, clock, title, summary) {
  if (e.checkRunId == null) return;
  const run = await checkRun(callFor, k, e);
  if (!run || run.status === 'completed') return;
  const call = await callFor(e.inst);
  await call('PATCH', `/repos/${keyRepo(k)}/check-runs/${e.checkRunId}`, { status: 'completed', conclusion: 'neutral', completed_at: iso(clock()), output: { title, summary } }).catch(() => {});
}

// A run that finished but never left the table (the report job died) still blocks. Ask GitHub, and only when an entry would refuse.
async function reserve(callFor, state, key, cfg, clock, inst) {
  for (;;) {
    const d = decide(state, key, cfg, clock(), inst);
    if (d.entry || !d.blockers) return d;
    let freed = 0;
    for (const [k, e] of d.blockers) {
      if (e.checkRunId == null) continue;
      const run = await checkRun(callFor, k, e);
      if (run && run.status === 'completed' && state.active.get(k) === e) { state.active.delete(k); freed++; }
    }
    if (!freed) return d;
  }
}

function release(state, key, d) {
  if (state.active.get(key) === d.entry) state.active.delete(key);
  state.daily.set(d.dkey, Math.max(0, (state.daily.get(d.dkey) || 0) - 1));
}

async function qeDispatch(payload, { env = process.env, fetchImpl: realFetch = fetch, log = console.log, clock = Date.now, state = defaultState, gh, installationToken } = {}) {
  if (env.QE_ENABLED !== '1') return { qe: 'ignored', why: 'disabled' };
  const repo = payload.repository.full_name, number = payload.issue.number, login = payload.comment.user.login;
  const cfg = config(env);
  if (!cfg.repos.includes(repo.toLowerCase())) return { qe: 'ignored', why: 'repo' };
  const key = `${repo}#${number}`;
  let held = null;
  // A hung GitHub call would hold the slot, so every QE call has a deadline. The review path keeps its own fetch.
  const fetchImpl = (u, i = {}) => realFetch(u, { ...i, signal: AbortSignal.timeout(30000) });
  const calls = new Map();
  const callFor = async id => { if (!calls.has(id)) calls.set(id, gh(await installationToken(env, id, fetchImpl), fetchImpl)); return calls.get(id); };
  try {
    const inst = payload.installation && payload.installation.id;
    const call = await callFor(inst);
    // author_association is not trusted: ask for the live permission. Any failure counts as no access.
    const perm = await call('GET', `/repos/${repo}/collaborators/${encodeURIComponent(login)}/permission`).catch(e => { log(`qe permission ${key}: ${String(e.message).slice(0, 80)}`); return null; });
    if (!perm || !(WRITERS.has(perm.permission) || WRITERS.has(perm.role_name))) return { qe: 'ignored', why: 'permission' };
    const pr = await call('GET', `/repos/${repo}/pulls/${number}`);
    const sha = pr.head.sha;
    const refuse = async (why, text) => {
      await call('POST', `/repos/${repo}/check-runs`, { name: REFUSAL, head_sha: sha, status: 'completed', conclusion: 'neutral', completed_at: iso(clock()), output: { title: 'QE run not started', summary: text } })
        .catch(e => log(`qe refusal not posted ${key}: ${String(e.message).slice(0, 80)}`));
      log(`qe refused ${key}: ${why}`);
      return { qe: 'refused', why };
    };
    if (!pr.head.repo || pr.head.repo.full_name.toLowerCase() !== repo.toLowerCase()) return refuse('fork', 'This pull request comes from a fork. QE runs only on branches in this repo. Push the branch here and comment /yolo qe again.');
    if (payload.repository.private || (pr.base && pr.base.repo && pr.base.repo.private)) return refuse('private', 'This repo is private. QE runs only on public repos, because the CI logs are public.');
    if (pr.state !== 'open') return refuse('closed', 'This pull request is closed. Reopen it and comment /yolo qe again.');

    const d = await reserve(callFor, state, key, cfg, clock, inst);
    if (!d.entry) {
      const text = {
        active: () => `A QE run is already active on this pull request (started ${iso(d.since).slice(11, 16)} UTC). Wait for its check to finish, then comment /yolo qe again. A run older than ${cfg.staleMin} minutes stops blocking.`,
        daily: () => `This repo reached its limit of ${cfg.daily} QE runs for today. The count resets at 00:00 UTC. Comment /yolo qe again tomorrow.`,
        parallel: () => `QE is at its limit of ${cfg.parallel} runs at once. Wait for one to finish, then comment /yolo qe again.`,
      }[d.refuse]();
      return refuse(d.refuse, text);
    }
    held = d;
    // Old entries leave the table here. Their checks close only if still open, so a finished verdict stays.
    const lost = `No result came back within ${cfg.staleMin} minutes. Comment /yolo qe on that pull request to try again.`;
    await Promise.all([
      d.replaced && closeOpen(callFor, key, d.replaced, clock, 'Superseded', 'Superseded by a newer run'),
      ...d.evicted.map(([k, e]) => closeOpen(callFor, k, e, clock, 'QE run did not finish', lost)),
    ]);
    const check = await call('POST', `/repos/${repo}/check-runs`, { name: NAME, head_sha: sha, status: 'in_progress', started_at: iso(d.entry.startedAt), output: { title: 'QE run started', summary: `A QE run started for ${sha.slice(0, 7)} on a fresh CI machine. It takes about 40 minutes. This check updates when the run ends.` } });
    d.entry.checkRunId = check.id;
    try {
      if (!env.QE_DISPATCH_TOKEN) throw new Error('QE_DISPATCH_TOKEN is not set');
      await gh(env.QE_DISPATCH_TOKEN, fetchImpl)('POST', `/repos/${cfg.dispatchRepo}/actions/workflows/${encodeURIComponent(cfg.workflow)}/dispatches`, { ref: cfg.ref, inputs: { repo, pr: String(number), sha, check_run_id: String(check.id) } });
    } catch (e) {
      log(`qe dispatch failed ${key}: ${String(e.message).slice(0, 120)}`);
      release(state, key, d); held = null;
      const status = (String(e.message).match(/ (\d{3})$/) || [])[1];
      // A sent request with no status is a timeout or a lost reply: the run may have started, and its report job then updates this check.
      const why = status || !env.QE_DISPATCH_TOKEN ? `yolo-merge could not start the QE run${status ? ` (GitHub answered ${status})` : ''}. Comment /yolo qe to try again.` : 'yolo-merge could not confirm that the QE run started. If it did, this check updates when the run ends. Otherwise comment /yolo qe to try again.';
      await call('PATCH', `/repos/${repo}/check-runs/${check.id}`, { status: 'completed', conclusion: 'neutral', completed_at: iso(clock()), output: { title: 'QE run did not start', summary: why } })
        .catch(e2 => log(`qe check not updated ${key}: ${String(e2.message).slice(0, 80)}`));
      return { qe: 'failed', why: 'dispatch', checkRunId: check.id };
    }
    held = null;
    log(`qe started ${key} ${sha.slice(0, 7)}`);
    return { qe: 'started', checkRunId: check.id, sha };
  } catch (e) {
    log(`qe failed ${key}: ${String(e.message).slice(0, 200)}`);
    return { qe: 'error' };
  } finally {
    if (held) release(state, key, held);
  }
}

module.exports = { qeDispatch, newState, config };
