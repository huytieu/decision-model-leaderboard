#!/usr/bin/env node
// yolo-merge: writes <run folder>/report.html from the plan, the runner rows and the saved files. It sends nothing.
// Usage: node report-page.mjs <run folder>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { madeOnOlderCode } from './version.mjs';

// Everything in a run folder can hold page text, so each value is escaped.
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const list = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
// Only a path that stays inside evidence/ becomes a link or a picture. Runner rows leave out the folder name.
const inside = p => { const s = String(p ?? '').split(path.sep).join('/'), rel = s.startsWith('evidence/') ? s : `evidence/${s}`; return s && !rel.split(/[\\/]/).includes('..') ? rel : ''; };
const url = f => esc(f.split('/').map(encodeURIComponent).join('/')); // a name can hold any sign, such as # or %
const PICTURE = /\.(a?png|jpe?g|jfif|gif|webp|avif|svg)$/i; // the picture formats of the web
const RUNNER = { FLOW_PASSED: 'passed', FLOW_FAILED: 'failed', UNSTABLE: 'two runs differ', FLOW_BLOCKED: 'blocked', FLOW_UNVERIFIED: 'unverified', TIMED_OUT: 'timed out', NO_RESULT: 'no result' };

const runnerState = r => {
  if (r.outdated) return 'outdated';
  if (r.result === 'FLOW_PASSED') return r.can_fail === true ? 'passed' : 'passed, check not shown able to fail';
  if (r.result === 'FLOW_FAILED') return r.confirmed ? 'failed twice' : 'failed, not confirmed';
  return RUNNER[r.result] || 'no result';
};

// The records of a code case, oldest first: S4.json, then S4-2.json for its next run.
const records = (dir, id) => {
  let names; try { names = fs.readdirSync(path.join(dir, 'evidence')); } catch { return []; }
  const n = f => (f.startsWith(`${id}.`) || f.startsWith(`${id}-`) ? /^(?:-(\d+))?\.json$/.exec(f.slice(id.length)) : null);
  return names.filter(n).sort((a, b) => (n(a)[1] || 1) - (n(b)[1] || 1)).map(f => json(path.join(dir, 'evidence', f))).filter(Boolean);
};

export function writeReport(dir) {
  // Each version of the code is compared once with the code here now.
  const seen = {}, isOld = x => !!x && (seen[x.code || x.commit] ??= madeOnOlderCode(dir, x)), mark = x => (isOld(x) ? ' · older code' : '');
  const plan = list(json(path.join(dir, 'plan.json'))?.scenarios), rows = list(json(path.join(dir, 'runner-results.json')));
  const ids = [...new Set([...plan, ...rows].map(x => String(x.id)))];
  let waiting = 0, older = 0;
  const cases = ids.map(id => {
    const p = plan.find(x => String(x.id) === id) || {}, r = rows.find(x => String(x.id) === id), runs = r ? [] : records(dir, id), last = r || runs.at(-1);
    let state = r ? runnerState(r) : String(p.status || 'planned');
    if (state === 'planned') { state = 'not run yet'; waiting++; }
    if (!r && state === 'failed' && p.class) state = `failed · ${p.class}`;
    // A result that no script recorded, such as one from the agent's own browser, names no code to compare.
    if (!last && /^(passed|failed|unstable)$/.test(p.status)) state += ' · code version not recorded';
    if (isOld(last)) older++;
    // A case that ran again keeps its earlier results, each with its own pictures or log.
    const before = r ? list(r.earlier).map(x => ({ x, said: runnerState(x), files: list(x.steps).map(s => s.shot) }))
      : runs.slice(0, -1).map(x => ({ x, said: `exit ${x.exit ?? 'none'}`, files: [x.log] }));
    const link = f => `<a href="${url(f)}">${esc(path.basename(f))}</a>`, past = before.map(b => b.files.map(inside).filter(Boolean));
    const history = before.map((b, i) => `<br>before: ${esc(b.said + mark(b.x))} ${past[i].map(link).join(' ')}`).join('');
    const files = [...(Array.isArray(p.evidence) ? p.evidence : []), ...list(r?.steps).map(s => s.shot)].map(inside).filter(f => f && !past.flat().includes(f));
    const shown = [...new Set(files)].map(f => (PICTURE.test(f) ? `<a href="${url(f)}"><img src="${url(f)}" alt="${esc(f)}"></a>` : link(f))).join(' ');
    return `<tr><td>${esc(id)}</td><td>${esc(p.title || r?.behavior || '')}</td><td>${esc(state + mark(last))}${history}</td><td>${shown}</td></tr>`;
  });
  const page = `<!doctype html>
<meta charset="utf-8">${waiting ? '\n<meta http-equiv="refresh" content="5">' : ''}
<title>yolo-merge QE ${esc(path.basename(path.resolve(dir)))}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1a1a1a;background:#fff}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left;vertical-align:top}img{max-width:200px;border:1px solid #ddd}</style>
<h1>yolo-merge QE · ${esc(path.basename(path.resolve(dir)))}</h1>
<p>${ids.length} cases, ${waiting} not run yet${older ? `, ${older} with a result from older code` : ''}.</p>
<table><tr><th>Case</th><th>Title</th><th>State</th><th>Evidence</th></tr>
${cases.join('\n')}
</table>
`;
  const file = path.join(dir, 'report.html');
  fs.writeFileSync(file, page);
  return file;
}

const real = f => { try { return fs.realpathSync(f); } catch { return f; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) { console.error('usage: node report-page.mjs <run folder>'); process.exit(2); }
  console.log(writeReport(dir));
}
