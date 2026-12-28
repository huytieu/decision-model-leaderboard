// Completes the "yolo-merge QE" check run from what the factory job left in the evidence artifact.
// Runs in the report job of .github/workflows/qe.yml. That job holds the app key, so the artifact is read as data only:
// JSON.parse, a type check on every field, a length clamp. Nothing from the artifact or the target repo is ever run.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const API = 'https://api.github.com';
const CHECK_NAME = 'yolo-merge QE';
const RE = { repo: /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, pr: /^[0-9]+$/, sha: /^[0-9a-f]{40}$/, id: /^[0-9]+$/, appId: /^[A-Za-z0-9._-]{1,40}$/, factory: /^(success|failure|cancelled|skipped)$/, stage: /^[a-z][a-z0-9_-]{0,23}$/ };
const URL_RE = /^https:\/\/github\.com\/[A-Za-z0-9_.\/-]{1,250}$/;
const CONCLUSIONS = new Set(['success', 'failure', 'neutral']);
const LEVELS = new Set(['notice', 'warning', 'failure']);
// A hostile artifact must not make this job read or hold a huge file.
const MAX_FILE = 8 << 20;
// Control characters other than tab, newline and carriage return. GitHub rejects NUL in a summary.
const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
// GitHub limits a summary to 65535 characters. The footer that buildResult adds is under 800, so the report text stops at 64000.
const MAX_SUMMARY = 64000;
// Annotation lines are 32-bit integers on the GitHub side.
const MAX_LINE = 2147483647;

const clip = (s, n) => { s = String(s); if (s.length <= n) return s; s = s.slice(0, n); const c = s.charCodeAt(n - 1); return c >= 0xd800 && c <= 0xdbff ? s.slice(0, -1) : s; };
const inputError = msg => Object.assign(new Error(msg), { code: 'EINPUT' });

// Names of the bad variables only. Values never reach a message, because some of them are secrets.
export function readEnv(env) {
  const bad = [];
  const need = (k, re) => { const v = env[k]; if (typeof v !== 'string' || !re.test(v)) bad.push(k); return v; };
  const cfg = { repo: need('REPO', RE.repo), pr: need('PR', RE.pr), sha: need('SHA', RE.sha), checkRunId: need('CHECK_RUN_ID', RE.id), runUrl: need('RUN_URL', URL_RE), factory: need('FACTORY_RESULT', RE.factory), appId: need('QE_APP_ID', RE.appId) };
  const key = env.QE_APP_PRIVATE_KEY;
  if (typeof key !== 'string' || !/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(key.replace(/\\n/g, '\n'))) bad.push('QE_APP_PRIVATE_KEY');
  // The allow-list is checked again here: this job holds the app key, and any run of the workflow can name any repo.
  const allowed = String(env.QE_ALLOWED_REPOS || '').split(/[,\s]+/).filter(Boolean).map(s => s.toLowerCase());
  if (typeof cfg.repo === 'string' && !allowed.includes(cfg.repo.toLowerCase())) bad.push('REPO (not in QE_ALLOWED_REPOS)');
  if (bad.length) throw inputError(`invalid input: ${bad.join(', ')}`);
  return { ...cfg, key, artifactUrl: typeof env.ARTIFACT_URL === 'string' && URL_RE.test(env.ARTIFACT_URL) ? env.ARTIFACT_URL : '', dir: typeof env.QE_DIR === 'string' ? env.QE_DIR : '' };
}

