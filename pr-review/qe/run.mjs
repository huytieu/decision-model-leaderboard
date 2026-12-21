#!/usr/bin/env node
// yolo-merge QE run: closes the loop on one pull request.
//   detect  route the change and save the diff            (path rules, no model)
//   plan    a QE agent writes plan.json and a test file    (Claude Code, headless, yolo-merge skill)
//   env     start a cloud sandbox with the PR head built   (boat; any sandbox with exec and copy works)
//   run     run the plan's tests in the sandbox, video and trace on
//   collect copy results and evidence back
//   runner  an external runner runs the plan's natural-language cases against the app in the sandbox (optional)
//   grade   a QE agent sorts every failure from its evidence
//   report  push evidence to a branch and post a "yolo-merge QE" check run with the app
//   cleanup delete the sandbox
// Usage: node pr-review/qe/run.mjs <stage|all> --repo owner/name --pr N --dir <worktree at PR head>
'use strict';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import net from 'node:net';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { qeRoute } = require('../lib/qe-route.js');

const args = Object.fromEntries(process.argv.slice(3).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const STAGE = process.argv[2] || 'all';
const REPO = args.repo, PR = args.pr, DIR = args.dir && path.resolve(args.dir.replace(/^~/, os.homedir()));
if (!REPO || !PR || !DIR) { console.error('usage: run.mjs <stage|all> --repo owner/name --pr N --dir <worktree>'); process.exit(2); }
// QE_UNTRUSTED=1 (process env only, never a repo file) is for a runner that holds keys and runs a pull request the owner
// did not write. The repo then cannot widen what this script does: runbook keys pass an allow-list, every path from the
// repo or from an agent stays inside --dir, claude loads none of the repo's config and children get a small env.
const UNTRUSTED = process.env.QE_UNTRUSTED === '1';
// A preview posts nothing and pushes nothing. An untrusted run is always a preview.
const PREVIEW = !!(process.env.QE_PREVIEW || UNTRUSTED);
// The path a name from the repo or from the plan points at. Untrusted: it must stay inside --dir once symlinks resolve
// and out of .git, whether the target exists yet or not. A dangling or looping link is an error, never a pass.
function inRepo(p) {
  if (!UNTRUSTED) return path.join(DIR, p);
  const abs = path.resolve(DIR, String(p)), root = fs.realpathSync(DIR), rest = [];
  let head = abs;
  while (!fs.lstatSync(head, { throwIfNoEntry: false })) { rest.unshift(path.basename(head)); head = path.dirname(head); }
  let real;
  try { real = path.join(fs.realpathSync(head), ...rest); } catch { throw new Error(`path cannot be resolved inside the repo: ${path.relative(DIR, abs)}`); }
  const git = path.join(root, '.git');
  if ((real !== root && !real.startsWith(root + path.sep)) || real === git || real.startsWith(git + path.sep)) throw new Error(`path leaves the repo: ${path.relative(DIR, abs)}`);
  return real;
}
// Runbook keys a repo file may set under QE_UNTRUSTED. Each one runs inside the sandbox only. Anything else is dropped.
const RUNBOOK_KEYS = new Set(['setup', 'build', 'check', 'start', 'port', 'level', 'viewports', 'covered', 'fullapp_scenarios', 'fullapp_start', 'fullapp_ready', 'fullapp_wait', 'fullapp_cwd', 'fullapp_logs']);
const dropped = new Set();
const allowed = k => { if (!UNTRUSTED || RUNBOOK_KEYS.has(k)) return true; if (!dropped.has(k)) { dropped.add(k); console.log(`[runbook] ignored the key ${k} from a repo file (QE_UNTRUSTED)`); } return false; };
// .yolo-merge/env.yml in the repo under test: flat `key: value` lines (setup, build, check, start, port, secrets).
// Flags on the command line win, so a first run works before the file exists.
// Untrusted: the repo's env.yml only. A drafted runbook left in the run folder could have been committed with the PR.
const ENV_FILE = [path.join(DIR, '.yolo-merge', 'env.yml'), ...(UNTRUSTED ? [] : [path.join(DIR, '.yolo-merge', 'runs', execFileSync('git', ['-C', DIR, 'rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim(), 'runbook', 'env.yml')])].find(f => fs.existsSync(f));
function readEnv(file) {
  const out = {};
  if (file && fs.existsSync(file)) for (const line of fs.readFileSync(UNTRUSTED ? inRepo(file) : file, 'utf8').split('\n')) {
    const m = /^([a-z_]+):\s*(.+?)\s*(\s#.*)?$/.exec(line);
    if (m && allowed(m[1])) out[m[1]] = /^(none|n\/a|-|\[\]|false|no|off|0)$/i.test(m[2]) ? '' : m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}
// A runbook the agent drafted. The first line of a key wins, and a flag on the command line still wins.
function adoptDrafted(file) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = /^([a-z_]+):\s*(.+?)\s*(#.*)?$/.exec(line);
    if (m && !(m[1] in args) && allowed(m[1])) args[m[1]] = /^(none|n\/a|-|\[\])$/i.test(m[2]) ? '' : m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
// The environment of a child that runs for the repo (claude, npm, the cross-review script, the markup command, and by
// default every tool sh() starts). Untrusted: a short list plus the names that child needs.
// A boat key can be limited to one named environment. The name comes from this machine's env only, never from a repo file.
const BOAT_ENVIRONMENT = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(process.env.BOAT_ENVIRONMENT || '') ? ['--environment', process.env.BOAT_ENVIRONMENT] : [];
const childEnv = (...keep) => (UNTRUSTED ? Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'LANG', 'COPYFILE_DISABLE', ...keep].filter(k => process.env[k]).map(k => [k, process.env[k]])) : process.env);
// One place builds every claude call, so none can miss the untrusted flags. Untrusted, the agent gets:
// - none of the repo's hooks or settings (--restricted, and user settings only), no CLAUDE.md, and no MCP server (--strict-mcp-config).
//   Not --bare: it cuts the tool set to Bash, Read and Edit, so Grep, Glob and Write would be gone;
// - four file tools and no Bash, because a git prefix such as `git log --output=<path>` still writes a file anywhere;
// - reads inside the checkout and the skill folder, writes inside the checkout only, and nothing under .git or /proc
//   (a rule written // is an absolute path, and dontAsk denies whatever no rule allows);
// - an empty HOME, so no stored login is in reach, and the model key as its only secret.
const at = p => `//${p.replace(/^\/+/, '')}`;
function agentScope(tools) {
  const root = fs.realpathSync(DIR), skill = fs.realpathSync(SKILL);
  if (/[\s,()*?\[\]{}!#]/.test(root + skill)) throw new Error('QE_UNTRUSTED needs a checkout and skill path without spaces or glob characters');
  const names = [...new Set(String(tools).split(',').map(t => t.trim()).filter(t => ['Read', 'Grep', 'Glob', 'Write'].includes(t)))];
  const allow = [...new Set(names.flatMap(n => (n === 'Write' ? [`Write(${at(root)}/**)`, `Edit(${at(root)}/**)`] : [`Read(${at(root)}/**)`, `Read(${at(skill)}/**)`])))];
  // The run folder holds files this script writes and later believes: its state (the sandbox id that cleanup deletes), the
  // results report.mjs counts and the verdict. The agent never needs to write them, so it cannot forge them.
  const run = fs.realpathSync(RUN), owned = ['state.json', 'results.json', 'runner-results.json', 'timeline.jsonl', 'check-run.*'].flatMap(f => [`Write(${at(run)}/${f})`, `Edit(${at(run)}/${f})`]);
  return { names: names.join(','), skill, allow, deny: [`Write(${at(root)}/.git/**)`, `Edit(${at(root)}/.git/**)`, ...owned, 'Read(//proc/**)'] };
}
const claudeArgv = (prompt, tools) => {
  const sc = UNTRUSTED && agentScope(tools);
  return ['-p', prompt, '--model', args.model || 'sonnet', '--permission-mode', UNTRUSTED ? 'dontAsk' : 'acceptEdits', '--allowedTools', ...(UNTRUSTED ? sc.allow : [tools]), '--output-format', 'json',
    ...(UNTRUSTED ? ['--restricted', '--strict-mcp-config', '--setting-sources', 'user', '--tools', sc.names, '--add-dir', sc.skill, '--disallowedTools', ...sc.deny] : [])];
};
let agentHome = null;
const claudeEnv = () => (UNTRUSTED ? { ...childEnv('ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN'), HOME: (agentHome = agentHome || fs.mkdtempSync(path.join(os.tmpdir(), 'qe-agent-home-'))), CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' } : process.env);
if (UNTRUSTED) process.on('exit', () => { if (agentHome) fs.rmSync(agentHome, { recursive: true, force: true }); });
const claude = (prompt, tools, timeout) => spawnSync('claude', claudeArgv(prompt, tools), { cwd: DIR, encoding: 'utf8', maxBuffer: 1 << 28, timeout, env: claudeEnv() });
for (const [k, v] of Object.entries(readEnv(ENV_FILE))) if (!(k in args)) args[k] = v;
// "[a, b]" or "a, b" from env.yml into a list.
// macOS tar writes AppleDouble ._ files into every archive unless this is set; on Linux they read as real files.
process.env.COPYFILE_DISABLE = '1';
const listOf = v => (v ? String(v).replace(/^\[|\]$/g, '').split(',').map(x => x.trim().replace(/^(['"])(.*)\1$/, '$2')).filter(Boolean) : []);
// One shell word, single-quoted, for anything from a runbook that goes into a sandbox command.
const q = v => `'${String(v).replace(/'/g, `'\\''`)}'`;
// Viewports come from the runbook (env.yml "viewports:"), which cites what the product supports.
// The repo's own Playwright projects always run; a size is added only when the product claims it and no project covers it.
const DEVICE = { phone: "devices['Pixel 7']", tablet: "devices['iPad Mini']", laptop: "devices['Desktop Chrome']" };
function extraProjects() {
  const want = String(args.viewports || '').split(/[,\s]+/).filter(v => DEVICE[v]);
  const have = String(args.covered || 'phone,laptop').split(',');
  return want.filter(v => !have.includes(v)).map(v => `, { name: '${v}', use: { ...${DEVICE[v]}, browserName: 'chromium' } }`).join('');
}
const SKILL = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../plugins-src/yolo-merge/skills/yolo-merge');
// Untrusted: tar, ffmpeg, find and git open bytes from the sandbox or the PR, so they get the small env too. gh keeps only its
// token, and boat keeps its own sign-in and settings.
const shEnv = cmd => (!UNTRUSTED || cmd === 'boat' ? process.env : cmd === 'gh' ? { ...childEnv(), ...(process.env.GH_TOKEN ? { GH_TOKEN: process.env.GH_TOKEN } : {}) } : childEnv());
const sh = (cmd, a, o = {}) => execFileSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 28, env: shEnv(cmd), ...o });
const SHA = sh('git', ['-C', DIR, 'rev-parse', 'HEAD']).trim();
const RUN = path.join(DIR, '.yolo-merge', 'runs', SHA.slice(0, 7));
// Untrusted: .yolo-merge comes from the PR, so it must not be a link out of the repo. A fresh `all` run starts from an
// empty run folder, because a state.json or plan.json committed under this short sha would otherwise be believed.
if (UNTRUSTED) { inRepo(RUN); if (STAGE === 'all') fs.rmSync(RUN, { recursive: true, force: true }); }
fs.mkdirSync(path.join(RUN, 'evidence'), { recursive: true });
const STATE = path.join(RUN, 'state.json');
const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : { repo: REPO, pr: +PR, sha: SHA, stages: {} };
const save = () => fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
// Untrusted: the verdict (check-run.json and check-run.md) goes to a folder beside --dir, never into it. An agent can write
// anywhere in --dir, and a SIGKILL or an out-of-memory stop skips every exit handler, so a file in the run folder could be one
// the agent planted. The CI job copies the verdict from this folder and drops any copy in the run folder.
// QE_VERDICT_DIR moves the folder. It must stay outside --dir.
function verdictDir() {
  if (!UNTRUSTED) return RUN;
  const v = path.resolve(process.env.QE_VERDICT_DIR || path.join(path.dirname(DIR), 'qe-verdict')), root = fs.realpathSync(DIR);
  let real; try { real = path.join(fs.realpathSync(path.dirname(v)), path.basename(v)); } catch { throw new Error('QE_VERDICT_DIR needs an existing parent folder'); }
  if (real === root || real.startsWith(root + path.sep) || root.startsWith(real + path.sep)) throw new Error('QE_VERDICT_DIR must be outside --dir');
  return real;
}
const VERDICT = verdictDir();
const rmVerdict = d => { for (const f of ['check-run.json', 'check-run.md']) fs.rmSync(path.join(d, f), { force: true }); };
const dropVerdict = () => { rmVerdict(RUN); rmVerdict(VERDICT); };
if (UNTRUSTED && STAGE === 'all') rmVerdict(VERDICT);
// Only report.mjs writes a real verdict. It is removed before the report code runs, and again at exit when this process
// wrote none (a crash, a signal or a failed report). A copy in the run folder is never a real one, so it goes at exit always.
let verdict = false;
if (UNTRUSTED && STAGE === 'all') process.on('exit', () => { rmVerdict(RUN); if (!verdict) rmVerdict(VERDICT); });
const readPlan = () => { try { return JSON.parse(fs.readFileSync(path.join(RUN, 'plan.json'), 'utf8')); } catch { return {}; } };
// The plan's test files. The plan agent read the PR, so untrusted: each one resolves inside the repo, and comes back as a clean relative path.
const testFiles = () => {
  const t = readPlan().test_files || [];
  if (!UNTRUSTED) return t;
  if (!Array.isArray(t)) throw new Error('plan test_files must be a list');
  return t.map(f => path.relative(fs.realpathSync(DIR), inRepo(f)));
};
const saveSpecs = () => { fs.mkdirSync(path.join(RUN, 'specs'), { recursive: true }); for (const f of testFiles()) if (fs.existsSync(path.join(DIR, f))) fs.cpSync(path.join(DIR, f), path.join(RUN, 'specs', 'files', f)); for (const f of ['yolo-merge-qe.spec.ts', 'yolo-merge-qe-round2.spec.ts']) if (fs.existsSync(inRepo(path.join('e2e', f)))) fs.copyFileSync(inRepo(path.join('e2e', f)), path.join(RUN, 'specs', f)); };
const QE_SPECS = () => (fs.existsSync(inRepo('e2e')) ? fs.readdirSync(inRepo('e2e')).filter(f => /^yolo-merge-qe.*\.spec\.ts$/.test(f)).sort().map(f => (inRepo(path.join('e2e', f)), f)) : []);
// A tarball from the sandbox is untrusted too: the PR's code wrote it. Extracting one that holds a link and then a file behind
// that link writes anywhere on the runner, so deleting links afterwards is too late. Untrusted: the listing is read first and
// anything but a plain file or folder, an absolute name or a ".." segment stops the stage. The archive then goes into an
// empty folder next to dest, and its top-level names replace the ones in dest.
function untar(tgz, dest) {
  if (!UNTRUSTED) { sh('tar', ['-xzf', tgz, '-C', dest]); return; }
  const lines = s => sh('tar', [s, tgz], { maxBuffer: 1 << 28 }).split('\n').filter(Boolean);
  const odd = lines('-tvzf').find(l => !/^[-d]/.test(l));
  if (odd) throw new Error(`the archive holds more than plain files and folders: ${odd.slice(0, 60)}`);
  const bad = lines('-tzf').find(n => n.startsWith('/') || n.split('/').includes('..'));
  if (bad) throw new Error(`the archive holds a name that leaves its folder: ${bad.slice(0, 60)}`);
  const tmp = fs.mkdtempSync(`${dest}.untar-`);
  try {
    sh('tar', ['-xzf', tgz, '--no-same-owner', '--no-same-permissions', '-C', tmp]);
    sh('chmod', ['-R', 'u+rwX', tmp]);
    for (const n of fs.readdirSync(tmp)) { fs.rmSync(path.join(dest, n), { recursive: true, force: true }); fs.renameSync(path.join(tmp, n), path.join(dest, n)); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
// A second layer behind untar: no link survives in what came back.
const dropLinks = d => { if (UNTRUSTED) sh('find', [d, '-type', 'l', '-delete']); };
// A failure's full text without colours, durations and the run folder, for comparing base and head.
const failureText = m => String(m || '').replace(/\u001b\[[0-9;]*m/g, '').replace(/\/home\/user\/(app|base)\//g, '').replace(/\b\d+(\.\d+)?m?s\b/g, 'N').replace(/\s+/g, ' ').trim().slice(0, 1500);
// JUnit XML from any runner (Vitest, Jest, Surefire) into the same result rows the Playwright report gives.
const xmlText = t => String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#10;/g, '\n').replace(/&amp;/g, '&');
function parseJUnit(dir) {
  const rows = [];
  const files = fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).filter(f => String(f).endsWith('.xml')) : [];
  for (const f of files) {
    const x = fs.readFileSync(path.join(dir, String(f)), 'utf8');
    for (const m of x.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const attr = k => xmlText((new RegExp(`\\b${k}="([^"]*)"`).exec(m[1]) || [])[1]);
      const name = attr('name'), body = m[3] || '';
      const at = name.search(/\b[SQ]\d+:/);
      const fail = /<(failure|error)\b([^>]*)>([\s\S]*?)<\/\1>|<(failure|error)\b([^>]*)\/>/.exec(body);
      rows.push({ title: at >= 0 ? name.slice(at) : name, project: 'unit', status: /<skipped\b/.test(body) ? 'skipped' : fail ? 'failed' : 'passed', ms: Math.round(parseFloat(attr('time') || '0') * 1000),
        error: fail ? xmlText(((/message="([^"]*)"/.exec(fail[2] || fail[5] || '') || [])[1] || '') + '\n' + (fail[3] || '')).slice(0, 1500) : undefined, attachments: [] });
    }
  }
  return rows;
}
const firstLine = m => String(m || '').replace(/\u001b\[[0-9;]*m/g, '').split('\n').map(l => l.trim()).find(Boolean) || '';
const log = (stage, msg) => { const line = { t: new Date().toISOString(), stage, msg }; fs.appendFileSync(path.join(RUN, 'timeline.jsonl'), JSON.stringify(line) + '\n'); console.log(`[${stage}] ${msg}`); };

// ---- external runner (stage "runner"). Optional: a command on this machine that takes one natural-language case
// (--flow <file>) and a new folder (--output <dir>), drives a browser itself and writes run.json there. The factory
// knows that contract and nothing else about it. Everything comes from this machine's env, never from a repo file:
//   QE_RUNNER        the command. Unset: the stage is skipped and the plan holds code tests only.
//   QE_RUNNER_ARGS   extra arguments, split on spaces.
//   QE_RUNNER_ENV    KEY=VALUE lines that only the runner process gets (its model and reporting settings).
//   QE_RUNNER_MODEL  "claude-cli": the factory starts model-endpoint/server.mjs for the run and points the runner at it.
//   QE_RUNNER_MAX    most cases per run (default 6). QE_RUNNER_TIMEOUT: seconds per case (default 600).
// The app runs in the sandbox with the runbook's start command. Its port is forwarded to this machine, so the runner's
// browser reads pages the pull request wrote, on a machine that holds the model key. The model key never enters the sandbox.
const RUNNER = process.env.QE_RUNNER || '';
const RUNNER_MAX = Math.min(12, Math.max(1, +process.env.QE_RUNNER_MAX || 6));
const appPort = () => (/^\d{2,5}$/.test(String(args.port || '')) && +args.port > 0 && +args.port < 65536 ? +args.port : 0);
const runnerOn = () => !!(RUNNER && args.start && appPort() && args.level !== 'self-contained');
const runnerIds = () => { const seen = new Set(); return (Array.isArray(readPlan().scenarios) ? readPlan().scenarios : []).filter(x => x && x.engine === 'runner' && /^S\d{1,3}$/.test(String(x.id)) && !seen.has(x.id) && seen.add(x.id)); };
const runnerRows = () => { try { const r = JSON.parse(fs.readFileSync(path.join(RUN, 'runner-results.json'), 'utf8')); return Array.isArray(r) ? r : []; } catch { return []; } };
// A case file as the plan agent wrote it. The agent read the pull request, so the file is rebuilt from the few fields a
// case needs: other fields a runner may act on (calls to other files, fixtures, value tokens) never reach it.
function readFlow(id) {
  const j = JSON.parse(fs.readFileSync(inRepo(path.relative(DIR, path.join(RUN, 'flows', `${id}.flow.json`))), 'utf8'));
  const text = (v, what) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); if (!t || t.length > 600 || /\{\{|\}\}/.test(t)) throw new Error(`case ${id}: ${what} must be plain text of 1 to 600 characters`); return t; };
  // Only the path and query of the start address are kept, and only from a plain http address. Anything that could move the
  // browser to another host, or that a runner could expand as a value token, drops the case.
  let at = '/';
  const given = j && j.context && j.context.application_url;
  if (given !== undefined) {
    let u; try { u = new URL(String(given)); } catch { throw new Error(`case ${id}: the start address is not a URL`); }
    at = u.pathname + u.search;
    if (!/^https?:$/.test(u.protocol) || !at.startsWith('/') || at.startsWith('//') || at.length > 600 || /[{}\\@\s\u0000-\u001f]/.test(at) || new URL(`http://127.0.0.1:1${at}`).host !== '127.0.0.1:1') throw new Error(`case ${id}: the start address must be a plain http path`);
  }
  const raw = Array.isArray(j.steps) ? j.steps.slice(0, 12) : [];
  if (!raw.length) throw new Error(`case ${id}: no steps`);
  const steps = raw.map((x, i) => ({ id: `step-${i + 1}`, name: text(x && x.name, 'a step'), context: { metadata: { expected_result: text(x && x.context && x.context.metadata && x.context.metadata.expected_result, 'an expected result') } } }));
  return { at, steps };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
// Any HTTP answer counts: the app decides its own status codes.
async function httpUp(url, seconds) { for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(1000)) { try { await fetch(url, { signal: AbortSignal.timeout(3000), redirect: 'manual' }); return true; } catch {} } return false; }
// Processes this run started here (the port forward, the model endpoint, a runner). Each has its own process group, and
// each group is stopped by its id when the stage ends or this process exits.
const started = new Set();
const signalGroup = (c, sig) => { try { process.kill(-c.pid, sig); } catch { try { c.kill(sig); } catch {} } };
// A stopped group stays on the list until it has really ended, so an exit inside the grace period still ends it.
const stopGroup = c => { if (!c || !c.pid) return; c.once('close', () => started.delete(c)); signalGroup(c, 'SIGTERM'); setTimeout(() => { if (started.has(c)) signalGroup(c, 'SIGKILL'); }, 3000).unref(); };
// Work a stage must undo even when a signal ends this process: each entry is a function that cannot wait.
const atExit = new Set();
process.on('exit', () => { for (const c of [...started]) { started.delete(c); signalGroup(c, 'SIGKILL'); } for (const f of [...atExit]) { try { f(); } catch {} } });
function background(cmd, argv, env, logFile) {
  const out = fs.openSync(logFile, 'a');
  const c = spawn(cmd, argv, { env, detached: true, stdio: ['ignore', out, out], cwd: os.tmpdir() });
  fs.closeSync(out); c.on('error', () => {}); started.add(c);
  return c;
}
function runOnce(cmd, argv, env, logFile, seconds, cwd) {
  return new Promise(done => {
    const out = fs.openSync(logFile, 'a');
    const c = spawn(cmd, argv, { env, detached: true, stdio: ['ignore', out, out], cwd });
    fs.closeSync(out); started.add(c);
    let timedOut = false;
    const t = setTimeout(() => { timedOut = true; stopGroup(c); setTimeout(() => { try { process.kill(-c.pid, 'SIGKILL'); } catch {} }, 5000).unref(); }, seconds * 1000);
    c.on('error', e => { clearTimeout(t); started.delete(c); done({ code: null, timedOut, error: e.message }); });
    // A runner that ends can leave its browser behind in the same group, so the group is ended too.
    c.on('close', code => { clearTimeout(t); started.delete(c); signalGroup(c, 'SIGKILL'); done({ code, timedOut }); });
  });
}

// ---- sandbox adapter (boat). Every call is JSON in, text out.
const SANDBOX_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const boat = (...a) => sh('boat', [...a, '--json']);
function bexec(id, script, timeout = 590) {
  const out = spawnSync('boat', ['exec', id, '--timeout', String(timeout), '--json', '--', 'bash', '-lc', script], { encoding: 'utf8', maxBuffer: 1 << 28 });
  // One JSON object, or, above 600 seconds, a stream of JSON lines: {"type":"stdout","data":...} ... {"type":"exit","exitCode":n}.
  let j = {}; try { j = JSON.parse(out.stdout); } catch {
    const lines = String(out.stdout || '').split('\n').map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    const exit = lines.find(l => l.type === 'exit');
    j = lines.length ? { stdout: lines.filter(l => l.type === 'stdout').map(l => l.data).join(''), stderr: lines.filter(l => l.type === 'stderr').map(l => l.data).join('') + (exit && exit.signal ? `\nstopped by ${exit.signal}` : ''), exitCode: exit ? exit.exitCode : 1 } : { stdout: out.stdout, stderr: out.stderr, exitCode: out.status };
  }
  return { code: j.exitCode ?? j.exit_code ?? out.status, out: (j.stdout || '') + (j.stderr || '') };
}

// Ship one worktree into the sandbox at dest and set it up: the source without node_modules, then the packages
// installed here (env.yml "node_dirs"), then the runbook's setup and build. Workspaces keep node_modules per package,
// so every node_modules folder under a node_dir ships, nested ones included.
function shipTree(id, dir, dest, cfg, stage) {
  const tag = `${SHA.slice(0, 7)}-${path.basename(dest)}`;
  const tar = path.join(os.tmpdir(), `qe-${tag}.tgz`);
  sh('tar', ['--no-xattrs', '-czf', tar, '--exclude=node_modules', '--exclude=.git', '--exclude=.yolo-merge', '--exclude=test-results', '-C', dir, '.']);
  bexec(id, `mkdir -p ${q(path.posix.dirname(dest))}`);
  sh('boat', ['scp', tar, `${id}:${dest}.tgz`]);
  // Private packages install here, where the registry auth lives, for Linux and with scripts off. The sandbox
  // rebuilds native parts. GitHub Packages token: ~/.config/yolo-merge/gh-packages-token (read:packages,
  // SSO-authorized). It reaches npm only through the environment, under both names repos use; the userconfig
  // file holds a variable reference, never the value. No token leaves this machine.
  // Untrusted: no host-side `npm ci` at all. It would run the repo's own .npmrc and lockfile here, next to the keys.
  // node_dirs is not an allow-listed key, and this empty list also covers a flag on the command line.
  const nodeDirs = UNTRUSTED ? [] : listOf(cfg.node_dirs);
  const tokFile = path.join(os.homedir(), '.config', 'yolo-merge', 'gh-packages-token');
  const tok = !UNTRUSTED && fs.existsSync(tokFile) ? fs.readFileSync(tokFile, 'utf8').trim() : '';
  const npmrc = path.join(os.tmpdir(), 'yolo-merge-qe-npmrc');
  fs.writeFileSync(npmrc, '@katalon-studio:registry=https://npm.pkg.github.com\n//npm.pkg.github.com/:_authToken=${GH_PKG_TOKEN}\n');
  const npmEnv = { ...childEnv(), ...(tok ? { GH_PKG_TOKEN: tok, NODE_AUTH_TOKEN: tok } : {}) };
  for (const d of nodeDirs) {
    const t = Date.now();
    sh('npm', ['ci', '--userconfig', npmrc, '--os=linux', '--cpu=x64', '--libc=glibc', '--ignore-scripts', '--no-audit', '--no-fund', ...(cfg.legacy_peer_deps ? ['--legacy-peer-deps'] : [])], { cwd: path.join(dir, d), env: npmEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    log(stage, `installed ${path.basename(dir)}/${d} here for linux in ${Math.round((Date.now() - t) / 1000)}s`);
  }
  const mods = nodeDirs.flatMap(d => sh('find', [d, '-name', 'node_modules', '-type', 'd', '-prune'], { cwd: dir }).split('\n').filter(Boolean));
  if (mods.length) {
    const nm = path.join(os.tmpdir(), `qe-nm-${tag}.tgz`);
    sh('tar', ['--no-xattrs', '-czf', nm, '-C', dir, ...mods]);
    log(stage, `shipping ${mods.length} node_modules folders (${Math.round(fs.statSync(nm).size / 1e6)} MB)`);
    sh('boat', ['scp', nm, `${id}:${dest}-nm.tgz`], { timeout: 1_800_000 });
  }
  const unpack = `set -o pipefail; rm -rf ${dest} && mkdir -p ${dest} && cd ${dest} && tar -xzf ${dest}.tgz` + (mods.length ? ` && tar -xzf ${dest}-nm.tgz && ${nodeDirs.map(d => `(cd ${q(d)} && npm rebuild 2>&1 | tail -2)`).join(' && ')}` : '');
  // The sandbox is thrown away, so pip may install into its system Python. Debian refuses that by default.
  const setup = bexec(id, `${unpack} && cd ${dest} && export PIP_BREAK_SYSTEM_PACKAGES=1 && (${cfg.setup || 'npm ci --no-audit --no-fund 2>&1 | tail -3'})`, 1800);
  fs.appendFileSync(path.join(RUN, 'evidence', 'env-setup.log'), `\n--- setup ${dest}\n` + setup.out);
  if (setup.code !== 0) throw new Error(`setup of ${dest} failed, see evidence/env-setup.log`);
  if (cfg.build) {
    const b = bexec(id, `set -o pipefail; cd ${dest} && (${cfg.build}) 2>&1 | tail -15`, 1800);
    fs.appendFileSync(path.join(RUN, 'evidence', 'env-setup.log'), `\n--- build ${dest}\n` + b.out);
    if (b.code !== 0) throw new Error(`build of ${dest} failed, see evidence/env-setup.log`);
  }
}

const stages = {
  detect() {
    const pr = JSON.parse(sh('gh', ['pr', 'view', PR, '--repo', REPO, '--json', 'title,body,baseRefName,headRefName,headRefOid,files,url']));
    if (pr.headRefOid !== SHA) throw new Error(`worktree is at ${SHA.slice(0, 7)}, PR head is ${pr.headRefOid.slice(0, 7)}`);
    // Stacked PRs: walk base branches up to the default branch. Each layer is tested against its parent's head.
    const trunk = sh('gh', ['repo', 'view', REPO, '--json', 'defaultBranchRef', '--jq', '.defaultBranchRef.name']).trim();
    const stack = [];
    for (let b = pr.baseRefName, guard = 0; b !== trunk && guard < 10; guard++) {
      const up = JSON.parse(sh('gh', ['pr', 'list', '--repo', REPO, '--head', b, '--state', 'open', '--json', 'number,title,headRefOid,baseRefName', '--limit', '1']))[0];
      if (!up) break;
      stack.unshift({ pr: up.number, title: up.title, head: up.headRefOid, branch: b });
      b = up.baseRefName;
    }
    try { sh('git', ['-C', DIR, 'fetch', '-q', 'origin', `${pr.baseRefName}:refs/remotes/origin/${pr.baseRefName}`]); } catch {}
    const base = sh('git', ['-C', DIR, 'merge-base', 'HEAD', `origin/${pr.baseRefName}`]).trim();
    const diff = sh('git', ['-C', DIR, 'diff', base, 'HEAD']);
    fs.writeFileSync(path.join(RUN, 'diff.patch'), diff);
    // Untrusted: the agents get no shell, so the history they would ask git for is written here, as data to read.
    if (UNTRUSTED) fs.writeFileSync(path.join(RUN, 'history.txt'), sh('git', ['-C', DIR, 'log', '-n', '40', '--no-color', '--date=short', '--format=%h %ad %s%n%b', '--stat', 'HEAD', '--', ...pr.files.map(f => f.path).slice(0, 200)]).slice(0, 300000));
    const patchId = (spawnSync('git', ['-C', DIR, 'patch-id', '--stable'], { input: diff, encoding: 'utf8', env: shEnv('git') }).stdout || '').split(' ')[0];
    const route = qeRoute(pr.files.map(f => f.path));
    fs.writeFileSync(path.join(RUN, 'pr.json'), JSON.stringify({ ...pr, base }, null, 2));
    Object.assign(state, { title: pr.title, url: pr.url, base, trunk, stack, patch_id: patchId, route: { route: route.route, label: route.label, reason: route.reason, playbook: route.playbook } });
    log('detect', `${route.label} (${route.reason}) · base ${base.slice(0, 7)}${stack.length ? ` · stacked on ${stack.map(x => '#' + x.pr).join(' <- ')}` : ''}`);
    // The same change as an earlier run (a re-push or a restack): same patch and same base reuses everything;
    // same patch on a new base reuses the plan and tests and runs them again.
    // Untrusted: no reuse. A fresh runner has no earlier runs, so anything under runs/ came with the PR.
    const runs = path.join(DIR, '.yolo-merge', 'runs');
    for (const d of !UNTRUSTED && fs.existsSync(runs) ? fs.readdirSync(runs) : []) {
      if (d === SHA.slice(0, 7)) continue;
      let old; try { old = JSON.parse(fs.readFileSync(path.join(runs, d, 'state.json'), 'utf8')); } catch { continue; }
      if (old.pr !== +PR || old.patch_id !== patchId || !old.stages || !old.stages.grade) continue;
      const level = old.base === base ? 'full' : 'plan';
      const keep = level === 'full' ? ['plan.json', 'critique.json', 'results.json', 'runner-results.json', 'grades.json', 'specs', 'flows', 'runbook', 'evidence', 'look-mobile.json', 'look-tablet.json', 'look-desktop.json', 'markup.json'] : ['plan.json', 'critique.json', 'specs', 'flows', 'runbook'];
      for (const f of keep) if (fs.existsSync(path.join(runs, d, f))) fs.cpSync(path.join(runs, d, f), path.join(RUN, f), { recursive: true });
      if (level === 'full') Object.assign(state, { fullapp: old.fullapp, failfirst: old.failfirst, failfirst_error: old.failfirst_error, failfirst_note: old.failfirst_note, sandbox: old.sandbox && { ...old.sandbox, reused: true } });
      if (fs.existsSync(path.join(RUN, 'specs'))) for (const f of fs.readdirSync(path.join(RUN, 'specs'))) fs.copyFileSync(path.join(RUN, 'specs', f), path.join(DIR, 'e2e', f));
      state.reuse = { from: d, level };
      log('detect', `same change as run ${d} (${level === 'full' ? 'same base' : 'new base'}): reusing ${level === 'full' ? 'everything' : 'the plan and tests'}`);
      break;
    }
    // Parent layers' QE tests, from the evidence branch, run again here as regression.
    for (const up of stack) {
      for (const f of ['yolo-merge-qe.spec.ts', 'yolo-merge-qe-round2.spec.ts']) {
        const r = spawnSync('git', ['-C', DIR, 'show', `origin/yolo-merge-qe:pr-${up.pr}/${up.head.slice(0, 7)}/specs/${f}`], { encoding: 'utf8', env: shEnv('git') });
        if (r.status === 0) { fs.writeFileSync(inRepo(path.join('e2e', f.replace('yolo-merge-qe', `yolo-merge-qe-parent${up.pr}`))), r.stdout); log('detect', `parent #${up.pr}: ${f} added as regression`); }
      }
    }
  },

  plan() {
    const prompt = `You are the QE for ${REPO} pull request #${PR} ("${state.title}"), head ${SHA.slice(0, 7)}, base ${state.base.slice(0, 7)}.
The route is ${state.route.label} (${state.route.reason}).
Follow the yolo-merge skill in ${SKILL}: read references/qe-playbook.md, references/routing.md and references/${state.route.playbook}.md (for full flow also playbook-frontend.md and playbook-backend.md).
The diff is ${RUN}/diff.patch. Read the changed code, its tests and the history of the lines you suspect.${UNTRUSTED ? ` You have no shell: the commit history of the changed files is in ${RUN}/history.txt.` : ''}
${args.related ? `This PR is one part of a change that spans other pull requests: ${args.related}. ${UNTRUSTED ? 'You cannot read them from here. ' : 'Read them with gh pr view and gh pr diff. '}Test the contract between this PR and those parts (field names, shapes, states, what happens when the other part is not deployed yet), and say in not_tested what needs the other parts running together.\n` : ''}
Write two files and nothing else:
1. ${RUN}/plan.json: {"route","route_reason","behaviors":[{"id":"B1","behavior","files":[...]}],"scenarios":[...]} with 8 to 14 scenarios in the plan.json shape of the playbook. Every scenario has id, behavior, area, hotspot, technique, level, steps, check, source and status "planned". Aim at what the pull request's own tests do not already prove: worst-case data, empty and error states, narrow screens, keyboard use, old stored data, API edge cases.
${args.level === 'self-contained' ? `2. Tests in the repo's own test runner that run inside one Linux sandbox holding only this repo. The deployed platform is not there: mock every other service at the network or module boundary. UI: component or unit tests with the runner the repo already uses (Vitest, Jest), rendering the real components with mocked API replies. Java: unit or service tests with JUnit and the repo's existing test setup; use a database only if the repo's tests already start one. Put the tests where the repo keeps its tests, in new files whose names contain "yolo-merge-qe". Name each test exactly "<id>: <behavior>" (the id first; describe blocks may wrap it). Every test asserts something exact.
Add to plan.json: "level" (component, unit or service), "test_files" (repo-relative paths of the files you wrote), and "run_command": one shell command, run from the repo root after setup, that runs only those files and leaves a JUnit XML report in test-results/ (Vitest: --reporter=junit --outputFile=test-results/qe-junit.xml; Jest: jest-junit; Maven: copy target/surefire-reports/*.xml into test-results/). Do not assume any tool the repo does not already have. Scenarios that need the deployed platform, a real sign-in or the other pull requests running go into not_tested with what they need.${args.tools ? ` The sandbox has only: ${args.tools}. Anything else goes into not_tested.` : ''}` : `2. ${DIR}/e2e/yolo-merge-qe.spec.ts: one Playwright test per scenario, titled "<id>: <behavior>". Reuse e2e/helpers.ts and the patterns of the existing e2e specs (demo mode server, in-memory database). Every test asserts something exact, and calls page.screenshot() into test.info().outputPath() after each meaningful step and attaches it with test.info().attach(). API-only scenarios use the request fixture and attach the response body.${args.start && appPort() ? ` If the repo has no Playwright config, the factory writes one that starts the app with the runbook's start command and sets baseURL to http://127.0.0.1:${appPort()}, so a test opens a relative path such as page.goto('/'). The tests share that one server and run one at a time, so each test first clears or creates the data it needs. Do not use serial mode: one failing test must never stop the others.` : ''}`}${runnerOn() ? `
3. Natural-language cases for an external runner, which drives a real browser from plain words. Give every scenario in plan.json an "engine": "runner" for a user goal a tester would check by hand on the screen, "code" for everything else (API calls, exact data states, timing, mocked replies, keyboard and narrow screens). Keep at least two scenarios as code and write at most ${RUNNER_MAX} for the runner. A runner scenario gets no Playwright test. For each one write ${RUN}/flows/<id>.flow.json: {"version":"1.0.0","context":{"application_url":"http://127.0.0.1:${appPort()}/<path the case starts on>"},"steps":[{"id":"step-1","name":"<one user goal in the product's own words, with the data it needs>","context":{"metadata":{"expected_result":"<the outcome a tester would verify>"}}}]}. Write each case the way a QE engineer writes a manual test case for a colleague who knows the product. One behavior and one condition per case, 3 to 8 steps. A step is a user goal that names the object, the feature and the data, such as "Invite ana@example.test to the team as an Editor". A step is never a click path: no "click", "type into" or "select from the list", no place on the screen, no button or field names unless that control is what the case tests, and no step per field of one form. An expected result is one outcome the tester can observe: a name in a list, a count, a status or a message. Quote the words on the screen only when the wording itself is under test. No selectors, no code and no internal names. The app restarts with empty data before every case, so a case creates what it needs in its first steps. These files are the cases a QE team inherits after the run.` : ''}
Do not edit any other file. Do not run anything that changes shared state.`;
    inRepo('e2e'); // untrusted: an e2e folder that links out of the repo stops here, before the agent writes into it
    log('plan', 'QE agent planning');
    const r = claude(prompt, 'Read,Grep,Glob,Write,Bash(git log:*),Bash(git blame:*),Bash(git show:*),Bash(git diff:*),Bash(gh pr view:*),Bash(gh pr diff:*)', 1_800_000);
    fs.writeFileSync(path.join(RUN, 'plan-agent.json'), r.stdout || r.stderr || '');
    const plan = JSON.parse(fs.readFileSync(path.join(RUN, 'plan.json'), 'utf8'));
    if (plan.run_command) { const files = testFiles(), miss = files.filter(f => !fs.existsSync(path.join(DIR, f))); if (!files.length || miss.length) throw new Error(`plan agent wrote no test files ${miss.join(', ')}`); }
    else if (!fs.existsSync(inRepo(path.join('e2e', 'yolo-merge-qe.spec.ts')))) throw new Error('plan agent wrote no spec');
    saveSpecs();
    // A case file that cannot be read turns its scenario back into one the report lists as not tested.
    for (const sc of runnerIds()) { try { readFlow(sc.id); } catch (e) { log('plan', `runner case dropped: ${String(e.message).slice(0, 160)}`); } }
    log('plan', `${plan.scenarios.length} scenarios over ${plan.behaviors.length} behaviors${runnerOn() ? `, ${runnerIds().length} as natural-language cases` : ''}`);
  },

  env() {
    const t0 = Date.now();
    // `boat new --json` prints JSON lines; the sandbox id is on one of them. --sandbox reuses one this run started.
    const id = args.sandbox || boat('new', '--name', `yolo-merge-qe-${REPO.replace('/', '-')}-${PR}`, '--ttl', '5400', '--no-env', '--no-snapshots', ...BOAT_ENVIRONMENT)
      .split('\n').map(l => { try { return JSON.parse(l); } catch { return {}; } }).map(j => j.id || (j.sandbox && j.sandbox.id)).filter(Boolean).pop();
    if (!id) throw new Error('no sandbox id from boat new');
    state.sandbox = { id, started: new Date().toISOString() }; save();
    log('env', `sandbox ${id}`);
    fs.writeFileSync(path.join(RUN, 'evidence', 'env-setup.log'), '');
    shipTree(id, DIR, '/home/user/app', args, 'env');
    // Prove the start command once. A wrong one then fails here with the app's own output, not later as a silent timeout.
    // A drafted runbook gets one repair from that output, because nobody has run its start line before. This comes
    // before the default Playwright config below, which carries the start command and the port.
    if (args.start && appPort()) {
      const probe = () => {
        const port = appPort(), b64 = Buffer.from(String(args.start)).toString('base64');
        const code = `$(curl -s -o /dev/null --connect-timeout 2 --max-time 5 -w '%{http_code}' http://127.0.0.1:${port}/)`;
        const r = bexec(id, `set +m; cd /home/user/app && echo ${b64} | base64 -d > /tmp/qe-start.sh || exit 1
setsid timeout -k 5 230 bash /tmp/qe-start.sh > /tmp/qe-start.log 2>&1 & pid=$!
ok=1; end=$((SECONDS+180)); while [ $SECONDS -lt $end ]; do c=${code}; [[ "$c" =~ ^[1-5][0-9][0-9]$ ]] && ok=0 && break; kill -0 $pid 2>/dev/null || break; sleep 2; done
kill -- -$pid 2>/dev/null; kill $pid 2>/dev/null
end=$((SECONDS+20)); while [ $SECONDS -lt $end ]; do c=${code}; kill -0 -- -$pid 2>/dev/null || [[ "$c" =~ ^[1-5][0-9][0-9]$ ]] || break; sleep 1; done
kill -9 -- -$pid 2>/dev/null; kill -9 $pid 2>/dev/null; sleep 1
tail -30 /tmp/qe-start.log; exit $ok`, 300);
        fs.appendFileSync(path.join(RUN, 'evidence', 'env-setup.log'), `\n--- start check (port ${port}): ${r.code === 0 ? 'the app answered' : 'no answer'}\n` + r.out);
        return r;
      };
      let r = probe();
      const file = !UNTRUSTED && state.runbook && /^drafted/.test(state.runbook.source || '') && state.runbook.dir ? path.join(state.runbook.dir, 'env.yml') : '';
      const line = (k, text) => { const m = new RegExp(`^${k}:\\s*(.+?)\\s*(#.*)?$`, 'm').exec(text); return m ? m[1].replace(/^(['"])(.*)\1$/, '$2') : ''; };
      const before = file ? fs.readFileSync(file, 'utf8') : '';
      if (r.code !== 0 && file && line('start', before) === String(args.start)) {
        log('env', 'the drafted start command did not bring the app up; one repair from its output');
        claude(`The start command in ${file} did not bring the app up on port ${appPort()}. It ran in a Linux sandbox, in the repo root, after the setup and build commands of that file. Its output:\n${r.out.slice(-3000)}\nRead the server's own code for how it picks its host and port and what it refuses. Rewrite only the start and port lines of ${file}: a foreground command that serves the app on 127.0.0.1 at that port, in demo or mock mode, with no secrets. Write nothing else.`, 'Read,Grep,Glob,Write', 600_000);
        const after = fs.readFileSync(file, 'utf8'), rest = t => t.split('\n').filter(l => !/^(start|port):/.test(l)).join('\n');
        const [start, p2] = [line('start', after), line('port', after)], okPort = /^\d{2,5}$/.test(p2) && +p2 > 0 && +p2 < 65536;
        // The repair may change the start and port lines only. Anything else puts the file back.
        if (rest(after) !== rest(before) || !start || !okPort) { fs.writeFileSync(file, before); log('env', 'the repair changed more than the start and port lines; dropped'); }
        else if (start !== String(args.start) || +p2 !== appPort()) { args.start = start; args.port = p2; r = probe(); }
      }
      state.sandbox.start_ok = r.code === 0; save();
      log('env', r.code === 0 ? `the app starts and answers on port ${appPort()}` : `the start command does not bring the app up on port ${appPort()}, see evidence/env-setup.log: ${(r.out.trim().split('\n').filter(l => /error|refus|cannot|not found/i.test(l)).pop() || r.out.trim().split('\n').pop() || 'no output').slice(0, 200)}`);
    }
    // A repo with no Playwright setup still gets its scenarios run: a one-project config and the test runner, in the sandbox only.
    // With a start command and a port in the runbook, that config also starts the app and sets baseURL.
    if (bexec(id, 'cd /home/user/app && ls playwright.config.* >/dev/null 2>&1').code !== 0) {
      const port = appPort(), web = args.start && port ? `webServer: { command: ${JSON.stringify(String(args.start))}, url: 'http://127.0.0.1:${port}', reuseExistingServer: true, timeout: 120000 }, use: { baseURL: 'http://127.0.0.1:${port}' }, ` : '';
      const local = path.join(RUN, 'playwright.default.config.ts');
      fs.writeFileSync(local, `export default { testDir: './e2e', workers: 1, ${web}projects: [{ name: 'desktop', use: { browserName: 'chromium' } }] };\n`);
      bexec(id, 'mkdir -p /home/user/app/e2e');
      sh('boat', ['scp', local, `${id}:/home/user/app/playwright.config.ts`]);
      fs.appendFileSync(path.join(RUN, 'evidence', 'env-setup.log'), `\n--- playwright setup\nwrote a default playwright.config.ts${web ? ' that starts the app' : ''}\n`);
    }
    const boot = bexec(id, `set -o pipefail; cd /home/user/app && { [ -d node_modules/@playwright/test ] || npm install --no-save --no-audit --no-fund @playwright/test 2>&1 | tail -2; }`, 900);
    fs.appendFileSync(path.join(RUN, 'evidence', 'env-setup.log'), '\n--- playwright packages\n' + boot.out);
    if (boot.code !== 0) throw new Error('playwright setup failed, see evidence/env-setup.log');
    const pw = bexec(id, 'set -o pipefail; cd /home/user/app && npx playwright install --with-deps chromium 2>&1 | tail -1', 1800);
    fs.appendFileSync(path.join(RUN, 'evidence', 'env-setup.log'), '\n--- playwright\n' + pw.out);
    if (pw.code !== 0) throw new Error('playwright install failed, see evidence/env-setup.log');
    if (args.check) {
      const c = bexec(id, `cd /home/user/app && ${args.check}`);
      fs.appendFileSync(path.join(RUN, 'evidence', 'env-setup.log'), '\n--- pre-test check\n' + c.out);
      if (c.code !== 0) throw new Error('pre-test check failed: every scenario would be blocked, see evidence/env-setup.log');
      log('env', 'pre-test check passed');
    }
    state.sandbox.setup_s = Math.round((Date.now() - t0) / 1000); save();
    log('env', `built in ${state.sandbox.setup_s}s`);
  },

  async runner() {
    // Rows of an earlier run of this commit must not pass for this one, also when the stage skips.
    fs.rmSync(path.join(RUN, 'runner-results.json'), { force: true });
    if (!RUNNER) { log('runner', 'no external runner is set on this machine (QE_RUNNER); skipped'); return; }
    if (!runnerOn()) { log('runner', 'the runbook has no start command and port, or the level is self-contained; skipped'); return; }
    const cases = [];
    for (const sc of runnerIds().slice(0, RUNNER_MAX)) { try { cases.push({ id: sc.id, behavior: String(sc.behavior || '').replace(/\s+/g, ' ').slice(0, 300), ...readFlow(sc.id) }); } catch (e) { log('runner', String(e.message).slice(0, 200)); } }
    if (!cases.length) { log('runner', 'the plan has no natural-language cases; skipped'); return; }
    if (state.sandbox.start_ok === false) { log('runner', 'the start command did not bring the app up in the env stage; skipped'); return; }
    const id = state.sandbox.id, port = appPort(), root = path.join(RUN, 'evidence', 'runner');
    fs.rmSync(root, { recursive: true, force: true }); fs.mkdirSync(root, { recursive: true });
    // The runner writes into this folder outside the checkout. Only a case file and pictures move into the evidence, so a
    // run that is cut short leaves none of the runner's own files there.
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'qe-runner-'));
    // Settings for the runner process only. QE_RUNNER_ENV comes from this machine's env, never from a repo file.
    const extra = Object.fromEntries(String(process.env.QE_RUNNER_ENV || '').split('\n').map(l => /^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*?)\s*$/.exec(l)).filter(Boolean).map(m => [m[1], m[2]]));
    // Untrusted: the runner's browser reads pages the pull request wrote, so the runner gets an empty home with no stored
    // sign-in in it. Its browser binaries stay where the install put them.
    const home = UNTRUSTED ? { HOME: path.join(work, 'home'), PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright') } : {};
    if (home.HOME) fs.mkdirSync(home.HOME);
    let app = null, forward = null, endpoint = null;
    // Stopping waits until the port is free, so the next start cannot meet the old server.
    const stopApp = () => {
      if (!app) return;
      const pid = app.pid; app = null;
      try { sh('boat', ['exec', id, '--kill', String(pid)]); } catch (e) { log('runner', `could not stop the app process ${pid} in the sandbox: ${String(e.message).split('\n')[0].slice(0, 120)}`); }
      const r = bexec(id, `end=$((SECONDS+30)); while [ $SECONDS -lt $end ]; do c=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:${port}/); [ "$c" = 000 ] && exit 0; sleep 1; done; exit 1`, 60);
      if (r.code !== 0) log('runner', `port ${port} in the sandbox is still in use after the app was stopped`);
    };
    // The app restarts before every case, so no case sees another case's data.
    const startApp = () => {
      stopApp();
      app = JSON.parse(sh('boat', ['exec', id, '--detach', '--json', '--', 'bash', '-lc', `cd /home/user/app && (${args.start}) > /tmp/qe-app.log 2>&1 && exec sleep infinity`]));
      const r = bexec(id, `end=$((SECONDS+180)); while [ $SECONDS -lt $end ]; do c=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:${port}/); [ "$c" != 000 ] && exit 0; sleep 2; done; exit 1`, 240);
      if (r.code !== 0) throw new Error(`the app did not answer on port ${port} in the sandbox within 180 seconds: ${(bexec(id, 'tail -5 /tmp/qe-app.log').out.trim().split('\n').pop() || 'no output').slice(0, 200)}`);
    };
    const undo = () => { try { if (app) sh('boat', ['exec', id, '--kill', String(app.pid)]); } catch {} fs.rmSync(work, { recursive: true, force: true }); };
    atExit.add(undo);
    const rows = [];
    try {
      if (process.env.QE_RUNNER_MODEL === 'claude-cli') {
        // The runner speaks the chat completions protocol. This endpoint answers it through the claude command, with no tools.
        // Untrusted: it uses the API key when one is set, like every other claude call, so a spend cap on that key holds here too.
        const mport = await freePort(), key = crypto.randomBytes(24).toString('hex'), menv = { ...claudeEnv() };
        const useKey = UNTRUSTED && !!process.env.ANTHROPIC_API_KEY;
        if (useKey) delete menv.CLAUDE_CODE_OAUTH_TOKEN;
        endpoint = background(process.execPath, [path.join(path.dirname(new URL(import.meta.url).pathname), 'model-endpoint', 'server.mjs')],
          { ...menv, GATEWAY_PORT: String(mport), GATEWAY_API_KEY: key, GATEWAY_DEFAULT_MODEL: args.model || 'sonnet', GATEWAY_LOG_FILE: path.join(work, 'model-requests.jsonl'), GATEWAY_CWD: path.join(work, 'model-cwd'), ...(useKey ? { GATEWAY_KEEP_API_KEY: '1' } : {}) }, path.join(work, 'model-endpoint.log'));
        if (!(await httpUp(`http://127.0.0.1:${mport}/health`, 30))) throw new Error('the model endpoint for the runner did not start');
        Object.assign(extra, { OPENAI_BASE_URL: `http://127.0.0.1:${mport}/v1`, OPENAI_API_KEY: key });
      }
      startApp();
      const lport = await freePort();
      forward = background('boat', ['forward', id, '--remote', String(port), '--local', String(lport)], process.env, path.join(work, 'forward.log'));
      if (!(await httpUp(`http://127.0.0.1:${lport}/`, 90))) throw new Error('the port forward from the sandbox did not come up');
      log('runner', `${cases.length} natural-language cases against the app in the sandbox`);
      const seconds = Math.max(60, +process.env.QE_RUNNER_TIMEOUT || 600);
      for (const [i, c] of cases.entries()) {
        if (i) { startApp(); if (!(await httpUp(`http://127.0.0.1:${lport}/`, 60))) throw new Error('the port forward did not survive an app restart'); }
        const out = path.join(work, 'out', c.id), file = path.join(work, `${c.id}.flow.json`), dir = path.join(root, c.id), t0 = Date.now();
        const flow = at => JSON.stringify({ version: '1.0.0', context: { application_url: at }, steps: c.steps }, null, 2);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(file, flow(`http://127.0.0.1:${lport}${c.at}`));
        // The case file a QE team keeps starts at the app's own port, the one the runbook names.
        fs.mkdirSync(path.join(dir, 'inputs'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'inputs', 'flow.json'), flow(`http://127.0.0.1:${port}${c.at}`));
        const r = await runOnce(RUNNER, [...String(process.env.QE_RUNNER_ARGS || '').split(/\s+/).filter(Boolean), '--flow', file, '--output', out], { ...childEnv(), ...home, ...extra }, path.join(work, `${c.id}.log`), seconds, work);
        if (r.error) throw new Error(`the runner command did not start: ${String(r.error).replace(RUNNER, 'the runner').slice(0, 160)}`);
        let run = {}; try { run = JSON.parse(fs.readFileSync(path.join(out, 'run.json'), 'utf8')); } catch {}
        // Per step: the last picture taken during it and the words of whoever judged it.
        const shot = {}, why = {};
        try {
          for (const l of fs.readFileSync(path.join(out, 'evidence', 'events.jsonl'), 'utf8').split('\n')) {
            let m; try { m = JSON.parse(l).message; } catch { continue; }
            if (!m || typeof m.stepId !== 'string') continue;
            if (m.type === 'artifact.created' && m.artifact && m.artifact.mimeType === 'image/png' && /^[0-9a-f]{64}$/.test(String(m.artifact.sha256))) shot[m.stepId] = m.artifact.sha256;
            if (m.type === 'agent_response' && typeof m.text === 'string') why[m.stepId] = m.text.replace(/^DECISION:\s*\S+\s*/, '').replace(/\s+/g, ' ').slice(0, 500);
          }
        } catch {}
        const done = Object.fromEntries((Array.isArray(run.steps) ? run.steps : []).filter(x => x && typeof x.stepId === 'string').map(x => [x.stepId, x]));
        const result = r.timedOut ? 'TIMED_OUT' : /^FLOW_(PASSED|FAILED|BLOCKED|UNVERIFIED)$/.test(String(run.result)) ? run.result : 'NO_RESULT';
        // A picture moves into the evidence only when it is a plain file that starts like a PNG, under a name with .png.
        const keep = (sid, n) => {
          const src = shot[sid] && path.join(out, 'artifacts', shot[sid]);
          const st = src && fs.lstatSync(src, { throwIfNoEntry: false });
          if (!st || !st.isFile() || st.size > 2e7) return '';
          const fd = fs.openSync(src, 'r'), head = Buffer.alloc(8); fs.readSync(fd, head, 0, 8, 0); fs.closeSync(fd);
          if (head.toString('hex') !== '89504e470d0a1a0a') return '';
          fs.copyFileSync(src, path.join(dir, `step-${n}.png`));
          return `runner/${c.id}/step-${n}.png`;
        };
        const steps = c.steps.map((x, n) => ({ name: x.name, expected: x.context.metadata.expected_result, outcome: done[x.id] ? String(done[x.id].commit || 'not judged').slice(0, 40) : 'not reached', reason: why[x.id] || '', shot: keep(x.id, n + 1) }));
        // QE_RUNNER_KEEP=1 on a machine you own also keeps the runner's whole output folder, for debugging.
        if (process.env.QE_RUNNER_KEEP === '1' && !UNTRUSTED && fs.existsSync(out)) fs.cpSync(out, path.join(dir, 'runner-output'), { recursive: true });
        rows.push({ id: c.id, behavior: c.behavior, result, ms: Date.now() - t0, steps });
        fs.writeFileSync(path.join(RUN, 'runner-results.json'), JSON.stringify(rows, null, 2));
        log('runner', `${c.id}: ${result} in ${Math.round((Date.now() - t0) / 1000)}s`);
      }
    } finally {
      stopGroup(forward); stopGroup(endpoint); stopApp();
      // Logs of the runner and the endpoint stay out of the evidence: they can hold page content next to settings.
      fs.rmSync(work, { recursive: true, force: true }); atExit.delete(undo);
    }
  },

  run() {
    const id = state.sandbox.id;
    const plan = readPlan();
    if (plan.run_command) {
      const files = testFiles();
      for (const f of files) { bexec(id, `mkdir -p "/home/user/app/${path.dirname(f)}"`); sh('boat', ['scp', path.join(DIR, f), `${id}:/home/user/app/${f}`]); }
      log('run', `running ${files.length} test files: ${plan.run_command.slice(0, 120)}`);
      const r = bexec(id, `cd /home/user/app && rm -rf test-results && mkdir -p test-results && (${plan.run_command}) > test-results/run.log 2>&1; echo exit=$?; tail -40 test-results/run.log`, 1800);
      fs.writeFileSync(path.join(RUN, 'evidence', 'run.log'), r.out);
      log('run', (r.out.match(/exit=\d+/) || ['exit ?'])[0]);
      return;
    }
    const cfg = `import base from './playwright.config';\nimport { devices } from '@playwright/test';
export default { ...base, testMatch: ['yolo-merge-qe*.spec.ts', ${JSON.stringify((args.also || '').split(',').filter(Boolean))}].flat(),
  reporter: [['json', { outputFile: 'test-results/qe-report.json' }]], outputDir: 'test-results/qe',
  use: { ...base.use, video: 'on', trace: 'on', screenshot: 'on' },
  // Phone, tablet and laptop, as in Google Cloud's visual QA pattern: layout bugs often live at one width only.
  projects: [...base.projects${extraProjects()}] };\n`;
    fs.writeFileSync(path.join(RUN, 'playwright.qe.config.ts'), cfg);
    sh('boat', ['scp', path.join(RUN, 'playwright.qe.config.ts'), `${id}:/home/user/app/playwright.qe.config.ts`]);
    for (const f of QE_SPECS()) sh('boat', ['scp', path.join(DIR, 'e2e', f), `${id}:/home/user/app/e2e/${f}`]);
    log('run', 'running the plan');
    const r = bexec(id, 'set -o pipefail; cd /home/user/app && rm -rf test-results && npx playwright test -c playwright.qe.config.ts 2>&1 | tail -40');
    fs.writeFileSync(path.join(RUN, 'evidence', 'run.log'), r.out);
    log('run', `exit ${r.code}`);
  },

  collect() {
    const id = state.sandbox.id;
    bexec(id, 'cd /home/user/app && tar -czf /home/user/results.tgz test-results');
    const tgz = path.join(RUN, 'results.tgz');
    sh('boat', ['scp', `${id}:/home/user/results.tgz`, tgz]);
    fs.rmSync(path.join(RUN, 'evidence', 'test-results'), { recursive: true, force: true });
    untar(tgz, path.join(RUN, 'evidence')); dropLinks(path.join(RUN, 'evidence'));
    fs.rmSync(tgz);
    log('collect', 'results copied');
  },

  grade() {
    const results = [];
    if (readPlan().run_command) results.push(...parseJUnit(path.join(RUN, 'evidence', 'test-results')));
    else {
    // With natural-language cases in the run, a missing Playwright report leaves those cases to grade.
    let report = { suites: [] }; try { report = JSON.parse(fs.readFileSync(path.join(RUN, 'evidence', 'test-results', 'qe-report.json'), 'utf8')); } catch (e) { if (!runnerRows().length) throw e; }
    const walk = s => { for (const sp of s.specs || []) for (const t of sp.tests) for (const r of t.results) results.push({ title: sp.title, project: t.projectName, status: r.status, ms: r.duration, error: r.error && (r.error.message || '').replace(/\u001b\[[0-9;]*m/g, '').slice(0, 1500), attachments: (r.attachments || []).filter(a => a.path).map(a => ({ name: a.name, type: a.contentType, path: a.path.replace(/^.*?test-results\//, 'test-results/') })) }); for (const c of s.suites || []) walk(c); };
    for (const s of report.suites) walk(s);
    }
    // One row per natural-language case. The runner judges its own steps, so the grade agent checks the pictures too.
    for (const f of runnerRows()) {
      const bad = f.steps.filter(x => x.outcome !== 'passed');
      results.push({ title: `${f.id}: ${f.behavior}`, project: 'runner', status: f.result === 'FLOW_PASSED' ? 'passed' : f.result === 'FLOW_FAILED' ? 'failed' : 'interrupted', ms: f.ms,
        error: f.result === 'FLOW_PASSED' ? undefined : `The external runner ended this case as ${f.result}.\n` + bad.map(x => `Step "${x.name}" (${x.outcome}). Expected: ${x.expected}. The runner said: ${x.reason || 'nothing'}`).join('\n').slice(0, 1400),
        attachments: f.steps.map((x, i) => ({ name: `step ${i + 1}`, type: 'image/png', path: x.shot })).filter(a => a.path) });
    }
    if (!results.length) throw new Error('no test results came back; see evidence/run.log');
    fs.writeFileSync(path.join(RUN, 'results.json'), JSON.stringify(results, null, 2));
    const failed = results.filter(r => r.status !== 'passed' && r.status !== 'skipped');
    log('grade', `${results.length} results, ${failed.length} not passed`);
    if (!failed.length) { fs.writeFileSync(path.join(RUN, 'grades.json'), '[]'); return; }
    const prompt = `Grade the failed QE results for ${REPO}#${PR} from evidence only. Results: ${RUN}/results.json (failures have error text and screenshot paths under ${RUN}/evidence/). Plan: ${RUN}/plan.json. Code: this checkout.
For each failed scenario id, decide one class: "product defect" (the change is wrong against the scenario's source), "test defect" (the test or its assertion is wrong), "environment", or "needs confirmation" (no source for the expectation). Look at the screenshot and read the code before you decide. A result with project "runner" is a natural-language case that an external runner drove in a real browser and judged by itself: its error names each step that did not pass, with the expected result and the runner's reason, and the case file is ${RUN}/evidence/runner/<id>/inputs/flow.json and its pictures are ${RUN}/evidence/runner/<id>/step-<n>.png. Open those pictures before you believe it. A case that ended blocked, unverified, timed out or with no result is "environment" unless a screenshot shows the defect. Read git history of the lines${UNTRUSTED ? ` (${RUN}/history.txt, you have no shell)` : ''}: behavior chosen on purpose is needs confirmation.
Write ${RUN}/grades.json: [{"id","class","title","steps":[...],"expected","actual","source","file","line","fix"}]. file and line point at the code that causes a product defect. Write nothing else.`;
    const r = claude(prompt, 'Read,Grep,Glob,Write,Bash(git log:*),Bash(git blame:*),Bash(git show:*)', 1_800_000);
    fs.writeFileSync(path.join(RUN, 'grade-agent.json'), r.stdout || r.stderr || '');
    const grades = JSON.parse(fs.readFileSync(path.join(RUN, 'grades.json'), 'utf8'));
    for (const g of grades.filter(x => x.class === 'product defect')) {
      // Already on base only when every size that fails on the head fails on base with the same full message
      // (assertion, locator and received values), so a missing feature and a broken feature never look alike.
      const heads = results.filter(r => r.title.startsWith(g.id + ':') && r.status !== 'passed' && r.status !== 'skipped');
      const be = state.failfirst_error || {};
      const same = heads.length > 0 && heads.every(r => r.error && be[`${g.id}:${r.project}`] && be[`${g.id}:${r.project}`] === failureText(r.error));
      const base = same ? be[`${g.id}:${heads[0].project}`] : null;
      if (same) { g.class = 'pre-existing defect'; const parent = (state.stack || []).slice(-1)[0]; g.base = `the same test fails on ${parent ? `the parent PR #${parent.pr} at` : 'the base commit'} ${state.base.slice(0, 7)} with the same message: ${base.slice(0, 200)}`; if (parent) g.inherited_from = parent.pr; }
    }
    fs.writeFileSync(path.join(RUN, 'grades.json'), JSON.stringify(grades, null, 2));
    log('grade', `${grades.length} graded, ${grades.filter(x => x.class === 'pre-existing defect').length} already on the base branch`);
  },

  runbook() {
    // Use the repo's own runbook when it has one. Otherwise the agent drafts one from what the repo already says,
    // the env stage proves it, and the report proposes it as its own pull request.
    const have = ['env.yml', 'QE.md'].filter(f => fs.existsSync(path.join(DIR, '.yolo-merge', f)));
    // env.yml alone is a runbook; QE.md is its prose and optional.
    if (have.includes('env.yml')) { state.runbook = { source: 'repo' }; log('runbook', 'using the repo runbook'); return; }
    const out = path.join(RUN, 'runbook');
    if (fs.existsSync(path.join(out, 'env.yml')) && fs.existsSync(path.join(out, 'QE.md'))) {
      adoptDrafted(path.join(out, 'env.yml'));
      state.runbook = { source: 'drafted earlier', dir: out }; log('runbook', 'using the runbook drafted in an earlier run'); return;
    }
    fs.mkdirSync(out, { recursive: true });
    const prompt = `This repository has no yolo-merge QE runbook yet. Draft one from what the repo already says: its README, AGENTS.md, CONTRIBUTING.md, package scripts, Dockerfile, compose file, CI workflows and e2e config. Follow ${SKILL}/references/environment.md for the env.yml keys.
Write two files and nothing else:
1. ${out}/env.yml: flat "key: value" lines: setup (install command), build (what e2e needs built, such as the client bundle), check (a shell command that exits 0 only when the build is ready to test, such as the built page and the test runner existing; it runs right after the build, before any app starts, so it must not call the app or need a running server), start (a foreground command that serves the app in demo or mock mode with no secrets; read the server's code for the host it accepts, and prefer 127.0.0.1), port, secrets (names only, never values), viewports (the sizes the product supports: any of phone, tablet, laptop, with the source after # such as a docs line, CSS breakpoints or the repo's own Playwright projects; a desktop-only product lists laptop only), covered (which of those the repo's Playwright projects already run). One line per key, a comment after # where useful.
2. ${out}/QE.md: a short runbook for testing a pull request in this repo: how the app runs for tests (demo mode, data, mocks), the route for each top folder (frontend, backend, contract, data, config), the critical paths every run covers, known traps, and where evidence goes (.yolo-merge/runs/, ignored by git). Under 80 lines. Plain words.
Known from earlier runs here: ${JSON.stringify(state.learned || [])}`;
    const r = claude(prompt, 'Read,Grep,Glob,Write', 1_200_000);
    fs.writeFileSync(path.join(RUN, 'runbook-agent.json'), r.stdout || r.stderr || '');
    adoptDrafted(path.join(out, 'env.yml'));
    state.runbook = { source: 'drafted', dir: out }; save();
    log('runbook', `drafted env.yml and QE.md (build: ${args.build || 'none'})`);
  },

  failfirst() {
    // The same tests on the base commit, one spec file at a time, so a file that cannot load on base blocks only itself.
    // A test that fails on base with the same message as on the head shows a bug the base branch already has.
    const id = state.sandbox.id;
    const tar = path.join(os.tmpdir(), `qe-base-${state.base.slice(0, 7)}.tgz`);
    sh('bash', ['-c', `git -C "${DIR}" archive --format=tar.gz -o "${tar}" ${state.base}`]);
    sh('boat', ['scp', tar, `${id}:/home/user/base.tgz`]);
    const plan = readPlan();
    const specs = plan.run_command ? [] : QE_SPECS();
    const prep = bexec(id, `rm -rf /home/user/base && mkdir -p /home/user/base && cd /home/user/base && tar -xzf ../base.tgz && cp -r ../app/node_modules . && (${args.build || 'true'}) >/dev/null 2>&1 && ${plan.run_command ? testFiles().map(f => `mkdir -p "$(dirname '${f}')" && cp '../app/${f}' '${f}'`).join(' && ') : `cp ../app/playwright.qe.config.ts . && ${specs.map(f => `cp ../app/e2e/${f} e2e/`).join(' && ')}`} && ${args.check || 'true'}`, 1800);
    if (prep.code !== 0) { log('failfirst', 'base did not build; fail-first skipped'); state.failfirst = {}; state.failfirst_error = {}; state.failfirst_note = 'the base commit did not build'; return; }
    const onBase = {}, baseError = {}, notes = [];
    if (plan.run_command) {
      bexec(id, `cd /home/user/base && rm -rf test-results && mkdir -p test-results && (${plan.run_command}) > test-results/run.log 2>&1; tar -czf /home/user/base-results.tgz test-results`, 1800);
      const tgz = path.join(RUN, 'base-results.tgz'), out = path.join(RUN, 'base-results');
      sh('boat', ['scp', `${id}:/home/user/base-results.tgz`, tgz]); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out); untar(tgz, out); dropLinks(out);
      for (const r of parseJUnit(path.join(out, 'test-results'))) { const k = (/^([SQ]\d+)/.exec(r.title) || [])[1]; if (!k || r.status === 'skipped') continue; (onBase[k] = onBase[k] || []).push(r.status); if (r.error) baseError[`${k}:${r.project}`] = failureText(r.error); }
      if (!Object.keys(onBase).length) notes.push('the tests did not run on base (they use code this PR adds), so they count as failing there');
    }
    for (const f of specs) {
      bexec(id, `cd /home/user/base && rm -rf test-results && npx playwright test -c playwright.qe.config.ts e2e/${f} --reporter=json 2>/dev/null > /home/user/base-${f}.json; echo done`);
      const local = path.join(RUN, `base-${f}.json`);
      sh('boat', ['scp', `${id}:/home/user/base-${f}.json`, local]);
      const rep = JSON.parse(fs.readFileSync(local, 'utf8'));
      const walk = s => { for (const sp of s.specs || []) for (const t of sp.tests) for (const x of t.results) { const k = (/^([SQ]\d+)/.exec(sp.title) || [])[1]; if (!k || x.status === 'skipped') continue; (onBase[k] = onBase[k] || []).push(x.status); if (x.error) baseError[`${k}:${t.projectName}`] = failureText(x.error.message); } for (const c of s.suites || []) walk(c); };
      for (const s of rep.suites || []) walk(s);
      if (!(rep.suites || []).length && (rep.errors || []).length) notes.push(`${f} cannot load on base (${firstLine(rep.errors[0].message).slice(0, 160)}), so its tests count as failing there`);
    }
    for (const sc of JSON.parse(fs.readFileSync(path.join(RUN, 'plan.json'), 'utf8')).scenarios || []) if (!onBase[sc.id] && !runnerRows().some(r => r.id === sc.id)) onBase[sc.id] = ['load error'];
    state.failfirst = Object.fromEntries(Object.entries(onBase).map(([k, v]) => [k, v.every(x => x === 'passed') ? 'passes on base' : 'fails on base']));
    state.failfirst_error = baseError;
    state.failfirst_note = notes.join('; ');
    const weak = Object.entries(state.failfirst).filter(([, v]) => v === 'passes on base').map(([k]) => k);
    log('failfirst', `${Object.keys(onBase).length} tests on base; also pass on base: ${weak.join(', ') || 'none'}`);
  },

  fullapp() {
    // The whole product in the sandbox, every backend mocked: the repo's own dev servers, plus the worktrees of the
    // apps it runs with (env.yml "fullapp_with: [name=../path]", each set up by its own runbook). The repo's driver,
    // a Playwright script, signs in with a fake session, answers every API call and drives each scenario. It writes
    // screenshots and marks.json (the element boxes per screenshot) into the folder it is given.
    if (!args.fullapp_scenarios) { log('fullapp', 'no fullapp_scenarios in the runbook; skipped'); return; }
    const id = state.sandbox.id;
    for (const w of listOf(args.fullapp_with)) {
      const eq = w.indexOf('='), name = w.slice(0, eq), rel = w.slice(eq + 1);
      if (eq <= 0 || !rel) throw new Error(`fullapp_with ${w}: want name=path to a worktree`);
      const dir = path.resolve(DIR, String(rel || '').replace(/^~/, os.homedir()));
      if (UNTRUSTED) inRepo(dir);
      if (!/^[a-z0-9_-]+$/i.test(name || '') || !fs.existsSync(dir)) throw new Error(`fullapp_with ${w}: want name=path to a worktree`);
      const cfg = readEnv(path.join(dir, '.yolo-merge', 'env.yml'));
      log('fullapp', `shipping ${name} from ${dir}`);
      shipTree(id, dir, `/home/user/with/${name}`, cfg, 'fullapp');
    }
    const driver = args.fullapp_driver || '.yolo-merge/fullapp.mjs';
    if (!fs.existsSync(inRepo(driver))) throw new Error(`no driver at ${driver}`);
    if (UNTRUSTED) inRepo(args.fullapp_cwd || '.');
    // The app ships without .yolo-merge, so the runbook's fullapp* files go over now. Node resolves
    // @playwright/test from the script's own folder, so the driver also goes into fullapp_cwd.
    const cwd = q(`/home/user/app/${args.fullapp_cwd || '.'}`);
    bexec(id, 'mkdir -p /home/user/app/.yolo-merge');
    for (const f of fs.readdirSync(inRepo('.yolo-merge')).filter(f => /^fullapp/.test(f) && fs.statSync(inRepo(path.join('.yolo-merge', f))).isFile())) sh('boat', ['scp', inRepo(path.join('.yolo-merge', f)), `${id}:/home/user/app/.yolo-merge/${f}`]);
    sh('boat', ['scp', inRepo(driver), `${id}:/home/user/app/${args.fullapp_cwd || '.'}/.yolo-merge-fullapp.mjs`]);
    // fullapp_start runs as a boat background process (exec --detach). Boat keeps it and every child alive after
    // the call returns, and --kill stops all of them. A shell started with nohup lost its esbuild child mid-run.
    // Its output, plus any fullapp_logs the runbook names, comes back as evidence.
    const startLog = path.join(RUN, 'evidence', 'fullapp-start.log');
    let proc = null;
    const fetchLog = () => {
      const files = [...(proc ? [proc.logPath, proc.errLogPath] : []), ...listOf(args.fullapp_logs)].filter(Boolean);
      const r = bexec(id, files.map(f => `echo "--- ${f.replace(/"/g, '')}"; tail -60 ${q(f)} 2>/dev/null`).join('; ') || 'true');
      fs.writeFileSync(startLog, r.out);
    };
    const stopServers = () => { if (proc) { try { sh('boat', ['exec', id, '--kill', String(proc.pid)]); } catch {} proc = null; } };
    if (args.fullapp_start) {
      const out = sh('boat', ['exec', id, '--detach', '--json', '--', 'bash', '-lc', `cd /home/user/app && (${args.fullapp_start}) && exec sleep infinity`]);
      proc = JSON.parse(out); state.fullapp_pid = proc.pid; save();
    }
    try {
    const wait = Math.max(60, +args.fullapp_wait || 1200);
    for (const u of listOf(args.fullapp_ready)) {
      if (!/^https?:$/.test(new URL(u).protocol)) throw new Error(`fullapp_ready ${u}: want an http URL`);
      const r = bexec(id, `end=$((SECONDS+${wait})); while [ $SECONDS -lt $end ]; do c=$(curl -s -o /dev/null -w '%{http_code}' ${q(u)}); [ "$c" = 200 ] && echo up && exit 0; sleep 5; done; echo "not up: $c"; exit 1`, wait + 60);
      if (r.code !== 0) { fetchLog(); throw new Error(`${u} did not answer 200 in ${wait}s, see evidence/fullapp-start.log`); }
    }
    log('fullapp', 'servers up');
    const scenarios = listOf(args.fullapp_scenarios);
    if (!scenarios.length) throw new Error('fullapp_scenarios is empty');
    state.fullapp = {};
    bexec(id, 'rm -rf /home/user/fullapp-out');
    for (const scn of scenarios) {
      if (!/^[a-z0-9_-]+$/i.test(scn)) throw new Error(`bad scenario name ${scn}`);
      const out = `/home/user/fullapp-out/${scn}`;
      const r = bexec(id, `mkdir -p ${out} && cd ${cwd} && { npx playwright install chromium >/dev/null 2>&1 || true; } && { timeout 600 node .yolo-merge-fullapp.mjs ${scn} ${out} > ${out}/driver.log 2>&1; echo exit=$?; }; echo shots=$(ls ${out} | grep -c '\\.png$')`, 700);
      const code = +((/exit=(\d+)/.exec(r.out) || [])[1] ?? 1), shots = +((/shots=(\d+)/.exec(r.out) || [])[1] || 0);
      state.fullapp[scn] = { exit: code, shots };
      log('fullapp', `${scn}: exit ${code}, ${shots} screenshots`);
    }
    fetchLog();
    } finally { stopServers(); }
    bexec(id, 'cd /home/user && tar -czf fullapp-out.tgz fullapp-out');
    const tgz = path.join(RUN, 'fullapp-out.tgz');
    sh('boat', ['scp', `${id}:/home/user/fullapp-out.tgz`, tgz]);
    fs.rmSync(path.join(RUN, 'evidence', 'fullapp-out'), { recursive: true, force: true });
    untar(tgz, path.join(RUN, 'evidence')); dropLinks(path.join(RUN, 'evidence'));
    fs.rmSync(tgz);
    save();
    if (Object.values(state.fullapp).every(x => x.exit !== 0)) throw new Error('every fullapp scenario failed, see evidence/fullapp-out/*/driver.log');
  },

  markup() {
    // A model that reads images reviews the screenshots the driver marked, against the diff. Each issue points at an
    // element the driver measured, so the box on the picture is exact; an issue with no element keeps the model's
    // own box. These are review notes from a picture, never graded results: the report says so.
    if (UNTRUSTED) { log('markup', 'not run on an untrusted pull request'); return; }
    const root = path.join(RUN, 'evidence', 'fullapp-out');
    if (!fs.existsSync(root)) { log('markup', 'no fullapp screenshots; skipped'); return; }
    const cmd = process.env.YOLO_MERGE_MARKUP || 'agy -p {prompt} --model gemini-4-neon-high --dangerously-skip-permissions';
    const files = (() => { try { return JSON.parse(fs.readFileSync(path.join(RUN, 'pr.json'), 'utf8')).files.map(f => f.path).slice(0, 40).join(', '); } catch { return ''; } })();
    const all = [];
    for (const scn of fs.readdirSync(root)) {
      const dir = path.join(root, scn);
      let marks = {}; try { marks = JSON.parse(fs.readFileSync(path.join(dir, 'marks.json'), 'utf8')); } catch {}
      const shots = Object.keys(marks.shots || {}).filter(f => /^[A-Za-z0-9._-]+\.png$/.test(f) && fs.existsSync(path.join(dir, f)));
      for (const shot of shots) {
        const m = marks.shots[shot], elements = m.elements || {};
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qe-markup-'));
        fs.copyFileSync(path.join(dir, shot), path.join(tmp, 'shot.png'));
        const prompt = `Open the image file shot.png in this folder and look at it carefully. It is a screenshot of ${REPO}, pull request #${PR} "${state.title || ''}", taken in the running app with mocked data. ${m.note || ''}
Changed files: ${files}
Review it as a senior product designer for a dense B2B product. Report only what you can see that this change touches: wrong counts or content, copy and capitalization, alignment, spacing, clipping, contrast, focus, target size, affordance, hierarchy. Skip anything caused by mock data, empty fields or development-build watermarks. At most 6 issues.
Measured elements (name: [x0,y0,x1,y1] in image pixels): ${JSON.stringify(elements)}
For each issue, set "element" to the measured element it is about when one fits; otherwise give "box" in image pixels.
Reply with JSON only: {"issues":[{"kind":"bug|copy|design","element":"name or empty","box":[x0,y0,x1,y1],"title":"short label","detail":"one or two sentences"}]}`;
        const argv = cmd.split(' ').map(x => (x === '{prompt}' ? prompt : x));
        const r = spawnSync(argv[0], argv.slice(1), { cwd: tmp, encoding: 'utf8', timeout: 360_000, maxBuffer: 1 << 26, env: childEnv() });
        fs.rmSync(tmp, { recursive: true, force: true });
        const txt = r.stdout || '';
        let issues = null;
        for (const cand of [(/```(?:json)?\s*([\s\S]*?)```/.exec(txt) || [])[1], txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1)]) { try { const j = JSON.parse(cand); if (Array.isArray(j.issues)) { issues = j.issues; break; } } catch {} }
        if (!issues) { log('markup', `${scn}/${shot}: no JSON from the reviewer`); continue; }
        const own = k => typeof k === 'string' && Object.hasOwn(elements, k);
        issues = issues.filter(x => x && typeof x === 'object').map(x => ({ kind: ['bug', 'copy', 'design'].includes(x.kind) ? x.kind : 'design', title: String(x.title || 'Note'), detail: String(x.detail || ''), element: own(x.element) ? x.element : '', box: own(x.element) ? elements[x.element] : x.box, exact: own(x.element) }))
          .filter(x => Array.isArray(x.box) && x.box.length === 4 && x.box.every(n => typeof n === 'number' && Number.isFinite(n))).slice(0, 6);
        if (!issues.length) continue;
        all.push({ scenario: scn, shot, overlay: shot.replace(/\.png$/, '-markup.png'), issues });
        log('markup', `${scn}/${shot}: ${issues.length} notes (${issues.filter(x => x.exact).length} on measured elements)`);
      }
    }
    fs.writeFileSync(path.join(RUN, 'markup.json'), JSON.stringify(all, null, 2));
    if (!all.length) return;
    // Draw each overlay in the sandbox's browser: the picture, numbered boxes and a legend, one PNG per screenshot.
    // The renderer gets its own folder and a pinned Playwright: inside the app's folder the image never loaded.
    const id = state.sandbox.id, html = path.join(os.tmpdir(), `qe-markup-${SHA.slice(0, 7)}`);
    fs.rmSync(html, { recursive: true, force: true }); fs.mkdirSync(html);
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const COLOR = { bug: '#d1242f', copy: '#d1242f', design: '#b35900' };
    for (const a of all) {
      const pic = `${a.scenario}--${a.shot}`;
      fs.copyFileSync(path.join(root, a.scenario, a.shot), path.join(html, pic));
      const placed = [];
      const boxes = a.issues.map((x, i) => {
        const [x0, y0, x1, y1] = x.box, c = COLOR[x.kind] || COLOR.design;
        // Two notes on one element would put their badges on the same spot; stack the later one below.
        let bx = x1 + 10, by = Math.round((y0 + y1) / 2) - 19;
        while (placed.some(([px, py]) => Math.abs(px - bx) < 42 && Math.abs(py - by) < 42)) by += 44;
        placed.push([bx, by]);
        return `<div style="position:absolute;left:${x0 - 5}px;top:${y0 - 5}px;width:${x1 - x0 + 10}px;height:${y1 - y0 + 10}px;border:4px solid ${c};border-radius:8px;box-sizing:border-box"></div><div style="position:absolute;left:${bx}px;top:${by}px;width:38px;height:38px;border-radius:19px;background:${c};color:#fff;font:700 24px/38px Inter,Arial,sans-serif;text-align:center">${i + 1}</div>`;
      }).join('');
      const legend = a.issues.map((x, i) => `<div style="display:flex;gap:16px;margin:0 0 18px"><div style="flex:none;width:38px;height:38px;border-radius:19px;background:${COLOR[x.kind] || COLOR.design};color:#fff;font:700 24px/38px Inter,Arial,sans-serif;text-align:center">${i + 1}</div><div style="font:26px/1.45 Inter,Arial,sans-serif;color:#1d2026"><b style="color:${COLOR[x.kind] || COLOR.design}">${esc(x.kind[0].toUpperCase() + x.kind.slice(1))}. ${esc(x.title)}.</b> ${esc(x.detail)}</div></div>`).join('');
      fs.writeFileSync(path.join(html, `${pic}.html`), `<!doctype html><body style="margin:0;background:#fff"><div style="position:relative;display:inline-block"><img src="${pic}" style="display:block">${boxes}</div><div style="padding:32px 40px 16px;border-top:2px solid #d0d4dc">${legend}</div></body>`);
    }
    fs.writeFileSync(path.join(html, 'render.mjs'), `import { chromium } from '@playwright/test';
import fs from 'node:fs';
const dir = process.argv[2]; const b = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.html') && !f.startsWith('.'))) {
  // The page is set inline, with the screenshot as a data URI, so no file:// URL or path rules apply.
  const pic = f.replace(/\\.html$/, ''), data = 'data:image/png;base64,' + fs.readFileSync(dir + '/' + pic).toString('base64');
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await p.setContent(fs.readFileSync(dir + '/' + f, 'utf8').replace('src="' + pic + '"', 'src="' + data + '"'), { waitUntil: 'load' });
  // Wait on the image's own load event: waitForFunction polls on animation frames, which stalled here.
  const w = await p.evaluate(() => { const i = document.querySelector('img'); return i.complete ? i.naturalWidth : new Promise((ok, no) => { i.onload = () => ok(i.naturalWidth); i.onerror = () => no(new Error('image failed to load')); }); });
  await p.setViewportSize({ width: w, height: 800 });
  await p.screenshot({ path: dir + '/' + f.replace(/\\.png\\.html$/, '-markup.png'), fullPage: true }); await p.close();
}
await b.close();\n`);
    const tgz = `${html}.tgz`;
    sh('tar', ['--no-xattrs', '-czf', tgz, '-C', html, '.']);
    sh('boat', ['scp', tgz, `${id}:/home/user/markup.tgz`]);
    const r = bexec(id, `set -o pipefail; rm -rf /home/user/markup && mkdir -p /home/user/markup && cd /home/user/markup && tar -xzf ../markup.tgz && mkdir -p /home/user/qe-render && cd /home/user/qe-render && { [ -d node_modules/@playwright/test ] || { npm init -y >/dev/null && npm i @playwright/test@1.49 >/home/user/markup-render.log 2>&1; }; } && npx playwright install --with-deps chromium >>/home/user/markup-render.log 2>&1 && { free -m; df -h /dev/shm; } >> /home/user/markup-render.log 2>&1 && cp /home/user/markup/render.mjs . && node render.mjs /home/user/markup >> /home/user/markup-render.log 2>&1 && cd /home/user/markup && tar -czf ../markup-out.tgz *-markup.png`, 600);
    if (r.code !== 0) {
      const lg = path.join(RUN, 'evidence', 'markup-render.log');
      try { sh('boat', ['scp', `${id}:/home/user/markup-render.log`, lg]); } catch {}
      throw new Error(`overlay render failed: ${(fs.existsSync(lg) ? fs.readFileSync(lg, 'utf8') : r.out).trim().slice(-400)}`);
    }
    sh('boat', ['scp', `${id}:/home/user/markup-out.tgz`, tgz]);
    const back = `${html}-out`; fs.rmSync(back, { recursive: true, force: true }); fs.mkdirSync(back, { recursive: true }); untar(tgz, back); dropLinks(back);
    for (const a of all) { const f = path.join(back, `${a.scenario}--${a.shot.replace(/\.png$/, '')}-markup.png`); if (fs.existsSync(f)) fs.copyFileSync(f, path.join(root, a.scenario, a.overlay)); }
    log('markup', `${all.length} overlays drawn`);
  },

  async look() {
    // One reviewer per viewport, in parallel. Each sees its screenshots and frames cut from its videos,
    // so motion bugs (layout shift, blocks jumping as they stream in) are visible to a model that reads images.
    const root = path.join(RUN, 'evidence', 'test-results', 'qe');
    const dirs = fs.readdirSync(root);
    const vps = ['mobile', 'tablet', 'desktop'].filter(v => dirs.some(d => d.endsWith('-' + v)));
    const { spawn } = await import('node:child_process');
    await Promise.all(vps.map(vp => new Promise(done => {
      const frames = path.join(RUN, 'frames', vp);
      fs.mkdirSync(frames, { recursive: true });
      for (const d of dirs.filter(x => x.endsWith('-' + vp))) {
        const v = fs.readdirSync(path.join(root, d)).find(f => f.endsWith('.webm'));
        if (v) try { sh('ffmpeg', ['-loglevel', 'error', '-y', ...(UNTRUSTED ? ['-protocol_whitelist', 'file', '-f', 'matroska,webm'] : []), '-i', path.join(root, d, v), '-vf', 'fps=2,scale=640:-1', path.join(frames, `${d.slice(26, 60)}-%03d.png`)]); } catch {}
      }
      const prompt = `You review the ${vp} viewport of ${REPO}#${PR} at ${SHA.slice(0, 7)}. Open with the Read tool every screenshot in ${root}/*-${vp}/attachments/ and the video frames in ${frames}/ (2 per second, in order per test; compare neighbours to see motion). Judge against ${SKILL}/references/playbook-frontend.md steps 6 and 7. Report only what a user at this width would notice: clipped or overlapping text, content that jumps, unreadable contrast, controls out of reach, numbers that disagree, wrong states. Each issue names the file you saw it in.
Write ${RUN}/look-${vp}.json and nothing else: {"viewport":"${vp}","issues":[{"id","screenshot","element","what","grade":"broken|ugly|fragile","cause","suspect_file"}]}`;
      const c = spawn('claude', claudeArgv(prompt, 'Read,Grep,Glob,Write'), { cwd: DIR, env: claudeEnv() });
      let out = ''; c.stdout.on('data', b => out += b); c.on('error', e => { log('look', `${vp}: ${e.message}`); done(); });
      c.on('close', () => { fs.writeFileSync(path.join(RUN, `look-${vp}-agent.json`), out); done(); });
    })));
    const n = vps.map(v => { try { return `${v} ${JSON.parse(fs.readFileSync(path.join(RUN, `look-${v}.json`), 'utf8')).issues.length}`; } catch { return `${v} none`; } });
    log('look', `issues by viewport: ${n.join(', ')}`);
  },

  critique() {
    // A fresh agent looks at every screenshot, as the frontend playbook says. It may add scenarios for what it suspects.
    const prompt = `You are a QE reviewing the evidence of ${REPO}#${PR} at ${SHA.slice(0, 7)}. Round 1 passed every scenario in ${RUN}/plan.json, so look harder.
1. You are the coordinator. Read the viewport reports ${RUN}/look-*.json. Keep an issue only if two viewports report it, or you open its screenshot and confirm it yourself; drop the rest as false positives and count them. Also open any screenshot a scenario relies on that no report mentions. Judge each against ${SKILL}/references/playbook-frontend.md step 6 (critique) and step 7 (what counts). Note where a screenshot does not show what its scenario claims to check.
2. Read ${RUN}/plan.json, the fail-first result ${JSON.stringify(state.failfirst || {})} (a scenario that passes on base proves nothing about the change) and the diff ${RUN}/diff.patch.
3. Hunt for real bugs the plan missed: worst-case data from the break-ui catalog, layout shift while blocks stream in, numbers that disagree between tile, sentence and table, keyboard and screen reader paths, a narrow phone at 320 px, stored answers from older versions.
Write two files and nothing else:
- ${RUN}/critique.json: {"dropped_false_positives":0,"ux":[{"id":"U1","screenshot","element","heuristic","grade":"broken|ugly|fragile","cause","fix"}],"weak":[{"id":"S5","why"}],"suspects":[{"id":"Q1","behavior","why","file","line"}]}
- ${DIR}/e2e/yolo-merge-qe-round2.spec.ts: one Playwright test per suspect, titled "Q<n>: <behavior>", in the style of e2e/yolo-merge-qe.spec.ts (reuse its helpers by copying them, do not import that file). Each asserts the correct behavior from a source (docs, spec, the PR's own tests or plain user expectation stated in the test), takes element screenshots with locator.screenshot() of the exact thing under test, and attaches them. A suspect is worth a test only if a user would notice it.`;
    log('critique', 'QE agent reviewing every screenshot');
    const r = claude(prompt, 'Read,Grep,Glob,Write,Bash(git log:*),Bash(git blame:*),Bash(git show:*)', 2_400_000);
    fs.writeFileSync(path.join(RUN, 'critique-agent.json'), r.stdout || r.stderr || '');
    saveSpecs();
    const c = JSON.parse(fs.readFileSync(path.join(RUN, 'critique.json'), 'utf8'));
    log('critique', `${c.ux.length} UX issues, ${c.weak.length} weak checks, ${c.suspects.length} suspects`);
  },

  confirm() {
    // No model grades its own work. Claude wrote the tests and graded them, so each product defect goes blind to a
    // reviewer from another family (the cross-review script: Gemini through agy, or Codex). It gets evidence paths and
    // the code, never Claude's verdict. A bug is posted only when both families agree.
    if (UNTRUSTED) { log('confirm', 'not run on an untrusted pull request: bugs stay single-family'); return; }
    const gpath = path.join(RUN, 'grades.json');
    const grades = JSON.parse(fs.readFileSync(gpath, 'utf8'));
    // Any command that takes <prompt-file> <out-file> and asks a model from another family. Exit 2 means none answered.
    const xr = args.crossreview || process.env.YOLO_MERGE_CROSS_REVIEW;
    if (!xr) { log('confirm', 'no cross-review command set (--crossreview or YOLO_MERGE_CROSS_REVIEW): bugs stay single-family'); return; }
    let changed = 0;
    for (const g of grades.filter(x => x.class === 'product defect')) {
      const shots = JSON.parse(fs.readFileSync(path.join(RUN, 'results.json'), 'utf8'))
        .filter(r => r.title.startsWith(g.id + ':')).flatMap(r => r.attachments.filter(a => a.type === 'image/png').map(a => path.join(RUN, 'evidence', a.path)))
        .filter(p => !UNTRUSTED || p.startsWith(path.join(RUN, 'evidence') + path.sep)); // untrusted: a result row from the sandbox cannot point the reviewer outside the evidence
      const pf = path.join(RUN, `confirm-${g.id}.md`), of = path.join(RUN, `confirm-${g.id}.out.md`);
      fs.writeFileSync(pf, `Blind check of one test failure in ${DIR} (read only). Do not trust any earlier verdict; there is none here.
Test: ${runnerRows().some(r => r.id === g.id) ? `scenario ${g.id}, a natural-language case that an external runner drove in a browser. Its steps and expected results are in ${RUN}/evidence/runner/${g.id}/inputs/flow.json.` : `scenario ${g.id} in ${DIR}/e2e/ (search for "${g.id}:").`} Its failing run left these screenshots: ${shots.slice(0, 6).join(', ')}.
The code under test is around ${g.file}:${g.line}. The plan entry is in ${RUN}/plan.json.
Question: is this a real defect in the application, or is the test or its expectation wrong? Read the test, the code and its git history, and look at the screenshots.
Answer with exactly one line first: "VERDICT: product defect" or "VERDICT: test defect" or "VERDICT: unsure", then at most five lines of reasons with file:line.`);
      const r = spawnSync('bash', [xr, pf, of], { encoding: 'utf8', timeout: 1_500_000, env: childEnv() });
      const out = fs.existsSync(of) ? fs.readFileSync(of, 'utf8') : '';
      const v = (/VERDICT:\s*(product defect|test defect|unsure)/i.exec(out) || [])[1] || (r.status === 2 ? 'no reviewer' : 'unsure');
      g.second_opinion = { reviewer: (/^REVIEWER:\s*(.+)$/m.exec(out) || [])[1] || 'none', verdict: v.toLowerCase() };
      if (g.second_opinion.verdict !== 'product defect') { g.class = 'needs confirmation'; g.actual = `${g.actual} (second reviewer: ${g.second_opinion.verdict})`; changed++; }
      log('confirm', `${g.id}: ${g.second_opinion.reviewer} says ${g.second_opinion.verdict}`);
    }
    fs.writeFileSync(gpath, JSON.stringify(grades, null, 2));
    log('confirm', `${changed} defect(s) moved to needs confirmation`);
  },

  async report() {
    if (UNTRUSTED) dropVerdict();
    const { postReport } = await import('./report.mjs');
    const out = await postReport({ RUN, DIR, state, sh, log, verdictDir: VERDICT });
    state.report = out; save(); verdict = true;
  },

  cleanup() {
    if (!state.sandbox || state.sandbox.deleted) return;
    // state.json is a file an agent could have written, and boat delete takes flags and the words current and self.
    // An id may not start with "-", or boat would read it as a flag such as --label (delete every sandbox with that label).
    if (!SANDBOX_ID.test(String(state.sandbox.id)) || ['current', 'self'].includes(state.sandbox.id)) throw new Error('state.json holds a sandbox id that is not a plain id');
    // For debugging a stage in place: QE_KEEP_SANDBOX=1 leaves the sandbox up. Delete it by id when done.
    if (process.env.QE_KEEP_SANDBOX === '1') { log('cleanup', `kept ${state.sandbox.id} (QE_KEEP_SANDBOX=1); delete it with boat delete ${state.sandbox.id} --yes`); return; }
    let usage = ''; try { usage = boat('usage', state.sandbox.id); } catch {}
    sh('boat', ['delete', state.sandbox.id, '--yes', '--json']);
    Object.assign(state.sandbox, { deleted: new Date().toISOString(), usage: usage.slice(0, 400) });
    log('cleanup', `deleted ${state.sandbox.id}`);
  },
};

// ---- the factory: stages come from factory.yml next to this file, then the repo's .yolo-merge/factory.yml.
function readFactory(file) {
  // A small YAML subset, strict on purpose: top-level "key: value" at column 0, inline lists [a, b],
  // and "stages:" as items "  - id: x" with keys at exactly four spaces. Anything else is an error.
  const out = { stages: [] }; let cur = null, inStages = false;
  const unq = v => (/^(['"]).*\1$/.test(v) ? v.slice(1, -1) : v);
  const val = v => {
    v = v.trim();
    if (v.startsWith('[')) { if (!v.endsWith(']') || /[\[\]]/.test(v.slice(1, -1))) throw new Error(`bad list: ${v}`); return v.slice(1, -1).split(',').map(x => unq(x.trim())).filter(Boolean); }
    if (v === 'true') return true; if (v === 'false') return false;
    return unq(v);
  };
  const stripComment = l => { let q = null; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === q) q = null; } else if (ch === '"' || ch === "'") q = ch; else if (ch === '#' && (i === 0 || /\s/.test(l[i - 1]))) return l.slice(0, i); } return l; };
  fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n').split('\n').forEach((raw, i) => {
    const bad = () => { throw new Error(`${file}:${i + 1}: not in the factory format: ${raw.trim()}`); };
    if (/^\s*\t/.test(raw)) bad();
    const line = stripComment(raw).replace(/\s+$/, '');
    if (!line.trim()) return;
    let m;
    if ((m = /^([a-z_]+):(?:\s+(.*))?$/.exec(line))) { inStages = m[1] === 'stages'; cur = null; if (!inStages) out[m[1]] = val(m[2] || ''); else if (m[2]) bad(); return; }
    if (inStages && (m = /^  - ([a-z_]+):\s+(.+)$/.exec(line))) { cur = { [m[1]]: val(m[2]) }; out.stages.push(cur); return; }
    if (inStages && cur && (m = /^    ([a-z_]+):\s+(.+)$/.exec(line))) { cur[m[1]] = val(m[2]); return; }
    bad();
  });
  return out;
}
const ONE_OF = { on_fail: ['stop', 'continue'], track: ['stable', 'experimental'], reuse: ['plan', 'full'] };
const UNTRUSTED_OFF = ['markup', 'confirm'];
const isList = (v, where) => { if (!Array.isArray(v)) throw new Error(`${where} must be a list like [a, b]`); return v; };
function loadFactory() {
  const base = readFactory(path.join(path.dirname(new URL(import.meta.url).pathname), 'factory.yml'));
  const repoFile = path.join(DIR, '.yolo-merge', 'factory.yml');
  const f = { ...base, stages: base.stages.map(x => ({ ...x })), source: 'base' };
  if (fs.existsSync(repoFile)) {
    const r = readFactory(UNTRUSTED ? inRepo(repoFile) : repoFile);
    for (const k of Object.keys(r)) if (!['extends', 'track', 'skip', 'writes', 'stages'].includes(k)) throw new Error(`${repoFile}: a repo factory cannot set ${k}`);
    if (r.extends && r.extends !== base.name) throw new Error(`${repoFile} extends ${r.extends}, but this runner is ${base.name}`);
    if ('track' in r && allowed('track')) f.track = r.track;
    if ('writes' in r) { for (const w of isList(r.writes, `${repoFile}: writes`)) if (!base.writes.includes(w)) throw new Error(`${repoFile}: writes names ${w}, which the base factory does not allow`); f.writes = f.writes.filter(w => r.writes.includes(w)); }
    for (const sk of 'skip' in r ? isList(r.skip, `${repoFile}: skip`) : []) {
      const t = f.stages.find(x => x.id === sk);
      if (!t) throw new Error(`${repoFile}: skip names no stage: ${sk}`);
      if (t.always || (UNTRUSTED && sk === 'report')) throw new Error(`${repoFile}: ${sk} always runs and cannot be skipped`);
      f.stages = f.stages.filter(x => x.id !== sk);
    }
    for (const o of r.stages) {
      const t = f.stages.find(x => x.id === o.id);
      if (!t) throw new Error(`${repoFile}: stage ${o.id} is not in ${base.name}; a repo factory cannot add code`);
      for (const k of Object.keys(o)) if (!['id', 'on_fail', 'track', 'does', 'reuse'].includes(k)) throw new Error(`${repoFile}: stage ${o.id} cannot set ${k}`);
      if ('track' in o && !allowed('track')) delete o.track; // untrusted: a repo cannot switch an experimental stage on either
      if (t.always && ('track' in o || 'on_fail' in o || 'reuse' in o)) throw new Error(`${repoFile}: ${o.id} always runs; its track, on_fail and reuse are fixed`);
      Object.assign(t, o);
    }
    f.source = 'base + repo';
  }
  // QE_SKIP is process env, applied after the repo file, so a repo cannot turn a skipped stage back on.
  // cleanup and report never skip this way. The stage stays in the list, marked, so `show` still prints it.
  for (const id of String(process.env.QE_SKIP || '').split(',').map(v => v.trim()).filter(Boolean)) {
    const b = base.stages.find(x => x.id === id);
    if (!b) throw new Error(`QE_SKIP names no stage: ${id}`);
    if (b.always || ['cleanup', 'report'].includes(id)) { console.log(`QE_SKIP: ${id} always runs, so it is not skipped`); continue; }
    for (const x of f.stages) if (x.id === id) x.skipped = 'QE_SKIP';
  }
  // Untrusted: markup runs an image-model command with its permission checks off, and confirm runs a script with bash. Both read
  // text the pull request controls and start with the runner's real HOME. QE_SKIP is not the guard here, because a run without it
  // would still reach them.
  if (UNTRUSTED) for (const x of f.stages) if (UNTRUSTED_OFF.includes(x.run || x.id)) x.skipped = x.skipped || 'QE_UNTRUSTED';
  if (args.track) f.track = args.track;
  if (!ONE_OF.track.includes(f.track)) throw new Error(`track must be stable or experimental, not ${f.track}`);
  for (const x of f.stages) {
    x.run = x.run || x.id;
    if (!Object.hasOwn(stages, x.run)) throw new Error(`stage ${x.id} runs ${x.run}, which run.mjs does not have`);
    for (const [k, ok] of Object.entries(ONE_OF)) if (k in x && !ok.includes(x[k])) throw new Error(`stage ${x.id}: ${k} must be ${ok.join(' or ')}, not ${x[k]}`);
  }
  return f;
}
const factory = loadFactory();
state.writes = factory.writes;
const plan = factory.stages.filter(x => !x.skipped && (x.always || (x.track || 'stable') === 'stable' || factory.track === 'experimental'));
const picked = STAGE === 'all' || STAGE === 'show' ? plan : STAGE.split(',').map(id => factory.stages.find(x => x.id === id) || (() => { throw new Error(`no stage ${id} in the factory`); })());
// A hand-picked list still ends with the always stages, so a stop never leaves a sandbox running.
const todo = [...picked, ...factory.stages.filter(x => x.always && !picked.includes(x))];
if (args.dry !== undefined || STAGE === 'show') {
  console.log(`${factory.name} v${factory.version} (${factory.source}), track ${factory.track}, writes ${factory.writes.join(', ')}`);
  for (const x of factory.stages) console.log(`${plan.includes(x) ? '  run ' : '  skip'} ${x.id.padEnd(10)} ${x.run !== x.id ? `(${x.run}) ` : ''}on_fail=${x.on_fail || 'stop'}${x.always ? ' always' : ''}${x.reuse ? ` reuse=${x.reuse}` : ''}${x.track === 'experimental' ? ' experimental' : ''}${x.skipped ? ` skipped by ${x.skipped}` : ''}  ${x.does || ''}`);
  process.exit(0);
}
for (const x of factory.stages.filter(y => y.skipped)) log(x.id, `skipped by ${x.skipped}`);
let stopped = null, reportDone = false;
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => {
  log('factory', `${sig}: cleaning up`);
  try { for (const x of factory.stages.filter(y => y.always)) { const r = stages[x.run](); if (r && r.then) r.catch(() => {}); } } catch (e) { log('factory', `cleanup failed: ${e.message}`); }
  save(); process.exit(130);
});
for (const x of todo) {
  if (x.skipped || (stopped && !x.always)) continue;
  if (STAGE === 'all' && state.reuse && x.reuse && !x.always && (state.reuse.level === 'full' || x.reuse === 'plan')) { log(x.id, `skipped: reused from run ${state.reuse.from}`); continue; }
  try { await stages[x.run](); state.stages[x.id] = new Date().toISOString(); save(); if (x.run === 'report') reportDone = true; }
  catch (e) {
    log(x.id, `failed: ${String(e.message).slice(0, 400)}`); save();
    if ((x.on_fail || 'stop') === 'continue') continue;
    if (!stopped) { stopped = x.id; state.stopReason = String(e.message).slice(0, 400); }
  }
}
// A stop before the report stage still tells the PR what was planned and why nothing ran.
// A preview only writes files, so it also covers a failed report stage, but never replaces a finished report
// (a cleanup that fails after the report must not turn the real verdict into "planned, not run").
if (stopped && STAGE === 'all' && (PREVIEW ? !reportDone : stopped !== 'report')) {
  try { if (UNTRUSTED) dropVerdict(); const { postBlocked } = await import('./report.mjs'); await postBlocked({ RUN, state, stage: stopped, reason: state.stopReason, log, verdictDir: VERDICT }); verdict = true; }
  catch (e) { log('report', `blocked report failed: ${e.message}`); if (UNTRUSTED) dropVerdict(); }
}
if (stopped) { log('factory', `stopped at ${stopped}`); process.exit(1); }
