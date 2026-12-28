'use strict';
// Per-repo learned rules: .yolo-merge.md at the repo root, written by the yolo-merge skill and edited by the team.
//
//   handoff: claude                       # claude | codex | none, or any agent as @name (who to tag on NO YOLO)
//   - deep: src/billing/**                # reverted twice: a1b2c3d, e4f5a6b
//   - block: db/migrations/**             # verdict floor when these paths change
//   - skim: docs/**
//   - ignore: injection in test/**        # false alarm, confirmed 2026-12-11
//
// Only lines that match these shapes count; everything else is prose for humans.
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
    if (c === '*' && g[i + 1] === '*') { re += '.*'; i++; if (g[i + 1] === '/') i++; }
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

function parseLearned(text) {
  const out = { handoff: null, floors: [], ignores: [], dropped: 0 };
  const full = () => out.floors.length + out.ignores.length >= MAX_RULES && ++out.dropped;
  if (!text) return out;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, '').trim();
    // A bare word other than these two stays off, as before: "handoff: off" must not tag a person called off.
    let m = line.match(/^handoff:\s*(@?)([a-z\d][a-z\d-]*)$/i);
    if (m) { const h = m[2].toLowerCase(); out.handoff = m[1] || ['claude', 'codex'].includes(h) ? h : null; continue; }
    m = line.match(/^[-*]\s*(yolo|skim|light|deep|block):\s*(.+)$/i);
    if (m) { if (!full()) out.floors.push({ level: ALIAS[m[1].toLowerCase()], rule: `${m[1].toLowerCase()}: ${m[2]}`, glob: m[2], re: globRe(m[2]), note: (raw.match(/#\s*(.*)$/) || [])[1] || '' }); continue; }
    m = line.match(/^[-*]\s*ignore:\s*([a-z_ ]+?)\s+in\s+(.+)$/i);
    if (m && !full()) { const bug = m[1].trim().toLowerCase().replace(/\s+/g, '_'); out.ignores.push({ bug: BUG_ID[bug] || bug, glob: m[2], re: globRe(m[2]) }); }
  }
  return out;
}

// Raise the verdict to a path floor and drop hotspots the team marked as false alarms. Never lowers a verdict.
function applyLearned(result, files, learned) {
  if (!learned || (!learned.floors.length && !learned.ignores.length)) return result;
  // A rename counts under both names, so moving a file out of a protected path does not drop its floor.
  const names = (files || []).flatMap(f => [f.filename, f.previous_filename]).filter(Boolean);
  const applied = [];
  let label = result.verdict.label, raisedBy = '';
  for (const r of learned.floors) {
    const hit = names.find(n => r.re.test(n));
    if (!hit) continue;
    if (LEVELS.indexOf(r.level) > LEVELS.indexOf(label)) { label = r.level; raisedBy = r.rule; }
    applied.push(`${r.level.replace('_', ' ')} for ${r.glob} (${hit})${r.note ? ': ' + r.note : ''}`);
  }
  const hotspots = (result.hotspots || []).filter(h => {
    const ig = learned.ignores.find(r => r.bug === h.bug_type && r.re.test(h.file));
    if (ig) applied.push(`ignored ${h.bug_type} in ${h.file} (${ig.glob})`);
    return !ig;
  });
  // p stays the model's own probability of the label shown. The rule set this verdict, so the comment names the rule instead.
  const verdict = raisedBy ? { ...result.verdict, label, p: (result.verdict.dist || {})[label] || 0, raised_by: raisedBy } : result.verdict;
  return { ...result, verdict, hotspots, learned: applied };
}

module.exports = { parseLearned, applyLearned, globRe, LEARNED_FILE, MAX_RULES };
