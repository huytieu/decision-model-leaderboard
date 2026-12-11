'use strict';
const { AREA_MIN_P } = require('./review.js');

const FOOTER = 'https://decision.land/pr/';
const CONCLUSION = {
  yolo_merge: { conclusion: 'success', title: 'YOLO · merge it' },
  light_review: { conclusion: 'neutral', title: 'YOLO after a skim' },
  deep_review: { conclusion: 'failure', title: 'NO YOLO · read it line by line' },
  block: { conclusion: 'failure', title: 'NO YOLO · do not merge' },
};
const conclusionFor = label => CONCLUSION[label] || { conclusion: 'neutral', title: 'YOLO after a skim' };

const bar = p => { const n = Math.max(0, Math.min(10, Math.round(p * 10))); return '█'.repeat(n) + '░'.repeat(10 - n); };
const pct = p => Math.round(p * 100) + '%';
const BUG_LABEL = s => s.replace(/_/g, ' ');

function render(result, { repo, number } = {}) {
  const { verdict, areas, hotspots, tests_needed } = result;
  const c = conclusionFor(verdict.label);
  const L = [];
  const order = ['yolo_merge', 'light_review', 'deep_review', 'block'];
  L.push('| ' + order.map(k => k.replace('_', ' ')).join(' | ') + ' |');
  L.push('|' + order.map(() => '---').join('|') + '|');
  L.push('| ' + order.map(k => { const v = pct(verdict.dist[k] || 0); return k === verdict.label ? `**${v}**` : v; }).join(' | ') + ' |');
  L.push('');
  L.push(`Answered in ${(result.latency_ms / 1000).toFixed(1)}s · ${result.hunks_scanned ?? 0} hunks · $${(result.cost_usd || 0).toFixed(5)} · ${result.model}`);
  L.push('');

  const risky = areas.filter(a => a.p >= AREA_MIN_P);
  L.push('### Risk by area');
  if (risky.length) {
    L.push('```');
    const w = Math.max(...risky.map(a => a.area.length));
    for (const a of risky) L.push(`${a.area.padEnd(w)}  ${bar(a.p)}  ${pct(a.p)}${a.file ? '  ' + a.file : ''}`);
    L.push('```');
  } else L.push('No area stands out.');
  L.push('');

  L.push('### Likely bug types');
  if (hotspots.length) {
    for (const h of hotspots.slice(0, 10)) L.push(`- ${BUG_LABEL(h.bug_type)} · \`${h.file}:${h.lines}\` · ${pct(h.p)}`);
  } else L.push('None above 30%.');
  L.push('');

  L.push('### Tests');
  L.push(tests_needed >= 0.5 ? `Likely needed (${pct(tests_needed)}).` : `Probably covered (${pct(tests_needed)} needed).`);
  L.push('');

  L.push('### Agent handoff');
  const spot = hotspots.slice(0, 10);
  if (spot.length) { L.push('```'); for (const h of spot) L.push(`skill: ${h.skill}  files: ${h.file}:L${h.start}-L${h.end}`); L.push('```'); }
  const payload = {
    verdict: verdict.label, p: +verdict.p.toFixed(3),
    areas: risky.map(a => ({ area: a.area, p: a.p, file: a.file })),
    hotspots: spot.map(h => ({ file: h.file, lines: h.lines, bug_type: h.bug_type, p: h.p, skill: h.skill })),
    tests_needed: +tests_needed.toFixed(3),
  };
  L.push('```json'); L.push(JSON.stringify(payload, null, 2)); L.push('```');
  L.push('');
  const where = repo && number ? `PR #${number} in ${repo}` : 'this PR';
  const start = spot.length ? spot.map(h => `${h.file} lines ${h.lines} (${BUG_LABEL(h.bug_type)}, ${pct(h.p)}, ${h.skill})`).join('; ') : (risky[0] && risky[0].file ? `${risky[0].file} (${risky[0].area})` : 'the largest changed file');
  L.push('Prompt for a coding agent:');
  L.push('```text');
  L.push(`Investigate ${where}. Start with ${start}. Check each spot for the named defect, confirm or rule it out, and report file:line evidence.${tests_needed >= 0.5 ? ' Add tests for the changed behavior.' : ''}`);
  L.push('```');
  L.push('');
  L.push(`[decision.land / pr-review](${FOOTER})`);

  const annotations = hotspots.slice(0, 50).map(h => ({
    path: h.file, start_line: h.start, end_line: Math.max(h.start, h.end),
    annotation_level: h.p >= 0.6 ? 'failure' : 'warning',
    title: `${BUG_LABEL(h.bug_type)} · ${pct(h.p)}`,
    message: `A decision model rates ${BUG_LABEL(h.bug_type)} as the likeliest defect in these lines (${pct(h.p)}). Suggested skill: ${h.skill}.`,
  }));
  return { title: c.title, summary: L.join('\n'), conclusion: c.conclusion, annotations };
}

module.exports = { render, conclusionFor, bar, FOOTER };
