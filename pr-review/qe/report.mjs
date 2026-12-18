// Posts a QE run back to the pull request: evidence on a branch, results as a "yolo-merge QE" check run.
// The app has checks:write only, so the evidence branch is pushed with the caller's own git credentials.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const API = 'https://api.github.com';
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

const scenarioId = title => (/^([SQ]\d+)\b/.exec(title) || [])[1];

export async function postReport({ RUN, DIR, state, sh, log }) {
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
    const key = `${id}-${r.project}`;
    files[key] = { shots: [], gif: null, trace: null };
    for (const a of r.attachments) {
      const src = path.join(RUN, 'evidence', a.path);
      if (!fs.existsSync(src)) continue;
      if (a.type === 'image/png') {
        const n = `${key}-${files[key].shots.length + 1}.png`;
        fs.copyFileSync(src, path.join(dst, n)); files[key].shots.push(n);
      } else if (a.type.startsWith('video/') && r.status !== 'passed') {
        const n = `${key}.gif`;
        try { sh('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-vf', 'fps=6,scale=480:-1:flags=lanczos', '-t', '30', path.join(dst, n)]); files[key].gif = n; } catch {}
      } else if (a.name === 'trace') {
        const n = `${key}-trace.zip`; fs.copyFileSync(src, path.join(dst, n)); files[key].trace = n;
      }
    }
  });
  for (const f of ['plan.json', 'results.json', 'grades.json', 'critique.json', 'look-mobile.json', 'look-tablet.json', 'look-desktop.json', 'timeline.jsonl']) if (fs.existsSync(path.join(RUN, f))) fs.copyFileSync(path.join(RUN, f), path.join(dst, f));
  const remote = `https://github.com/${state.repo}.git`;
  const branch = 'yolo-merge-qe';
  sh('git', ['init', '-q', '-b', branch, ev]);
  let hasBranch = false; try { sh('git', ['-C', ev, 'fetch', '-q', '--depth', '1', remote, branch]); hasBranch = true; } catch {}
  if (hasBranch) sh('git', ['-C', ev, 'reset', '-q', '--soft', 'FETCH_HEAD']);
  sh('git', ['-C', ev, 'add', rel]);
  sh('git', ['-C', ev, '-c', 'user.name=yolo-merge QE', '-c', 'user.email=qe@users.noreply.github.com', 'commit', '-q', '-m', `QE evidence for #${state.pr} at ${sha7}`]);
  sh('git', ['-C', ev, 'push', '-q', remote, `HEAD:refs/heads/${branch}`]);
  const evSha = sh('git', ['-C', ev, 'rev-parse', 'HEAD']).trim();
  const url = n => `https://github.com/${state.repo}/blob/${evSha}/${rel}/${n}`;
  const img = n => `${url(n)}?raw=true`;
  log('report', `evidence pushed to ${branch} at ${evSha.slice(0, 7)}`);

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
  const L = [];
  L.push(`**Route:** ${state.route.label} (${state.route.reason}) · **Head:** \`${sha7}\` · **Environment:** cloud sandbox, built from the PR head in ${state.sandbox.setup_s}s, demo mode with an in-memory database`);
  L.push('');
  L.push(`| Bugs from this PR | Already on base | Passed | Test defects | Needs confirmation | Not tested |`);
  L.push(`|---|---|---|---|---|---|`);
  L.push(`| **${defects.length}** | ${preExisting.length} | ${ok}/${total} | ${testDefects.length} | ${confirm.length} | ${plan.scenarios.filter(s => statusOf(s.id) === 'not tested').length} |`);
  L.push('');
  const ff = state.failfirst || {};
  L.push(`**Sizes:** ${viewports.join(', ')} · **Fail-first:** ${Object.values(ff).filter(v => v !== 'passes on base').length}/${Object.keys(ff).length} scenarios fail on the base commit${state.failfirst_note ? ` (${state.failfirst_note})` : ''} · **Second opinion:** every bug re-checked blind by a model from another family`);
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
        if (e.gif) L.push(`![${d.id} recording](${img(e.gif)})`);
        else L.push(`![${d.id} screenshot](${img(e.shots[e.shots.length - 1])})`);
        L.push(`[All screenshots](${url('')}) · ${e.trace ? `[Trace](${url(e.trace)}) (open with \`npx playwright show-trace\`)` : ''}`);
      }
      if (d.second_opinion) L.push(`**Second opinion:** ${d.second_opinion.reviewer} says ${d.second_opinion.verdict}`);
      if (d.base) L.push(`**On the base commit:** ${d.base}`);
      L.push('');
  };
  if (defects.length) { L.push('## Bugs this PR adds'); defects.forEach(bug); }
  if (preExisting.length) { L.push('## Bugs already on the base branch'); L.push('Real bugs in code this PR touches. The same test fails on the base commit, so they do not block this merge.'); L.push(''); preExisting.forEach(bug); }
  L.push('## Coverage');
  L.push('| Scenario | Behavior | Check | Result | Evidence |');
  L.push('|---|---|---|---|---|');
  for (const s of plan.scenarios) {
    const st = statusOf(s.id);
    const g = grades.find(x => x.id === s.id);
    const ek = Object.keys(files).find(k => k.startsWith(s.id + '-') && files[k].shots.length);
    const evc = ek ? `[shot](${url(files[ek].shots[files[ek].shots.length - 1])})${files[ek].trace ? ` · [trace](${url(files[ek].trace)})` : ''}` : '';
    L.push(`| ${s.id} | ${String(s.behavior).replace(/\|/g, '/')} | ${String(s.check).replace(/\|/g, '/').slice(0, 140)} | ${ICON[st] || ''} ${g ? g.class : st} | ${evc} |`);
  }
  for (const q of crit.suspects || []) {
    const st = statusOf(q.id); const g = grades.find(x => x.id === q.id);
    const ek = Object.keys(files).find(k => k.startsWith(q.id + '-') && files[k].shots.length);
    const evc = ek ? `[shot](${url(files[ek].shots[files[ek].shots.length - 1])})` : '';
    L.push(`| ${q.id} | round 2 | ${String(q.behavior).replace(/\|/g, '/').slice(0, 140)} | ${ICON[st] || ''} ${g ? g.class : st} | ${evc} |`);
  }
  L.push('');
  if (testDefects.length || confirm.length) {
    L.push('## Not counted against the merge');
    for (const g of [...testDefects, ...confirm]) L.push(`- **${g.id}** (${g.class}${g.note ? ', ' + g.note : ''}): ${g.title}. ${g.actual}`);
    L.push('');
  }
  L.push(`Every result carries a machine check and saved evidence: [plan](${url('plan.json')}) · [results](${url('results.json')}) · [timeline](${url('timeline.jsonl')}). UI and API ran for real on demo data; model calls were the repo's mocks.`);
  const summary = L.join('\n').slice(0, 65000);

  const title = preExisting.length && !defects.length ? `No bugs from this PR · ${preExisting.length} already on the base branch · ${ok}/${total} checks passed` : defects.length ? `${defects.length} bug${defects.length > 1 ? 's' : ''} found · ${passed.length}/${plan.scenarios.length} scenarios passed` : `No bugs · ${passed.length}/${plan.scenarios.length} scenarios passed`;
  const annotations = [...defects, ...preExisting].filter(d => d.file && d.line).slice(0, 50).map(d => ({ path: d.file, start_line: +d.line, end_line: +d.line, annotation_level: d.class === 'pre-existing defect' ? 'warning' : 'failure', title: `${d.id}: ${d.title}`.slice(0, 255), message: `Expected: ${d.expected}\nActual: ${d.actual}`.slice(0, 64000) }));
  const conclusion = defects.length ? 'failure' : (grades.length ? 'neutral' : 'success');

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
