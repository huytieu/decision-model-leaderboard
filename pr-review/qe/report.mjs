// Posts a QE run back to the pull request: evidence on a branch, results as a "yolo-merge QE" check run.
// The app has checks:write only, so the evidence branch is pushed with the caller's own git credentials.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const API = 'https://api.github.com';
// QE_UNTRUSTED=1 is for a runner that holds keys and tests a pull request the owner did not write. It never posts or pushes.
// A preview has no evidence branch to link to. QE_EVIDENCE_URL, such as the CI run's artifact page, stands in for every link.
const mode = () => { const UNTRUSTED = process.env.QE_UNTRUSTED === '1', PREVIEW = !!(process.env.QE_PREVIEW || UNTRUSTED); return { UNTRUSTED, PREVIEW, EVIDENCE_URL: PREVIEW ? process.env.QE_EVIDENCE_URL || '' : '' }; };
// Whether p, after symlinks resolve, is inside root. Names in the sandbox's result files are untrusted.
const inside = (root, p) => { try { const r = fs.realpathSync(root), x = fs.realpathSync(p); return x === r || x.startsWith(r + path.sep); } catch { return false; } };
const ICON = { passed: '✅', failed: '❌', timedOut: '⏱️', interrupted: '⚠️', skipped: '⏭️', 'not tested': '⏭️' };

