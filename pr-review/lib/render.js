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
const ruleName = v => `${v.title}${v.status === 'experimental' ? ' (experimental)' : ''}`;

// "20 of 143 hunks" when the review did not read all of them.
const hunkCount = r => { const n = r.hunks_scanned ?? 0, all = Math.max(n, r.hunks_total ?? 0); return `${all > n ? `${n} of ${all}` : n} ${all === 1 ? 'hunk' : 'hunks'}`; };

const EMPTY_PACK = 'every rule there is experimental. Set `experimental: true` in the config file to use them.';

// A path rule of the repo raised the verdict (see learned.js).
const repoRule = verdict => `repo rule ${verdict.raised_by}`;
// Why the verdict: top risky areas, top hotspots, missing tests. Shared by the check title, the summary and the terminal panel.
function reasons(result) {
  const { verdict, areas = [], hotspots = [], tests_needed = 0, violations = [] } = result;
  const no = verdict.label === 'deep_review' || verdict.label === 'block';
  const risky = areas.filter(a => a.p >= 0.5).slice(0, 3);
  const spots = hotspots.slice(0, 3);
  const why = [];
  for (const a of risky) why.push(`${a.area} risk ${pct(a.p)}${a.file ? ' in ' + a.file : ''}`);
  for (const h of spots) why.push(`${BUG_LABEL(h.bug_type)} at ${h.file}:${h.start} (${pct(h.p)})`);
  for (const v of violations.slice(0, 3)) why.push(`breaks ${ruleName(v)} (${v.pack}): ${v.file}:${v.start} (${pct(v.p)})`);
  if (tests_needed >= 0.6) why.push(`tests likely needed (${pct(tests_needed)})`);
  // Check title: every risky area with its score, then the hotspot count and missing tests.
  const parts = [...(verdict.raised_by ? [repoRule(verdict)] : []), ...risky.map(a => `${a.area} ${pct(a.p)}`)];
  if (spots.length) parts.push(`${hotspots.length} hotspot${hotspots.length > 1 ? 's' : ''}`);
  if (violations.length) parts.push(`${violations.length} rule violation${violations.length > 1 ? 's' : ''}`);
  if (tests_needed >= 0.6) parts.push('no tests');
  const short = no ? parts.join(', ') : verdict.raised_by ? repoRule(verdict) : (verdict.label === 'light_review' && risky[0] && risky[0].file ? `skim ${risky[0].file}` : '');
  return { no, why, short };
}

