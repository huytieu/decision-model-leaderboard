#!/usr/bin/env node
// yolo-merge: checks <run folder>/result.json, the one file another agent or tool reads after a run.
// Usage: node result.mjs <run folder>
// Exit 0: the file is complete and its evidence is on disk. Exit 1: it lists each problem. It changes nothing.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: node result.mjs <run folder>'); process.exit(2); }
const bad = [];
let r;
try { r = JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8')); } catch (e) { console.error(`result.json: ${e.message}`); process.exit(1); }
if (!r || typeof r !== 'object' || Array.isArray(r)) { console.error('result.json: it must hold one object'); process.exit(1); }

const oneOf = (v, list, at) => { if (!list.includes(v)) bad.push(`${at} is ${JSON.stringify(v)}. Use one of: ${list.join(', ')}`); };
const text = (v, at) => { if (typeof v !== 'string' || !v.trim()) bad.push(`${at} is missing`); };
const rows = k => { if (Array.isArray(r[k]) && r[k].every(x => x && typeof x === 'object')) return r[k]; bad.push(`${k} must be a list of objects. Use [] for none`); return []; };
// Evidence stays inside the run folder, so a reader can copy the folder and lose nothing.
const root = fs.realpathSync(dir);
const evidence = (list, at) => {
  if (!Array.isArray(list) || !list.length) return bad.push(`${at} has no evidence`);
  for (const f of list) {
    let real; try { real = fs.realpathSync(path.resolve(root, String(f))); } catch { bad.push(`${at}: ${f} does not exist`); continue; }
    if (!real.startsWith(root + path.sep)) bad.push(`${at}: ${f} is outside the run folder`);
    else if (!fs.statSync(real).isFile() || !fs.statSync(real).size) bad.push(`${at}: ${f} is not a file with content`);
  }
};

if (r.schema !== 1) bad.push('schema must be 1');
oneOf(r.state, ['done', 'blocked'], 'state');
if (r.state === 'blocked') text(r.reason, 'reason');
for (const k of ['repo', 'base', 'commit', 'graded_by']) text(r[k], k);
oneOf(r.verdict, ['yolo_merge', 'light_review', 'deep_review', 'block'], 'verdict');

const ids = new Set(), bugs = rows('bugs'), cases = rows('cases'), asked = rows('requirements');
for (const [k, list] of [['bugs', bugs], ['cases', cases], ['requirements', asked]]) list.forEach((x, i) => {
  text(x.id, `${k}[${i}].id`);
  if (ids.has(x.id)) bad.push(`the id ${x.id} is used twice`);
  ids.add(x.id);
});
const bugIds = new Set(bugs.map(b => b.id)), caseIds = new Set(cases.map(c => c.id));
for (const c of cases) {
  text(c.behavior, `case ${c.id}: behavior`);
  oneOf(c.outcome, ['passed', 'bug', 'not_settled', 'could_not_check', 'not_tested', 'skipped'], `case ${c.id}: outcome`);
  if (c.outcome === 'passed' || c.outcome === 'bug') {
    text(c.engine, `case ${c.id}: engine`);
    text(c.target, `case ${c.id}: target`);
    evidence(c.evidence, `case ${c.id}`);
  } else text(c.reason, `case ${c.id}: reason`);
  if (c.outcome === 'bug' && !bugIds.has(c.bug)) bad.push(`case ${c.id} names no bug from the bugs list`);
}
for (const b of bugs) {
  oneOf(b.severity, ['critical', 'high', 'medium', 'low'], `bug ${b.id}: severity`);
  for (const k of ['title', 'workflow', 'expected', 'actual']) text(b[k], `bug ${b.id}: ${k}`);
  if (!Array.isArray(b.steps) || !b.steps.length) bad.push(`bug ${b.id} has no steps to reproduce`);
  evidence(b.evidence, `bug ${b.id}`);
}
for (const q of asked) {
  for (const k of ['quote', 'source']) text(q[k], `requirement ${q.id}: ${k}`);
  oneOf(q.outcome, ['met', 'not_met', 'not_tested', 'no_change_found'], `requirement ${q.id}: outcome`);
  const by = Array.isArray(q.cases) ? q.cases : [];
  for (const c of by) if (!caseIds.has(c)) bad.push(`requirement ${q.id} names the unknown case ${c}`);
  if (q.outcome === 'met' && !(by.length && by.every(c => cases.some(x => x.id === c && x.outcome === 'passed')))) bad.push(`requirement ${q.id} reads met, and not every case it names passed`);
}
if (r.verdict === 'yolo_merge' && bugs.length) bad.push('verdict is yolo_merge with a bug in the list');

if (bad.length) { console.error(bad.map(b => `- ${b}`).join('\n')); process.exit(1); }
// Counted by behavior, as the QE panel counts: a behavior is proved only when every case on it passed.
const of = [...new Set(cases.map(c => c.behavior))].map(b => cases.filter(c => c.behavior === b));
const passed = of.filter(x => x.every(c => c.outcome === 'passed'));
const mocks = passed.filter(x => x.some(c => Array.isArray(c.mocked) && c.mocked.length)).length;
console.log(`result.json is complete: ${r.state} · ${bugs.length} bugs · ${passed.length - mocks} of ${of.length} behaviors proved${mocks ? ` · ${mocks} proved with mocks` : ''} · ${cases.length} cases`);