function appJwt(appId, pem) {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iat: now - 60, exp: now + 540, iss: appId })}`;
  return `${body}.${crypto.createSign('RSA-SHA256').update(body).sign(pem, 'base64url')}`;
}

async function appToken(repo) {
  const app = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config', 'yolo-merge', 'app.json'), 'utf8'));
  const h = { Authorization: `Bearer ${appJwt(app.id, app.pem)}`, Accept: 'application/vnd.github+json', 'User-Agent': 'yolo-merge-qe' };
  const inst = await (await fetch(`${API}/repos/${repo}/installation`, { headers: h })).json();
  if (!inst.id) throw new Error('app is not installed on ' + repo);
  const tok = await (await fetch(`${API}/app/installations/${inst.id}/access_tokens`, { method: 'POST', headers: h })).json();
  return tok.token;
}

// A name from the sandbox's result files or from an agent's file becomes part of a file name here. Untrusted, "../" in it would
// write outside the evidence folder, so a name keeps only safe characters, and a write must land inside the folder.
const safe = t => String(t).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 100);
const within = (dir, f) => path.resolve(dir, f).startsWith(path.resolve(dir) + path.sep);
const scenarioId = title => (/^([SQ]\d+)\b/.exec(title) || [])[1];

// verdictDir: where check-run.md and check-run.json go. run.mjs passes a folder outside the checkout for an untrusted run.
export async function postReport({ RUN, DIR, state, sh, log, verdictDir = RUN }) {
  const { UNTRUSTED, PREVIEW, EVIDENCE_URL } = mode();
  const plan = JSON.parse(fs.readFileSync(path.join(RUN, 'plan.json'), 'utf8'));
  const results = JSON.parse(fs.readFileSync(path.join(RUN, 'results.json'), 'utf8'));
  const grades = JSON.parse(fs.readFileSync(path.join(RUN, 'grades.json'), 'utf8'));
  const sha7 = state.sha.slice(0, 7);

  // 1. Evidence branch: screenshots, a GIF per failing run, traces and the plan.
  const ev = fs.mkdtempSync(path.join(os.tmpdir(), 'qe-ev-'));
  const rel = `pr-${state.pr}/${sha7}`;
  const dst = path.join(ev, rel);
  fs.mkdirSync(dst, { recursive: true });
  const files = {};
  results.forEach((r, i) => {
    const id = scenarioId(r.title) || `R${i}`;
    const key = `${id}-${r.project}`, fkey = safe(key);
    files[key] = { shots: [], gif: null, trace: null };
    for (const a of r.attachments) {
      const src = path.join(RUN, 'evidence', a.path);
      if (!fs.existsSync(src) || (UNTRUSTED && !inside(path.join(RUN, 'evidence'), src))) continue;
      if (a.type === 'image/png') {
        const n = `${fkey}-${files[key].shots.length + 1}.png`;
        if (!within(dst, n)) continue;
        fs.copyFileSync(src, path.join(dst, n)); files[key].shots.push(n);
      } else if (a.type.startsWith('video/') && r.status !== 'passed') {
        const n = `${fkey}.gif`;
        // Untrusted: the file came from the sandbox, so ffmpeg reads it as Matroska or WebM only and opens no network or playlist entry.
        try { sh('ffmpeg', ['-y', '-loglevel', 'error', ...(UNTRUSTED ? ['-protocol_whitelist', 'file', '-f', 'matroska,webm'] : []), '-i', src, '-vf', 'fps=6,scale=480:-1:flags=lanczos', '-t', '30', path.join(dst, n)]); files[key].gif = n; } catch {}
      } else if (a.name === 'trace') {
        const n = `${fkey}-trace.zip`; fs.copyFileSync(src, path.join(dst, n)); files[key].trace = n;
      }
    }
  });
  // Full-app screenshots and their marked-up copies.
  // Untrusted: any agent can write markup.json, so it counts only when the markup stage ran, and every name in it must be plain.
  let markup = []; try { markup = JSON.parse(fs.readFileSync(path.join(RUN, 'markup.json'), 'utf8')); } catch {}
  if (UNTRUSTED) {
    const plain = a => a && [a.scenario, a.shot, a.overlay].every(v => typeof v === 'string') && /^[a-z0-9_-]+$/i.test(a.scenario) && /^[A-Za-z0-9._-]+\.png$/.test(a.shot) && /^[A-Za-z0-9._-]+\.png$/.test(a.overlay) && Array.isArray(a.issues);
    markup = state.stages && state.stages.markup && Array.isArray(markup) ? markup.filter(plain).map(a => ({ ...a, issues: a.issues.filter(x => x && typeof x === 'object').map(x => ({ kind: String(x.kind), title: String(x.title), detail: String(x.detail) })) })) : [];
  }
  const appOut = path.join(RUN, 'evidence', 'fullapp-out');
  for (const a of markup) for (const f of [a.shot, a.overlay]) { const src = path.join(appOut, a.scenario, f), n = `app-${safe(a.scenario)}-${safe(f)}`; if (fs.existsSync(src) && within(dst, n) && (!UNTRUSTED || inside(appOut, src))) fs.copyFileSync(src, path.join(dst, n)); }
  if (fs.existsSync(path.join(RUN, 'specs'))) fs.cpSync(path.join(RUN, 'specs'), path.join(dst, 'specs'), { recursive: true });
  // The natural-language cases, as the external runner got them: the files a QE team takes over.
  let cases = []; try { cases = JSON.parse(fs.readFileSync(path.join(RUN, 'runner-results.json'), 'utf8')); } catch {}
  cases = (Array.isArray(cases) ? cases : []).filter(c => c && /^S\d{1,3}$/.test(String(c.id)) && Array.isArray(c.steps));
  for (const c of cases) { const src = path.join(RUN, 'evidence', 'runner', c.id, 'inputs', 'flow.json'); if (fs.existsSync(src) && (!UNTRUSTED || inside(path.join(RUN, 'evidence'), src))) { fs.mkdirSync(path.join(dst, 'cases'), { recursive: true }); fs.copyFileSync(src, path.join(dst, 'cases', `${c.id}.flow.json`)); c.file = `cases/${c.id}.flow.json`; } }
  for (const f of ['plan.json', 'results.json', 'runner-results.json', 'grades.json', 'critique.json', 'look-mobile.json', 'look-tablet.json', 'look-desktop.json', 'markup.json', 'timeline.jsonl']) if (fs.existsSync(path.join(RUN, f))) fs.copyFileSync(path.join(RUN, f), path.join(dst, f));
  const remote = `https://github.com/${state.repo}.git`;
  const branch = 'yolo-merge-qe';
  // The factory's writes list decides what leaves the machine. QE_PREVIEW=1 or an empty list writes the report locally only.
  const writes = new Set(PREVIEW ? [] : (state.writes || ['check_run', 'evidence_branch']));
  let evSha = 'local', url = EVIDENCE_URL ? () => EVIDENCE_URL : n => `file://${path.join(dst, n)}`;
  const img = n => (evSha === "local" ? url(n) : `${url(n)}?raw=true`);
  // One address cannot serve a picture, so with QE_EVIDENCE_URL a picture becomes a link.
  const embed = (alt, n) => (EVIDENCE_URL ? `[${alt}](${EVIDENCE_URL})` : `![${alt}](${img(n)})`);
  if (writes.has('evidence_branch')) {
  sh('git', ['init', '-q', '-b', branch, ev]);
  let hasBranch = false; try { sh('git', ['-C', ev, 'fetch', '-q', '--depth', '1', remote, branch]); hasBranch = true; } catch {}
  if (hasBranch) sh('git', ['-C', ev, 'reset', '-q', '--soft', 'FETCH_HEAD']);
  sh('git', ['-C', ev, 'add', rel]);
  sh('git', ['-C', ev, '-c', 'user.name=yolo-merge QE', '-c', 'user.email=qe@users.noreply.github.com', 'commit', '-q', '-m', `QE evidence for #${state.pr} at ${sha7}`]);
  sh('git', ['-C', ev, 'push', '-q', remote, `HEAD:refs/heads/${branch}`]);
  evSha = sh('git', ['-C', ev, 'rev-parse', 'HEAD']).trim();
  url = n => `https://github.com/${state.repo}/blob/${evSha}/${rel}/${n}`;

  log('report', `evidence pushed to ${branch} at ${evSha.slice(0, 7)}`);
  }

  // 2. Check run text.
  const byId = {};
  for (const r of results) { const id = scenarioId(r.title); if (id) (byId[id] = byId[id] || []).push(r); }
  const statusOf = id => { const rs = (byId[id] || []).filter(r => r.status !== 'skipped'); if (!rs.length) return (byId[id] || []).length ? 'skipped' : 'not tested'; return rs.every(r => r.status === 'passed') ? 'passed' : (rs.find(r => r.status !== 'passed').status); };
  const defects = grades.filter(g => g.class === 'product defect');
  const testDefects = grades.filter(g => g.class === 'test defect');
  const confirm = grades.filter(g => g.class === 'needs confirmation' || g.class === 'environment');
  // A real bug that also fails on the base commit: reported in full, never counted against this merge.
  const preExisting = grades.filter(g => g.class === 'pre-existing defect');
  let crit = { suspects: [] }; try { crit = JSON.parse(fs.readFileSync(path.join(RUN, 'critique.json'), 'utf8')); } catch {}
  const viewports = [...new Set(results.map(r => r.project))];
  const passed = plan.scenarios.filter(s => statusOf(s.id) === 'passed');
  const proved = plan.behaviors.filter(b => plan.scenarios.some(s => s.behavior === b.id || s.behavior === b.behavior || (s.behaviors || []).includes(b.id)) );

  const total = plan.scenarios.length + (crit.suspects || []).length;
  const ok = plan.scenarios.filter(x => statusOf(x.id) === 'passed').length + (crit.suspects || []).filter(x => statusOf(x.id) === 'passed').length;
  const open = [...plan.scenarios, ...(crit.suspects || [])].filter(x => ['skipped', 'not tested'].includes(statusOf(x.id))).length;
  const count = `${ok}/${total} checks passed${open && open < total ? ` · ${open} not tested` : ''}`, onBase = `${preExisting.length} bug${preExisting.length > 1 ? 's' : ''} already on the base branch`;
  // "No bugs" needs at least one check that passed. A run that proved nothing never reads as a clean one.
  const title = defects.length ? `${defects.length} bug${defects.length > 1 ? 's' : ''} from this PR · ${count}`
    : preExisting.length ? `${ok ? 'No bugs from this PR · ' : ''}${onBase} · ${count}`
    : ok ? `No bugs found · ${count}`
    : open === total ? `Nothing tested · 0/${total} checks ran to a result` : `No check passed · ${count}`;
  const L = [];
  L.push(`**Route:** ${state.route.label} (${state.route.reason}) · **Head:** \`${sha7}\` · **Environment:** cloud sandbox, built from the PR head in ${state.sandbox.setup_s}s`);
  L.push('');
  L.push(`| Bugs from this PR | Already on base | Passed | Test defects | Needs confirmation | Not tested |`);
  L.push(`|---|---|---|---|---|---|`);
  L.push(`| **${defects.length}** | ${preExisting.length} | ${ok}/${total} | ${testDefects.length} | ${confirm.length} | ${open} |`);
  L.push('');
  const ff = state.failfirst || {};
  L.push(`**Sizes:** ${viewports.filter(v => v !== 'runner').join(', ') || 'none'}${cases.length ? ` · **Natural-language cases:** ${cases.filter(c => c.result === 'FLOW_PASSED').length}/${cases.length} passed in an external runner` : ''} · **Fail-first:** ${Object.values(ff).filter(v => v !== 'passes on base').length}/${Object.keys(ff).length} scenarios fail on the base commit${state.failfirst_note ? ` (${state.failfirst_note})` : ''}${defects.length ? ` · **Second opinion:** ${defects.every(g => g.second_opinion) ? 'every bug re-checked blind by a model from another family' : 'none, so these bugs come from one model family'}` : ''}`);
  L.push('');
  const bug = d => {
      const f = Object.entries(files).find(([k]) => k.startsWith(d.id + '-') && (files[k].gif || files[k].shots.length));
      L.push(`### ${d.id}: ${d.title}`);
      L.push(`**Where:** \`${d.file}:${d.line}\``);
      L.push('');
      L.push('**Steps**'); d.steps.forEach((s, i) => L.push(`${i + 1}. ${s}`));
      L.push('');
      L.push(`**Expected:** ${d.expected}  `);
      L.push(`**Actual:** ${d.actual}  `);
      L.push(`**Source of the expectation:** ${d.source}`);
      if (d.fix) L.push(`**Likely fix:** ${d.fix}`);
      if (f) {
        const [, e] = f;
        L.push('');
        if (e.gif) L.push(embed(`${d.id} recording`, e.gif));
        else L.push(embed(`${d.id} screenshot`, e.shots[e.shots.length - 1]));
        L.push(`[All screenshots](${url('')}) · ${e.trace ? `[Trace](${url(e.trace)}) (open with \`npx playwright show-trace\`)` : ''}`);
      }
      if (d.second_opinion) L.push(`**Second opinion:** ${d.second_opinion.reviewer} says ${d.second_opinion.verdict}`);
      if (d.base) L.push(`**On the base commit:** ${d.base}`);
      L.push('');
  };
  if (defects.length) { L.push('## Bugs this PR adds'); defects.forEach(bug); }
  if (preExisting.length) { L.push('## Bugs already on the base branch'); L.push('Real bugs in code this PR touches. The same test fails on the base commit, so they do not block this merge.'); L.push(''); preExisting.forEach(bug); }
  const appChecks = Object.keys(state.fullapp || {}).map(scn => { try { return [scn, JSON.parse(fs.readFileSync(path.join(RUN, 'evidence', 'fullapp-out', scn, 'checks.json'), 'utf8')).checks || []]; } catch { return [scn, []]; } });
  if (markup.some(a => a.issues.length) || appChecks.some(([, c]) => c.some(x => !x.pass)) || Object.values(state.fullapp || {}).some(v => v.exit !== 0)) {
    L.push('## In the running app');
    L.push(`The whole product ran in the sandbox with mocked backends (${Object.entries(state.fullapp || {}).map(([k, v]) => `${k}: ${v.exit === 0 ? 'ran' : 'driver failed'}`).join(', ')}). The driver's own checks are exact; the notes on the screenshots come from a model that reads images and are not graded results.`);
    L.push('');
    for (const [scn, c] of appChecks) {
      const bad = c.filter(x => !x.pass);
      if (bad.length) L.push(`**${scn} checks that failed:** ${bad.map(x => `\`${x.id}\``).join(', ')}`, '');
    }
    for (const a of markup.filter(x => x.issues.length)) {
      L.push(`**${a.scenario}** · ${a.shot}`);
      a.issues.forEach((x, i) => L.push(`${i + 1}. **${x.kind}: ${x.title}.** ${x.detail}`));
      const pic = fs.existsSync(path.join(dst, `app-${safe(a.scenario)}-${safe(a.overlay)}`)) ? a.overlay : a.shot;
      L.push('', embed(`${a.scenario} marked up`, `app-${safe(a.scenario)}-${safe(pic)}`), '');
    }
  }
  if (cases.length) {
    // One line of text per step, so the case reads the way a tester would run it by hand.
    const one = t => String(t).replace(/\s+/g, ' ').replace(/[|<>]/g, ' ').slice(0, 300);
    const WORD = { FLOW_PASSED: 'passed', FLOW_FAILED: 'failed', FLOW_BLOCKED: 'blocked', FLOW_UNVERIFIED: 'unverified', TIMED_OUT: 'timed out', NO_RESULT: 'no result' };
    L.push('## Cases for QE');
    L.push('Natural-language cases that an external runner drove in a real browser against this build. Each one is a file a QE team can keep and run again. The runner judges its own steps, so a failed case counts as a bug only after the grading above.');
    L.push('');
    for (const c of cases) {
      L.push(`**${c.id}: ${one(c.behavior)}** · ${WORD[c.result] || 'no result'}${c.file ? ` · [case file](${url(c.file)})` : ''}`);
      L.push('');
      L.push('| # | Step | Expected | Result |', '|---|---|---|---|');
      c.steps.slice(0, 12).forEach((x, i) => L.push(`| ${i + 1} | ${one(x.name)} | ${one(x.expected)} | ${one(x.outcome)}${x.outcome !== 'passed' && x.reason ? `: ${one(x.reason)}` : ''} |`));
      L.push('');
    }
  }
  // ---- Coverage as a text UI. People read the panel; agents read the fixed words (PASS FAIL SKIP) or the JSON block.
  const checks = [
    ...plan.scenarios.map(x => ({ id: x.id, round: 1, behavior: String(x.behavior) })),
    ...(crit.suspects || []).map(x => ({ id: x.id, round: 2, behavior: String(x.behavior) })),
  ];
  const cell = (id, vp) => { const rs = (byId[id] || []).filter(r => r.project === vp); if (!rs.length) return '-'; if (rs.every(r => r.status === 'skipped')) return 'SKIP'; return rs.every(r => r.status === 'passed' || r.status === 'skipped') ? 'PASS' : 'FAIL'; };
  const VERDICT = { 'product defect': 'BUG from this PR', 'pre-existing defect': (state.stack || []).length ? 'inherited from below' : 'bug already on base', 'needs confirmation': 'owner decides', 'test defect': 'test was wrong', environment: 'environment' };
  for (const c of checks) {
    c.sizes = Object.fromEntries(viewports.map(vp => [vp, cell(c.id, vp)]));
    c.base = ff[c.id] ? (ff[c.id] === 'passes on base' ? 'PASS' : 'FAIL') : '-';
    const g = grades.find(x => x.id === c.id);
    c.verdict = g ? VERDICT[g.class] || g.class : (Object.values(c.sizes).includes('FAIL') ? 'not graded' : Object.values(c.sizes).includes('PASS') ? 'ok' : 'not tested');
    if (g && g.file) c.where = `${g.file}:${g.line}`;
    const keys = Object.keys(files).filter(k => k.startsWith(c.id + '-') && (files[k].shots.length || files[k].gif));
    const ek = keys.find(k => c.sizes[k.slice(c.id.length + 1)] === 'FAIL') || keys[0];
    if (ek) c.evidence = url(files[ek].gif || files[ek].shots[files[ek].shots.length - 1]);
  }
  const pad = (t, n) => { t = String(t).replace(/\s+/g, ' '); return (t.length > n ? t.slice(0, n - 2) + '..' : t).padEnd(n); };
  const idW = Math.max(4, ...checks.map(c => c.id.length)) + 2, vpW = Math.max(7, ...viewports.map(v => v.length)) + 2;
  const T = [];
  const head = `yolo-merge QE  ${state.repo}#${state.pr} @ ${sha7}  route: ${state.route.label}`;
  T.push(head, '='.repeat(Math.max(72, head.length)));
  T.push(`VERDICT  ${title}`, '');
  const stack = state.stack || [];
  if (stack.length) {
    T.push('STACK (tested against the layer below)');
    T.push(`  ${state.trunk}`);
    stack.forEach((x, i) => T.push(`  ${'   '.repeat(i)}\`-- #${pad(String(x.pr), 6)} ${pad(x.title, 50)} ${x.head.slice(0, 7)}`));
    T.push(`  ${'   '.repeat(stack.length)}\`-- #${pad(String(state.pr), 6)} ${pad(state.title || '', 50)} ${sha7}  <- this PR`, '');
  }
  if (state.reuse) T.push(`REUSED   same patch as run ${state.reuse.from}: ${state.reuse.level === 'full' ? 'results reused, nothing re-run' : 'plan and tests reused, run again on the new base'}`, '');
  T.push(`${pad('RESULTS BY SIZE', 2 + vpW + 30 + 3)}PASS  FAIL  SKIP   ALL`);
  for (const vp of viewports) {
    const v = checks.map(c => c.sizes[vp]).filter(x => x !== '-');
    const n = k => v.filter(x => x === k).length;
    const W = 28, bar = k => Math.round((n(k) / Math.max(v.length, 1)) * W);
    const b = '#'.repeat(bar('PASS')) + 'x'.repeat(bar('FAIL'));
    T.push(`  ${pad(vp, vpW)}[${(b + '.'.repeat(W)).slice(0, W)}]   ${String(n('PASS')).padStart(4)}  ${String(n('FAIL')).padStart(4)}  ${String(n('SKIP')).padStart(4)}  ${String(v.length).padStart(4)}`);
  }
  T.push('            # pass   x fail   . skip', '');
  const failedChecks = checks.filter(c => Object.values(c.sizes).includes('FAIL'));
  const by = v => failedChecks.filter(c => c.verdict === v);
  const branches = [['BUG from this PR', 'from this PR'], ['bug already on base', 'already on base'], ['inherited from below', 'inherited from below'], ['owner decides', 'owner decides'], ['test was wrong', 'tests wrong'], ['environment', 'environment'], ['not graded', 'not graded']]
    .map(([v, label]) => [label, by(v)]).filter(([label, xs]) => xs.length || label === 'from this PR');
  T.push('FUNNEL');
  const lead = `  ${checks.length} checks --> ${failedChecks.length} failed `;
  branches.forEach(([label, xs], i) => {
    const joint = branches.length === 1 ? '-->' : i === 0 ? '+->' : i === branches.length - 1 ? '`->' : '|->';
    T.push(`${i === 0 ? lead : ' '.repeat(lead.length)}${joint} ${String(xs.length).padStart(2)} ${pad(label, 22)} ${xs.map(c => c.id).join(' ')}`);
  });
  T.push('');
  const cols = viewports.map(vp => pad(vp, vpW)).join('');
  T.push(`${pad('CHECKS', 2 + idW + 40)}${cols}${pad('base', 6)}VERDICT`);
  for (const c of checks) {
    if (c.round === 2 && c === checks.find(x => x.round === 2)) T.push('  -- round 2: tests written for what the screenshots and videos showed --');
    T.push(`  ${pad(c.id, idW)}${pad(c.behavior, 38)}  ${viewports.map(vp => pad(c.sizes[vp], vpW)).join('')}${pad(c.base, 6)}${c.verdict}`);
  }
  T.push('', '  base: the same test on the base commit. FAIL there for a new behavior is expected.');
  L.push('## Coverage');
  L.push('```text');
  L.push(...T);
  L.push('```');
  L.push('');
  L.push('<details><summary>Every check with its source and evidence</summary>');
  L.push('');
  L.push('| Check | Behavior | Result | Where | Evidence |');
  L.push('|---|---|---|---|---|');
  for (const c of checks) L.push(`| ${c.id} | ${c.behavior.replace(/\|/g, '/').slice(0, 160)} | ${c.verdict} | ${c.where ? `\`${c.where}\`` : ''} | ${c.evidence ? `[open](${c.evidence})` : ''} |`);
  L.push('', '</details>', '');
  // For agents: the same data as JSON. Hidden on the page, returned by the checks API.
  const machine = { schema: 'yolo-merge-qe/v1', repo: state.repo, pr: state.pr, head: state.sha, base: state.base, route: state.route.label, verdict: title, sizes: viewports, stack: (state.stack || []).map(x => ({ pr: x.pr, head: x.head })), reuse: state.reuse || null,
    checks: checks.map(({ id, round, behavior, sizes, base, verdict, where, evidence }) => ({ id, round, behavior, sizes, base, verdict, where, evidence })) };
  // Unicode escapes keep the JSON valid and make '<', '>' and '--' impossible inside the comment.
  const machineBlock = `<!-- yolo-merge-qe/v1\n${JSON.stringify(machine).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/-/g, '\\u002d')}\n-->`;
  if (testDefects.length || confirm.length) {
    L.push('## Not counted against the merge');
    for (const g of [...testDefects, ...confirm]) L.push(`- **${g.id}** (${g.class}${g.note ? ', ' + g.note : ''}): ${g.title}. ${g.actual}`);
    L.push('');
  }
  L.push(`Every result carries a machine check and saved evidence: ${EVIDENCE_URL ? `[evidence artifact](${EVIDENCE_URL})` : `[plan](${url('plan.json')}) · [results](${url('results.json')}) · [timeline](${url('timeline.jsonl')})`}.`);
  const room = 64000 - machineBlock.length;
  const summary = room > 2000 ? L.join('\n').slice(0, room) + '\n' + machineBlock : L.join('\n').slice(0, 64000);

  const annotations = [...defects, ...preExisting].filter(d => d.file && d.line).slice(0, 50).map(d => ({ path: d.file, start_line: +d.line, end_line: +d.line, annotation_level: d.class === 'pre-existing defect' ? 'warning' : 'failure', title: `${d.id}: ${d.title}`.slice(0, 255), message: `Expected: ${d.expected}\nActual: ${d.actual}`.slice(0, 64000) }));
  // Green only when every check ran and passed. An untested check is never a pass.
  const conclusion = defects.length ? 'failure' : (grades.length || ok < total || !total ? 'neutral' : 'success');

  if (!writes.has('check_run')) {
    // Keep the evidence beside the report so the local links work.
    const out = path.join(verdictDir, 'check-run.md');
    fs.cpSync(dst, path.join(RUN, 'report-evidence'), { recursive: true });
    const text = summary.split(`file://${dst}`).join(`file://${path.join(RUN, 'report-evidence')}`);
    fs.mkdirSync(verdictDir, { recursive: true });
    fs.writeFileSync(out, `# ${title}\n\n${text}\n`);
    // The same values the check run would carry, for a job that posts it from somewhere else.
    fs.writeFileSync(path.join(verdictDir, 'check-run.json'), JSON.stringify({ title, summary: text, conclusion, annotations }));
    fs.rmSync(ev, { recursive: true, force: true });
    log('report', `preview written to ${out}, nothing posted`);
    return { preview: out, conclusion, title };
  }
  const token = await appToken(state.repo);
  const res = await fetch(`${API}/repos/${state.repo}/check-runs`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'yolo-merge-qe' },
    body: JSON.stringify({ name: 'yolo-merge QE', head_sha: state.sha, status: 'completed', conclusion, details_url: url(''), output: { title, summary, annotations } }),
  });
  const cr = await res.json();
  if (!res.ok) throw new Error(`check run ${res.status}: ${JSON.stringify(cr).slice(0, 300)}`);
  log('report', `check run ${cr.html_url}`);
  fs.rmSync(ev, { recursive: true, force: true });
  return { check_run: cr.html_url, evidence: url(''), conclusion, title };
}