function render(result, { repo, number } = {}) {
  const { verdict, areas, hotspots, tests_needed } = result;
  const violations = result.violations || [];
  const c = conclusionFor(verdict.label);
  const R = reasons(result);
  const L = [];
  if (verdict.raised_by) L.push(`The repo rule \`${verdict.raised_by}\` raised this verdict. The table shows what the model answered.`, '');
  if (R.why.length) {
    L.push(R.no ? '### Why NO YOLO' : '### Worth a look');
    for (const w of R.why) L.push(`- ${w}`);
    L.push('');
  }
  const order = ['yolo_merge', 'light_review', 'deep_review', 'block'];
  L.push('| ' + order.map(k => k.replace('_', ' ')).join(' | ') + ' |');
  L.push('|' + order.map(() => '---').join('|') + '|');
  L.push('| ' + order.map(k => { const v = pct(verdict.dist[k] || 0); return k === verdict.label ? `**${v}**` : v; }).join(' | ') + ' |');
  L.push('');
  L.push(`Answered in ${(result.latency_ms / 1000).toFixed(1)}s · ${hunkCount(result)} · $${(result.cost_usd || 0).toFixed(5)} · ${result.model}`);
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

  if (violations.length || (result.rules && result.rules.packs && result.rules.packs.length) || (result.rules && result.rules.rules)) {
    L.push('### Rules');
    if (violations.length) for (const v of violations.slice(0, 15)) L.push(`- breaks ${ruleName(v)} (${v.pack}) · \`${v.file}:${v.lines}\` · ${pct(v.p)} · ${v.severity} · fix: ${v.skill}`);
    else if (result.rules.rules) L.push(`No rule broken (${result.rules.rules} rules from ${(result.rules.packs || []).join(', ') || 'config'}).`);
    const empty = (result.rules && result.rules.empty) || [];
    if (empty.length) L.push(`No rule ran from ${empty.join(', ')}: ${EMPTY_PACK}`);
    L.push('');
  }

  L.push('### Tests');
  L.push(tests_needed >= 0.5 ? `Likely needed (${pct(tests_needed)}).` : `Not flagged (${pct(tests_needed)} likely needed).`);
  L.push('');

  const qr = result.qe_route;
  if (qr && qr.label) {
    L.push('### QE route');
    L.push(`${qr.label} (${qr.reason}): ${qr.does}.${qr.playbook ? ` Run the yolo-merge QE pass with \`${qr.playbook}\`.` : ''}`);
    L.push('');
  }

  L.push('### Agent handoff');
  const spot = hotspots.slice(0, 10);
  const vio = violations.slice(0, 10);
  if (spot.length) { L.push('```'); for (const h of spot) L.push(`skill: ${h.skill}  files: ${h.file}:L${h.start}-L${h.end}`); L.push('```'); }
  const payload = {
    verdict: verdict.label, p: +verdict.p.toFixed(3), ...(verdict.raised_by ? { raised_by: verdict.raised_by } : {}),
    areas: risky.map(a => ({ area: a.area, p: a.p, file: a.file })),
    hotspots: spot.map(h => ({ file: h.file, lines: h.lines, bug_type: h.bug_type, p: h.p, skill: h.skill })),
    tests_needed: +tests_needed.toFixed(3),
    ...(qr ? { qe_route: { route: qr.route, playbook: qr.playbook, reason: qr.reason } } : {}),
  };
  if (violations.length) payload.violations = vio.map(v => ({ rule: v.rule, pack: v.pack, title: v.title, severity: v.severity, file: v.file, lines: v.lines, p: v.p, skill: v.skill, ...(v.status ? { status: v.status } : {}) }));
  L.push('```json'); L.push(JSON.stringify(payload, null, 2)); L.push('```');
  L.push('');
  const where = repo && number ? `PR #${number} in ${repo}` : 'this PR';
  const start = spot.length ? spot.map(h => `${h.file} lines ${h.lines} (${BUG_LABEL(h.bug_type)}, ${pct(h.p)}, ${h.skill})`).join('; ') : (risky[0] && risky[0].file ? `${risky[0].file} (${risky[0].area})` : 'the largest changed file');
  L.push('Prompt for a coding agent:');
  L.push('```text');
  const rulesText = vio.length ? ` Also fix or justify these broken rules: ${vio.map(v => `${v.title} (${v.pack}) at ${v.file}:${v.start}, ${v.skill}`).join('; ')}.` : '';
  L.push(`Investigate ${where}. Start with ${start}. Check each spot for the named defect, confirm or rule it out, and report file:line evidence.${rulesText}${tests_needed >= 0.5 ? ' Add tests for the changed behavior.' : ''}${qr && qr.playbook && qr.label ? ` Then test it with the yolo-merge ${qr.label.toLowerCase()} playbook (${qr.playbook}).` : ''}`);
  L.push('```');
  L.push('');
  L.push(`[yolo-merge by decision.land](${FOOTER})`);

  const ruleNotes = violations.slice(0, 25).map(v => ({
    path: v.file, start_line: v.start, end_line: Math.max(v.start, v.end),
    annotation_level: v.severity === 'high' && v.status !== 'experimental' ? 'failure' : 'warning',
    title: `breaks ${ruleName(v)} · ${pct(v.p)}`,
    message: `Rule ${v.rule} (${v.pack}, ${v.severity}) looks broken in these lines (${pct(v.p)}). Fix: ${v.skill}.`,
  }));
  const annotations = [...ruleNotes, ...hotspots.slice(0, 50 - ruleNotes.length).map(h => ({
    path: h.file, start_line: h.start, end_line: Math.max(h.start, h.end),
    annotation_level: h.p >= 0.6 ? 'failure' : 'warning',
    title: `${BUG_LABEL(h.bug_type)} · ${pct(h.p)}`,
    message: `A decision model rates ${BUG_LABEL(h.bug_type)} as the likeliest defect in these lines (${pct(h.p)}). Suggested skill: ${h.skill}.`,
  }))];
  return { title: R.short ? `${c.title} · ${R.short}`.slice(0, 200) : c.title, summary: L.join('\n'), conclusion: c.conclusion, annotations };
}

module.exports = { render, hunkCount, EMPTY_PACK, reasons, conclusionFor, bar, FOOTER };
