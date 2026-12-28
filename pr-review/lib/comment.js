'use strict';
// PR conversation output: one summary comment (edited on each push), inline review comments on hotspots,
// and an optional coding-agent handoff tag. Needs the App's pull_requests: write permission.
const { reasons, conclusionFor } = require('./render.js');

const MARKER = '<!-- yolo-merge:summary -->';
const HANDOFF_TAG = { claude: '@claude', codex: '@codex' };
const PARTLY = 'Partly checked · see the notes';
const pct = p => Math.round(p * 100) + '%';
const BUG = s => String(s).replace(/_/g, ' ');

function agentPrompt(result, { repo, number }) {
  const spots = (result.hotspots || []).slice(0, 5);
  const top = (result.areas || []).filter(a => a.p >= 0.5).slice(0, 3);
  const where = spots.length
    ? spots.map(h => `- ${h.file}:${h.start}-${Math.max(h.start, h.end)}: possible ${BUG(h.bug_type)} (${pct(h.p)})`).join('\n')
    : top.map(a => `- ${a.file || 'changed files'}: ${a.area} risk ${pct(a.p)}`).join('\n');
  return `yolo-merge flagged PR #${number} in ${repo}. Investigate these spots, confirm or rule out each one with file:line evidence, fix the confirmed ones, and add a test for each fix:\n${where}${result.tests_needed >= 0.5 ? '\nThe diff likely needs tests for the changed behavior.' : ''}\nReply with what you confirmed, what you ruled out, and the commits you pushed.`;
}

function summaryComment(result, { repo, number, checkUrl, handoff, notes = [], partly } = {}) {
  const c = conclusionFor(result.verdict.label);
  const R = reasons(result);
  const L = [MARKER, partly ? `### ~ ${PARTLY}` : `### ${R.no ? '✗' : '✓'} ${c.title}  ·  ${result.verdict.raised_by ? `repo rule \`${result.verdict.raised_by}\`` : pct(result.verdict.p)}`];
  for (const n of notes) L.push('', n);
  if (R.why.length) { L.push(''); for (const w of R.why.slice(0, 6)) L.push(`- ${w}`); }
  if (result.learned && result.learned.length) { L.push('', '**Repo rules applied** (`.yolo-merge.md`)'); for (const a of result.learned.slice(0, 6)) L.push(`- ${a}`); }
  if (R.no) {
    L.push('', '<details><summary>Prompt for a coding agent</summary>', '', '```text', agentPrompt(result, { repo, number }), '```', '</details>');
    if (handoff && HANDOFF_TAG[handoff]) L.push('', `${HANDOFF_TAG[handoff]} ${agentPrompt(result, { repo, number })}`);
  }
  L.push('', `<sub>${checkUrl ? `[Full check](${checkUrl}) · ` : ''}${(result.latency_ms / 1000).toFixed(1)} s · ${result.model} · [yolo-merge](https://decision.land/pr/) · teach it your repo with a \`.yolo-merge.md\` file</sub>`);
  return L.join('\n');
}

// Inline comments only on lines the diff touches (GitHub rejects others); right side, on the hotspot's last line.
function inlineComments(result, files) {
  const touched = new Map();
  for (const f of files || []) {
    const lines = new Set(); let n = 0;
    for (const row of String(f.patch || '').split('\n')) {
      const h = row.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
      if (h) { n = +h[1]; continue; }
      if (row.startsWith('-') || row.startsWith('\\')) continue; // "\ No newline at end of file" is not a line of the file
      if (row.startsWith('+')) lines.add(n);
      n++;
    }
    touched.set(f.filename, lines);
  }
  const out = [];
  for (const h of (result.hotspots || []).filter(x => x.p >= 0.5).slice(0, 5)) {
    const set = touched.get(h.file); if (!set || !set.size) continue;
    let line = null;
    for (let l = Math.max(h.start, h.end); l >= h.start; l--) if (set.has(l)) { line = l; break; }
    if (line == null) continue;
    out.push({ path: h.file, line, side: 'RIGHT', body: `**Possible ${BUG(h.bug_type)}** (${pct(h.p)}) in lines ${h.start}-${Math.max(h.start, h.end)}. Check this first; suggested: \`${h.skill}\`.\n\n<sub>yolo-merge · a starting point, not a finding</sub>` });
  }
  return out;
}

async function listAll(call, path) {
  const rows = [];
  for (let page = 1; ; page++) {
    const part = await call('GET', `${path}?per_page=100&page=${page}`);
    rows.push(...part);
    if (part.length < 100) return rows;
  }
}

// app: this app's slug. Another person or app can post text that starts with the marker, and that comment is not ours to edit.
async function postConversation(call, { repo, number, sha, result, files, checkUrl, handoff, notes, partly, app }) {
  const no = reasons(result).no;
  const mine = (await listAll(call, `/repos/${repo}/issues/${number}/comments`))
    .filter(c => c.body && c.body.startsWith(MARKER) && (!app || !c.user || c.user.login === `${app}[bot]`));
  const existing = mine[mine.length - 1];
  // Tag the agent once per PR: a new comment with the tag the first time the PR is NO YOLO. Later pushes edit that comment
  // in place (edits never re-trigger agents), so the agent is not started again on every push.
  const tagged = !!(handoff && HANDOFF_TAG[handoff] && no) && !mine.some(c => c.body.includes(`\n${HANDOFF_TAG[handoff]} `));
  const body = summaryComment(result, { repo, number, checkUrl, handoff: tagged ? handoff : null, notes, partly });
  if (existing && !tagged) await call('PATCH', `/repos/${repo}/issues/comments/${existing.id}`, { body });
  else await call('POST', `/repos/${repo}/issues/${number}/comments`, { body });
  // Inline notes: skip a spot already noted (same file and bug type) on an earlier push.
  let comments = no ? inlineComments(result, files) : [];
  if (comments.length) {
    const prior = await listAll(call, `/repos/${repo}/pulls/${number}/comments`).catch(() => []);
    const seen = new Set(prior.filter(c => c.body && c.body.includes('<sub>yolo-merge')).map(c => `${c.path}|${(c.body.match(/^\*\*Possible ([^*]+)\*\*/) || [])[1]}`));
    comments = comments.filter(c => !seen.has(`${c.path}|${(c.body.match(/^\*\*Possible ([^*]+)\*\*/) || [])[1]}`));
  }
  if (comments.length) await call('POST', `/repos/${repo}/pulls/${number}/reviews`, { commit_id: sha, event: 'COMMENT', body: `yolo-merge marked ${comments.length} spot${comments.length > 1 ? 's' : ''} to check first.`, comments });
  return { comment: existing && !tagged ? 'updated' : 'created', inline: comments.length, tagged };
}

module.exports = { summaryComment, inlineComments, agentPrompt, postConversation, MARKER, PARTLY };