// A run that stops before any test ran still reports: the stage it stopped at, why, and each planned scenario as not run.
// Outcome names follow CodeRabbit Verify's: "Testing blocked" when setup failed, "Scenarios planned, not run" otherwise.
const clip = (t, n) => { t = String(t).replace(/\s+/g, ' '); return t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n - 3) > n / 2 ? t.lastIndexOf(' ', n - 3) : n - 3) + '...'; };
export async function postBlocked({ RUN, state, stage, reason, log, verdictDir = RUN }) {
  const { PREVIEW } = mode();
  let plan = {};
  try { plan = JSON.parse(fs.readFileSync(path.join(RUN, 'plan.json'), 'utf8')); } catch {}
  // plan.json is a file an agent wrote, so a wrong shape must not stop the blocked report.
  if (!plan || typeof plan !== 'object') plan = {};
  const scenarios = Array.isArray(plan.scenarios) ? plan.scenarios.filter(s => s && typeof s === 'object') : [];
  const sha7 = (state.sha || '').slice(0, 7);
  const outcome = ['runbook', 'env', 'run', 'collect'].includes(stage) ? 'Testing blocked' : 'Stopped';
  const why = String(reason || 'unknown').replace(/\s+/g, ' ').slice(0, 300);
  const title = `${outcome} at ${stage} · ${scenarios.length} scenario${scenarios.length === 1 ? '' : 's'} planned, not run`;
  const w = Math.max(60, ...scenarios.map(s => 8 + Math.min(70, (s.behavior || '').length)));
  const P = [`yolo-merge QE  ${state.repo}#${state.pr} @ ${sha7}${state.route ? `  route: ${state.route.label}` : ''}`, '='.repeat(w + 14),
    `VERDICT  ${outcome.toUpperCase()}: no test ran`, `STOPPED  ${stage}: ${why}`, ''];
  if (scenarios.length) {
    P.push(`PLANNED (not run)${' '.repeat(Math.max(1, w - 17))}LEVEL`);
    for (const s of scenarios) P.push(`  ${String(s.id).padEnd(5)} ${clip(s.behavior || '', w - 10).padEnd(w - 8)}${s.level || ''}`);
    P.push('');
  }
  for (const n of Array.isArray(plan.not_tested) ? plan.not_tested : []) P.push(`NOT TESTED  ${clip(typeof n === 'string' ? n : (n.what || n.scenario || JSON.stringify(n)), 120)}`);
  const machine = { schema: 'yolo-merge-qe/v1', repo: state.repo, pr: state.pr, head: state.sha, base: state.base, route: state.route && state.route.label, verdict: title, outcome: outcome === 'Testing blocked' ? 'blocked' : 'stopped', stopped: { stage, reason: why },
    checks: scenarios.map(s => ({ id: s.id, behavior: s.behavior, level: s.level, verdict: 'not run' })) };
  const machineBlock = `<!-- yolo-merge-qe/v1\n${JSON.stringify(machine).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/-/g, '\\u002d')}\n-->`;
  const summary = ['```text', ...P, '```', '', `Fix the cause, then rerun. The log for this stage is \`evidence/${stage === 'env' ? 'env-setup.log' : 'run.log'}\` in the run folder.`, '', machineBlock].join('\n').slice(0, 64000);
  const writes = new Set(PREVIEW ? [] : (state.writes || ['check_run', 'evidence_branch']));
  if (!writes.has('check_run') || !state.sha) {
    const out = path.join(verdictDir, 'check-run.md');
    fs.mkdirSync(verdictDir, { recursive: true });
    fs.writeFileSync(out, `# ${title}\n\n${summary}\n`);
    fs.writeFileSync(path.join(verdictDir, 'check-run.json'), JSON.stringify({ title, summary, conclusion: 'neutral', annotations: [] }));
    log('report', `blocked report written to ${out}, nothing posted`);
    return { preview: out, conclusion: 'neutral', title };
  }
  const token = await appToken(state.repo);
  const res = await fetch(`${API}/repos/${state.repo}/check-runs`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'yolo-merge-qe' },
    body: JSON.stringify({ name: 'yolo-merge QE', head_sha: state.sha, status: 'completed', conclusion: 'neutral', output: { title, summary } }),
  });
  const cr = await res.json();
  if (!res.ok) throw new Error(`check run ${res.status}: ${JSON.stringify(cr).slice(0, 300)}`);
  log('report', `blocked check run ${cr.html_url}`);
  return { check_run: cr.html_url, conclusion: 'neutral', title };
}
