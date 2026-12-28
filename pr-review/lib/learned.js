'use strict';
// Per-repo learned rules: .yolo-merge.md at the repo root, written by the yolo-merge skill and edited by the team.
//
//   handoff: claude                       # claude | codex | none, or any agent as @name (who to tag on NO YOLO)
//   - deep: "src/My App/**"               # a path with a space goes in quotes
//   - deep: src/billing/**                # reverted twice: a1b2c3d, e4f5a6b
//   - block: db/migrations/**             # verdict floor when these paths change
//   - skim: docs/**
//   - ignore: injection in test/**        # false alarm, confirmed 2026-12-11
//
// Only lines that match these shapes count; everything else is prose for humans.
const { newBudget, eachInTime } = require('./budget.js');

const LEVELS = ['yolo_merge', 'light_review', 'deep_review', 'block'];
const ALIAS = { yolo: 'yolo_merge', skim: 'light_review', light: 'light_review', deep: 'deep_review', block: 'block' };
// The panel's bug names, and short forms, as the check's own ids. A name that is already an id needs no entry.
const BUG_ID = { missing_authz_check: 'missing_authz', race: 'race_condition', breaking_api_change: 'breaking_api', swallowed_error: 'error_swallowed', performance_regression: 'perf_regression' };
const LEARNED_FILE = '.yolo-merge.md';
const MAX_RULES = 500; // a limit on work per review: 500 rules on 600 file names take about 25 ms

// *, **, ? and {a,b}. Square brackets stay literal, because route folders such as app/[id]/ use them.
function globRe(glob) {
  const g = String(glob).trim().replace(/^\.?\//, '');
  let re = '', open = 0;
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') { // a run such as **/**/ means the same as one **
      while (g.startsWith('**', i)) { i += 2; if (g[i] === '/') i++; }
      re += '.*'; i--;
    }
    else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else if (c === '{' && g.indexOf('}', i) > 0) { re += '(?:'; open++; }
    else if (c === ',' && open) re += '|';
    else if (c === '}' && open) { re += ')'; open--; }
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  if (open) return globRe(g.replace(/[{}]/g, '?')); // braces that do not pair are plain characters
  return new RegExp('^' + re + (g.endsWith('/') ? '.*' : '(/.*)?') + '$');
}

// A path, in quotes when it has a space. Null for "db/** outage": a note needs a # before it.
function globOf(s) {
  const quoted = /^(["'`])(.+)\1$/.exec(s);
  return quoted ? quoted[2] : s && !/\s/.test(s) ? s : null;
}
function compile(glob) {
  try { return globRe(glob); } catch { return null; } // longer than the engine takes
}

function parseLearned(text) {
  const out = { handoff: null, floors: [], ignores: [], dropped: 0, bad: [] };
  if (!text) return out;
  for (const raw of String(text).split(/\r?\n/)) {
    const hash = raw.search(/\s#/), line = (hash < 0 ? raw : raw.slice(0, hash)).trim(), note = hash < 0 ? '' : raw.slice(hash + 2).trim();
    // A bare word other than these two stays off, as before: "handoff: off" must not tag a person called off.
    let m = /^handoff:\s*(@?)([a-z\d][a-z\d-]*)$/i.exec(line);
    if (m) { const h = m[2].toLowerCase(); out.handoff = m[1] || ['claude', 'codex'].includes(h) ? h : null; continue; }
    m = /^[-*]\s*(yolo|skim|light|deep|block|ignore):(.*)$/is.exec(line);
    if (!m) continue;
    const kind = m[1].toLowerCase(), rest = m[2].trim(), at = kind === 'ignore' ? rest.search(/\sin\s/) : 0;
    const bug = kind === 'ignore' ? rest.slice(0, Math.max(0, at)).trim().toLowerCase().replace(/\s+/g, '_') : '';
    let re;
    const glob = at < 0 ? null : globOf(kind === 'ignore' ? rest.slice(at + 4).trim() : rest);
    if (!glob || (kind === 'ignore' && !/^[a-z_]+$/.test(bug)) || !(re = compile(glob))) { out.bad.push(line); continue; }
    if (out.floors.length + out.ignores.length >= MAX_RULES) { out.dropped++; continue; }
    const rule = `${kind}: ${kind === 'ignore' ? `${bug} in ` : ''}${glob}`;
    if (kind === 'ignore') out.ignores.push({ bug: BUG_ID[bug] || bug, rule, glob, re });
    else out.floors.push({ level: ALIAS[kind], rule, glob, re, note });
  }
  return out;
}

// Raise the verdict to a path floor and drop hotspots the team marked as false alarms. Never lowers a verdict.
// `unmatched` names each rule that could not be checked in time, so the caller can say so.
function applyLearned(result, files, learned, budget = newBudget()) {
  if (!learned || (!learned.floors.length && !learned.ignores.length)) return result;
  // A rename counts under both names, so moving a file out of a protected path does not drop its floor.
  const names = (files || []).flatMap(f => [f.filename, f.previous_filename]).filter(Boolean);
  const applied = [], dropped = new Set();
  let label = result.verdict.label, raisedBy = '';
  const late = eachInTime(budget, [...learned.floors, ...learned.ignores], r => {
    if (r.bug) {
      for (const h of result.hotspots || []) if (r.bug === h.bug_type && !dropped.has(h) && r.re.test(h.file)) { dropped.add(h); applied.push(`ignored ${h.bug_type} in ${h.file} (${r.glob})`); }
      return;
    }
    const hit = names.find(n => r.re.test(n));
    if (!hit) return;
    if (LEVELS.indexOf(r.level) > LEVELS.indexOf(label)) { label = r.level; raisedBy = r.rule; }
    applied.push(`${r.level.replace('_', ' ')} for ${r.glob} (${hit})${r.note ? ': ' + r.note : ''}`);
  });
  const hotspots = (result.hotspots || []).filter(h => !dropped.has(h));
  // p stays the model's own probability of the label shown. The rule set this verdict, so the comment names the rule instead.
  const verdict = raisedBy ? { ...result.verdict, label, p: (result.verdict.dist || {})[label] || 0, raised_by: raisedBy } : result.verdict;
  return { ...result, verdict, hotspots, learned: applied, unmatched: [...(result.unmatched || []), ...late.map(r => r.rule)] };
}

module.exports = { parseLearned, applyLearned, globRe, LEARNED_FILE, MAX_RULES };
