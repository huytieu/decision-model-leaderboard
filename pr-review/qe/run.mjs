#!/usr/bin/env node
// yolo-merge QE run: closes the loop on one pull request.
//   detect  route the change and save the diff            (path rules, no model)
//   plan    a QE agent writes plan.json and a test file    (Claude Code, headless, yolo-merge skill)
//   env     start a cloud sandbox with the PR head built   (boat; any sandbox with exec and copy works)
//   run     run the plan's tests in the sandbox, video and trace on
//   collect copy results and evidence back
//   grade   a QE agent sorts every failure from its evidence
//   report  push evidence to a branch and post a "yolo-merge QE" check run with the app
//   cleanup delete the sandbox
// Usage: node pr-review/qe/run.mjs <stage|all> --repo owner/name --pr N --dir <worktree at PR head>
'use strict';
import { execFileSync, spawnSync } from 'node:child_process';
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
// .yolo-merge/env.yml in the repo under test: flat `key: value` lines (setup, build, check, start, port, secrets).
// Flags on the command line win, so a first run works before the file exists.
const ENV_FILE = [path.join(DIR, '.yolo-merge', 'env.yml'), path.join(DIR, '.yolo-merge', 'runs', execFileSync('git', ['-C', DIR, 'rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim(), 'runbook', 'env.yml')].find(f => fs.existsSync(f));
if (ENV_FILE) for (const line of fs.readFileSync(ENV_FILE, 'utf8').split('\n')) {
  const m = /^([a-z_]+):\s*(.+?)\s*(#.*)?$/.exec(line);
  if (m && !(m[1] in args)) args[m[1]] = /^(none|n\/a|-|\[\])$/i.test(m[2]) ? '' : m[2].replace(/^(['"])(.*)\1$/, '$2');
}
// Viewports come from the runbook (env.yml "viewports:"), which cites what the product supports.
// The repo's own Playwright projects always run; a size is added only when the product claims it and no project covers it.
const DEVICE = { phone: "devices['Pixel 7']", tablet: "devices['iPad Mini']", laptop: "devices['Desktop Chrome']" };
function extraProjects() {
  const want = String(args.viewports || '').split(/[,\s]+/).filter(v => DEVICE[v]);
  const have = String(args.covered || 'phone,laptop').split(',');
  return want.filter(v => !have.includes(v)).map(v => `, { name: '${v}', use: { ...${DEVICE[v]}, browserName: 'chromium' } }`).join('');
}
const SKILL = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../plugins-src/yolo-merge/skills/yolo-merge');
const sh = (cmd, a, o = {}) => execFileSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 28, ...o });
const SHA = sh('git', ['-C', DIR, 'rev-parse', 'HEAD']).trim();
const RUN = path.join(DIR, '.yolo-merge', 'runs', SHA.slice(0, 7));
fs.mkdirSync(path.join(RUN, 'evidence'), { recursive: true });
const STATE = path.join(RUN, 'state.json');
const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : { repo: REPO, pr: +PR, sha: SHA, stages: {} };
const save = () => fs.writeFileSync(STATE, JSON.stringify(state, null, 2));
const readPlan = () => { try { return JSON.parse(fs.readFileSync(path.join(RUN, 'plan.json'), 'utf8')); } catch { return {}; } };
const saveSpecs = () => { fs.mkdirSync(path.join(RUN, 'specs'), { recursive: true }); for (const f of readPlan().test_files || []) if (fs.existsSync(path.join(DIR, f))) fs.cpSync(path.join(DIR, f), path.join(RUN, 'specs', 'files', f)); for (const f of ['yolo-merge-qe.spec.ts', 'yolo-merge-qe-round2.spec.ts']) if (fs.existsSync(path.join(DIR, 'e2e', f))) fs.copyFileSync(path.join(DIR, 'e2e', f), path.join(RUN, 'specs', f)); };
const QE_SPECS = () => (fs.existsSync(path.join(DIR, 'e2e')) ? fs.readdirSync(path.join(DIR, 'e2e')).filter(f => /^yolo-merge-qe.*\.spec\.ts$/.test(f)).sort() : []);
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

// ---- sandbox adapter (boat). Every call is JSON in, text out.
const boat = (...a) => sh('boat', [...a, '--json']);
function bexec(id, script, timeout = 590) {
  const out = spawnSync('boat', ['exec', id, '--timeout', String(timeout), '--json', '--', 'bash', '-lc', script], { encoding: 'utf8', maxBuffer: 1 << 28 });
  let j = {}; try { j = JSON.parse(out.stdout); } catch { j = { stdout: out.stdout, stderr: out.stderr, exitCode: out.status }; }
  return { code: j.exitCode ?? j.exit_code ?? out.status, out: (j.stdout || '') + (j.stderr || '') };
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
    const patchId = (spawnSync('git', ['-C', DIR, 'patch-id', '--stable'], { input: diff, encoding: 'utf8' }).stdout || '').split(' ')[0];
    const route = qeRoute(pr.files.map(f => f.path));
    fs.writeFileSync(path.join(RUN, 'pr.json'), JSON.stringify({ ...pr, base }, null, 2));
    Object.assign(state, { title: pr.title, url: pr.url, base, trunk, stack, patch_id: patchId, route: { route: route.route, label: route.label, reason: route.reason, playbook: route.playbook } });
    log('detect', `${route.label} (${route.reason}) · base ${base.slice(0, 7)}${stack.length ? ` · stacked on ${stack.map(x => '#' + x.pr).join(' <- ')}` : ''}`);
    // The same change as an earlier run (a re-push or a restack): same patch and same base reuses everything;
    // same patch on a new base reuses the plan and tests and runs them again.
    const runs = path.join(DIR, '.yolo-merge', 'runs');
    for (const d of fs.existsSync(runs) ? fs.readdirSync(runs) : []) {
      if (d === SHA.slice(0, 7)) continue;
      let old; try { old = JSON.parse(fs.readFileSync(path.join(runs, d, 'state.json'), 'utf8')); } catch { continue; }
      if (old.pr !== +PR || old.patch_id !== patchId || !old.stages || !old.stages.grade) continue;
      const level = old.base === base ? 'full' : 'plan';
      const keep = level === 'full' ? ['plan.json', 'critique.json', 'results.json', 'grades.json', 'specs', 'runbook', 'evidence', 'look-mobile.json', 'look-tablet.json', 'look-desktop.json'] : ['plan.json', 'critique.json', 'specs', 'runbook'];
      for (const f of keep) if (fs.existsSync(path.join(runs, d, f))) fs.cpSync(path.join(runs, d, f), path.join(RUN, f), { recursive: true });
      if (level === 'full') Object.assign(state, { failfirst: old.failfirst, failfirst_error: old.failfirst_error, failfirst_note: old.failfirst_note, sandbox: old.sandbox && { ...old.sandbox, reused: true } });
      if (fs.existsSync(path.join(RUN, 'specs'))) for (const f of fs.readdirSync(path.join(RUN, 'specs'))) fs.copyFileSync(path.join(RUN, 'specs', f), path.join(DIR, 'e2e', f));
      state.reuse = { from: d, level };
      log('detect', `same change as run ${d} (${level === 'full' ? 'same base' : 'new base'}): reusing ${level === 'full' ? 'everything' : 'the plan and tests'}`);
      break;
    }
    // Parent layers' QE tests, from the evidence branch, run again here as regression.
    for (const up of stack) {
      for (const f of ['yolo-merge-qe.spec.ts', 'yolo-merge-qe-round2.spec.ts']) {
        const r = spawnSync('git', ['-C', DIR, 'show', `origin/yolo-merge-qe:pr-${up.pr}/${up.head.slice(0, 7)}/specs/${f}`], { encoding: 'utf8' });
        if (r.status === 0) { fs.writeFileSync(path.join(DIR, 'e2e', f.replace('yolo-merge-qe', `yolo-merge-qe-parent${up.pr}`)), r.stdout); log('detect', `parent #${up.pr}: ${f} added as regression`); }
      }
    }
  },

  plan() {
    const prompt = `You are the QE for ${REPO} pull request #${PR} ("${state.title}"), head ${SHA.slice(0, 7)}, base ${state.base.slice(0, 7)}.
The route is ${state.route.label} (${state.route.reason}).
Follow the yolo-merge skill in ${SKILL}: read references/qe-playbook.md, references/routing.md and references/${state.route.playbook}.md (for full flow also playbook-frontend.md and playbook-backend.md).
The diff is ${RUN}/diff.patch. Read the changed code, its tests and the history of the lines you suspect.
${args.related ? `This PR is one part of a change that spans other pull requests: ${args.related}. Read them with gh pr view and gh pr diff. Test the contract between this PR and those parts (field names, shapes, states, what happens when the other part is not deployed yet), and say in not_tested what needs the other parts running together.\n` : ''}
Write two files and nothing else:
1. ${RUN}/plan.json: {"route","route_reason","behaviors":[{"id":"B1","behavior","files":[...]}],"scenarios":[...]} with 8 to 14 scenarios in the plan.json shape of the playbook. Every scenario has id, behavior, area, hotspot, technique, level, steps, check, source and status "planned". Aim at what the pull request's own tests do not already prove: worst-case data, empty and error states, narrow screens, keyboard use, old stored data, API edge cases.
${args.level === 'self-contained' ? `2. Tests in the repo's own test runner that run inside one Linux sandbox holding only this repo. The deployed platform is not there: mock every other service at the network or module boundary. UI: component or unit tests with the runner the repo already uses (Vitest, Jest), rendering the real components with mocked API replies. Java: unit or service tests with JUnit and the repo's existing test setup; use a database only if the repo's tests already start one. Put the tests where the repo keeps its tests, in new files whose names contain "yolo-merge-qe". Name each test exactly "<id>: <behavior>" (the id first; describe blocks may wrap it). Every test asserts something exact.
Add to plan.json: "level" (component, unit or service), "test_files" (repo-relative paths of the files you wrote), and "run_command": one shell command, run from the repo root after setup, that runs only those files and leaves a JUnit XML report in test-results/ (Vitest: --reporter=junit --outputFile=test-results/qe-junit.xml; Jest: jest-junit; Maven: copy target/surefire-reports/*.xml into test-results/). Do not assume any tool the repo does not already have. Scenarios that need the deployed platform, a real sign-in or the other pull requests running go into not_tested with what they need.${args.tools ? ` The sandbox has only: ${args.tools}. Anything else goes into not_tested.` : ''}` : `2. ${DIR}/e2e/yolo-merge-qe.spec.ts: one Playwright test per scenario, titled "<id>: <behavior>". Reuse e2e/helpers.ts and the patterns of the existing e2e specs (demo mode server, in-memory database). Every test asserts something exact, and calls page.screenshot() into test.info().outputPath() after each meaningful step and attaches it with test.info().attach(). API-only scenarios use the request fixture and attach the response body.`}
Do not edit any other file. Do not run anything that changes shared state.`;
    log('plan', 'QE agent planning');
    const r = spawnSync('claude', ['-p', prompt, '--model', args.model || 'sonnet', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Grep,Glob,Write,Bash(git log:*),Bash(git blame:*),Bash(git show:*),Bash(git diff:*),Bash(gh pr view:*),Bash(gh pr diff:*)', '--output-format', 'json'], { cwd: DIR, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1_800_000 });
    fs.writeFileSync(path.join(RUN, 'plan-agent.json'), r.stdout || r.stderr || '');
    const plan = JSON.parse(fs.readFileSync(path.join(RUN, 'plan.json'), 'utf8'));
    if (plan.run_command) { const miss = (plan.test_files || []).filter(f => !fs.existsSync(path.join(DIR, f))); if (!(plan.test_files || []).length || miss.length) throw new Error(`plan agent wrote no test files ${miss.join(', ')}`); }
    else if (!fs.existsSync(path.join(DIR, 'e2e', 'yolo-merge-qe.spec.ts'))) throw new Error('plan agent wrote no spec');
    saveSpecs();
    log('plan', `${plan.scenarios.length} scenarios over ${plan.behaviors.length} behaviors`);
  },

  env() {
    const t0 = Date.now();
    // `boat new --json` prints JSON lines; the sandbox id is on one of them. --sandbox reuses one this run started.
    const id = args.sandbox || boat('new', '--name', `yolo-merge-qe-${REPO.split('/')[1]}-${PR}`, '--ttl', '5400', '--no-env', '--no-snapshots')
      .split('\n').map(l => { try { return JSON.parse(l); } catch { return {}; } }).map(j => j.id || (j.sandbox && j.sandbox.id)).filter(Boolean).pop();
    if (!id) throw new Error('no sandbox id from boat new');
    state.sandbox = { id, started: new Date().toISOString() }; save();
    log('env', `sandbox ${id}`);
    const tar = path.join(os.tmpdir(), `qe-${SHA.slice(0, 7)}.tgz`);
    sh('tar', ['-czf', tar, '--exclude=node_modules', '--exclude=.git', '--exclude=.yolo-merge', '--exclude=test-results', '-C', DIR, '.']);
    sh('boat', ['scp', tar, `${id}:/home/user/app.tgz`]);
    // Private packages: env.yml "node_dirs: [frontend]" installs them here, where the registry auth lives, for Linux
    // and with scripts off, then ships node_modules. The sandbox rebuilds native parts. No token leaves this machine.
    const nodeDirs = args.node_dirs ? String(args.node_dirs).replace(/^\[|\]$/g, '').split(',').map(x => x.trim()).filter(Boolean) : [];
    // GitHub Packages token: ~/.config/yolo-merge/gh-packages-token (read:packages, SSO-authorized). It reaches npm only
    // through the environment, under both names repos use; the userconfig file holds a variable reference, never the value.
    const tokFile = path.join(os.homedir(), '.config', 'yolo-merge', 'gh-packages-token');
    const tok = fs.existsSync(tokFile) ? fs.readFileSync(tokFile, 'utf8').trim() : '';
    const npmrc = path.join(os.tmpdir(), 'yolo-merge-qe-npmrc');
    fs.writeFileSync(npmrc, '@katalon-studio:registry=https://npm.pkg.github.com\n//npm.pkg.github.com/:_authToken=${GH_PKG_TOKEN}\n');
    const npmEnv = { ...process.env, ...(tok ? { GH_PKG_TOKEN: tok, NODE_AUTH_TOKEN: tok } : {}) };
    for (const d of nodeDirs) {
      const t = Date.now();
      sh('npm', ['ci', '--userconfig', npmrc, '--os=linux', '--cpu=x64', '--libc=glibc', '--ignore-scripts', '--no-audit', '--no-fund', ...(args.legacy_peer_deps ? ['--legacy-peer-deps'] : [])], { cwd: path.join(DIR, d), env: npmEnv, stdio: ['ignore', 'pipe', 'pipe'] });
      log('env', `installed ${d} here for linux in ${Math.round((Date.now() - t) / 1000)}s`);
    }
    if (nodeDirs.length) {
      const nm = path.join(os.tmpdir(), `qe-nm-${SHA.slice(0, 7)}.tgz`);
      sh('tar', ['-czf', nm, '-C', DIR, ...nodeDirs.map(d => path.join(d, 'node_modules'))]);
      log('env', `shipping packages (${Math.round(fs.statSync(nm).size / 1e6)} MB)`);
      sh('boat', ['scp', nm, `${id}:/home/user/nm.tgz`], { timeout: 1_800_000 });
    }
    const unpack = 'set -o pipefail; mkdir -p /home/user/app && cd /home/user/app && tar -xzf ../app.tgz' + (nodeDirs.length ? ` && tar -xzf ../nm.tgz && ${nodeDirs.map(d => `(cd ${d} && npm rebuild 2>&1 | tail -2)`).join(' && ')}` : '');
    const install = args.setup || 'npm ci --no-audit --no-fund 2>&1 | tail -3';
    const setup = bexec(id, `${unpack} && cd /home/user/app && (${install}) && npx playwright install --with-deps chromium 2>&1 | tail -1`, 1800);
    fs.writeFileSync(path.join(RUN, 'evidence', 'env-setup.log'), setup.out);
    if (setup.code !== 0) throw new Error('setup failed, see evidence/env-setup.log');
    // The repo's own build for the app under test (qadots: the client bundle), then a pre-test check.
    if (args.build) {
      const b = bexec(id, `set -o pipefail; cd /home/user/app && (${args.build}) 2>&1 | tail -15`, 1800);
      fs.appendFileSync(path.join(RUN, 'evidence', 'env-setup.log'), '\n--- build\n' + b.out);
      if (b.code !== 0) throw new Error('build failed, see evidence/env-setup.log');
    }
    if (args.check) {
      const c = bexec(id, `cd /home/user/app && ${args.check}`);
      fs.appendFileSync(path.join(RUN, 'evidence', 'env-setup.log'), '\n--- pre-test check\n' + c.out);
      if (c.code !== 0) throw new Error('pre-test check failed: every scenario would be blocked, see evidence/env-setup.log');
      log('env', 'pre-test check passed');
    }
    state.sandbox.setup_s = Math.round((Date.now() - t0) / 1000); save();
    log('env', `built in ${state.sandbox.setup_s}s`);
  },

  run() {
    const id = state.sandbox.id;
    const plan = readPlan();
    if (plan.run_command) {
      for (const f of plan.test_files) { bexec(id, `mkdir -p "/home/user/app/${path.dirname(f)}"`); sh('boat', ['scp', path.join(DIR, f), `${id}:/home/user/app/${f}`]); }
      log('run', `running ${plan.test_files.length} test files: ${plan.run_command.slice(0, 120)}`);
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
    const r = bexec(id, 'cd /home/user/app && rm -rf test-results && npx playwright test -c playwright.qe.config.ts 2>&1 | tail -40');
    fs.writeFileSync(path.join(RUN, 'evidence', 'run.log'), r.out);
    log('run', `exit ${r.code}`);
  },

  collect() {
    const id = state.sandbox.id;
    bexec(id, 'cd /home/user/app && tar -czf /home/user/results.tgz test-results');
    const tgz = path.join(RUN, 'results.tgz');
    sh('boat', ['scp', `${id}:/home/user/results.tgz`, tgz]);
    fs.rmSync(path.join(RUN, 'evidence', 'test-results'), { recursive: true, force: true });
    sh('tar', ['-xzf', tgz, '-C', path.join(RUN, 'evidence')]);
    fs.rmSync(tgz);
    log('collect', 'results copied');
  },

  grade() {
    const results = [];
    if (readPlan().run_command) results.push(...parseJUnit(path.join(RUN, 'evidence', 'test-results')));
    else {
    const report = JSON.parse(fs.readFileSync(path.join(RUN, 'evidence', 'test-results', 'qe-report.json'), 'utf8'));
    const walk = s => { for (const sp of s.specs || []) for (const t of sp.tests) for (const r of t.results) results.push({ title: sp.title, project: t.projectName, status: r.status, ms: r.duration, error: r.error && (r.error.message || '').replace(/\u001b\[[0-9;]*m/g, '').slice(0, 1500), attachments: (r.attachments || []).filter(a => a.path).map(a => ({ name: a.name, type: a.contentType, path: a.path.replace(/^.*?test-results\//, 'test-results/') })) }); for (const c of s.suites || []) walk(c); };
    for (const s of report.suites) walk(s);
    }
    if (!results.length) throw new Error('no test results came back; see evidence/run.log');
    fs.writeFileSync(path.join(RUN, 'results.json'), JSON.stringify(results, null, 2));
    const failed = results.filter(r => r.status !== 'passed' && r.status !== 'skipped');
    log('grade', `${results.length} results, ${failed.length} not passed`);
    if (!failed.length) { fs.writeFileSync(path.join(RUN, 'grades.json'), '[]'); return; }
    const prompt = `Grade the failed QE results for ${REPO}#${PR} from evidence only. Results: ${RUN}/results.json (failures have error text and screenshot paths under ${RUN}/evidence/). Plan: ${RUN}/plan.json. Code: this checkout.
For each failed scenario id, decide one class: "product defect" (the change is wrong against the scenario's source), "test defect" (the test or its assertion is wrong), "environment", or "needs confirmation" (no source for the expectation). Look at the screenshot and read the code before you decide. Read git history of the lines: behavior chosen on purpose is needs confirmation.
Write ${RUN}/grades.json: [{"id","class","title","steps":[...],"expected","actual","source","file","line","fix"}]. file and line point at the code that causes a product defect. Write nothing else.`;
    const r = spawnSync('claude', ['-p', prompt, '--model', args.model || 'sonnet', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Grep,Glob,Write,Bash(git log:*),Bash(git blame:*),Bash(git show:*)', '--output-format', 'json'], { cwd: DIR, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1_800_000 });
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
      for (const line of fs.readFileSync(path.join(out, 'env.yml'), 'utf8').split('\n')) { const m = /^([a-z_]+):\s*(.+?)\s*(#.*)?$/.exec(line); if (m && !(m[1] in args)) args[m[1]] = /^(none|n\/a|-|\[\])$/i.test(m[2]) ? '' : m[2].replace(/^(['"])(.*)\1$/, '$2'); }
      state.runbook = { source: 'drafted earlier', dir: out }; log('runbook', 'using the runbook drafted in an earlier run'); return;
    }
    fs.mkdirSync(out, { recursive: true });
    const prompt = `This repository has no yolo-merge QE runbook yet. Draft one from what the repo already says: its README, AGENTS.md, CONTRIBUTING.md, package scripts, Dockerfile, compose file, CI workflows and e2e config. Follow ${SKILL}/references/environment.md for the env.yml keys.
Write two files and nothing else:
1. ${out}/env.yml: flat "key: value" lines: setup (install command), build (what e2e needs built, such as the client bundle), check (a shell command that exits 0 only when the app is ready to test, such as the built page existing or a health URL answering), start, port, secrets (names only, never values), viewports (the sizes the product supports: any of phone, tablet, laptop, with the source after # such as a docs line, CSS breakpoints or the repo's own Playwright projects; a desktop-only product lists laptop only), covered (which of those the repo's Playwright projects already run). One line per key, a comment after # where useful.
2. ${out}/QE.md: a short runbook for testing a pull request in this repo: how the app runs for tests (demo mode, data, mocks), the route for each top folder (frontend, backend, contract, data, config), the critical paths every run covers, known traps, and where evidence goes (.yolo-merge/runs/, ignored by git). Under 80 lines. Plain words.
Known from earlier runs here: ${JSON.stringify(state.learned || [])}`;
    const r = spawnSync('claude', ['-p', prompt, '--model', args.model || 'sonnet', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Grep,Glob,Write', '--output-format', 'json'], { cwd: DIR, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1_200_000 });
    fs.writeFileSync(path.join(RUN, 'runbook-agent.json'), r.stdout || r.stderr || '');
    for (const line of fs.readFileSync(path.join(out, 'env.yml'), 'utf8').split('\n')) {
      const m = /^([a-z_]+):\s*(.+?)\s*(#.*)?$/.exec(line);
      if (m && !(m[1] in args)) args[m[1]] = /^(none|n\/a|-|\[\])$/i.test(m[2]) ? '' : m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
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
    const prep = bexec(id, `rm -rf /home/user/base && mkdir -p /home/user/base && cd /home/user/base && tar -xzf ../base.tgz && cp -r ../app/node_modules . && (${args.build || 'true'}) >/dev/null 2>&1 && ${plan.run_command ? plan.test_files.map(f => `mkdir -p "$(dirname '${f}')" && cp '../app/${f}' '${f}'`).join(' && ') : `cp ../app/playwright.qe.config.ts . && ${specs.map(f => `cp ../app/e2e/${f} e2e/`).join(' && ')}`} && ${args.check || 'true'}`, 1800);
    if (prep.code !== 0) { log('failfirst', 'base did not build; fail-first skipped'); state.failfirst = {}; state.failfirst_error = {}; state.failfirst_note = 'the base commit did not build'; return; }
    const onBase = {}, baseError = {}, notes = [];
    if (plan.run_command) {
      bexec(id, `cd /home/user/base && rm -rf test-results && mkdir -p test-results && (${plan.run_command}) > test-results/run.log 2>&1; tar -czf /home/user/base-results.tgz test-results`, 1800);
      const tgz = path.join(RUN, 'base-results.tgz'), out = path.join(RUN, 'base-results');
      sh('boat', ['scp', `${id}:/home/user/base-results.tgz`, tgz]); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out); sh('tar', ['-xzf', tgz, '-C', out]);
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
    for (const sc of JSON.parse(fs.readFileSync(path.join(RUN, 'plan.json'), 'utf8')).scenarios || []) if (!onBase[sc.id]) onBase[sc.id] = ['load error'];
    state.failfirst = Object.fromEntries(Object.entries(onBase).map(([k, v]) => [k, v.every(x => x === 'passed') ? 'passes on base' : 'fails on base']));
    state.failfirst_error = baseError;
    state.failfirst_note = notes.join('; ');
    const weak = Object.entries(state.failfirst).filter(([, v]) => v === 'passes on base').map(([k]) => k);
    log('failfirst', `${Object.keys(onBase).length} tests on base; also pass on base: ${weak.join(', ') || 'none'}`);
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
        if (v) try { sh('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(root, d, v), '-vf', 'fps=2,scale=640:-1', path.join(frames, `${d.slice(26, 60)}-%03d.png`)]); } catch {}
      }
      const prompt = `You review the ${vp} viewport of ${REPO}#${PR} at ${SHA.slice(0, 7)}. Open with the Read tool every screenshot in ${root}/*-${vp}/attachments/ and the video frames in ${frames}/ (2 per second, in order per test; compare neighbours to see motion). Judge against ${SKILL}/references/playbook-frontend.md steps 6 and 7. Report only what a user at this width would notice: clipped or overlapping text, content that jumps, unreadable contrast, controls out of reach, numbers that disagree, wrong states. Each issue names the file you saw it in.
Write ${RUN}/look-${vp}.json and nothing else: {"viewport":"${vp}","issues":[{"id","screenshot","element","what","grade":"broken|ugly|fragile","cause","suspect_file"}]}`;
      const c = spawn('claude', ['-p', prompt, '--model', args.model || 'sonnet', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Grep,Glob,Write', '--output-format', 'json'], { cwd: DIR });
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
    const r = spawnSync('claude', ['-p', prompt, '--model', args.model || 'sonnet', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Grep,Glob,Write,Bash(git log:*),Bash(git blame:*),Bash(git show:*)', '--output-format', 'json'], { cwd: DIR, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 2_400_000 });
    fs.writeFileSync(path.join(RUN, 'critique-agent.json'), r.stdout || r.stderr || '');
    saveSpecs();
    const c = JSON.parse(fs.readFileSync(path.join(RUN, 'critique.json'), 'utf8'));
    log('critique', `${c.ux.length} UX issues, ${c.weak.length} weak checks, ${c.suspects.length} suspects`);
  },

  confirm() {
    // No model grades its own work. Claude wrote the tests and graded them, so each product defect goes blind to a
    // reviewer from another family (the cross-review script: Gemini through agy, or Codex). It gets evidence paths and
    // the code, never Claude's verdict. A bug is posted only when both families agree.
    const gpath = path.join(RUN, 'grades.json');
    const grades = JSON.parse(fs.readFileSync(gpath, 'utf8'));
    // Any command that takes <prompt-file> <out-file> and asks a model from another family. Exit 2 means none answered.
    const xr = args.crossreview || process.env.YOLO_MERGE_CROSS_REVIEW;
    if (!xr) { log('confirm', 'no cross-review command set (--crossreview or YOLO_MERGE_CROSS_REVIEW): bugs stay single-family'); return; }
    let changed = 0;
    for (const g of grades.filter(x => x.class === 'product defect')) {
      const shots = JSON.parse(fs.readFileSync(path.join(RUN, 'results.json'), 'utf8'))
        .filter(r => r.title.startsWith(g.id + ':')).flatMap(r => r.attachments.filter(a => a.type === 'image/png').map(a => path.join(RUN, 'evidence', a.path)));
      const pf = path.join(RUN, `confirm-${g.id}.md`), of = path.join(RUN, `confirm-${g.id}.out.md`);
      fs.writeFileSync(pf, `Blind check of one test failure in ${DIR} (read only). Do not trust any earlier verdict; there is none here.
Test: scenario ${g.id} in ${DIR}/e2e/ (search for "${g.id}:"). Its failing run left these screenshots: ${shots.slice(0, 6).join(', ')}.
The code under test is around ${g.file}:${g.line}. The plan entry is in ${RUN}/plan.json.
Question: is this a real defect in the application, or is the test or its expectation wrong? Read the test, the code and its git history, and look at the screenshots.
Answer with exactly one line first: "VERDICT: product defect" or "VERDICT: test defect" or "VERDICT: unsure", then at most five lines of reasons with file:line.`);
      const r = spawnSync('bash', [xr, pf, of], { encoding: 'utf8', timeout: 1_500_000 });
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
    const { postReport } = await import('./report.mjs');
    const out = await postReport({ RUN, DIR, state, sh, log });
    state.report = out; save();
  },

  cleanup() {
    if (!state.sandbox || state.sandbox.deleted) return;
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
const isList = (v, where) => { if (!Array.isArray(v)) throw new Error(`${where} must be a list like [a, b]`); return v; };
function loadFactory() {
  const base = readFactory(path.join(path.dirname(new URL(import.meta.url).pathname), 'factory.yml'));
  const repoFile = path.join(DIR, '.yolo-merge', 'factory.yml');
  const f = { ...base, stages: base.stages.map(x => ({ ...x })), source: 'base' };
  if (fs.existsSync(repoFile)) {
    const r = readFactory(repoFile);
    for (const k of Object.keys(r)) if (!['extends', 'track', 'skip', 'writes', 'stages'].includes(k)) throw new Error(`${repoFile}: a repo factory cannot set ${k}`);
    if (r.extends && r.extends !== base.name) throw new Error(`${repoFile} extends ${r.extends}, but this runner is ${base.name}`);
    if ('track' in r) f.track = r.track;
    if ('writes' in r) { for (const w of isList(r.writes, `${repoFile}: writes`)) if (!base.writes.includes(w)) throw new Error(`${repoFile}: writes names ${w}, which the base factory does not allow`); f.writes = f.writes.filter(w => r.writes.includes(w)); }
    for (const sk of 'skip' in r ? isList(r.skip, `${repoFile}: skip`) : []) {
      const t = f.stages.find(x => x.id === sk);
      if (!t) throw new Error(`${repoFile}: skip names no stage: ${sk}`);
      if (t.always) throw new Error(`${repoFile}: ${sk} always runs and cannot be skipped`);
      f.stages = f.stages.filter(x => x.id !== sk);
    }
    for (const o of r.stages) {
      const t = f.stages.find(x => x.id === o.id);
      if (!t) throw new Error(`${repoFile}: stage ${o.id} is not in ${base.name}; a repo factory cannot add code`);
      for (const k of Object.keys(o)) if (!['id', 'on_fail', 'track', 'does', 'reuse'].includes(k)) throw new Error(`${repoFile}: stage ${o.id} cannot set ${k}`);
      if (t.always && ('track' in o || 'on_fail' in o || 'reuse' in o)) throw new Error(`${repoFile}: ${o.id} always runs; its track, on_fail and reuse are fixed`);
      Object.assign(t, o);
    }
    f.source = 'base + repo';
  }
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
const plan = factory.stages.filter(x => x.always || (x.track || 'stable') === 'stable' || factory.track === 'experimental');
const picked = STAGE === 'all' || STAGE === 'show' ? plan : STAGE.split(',').map(id => factory.stages.find(x => x.id === id) || (() => { throw new Error(`no stage ${id} in the factory`); })());
// A hand-picked list still ends with the always stages, so a stop never leaves a sandbox running.
const todo = [...picked, ...factory.stages.filter(x => x.always && !picked.includes(x))];
if (args.dry !== undefined || STAGE === 'show') {
  console.log(`${factory.name} v${factory.version} (${factory.source}), track ${factory.track}, writes ${factory.writes.join(', ')}`);
  for (const x of factory.stages) console.log(`${plan.includes(x) ? '  run ' : '  skip'} ${x.id.padEnd(10)} ${x.run !== x.id ? `(${x.run}) ` : ''}on_fail=${x.on_fail || 'stop'}${x.always ? ' always' : ''}${x.reuse ? ` reuse=${x.reuse}` : ''}${x.track === 'experimental' ? ' experimental' : ''}  ${x.does || ''}`);
  process.exit(0);
}
let stopped = null;
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => {
  log('factory', `${sig}: cleaning up`);
  try { for (const x of factory.stages.filter(y => y.always)) { const r = stages[x.run](); if (r && r.then) r.catch(() => {}); } } catch (e) { log('factory', `cleanup failed: ${e.message}`); }
  save(); process.exit(130);
});
for (const x of todo) {
  if (stopped && !x.always) continue;
  if (STAGE === 'all' && state.reuse && x.reuse && !x.always && (state.reuse.level === 'full' || x.reuse === 'plan')) { log(x.id, `skipped: reused from run ${state.reuse.from}`); continue; }
  try { await stages[x.run](); state.stages[x.id] = new Date().toISOString(); save(); }
  catch (e) {
    log(x.id, `failed: ${String(e.message).slice(0, 400)}`); save();
    if ((x.on_fail || 'stop') === 'continue') continue;
    if (!stopped) { stopped = x.id; state.stopReason = String(e.message).slice(0, 400); }
  }
}
// A stop before the report stage still tells the PR what was planned and why nothing ran.
if (stopped && stopped !== 'report' && STAGE === 'all') {
  try { const { postBlocked } = await import('./report.mjs'); await postBlocked({ RUN, state, stage: stopped, reason: state.stopReason, log }); }
  catch (e) { log('report', `blocked report failed: ${e.message}`); }
}
if (stopped) { log('factory', `stopped at ${stopped}`); process.exit(1); }