function readJson(dir, name) {
  if (!dir) return undefined;
  try {
    const f = path.join(dir, name);
    const st = fs.lstatSync(f);
    // lstat: a link in the artifact must not point this job at another file.
    if (!st.isFile() || st.size > MAX_FILE) return undefined;
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch { return undefined; }
}

// An unclosed comment, code fence or fold in the summary would swallow the footer, so each is closed.
function fitSummary(s, max) {
  s = clip(s.replace(CTRL, '').toWellFormed(), max);
  const open = s.lastIndexOf('<!--');
  if (open > s.lastIndexOf('-->')) s = s.slice(0, open);
  if ((s.match(/^```/gm) || []).length % 2) s += '\n```';
  if ((s.match(/^<details>/gm) || []).length > (s.match(/^<\/details>/gm) || []).length) s += '\n\n</details>';
  return s;
}

function cleanAnnotations(list) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (const a of list) {
    if (out.length >= 50) break;
    if (!a || typeof a !== 'object') continue;
    const { path: p, start_line: s, end_line: e, annotation_level: lv, message: m, title: t } = a;
    if (typeof p !== 'string' || typeof m !== 'string') continue;
    if (!Number.isSafeInteger(s) || s < 1 || s > MAX_LINE || !Number.isSafeInteger(e) || e < s || e > MAX_LINE || !LEVELS.has(lv)) continue;
    // toWellFormed: a lone surrogate would be sent as an escape that GitHub may refuse.
    const file = clip(p.replace(CTRL, '').toWellFormed(), 1024), msg = clip(m.replace(CTRL, '').toWellFormed(), 64000);
    if (!file || !msg) continue;
    const o = { path: file, start_line: s, end_line: e, annotation_level: lv, message: msg };
    if (typeof t === 'string' && t) o.title = clip(t.replace(CTRL, ' ').toWellFormed(), 255);
    out.push(o);
  }
  return out;
}

// The report from check-run.json as safe data, or null when the file is missing or not a report.
export function cleanReport(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { title, summary, conclusion, annotations } = raw;
  if (typeof title !== 'string' || !title.trim() || typeof summary !== 'string' || !summary.trim()) return null;
  // The text is still worth showing when the verdict word is wrong, so it shows as neutral.
  const ok = CONCLUSIONS.has(conclusion);
  return { title: clip(title.replace(CTRL, ' ').toWellFormed().replace(/\s+/g, ' ').trim(), 255), summary: fitSummary(summary, MAX_SUMMARY), conclusion: ok ? conclusion : 'neutral', coerced: !ok, annotations: cleanAnnotations(annotations) };
}

// The last stage that finished, from state.json, or '' when none did. A stage is written after it ends, so a stage that
// failed or timed out is not in the list. "cleanup" always runs last, so it says nothing about where the run stopped.
export function lastStage(state) {
  const st = state && typeof state === 'object' && state.stages && typeof state.stages === 'object' && !Array.isArray(state.stages) ? Object.keys(state.stages) : [];
  return st.filter(k => RE.stage.test(k) && k !== 'cleanup').pop() || '';
}

// small: the retry after GitHub rejected the full report. It keeps the verdict and the start of the text, and drops the annotations.
export function buildResult(cfg, report, state, small = false) {
  if (!report) {
    const stage = lastStage(state);
    const lines = [`The QE run did not finish.${stage ? ` Last finished step: ${stage}.` : ''} Comment /yolo qe to retry. Log: ${cfg.runUrl}`];
    if (cfg.artifactUrl) lines.push('', `Partial evidence: ${cfg.artifactUrl}`);
    return { conclusion: 'neutral', title: 'QE run did not finish', summary: lines.join('\n'), annotations: [] };
  }
  const foot = ['', '---', `[Run log](${cfg.runUrl})${cfg.artifactUrl ? ` · [Evidence artifact](${cfg.artifactUrl}), kept 14 days` : ''}`];
  if (report.coerced) foot.push('', 'The report named a conclusion this check does not accept, so it shows as neutral.');
  if (small) foot.push('', 'GitHub rejected the full report, so this one is shorter and has no annotations.');
  return { conclusion: report.conclusion, title: report.title, summary: (small ? fitSummary(report.summary, 20000) : report.summary) + '\n' + foot.join('\n'), annotations: small ? [] : report.annotations };
}

// The last resort: no report text at all, so nothing in it can be refused.
function notPosted(cfg) {
  return { conclusion: 'neutral', title: 'QE report could not be posted', summary: `The QE report could not be posted to this check. Log: ${cfg.runUrl}${cfg.artifactUrl ? `\n\nEvidence: ${cfg.artifactUrl}` : ''}`, annotations: [] };
}

const b64u = b => Buffer.from(b).toString('base64url');
export function appJwt(appId, pem, now = Math.floor(Date.now() / 1000)) {
  const body = `${b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64u(JSON.stringify({ iat: now - 60, exp: now + 540, iss: String(appId) }))}`;
  try { return `${body}.${b64u(crypto.sign('RSA-SHA256', Buffer.from(body), pem.replace(/\\n/g, '\n')))}`; }
  catch { throw new Error('could not sign the app JWT with QE_APP_PRIVATE_KEY'); }
}

async function api({ fetchImpl, sleep }, token, method, p, body) {
  let last;
  for (let i = 0; i < 3; i++) {
    let r;
    try { r = await fetchImpl(API + p, { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'yolo-merge-qe-report', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30_000) }); }
    catch { last = new Error(`GitHub ${method} ${p} network error`); }
    if (r) {
      if (r.ok) return r.status === 204 ? null : r.json();
      let msg = ''; try { msg = (await r.json()).message || ''; } catch {}
      last = new Error(`GitHub ${method} ${p} ${r.status} ${clip(msg, 200)}`.trim());
      // A 4xx will not change on a second try. A 5xx, a 429 or a dropped connection may.
      if (r.status < 500 && r.status !== 429) throw last;
    }
    if (i < 2) await sleep(1000 * 3 ** i);
  }
  throw last;
}

export async function postCheck(env, deps = {}) {
  const d = { fetchImpl: deps.fetch || fetch, sleep: deps.sleep || (ms => new Promise(r => setTimeout(r, ms))), now: deps.now || (() => new Date()), log: deps.log || console.log };
  const cfg = readEnv(env);
  const raw = readJson(cfg.dir, 'check-run.json');
  const report = raw === undefined ? null : cleanReport(raw);
  const state = report ? null : readJson(cfg.dir, 'state.json');
  if (!report && cfg.factory === 'success') d.log('factory job succeeded but left no usable check-run.json');
  const res = buildResult(cfg, report, state);

  const jwt = appJwt(cfg.appId, cfg.key, Math.floor(d.now().getTime() / 1000));
  const inst = await api(d, jwt, 'GET', `/repos/${cfg.repo}/installation`);
  if (!inst || !Number.isSafeInteger(inst.id)) throw new Error(`app is not installed on ${cfg.repo}`);
  // One repo and checks only: the token can do nothing else even if it leaked.
  const tok = await api(d, jwt, 'POST', `/app/installations/${inst.id}/access_tokens`, { repositories: [cfg.repo.split('/')[1]], permissions: { checks: 'write' } });
  if (!tok || typeof tok.token !== 'string' || !tok.token) throw new Error('no installation token');
  const t = tok.token;
  const safe = m => String(m).split(t).join('***');
  const patch = out => api(d, t, 'PATCH', `/repos/${cfg.repo}/check-runs/${cfg.checkRunId}`, { status: 'completed', conclusion: out.conclusion, completed_at: d.now().toISOString(), details_url: cfg.runUrl, output: { title: out.title, summary: out.summary, annotations: out.annotations } });
  let sent = null;
  try {
    // The id arrives as a workflow input, so it is checked against the sha before anything is written to it.
    const cur = await api(d, t, 'GET', `/repos/${cfg.repo}/check-runs/${cfg.checkRunId}`);
    if (!cur || cur.name !== CHECK_NAME || cur.head_sha !== cfg.sha) throw new Error(`check run ${cfg.checkRunId} is not the ${CHECK_NAME} check for ${cfg.sha.slice(0, 7)}`);
    // The report is attacker-influenced, and GitHub can refuse it (422 on one bad annotation, 5xx on a big body). A check left
    // in_progress blocks the PR until the server's stale window ends, so smaller versions are tried before giving up.
    let first = null;
    for (const out of [res, ...(report ? [buildResult(cfg, report, state, true)] : []), notPosted(cfg)]) {
      try { await patch(out); sent = out; break; }
      catch (e) { first = first || e; d.log(`check run update refused, trying a smaller one: ${clip(safe(e.message), 200)}`); }
    }
    if (!sent) throw first;
    // The check is complete, but the job still goes red so the refusal is seen.
    if (first) throw new Error(`the full report was refused, so the check shows a reduced one (${sent.conclusion}): ${first.message}`);
  } catch (e) { throw new Error(safe(e.message)); }
  d.log(`check run ${cfg.checkRunId} on ${cfg.repo}#${cfg.pr} completed: ${sent.conclusion}`);
  return sent;
}

async function main() {
  try { await postCheck(process.env); }
  catch (e) {
    const key = process.env.QE_APP_PRIVATE_KEY;
    console.error(`post-check failed: ${key ? String(e.message).split(key).join('***') : e.message}`);
    process.exitCode = e.code === 'EINPUT' ? 2 : 1;
  }
}
if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || '')).href) await main();
