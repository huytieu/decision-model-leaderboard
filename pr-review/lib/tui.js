'use strict';
// Terminal panel for a reviewPR result: verdict, risk bars by area, hotspots with the skill to run, tests.
// Colour only on a TTY and without NO_COLOR. Width follows the terminal, capped at 100.

const { hunkCount, EMPTY_PACK } = require('./render.js');

const tty = (process.stdout.isTTY || process.env.FORCE_COLOR === '1') && !process.env.NO_COLOR;
const c = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = s => c('31', s), green = s => c('32', s), yellow = s => c('33', s), dim = s => c('2', s), bold = s => c('1', s);

const LABEL = { yolo_merge: 'yolo merge', light_review: 'light review', deep_review: 'deep review', block: 'block' };
const HEAD = { yolo_merge: '✓ YOLO · merge it', light_review: '✓ YOLO after a skim', deep_review: '✗ NO YOLO · read it line by line', block: '✗ NO YOLO · do not merge' };
const GO = { yolo_merge: true, light_review: true, deep_review: false, block: false };
const BUG = {
  missing_authz: 'missing authz check', injection: 'injection', race_condition: 'race condition', null_handling: 'null handling',
  off_by_one: 'off by one', breaking_api: 'breaking API change', unsafe_migration: 'unsafe migration', error_swallowed: 'swallowed error',
  perf_regression: 'perf regression', secret_leak: 'secret leak',
};

function bar(p, w) {
  const n = Math.round(p * w);
  const s = '█'.repeat(n) + dim('░'.repeat(w - n));
  return p >= 0.7 ? red(s) : p >= 0.4 ? yellow(s) : s;
}

function tui(r, { repo = '', number = 0, title = '', areaMin = 0.3 } = {}) {
  const W = Math.min(process.stdout.columns || 90, 100);
  const go = GO[r.verdict.label];
  const L = [];
  const head = ` yolo-merge · decision.land  ${dim(`${repo}${number ? '#' + number : ''}`)}`;
  const meta = dim(`${(r.latency_ms / 1000).toFixed(1)} s · ${hunkCount(r)} · $${(r.cost_usd || 0).toFixed(5)} · ${r.model || ''}`);
  L.push(dim('╭─') + head);
  if (title) L.push(dim('│ ') + title.slice(0, W - 4));
  L.push(dim('│'));
  const v = `${HEAD[r.verdict.label]}  ${(r.verdict.p * 100).toFixed(0)}%`;
  L.push(dim('│ ') + bold(go ? green(v) : red(v)));
  const dist = r.verdict.dist || {};
  L.push(dim('│'));

  const areas = (r.areas || []).filter(a => a.p >= areaMin);
  L.push(dim('│ ') + bold('Risk by area'));
  if (!areas.length) L.push(dim('│ ') + dim('no area above ' + areaMin));
  const nameW = Math.max(...areas.map(a => a.area.length), 10);
  for (const a of areas) L.push(dim('│ ') + `${a.area.padEnd(nameW)}  ${bar(a.p, 16)}  ${a.p.toFixed(2)}  ${dim(a.file || '')}`);
  L.push(dim('│'));

  const vs = r.violations || [];
  const packs = (r.rules && r.rules.packs) || [];
  if (vs.length || packs.length) {
    L.push(dim('│ ') + bold('Rules'));
    if (!vs.length && r.rules.rules) L.push(dim('│ ') + dim(`no rule broken (${r.rules.rules} rules from ${packs.join(', ') || 'config'})`));
    const empty = (r.rules && r.rules.empty) || [];
    if (empty.length) L.push(dim('│ ') + dim(`no rule ran from ${empty.join(', ')}: ${EMPTY_PACK}`));
    for (const v of vs) {
      const p = v.severity === 'high' && v.p >= 0.7 ? red(v.p.toFixed(2)) : yellow(v.p.toFixed(2));
      const name = `${v.title} (${v.pack})${v.status === 'experimental' ? ' [experimental]' : ''}`;
      L.push(dim('│ ') + `${p}  ${name}  ${v.file}:${v.start}  ${dim('→')} fix: ${v.skill}`);
    }
    L.push(dim('│'));
  }

  L.push(dim('│ ') + bold('Hotspots'));
  if (!(r.hotspots || []).length) L.push(dim('│ ') + dim('none flagged'));
  for (const h of r.hotspots || []) {
    const p = h.p >= 0.7 ? red(h.p.toFixed(2)) : yellow(h.p.toFixed(2));
    L.push(dim('│ ') + `${p}  ${(BUG[h.bug_type] || h.bug_type).padEnd(20)} ${h.file}:${h.lines}  ${dim('→')} ${h.skill}`);
  }
  L.push(dim('│'));
  const t = r.tests_needed;
  L.push(dim('│ ') + `${bold('Tests needed')}  ${t >= 0.6 ? yellow(t.toFixed(2)) : t.toFixed(2)}`);
  if ((r.hotspots || []).length) {
    const h = r.hotspots[0];
    L.push(dim('│'));
    L.push(dim('│ ') + bold('Next') + `  run ${h.skill} on ${h.file}:${h.lines}`);
  }
  L.push(dim('│'));
  L.push(dim('│ ') + dim(Object.keys(LABEL).map(k => `${LABEL[k]} ${(dist[k] || 0).toFixed(2)}`).join('  ·  ')));
  L.push(dim('╰─ ') + meta);
  return L.join('\n');
}

module.exports = { tui };
