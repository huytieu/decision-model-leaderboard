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

// Text that an agent or a test wrote, as Markdown. GitHub drops a tag that it does not know, such as the one in List<String>,
// and a comment or a code fence that stays open hides the rest of the report. Code in backticks shows as it is.
const md = t => { t = closed(String(t ?? '')); return t.split(/(^\s*```[\s\S]*?^\s*```|`[^`\n]+`)/m).map((p, i) => (i % 2 ? p : p.replace(/</g, '&lt;'))).join(''); };
const closed = t => ((t.match(/^\s*```/gm) || []).length % 2 ? `${t}\n\`\`\`` : t);
// The start of a report that is too long. What the cut left open is closed, so the rest of the page still shows. GitHub refuses NUL.
const fit = (t, n) => {
  t = t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  if (t.length > n) t = closed(t.slice(0, n - 80)) + ((t.slice(0, n - 80).match(/^<details>/gm) || []).length > (t.slice(0, n - 80).match(/^<\/details>/gm) || []).length ? '\n\n</details>' : '') + '\n\nThe report was cut here.';
  return t.toWellFormed();
};
// What a report says about failed tests without a scenario id: the repo's own tests, or a setup step such as a sign-in. Only the
// names of their projects: a title or an error can hold an account. A test that passed on its last try did not fail.
function failedOthers(rows) {
  const last = new Map(); for (const r of rows) if (!scenarioId(r.title)) last.set(`${r.project}\0${r.title}`, r);
  const bad = [...last.values()].filter(r => failedCheck(r.status)), n = bad.length, where = [...new Set(bad.map(r => String(r.project || 'default').replace(/[^\w .-]/g, '_').slice(0, 60)))];
  return n ? { short: `${n} other test${n > 1 ? 's' : ''} failed`, text: `${n} test${n > 1 ? 's' : ''} without a scenario id failed (project ${where.join(', ')}). It can be a test of the repo or a setup step, such as a sign-in, that other tests need. The errors are only in results.json in the run folder.` } : null;
}
// Where the evidence goes: only to this repo on GitHub. A push address of the checkout is used when it surely leads there, so an
// SSH key or a host alias works; else the HTTPS address. git can still rewrite an address (url.<base>.insteadOf and pushInsteadOf),
// so git itself says where each one leads before anything is sent. Returns the name of the remote to push to.
function addRemote({ sh, DIR, ev, repo }) {
  const run = (cmd, a, o) => { try { return sh(cmd, a, o); } catch { return ''; } }, git = (...a) => run('git', ['-C', ev, ...a]).trim(), name = 'evidence';
  const urls = new Map();
  for (const l of run('git', ['-C', DIR, 'config', '--get-regexp', '^remote\\..*\\.(push)?url$']).split('\n')) {
    const m = /^remote\.(.*)\.(push)?url (.*)$/i.exec(l); if (!m) continue;
    const r = urls.get(m[1]) || urls.set(m[1], { url: [], push: [] }).get(m[1]); (m[2] ? r.push : r.url).push(m[3]);
  }
  // An address with a password is not used: it would show in the message of a failed command.
  const own = [...urls.values()].flatMap(r => (r.push.length ? r.push : r.url)).filter(u => !u.startsWith('-') && !/^https?:\/\/[^/]*@/i.test(u));
  // The host that ssh connects to, asked from the ssh command that git uses. Empty when that command cannot tell. "printenv"
  // reads the environment that sh gives git, which can be smaller than the one of this process.
  const env = k => run('printenv', [k]).trim();
  const sshHost = (host, port) => {
    const cmd = env('GIT_SSH_COMMAND') || git('config', 'core.sshCommand') || (env('GIT_SSH') ? '"$GIT_SSH"' : 'ssh');
    return (/^hostname (\S+)$/m.exec(run('sh', ['-c', `${cmd} -G "$@"`, 'ssh', ...(port ? ['-p', port] : []), host], { timeout: 10_000, stdio: ['ignore', 'pipe', 'ignore'] })) || [])[1] || '';
  };
  const leadsHome = u => {
    const web = /^(https|ssh):\/\/(?:([^/@]*)@)?([\w.-]+)(?::(\d+))?\/(.*)$/i.exec(u), scp = web ? null : /^(?:([^/@:]+)@)?([\w.-]+):(?!\/\/)(.*)$/.exec(u);
    const [host, port, at] = web ? [web[3], web[4], web[5]] : scp ? [scp[2], '', scp[3]] : [];
    if (!host || host.startsWith('-') || at.replace(/^\/+/, '').replace(/\/+$/, '').replace(/\.git$/i, '').toLowerCase() !== repo.toLowerCase()) return false;
    if (web && /^https$/i.test(web[1])) return host.toLowerCase() === 'github.com' && (!port || port === '443');
    return ['github.com', 'ssh.github.com'].includes(sshHost(host, port).toLowerCase());
  };
  git('remote', 'add', name, `https://github.com/${repo}.git`);
  for (const u of [...own, `https://github.com/${repo}.git`]) {
    git('remote', 'set-url', name, u);
    const ends = [git('remote', 'get-url', '--all', name), git('remote', 'get-url', '--push', '--all', name)].flatMap(t => t.split('\n'));
    if (ends.every(leadsHome)) return name;
  }
  throw new Error(`the git settings of this computer send https://github.com/${repo} to another place, so nothing was sent`);
}
// The hook that ended a git command, from git's own trace, or ''.
function refusedBy(trace) {
  const hooks = new Map(); let last = '';
  try { for (const l of fs.readFileSync(trace, 'utf8').split('\n').filter(Boolean)) { const e = JSON.parse(l), k = `${e.sid} ${e.child_id}`; if (e.event === 'child_start' && e.child_class === 'hook') hooks.set(k, e.hook_name || 'git'); if (e.event === 'child_exit' && e.code && hooks.has(k)) last = hooks.get(k); } } catch {}
  return last;
}
// A name from the sandbox's result files or from an agent's file becomes part of a file name here. Untrusted, "../" in it would
// write outside the evidence folder, so a name keeps only safe characters, and a write must land inside the folder.
const safe = t => String(t).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 100);
const within = (dir, f) => path.resolve(dir, f).startsWith(path.resolve(dir) + path.sep);
// "S3", "Q1", or "P7-S3" for a test of pull request 7 below this one in a stack.
export const scenarioId = title => (/^((?:P\d+-)?[SQ]\d+)\b/.exec(title) || [])[1];
// The result of one check over every size and try: passed, skipped, not tested, or the first status that is not a pass.
// unproven: it passed, and it passed with a wrong expected result too, so its check cannot fail.
const statuses = results => {
  const byId = {};
  for (const r of results) { const id = scenarioId(r.title); if (id) (byId[id] = byId[id] || []).push(r); }
  const statusOf = id => { const rs = (byId[id] || []).filter(r => r.status !== 'skipped'); if (!rs.length) return (byId[id] || []).length ? 'skipped' : 'not tested'; const bad = rs.find(r => r.status !== 'passed'); return bad ? bad.status : rs.some(r => r.can_fail === false) ? 'unproven' : 'passed'; };
  return { byId, statusOf };
};
const NO_RUN = ['skipped', 'not tested'];
const failedCheck = status => !['passed', 'unproven', ...NO_RUN].includes(status);
// grades.json comes from an agent, so each field gets the shape that the report needs. A class nobody knows is a question.
const CLASSES = ['product defect', 'pre-existing defect', 'test defect', 'environment', 'needs confirmation'];
// The requirements that a scenario checks: "R1", or "R1, R4".
export const covers = (s, id) => String((s && s.requirement) || '').split(/[\s,;]+/).includes(String(id));
// The requirements that no scenario checks, each with the reason that the plan gives in not_tested, or ''.
export function uncovered(plan) {
  const list = v => (Array.isArray(v) ? v.filter(Boolean) : []), said = list(plan && plan.not_tested).map(n => (typeof n === 'string' ? n : Object.values(n).join(' ')));
  return list(plan && plan.requirements).filter(q => q.id).slice(0, 10).filter(q => !list(plan.scenarios).some(s => covers(s, q.id))).map(q => {
    const why = said.find(t => new RegExp(`^\\W*${String(q.id).replace(/\W/g, '\\$&')}\\b\\W*(?:\\w|[^\\x00-\\x7f])`).test(t)) || '';
    return { id: String(q.id), why };
  });
}
// Marks the findings that an earlier text on the pull request reports. A match counts only when its quote is in that text.
export function markKnown(grades, said, matches) {
  // Only spaces and Markdown marks may differ: "a < b" is not "a > b".
  const flat = t => String(t || '').replace(/[*_`~\\]/g, '').replace(/\s+/g, ' ').trim();
  for (const g of grades) {
    delete g.known;
    const m = (Array.isArray(matches) ? matches : []).find(x => x && x.id === g.id && ['same', 'close'].includes(x.match)), t = m && said.find(x => x.id === m.said), quote = m ? flat(m.quote) : '';
    if (t && quote.split(' ').length >= 7 && flat(t.text).includes(quote)) g.known = { match: m.match, where: t.where, who: t.who, url: t.url };
  }
}
export const SAID_IN = ['the description', 'a review', 'a review comment', 'a comment'];
export function cleanGrades(list) {
  const text = v => (v === undefined || v === null ? '' : Array.isArray(v) ? v.map(text).filter(Boolean).join('; ') : typeof v === 'object' ? JSON.stringify(v) : String(v));
  return (Array.isArray(list) ? list : []).filter(g => g && typeof g === 'object' && !Array.isArray(g)).map(g => {
    const out = { ...g }, id = text(g.id).trim(), kind = text(g.class).trim().toLowerCase();
    for (const k of ['severity', 'workflow', 'diff_misses', 'trigger', 'unproved', 'source', 'file', 'line', 'fix', 'same_as', 'note', 'cause']) out[k] = text(g[k]);
    for (const k of ['title', 'expected', 'actual']) out[k] = text(g[k]) || 'not given';
    // Only the known stage may say that a finding was reported before, in the words that it uses.
    const k = g.known; delete out.known;
    if (k && ['same', 'close'].includes(k.match) && SAID_IN.includes(k.where)) out.known = { match: k.match, where: k.where, who: text(k.who), url: text(k.url) };
    return { ...out, id: scenarioId(id) || id, class: CLASSES.includes(kind) ? kind : 'needs confirmation', steps: (Array.isArray(g.steps) ? g.steps.map(text) : text(g.steps).split('\n').map(t => t.replace(/^\s*(\d+[.)]|-)\s+/, ''))).filter(t => t.trim()) };
  });
}
// The first line of a build's output in which a compiler or a tool says what is wrong. The lines of a package manager or a task
// runner that only say "the command failed" do not count, and neither does a full disk, memory or the network: those
// say nothing about the change. Empty when the output holds no such line.
export function toolError(output) {
  const WRAP = /npm (error|ERR!)(?!.*missing script)|ELIFECYCLE|Lerna|Nx\)|running target|failed tasks|command failed|exit(ed)?( with)?( exit)? (code|status)|^Hint:|make(\[\d+\])?: \*\*\*|execution failed for task|build failed with an exception|^error Command/i;
  const OUTSIDE = /ENOSPC|no space left|out of memory|heap limit|\bKilled\b|\b(?:ETIMEDOUT|ECONNRE\w*|ENOTFOUND|EAI_AGAIN)\b|\b(?:HTTP|status|code)[ :/]*(?:401|403|429|50[234])\b|\bE(?:401|403|429)\b|unauthorized|timed out|i\/o timeout|connection refused|no such host|could not resolve host/i;
  const SAYS = /\berror\b\s*([A-Z]+\d+|\[|:|,)|\d\s+error\s|\b(\w*Error|ERROR|FATAL)\b\s*[:\])]|\bERROR in\b|cannot (find|resolve|import|use)\b|(could not|failed to) (find|resolve|compile)|module not found|unresolved (import|reference)|is not exported by|command not found|\bundefined: |missing script/i;
  // A compiler of any language, in any human language, names the place: file.ext:12:5, dir/file.ext:12: or file.ext(12,5).
  // A bare name.ext:443 can be a host with its port, so it is no place.
  const PLACE = /[\w)\]-]\.[a-z]\w{0,11}(?::\d+:\d|\(\d+[,)])|[\\/][^\s:]*[\w)\]-]\.[a-z]\w{0,11}:\d+[:,)]/i;
  const placed = l => !/^at /.test(l) && PLACE.test(l.replace(/\b(?!file:)\w+:\/\/[^\s"']+/gi, ' '));
  const lines = String(output || '').replace(/\u001b\[[0-9;]*m/g, '').split('\n').map(l => l.trim()).filter(l => l && !WRAP.test(l) && !/\bwarning\b|^w: |\b0 errors?\b/i.test(l));
  // A word in quotes is code, such as the type "unauthorized", and says nothing about the network.
  const outside = l => OUTSIDE.test(l.replace(/(["'`])[^"'`]*\1/g, ''));
  const said = lines.find(l => (SAYS.test(l) || (placed(l) && /: /.test(l))) && !outside(l)) || (lines.some(outside) ? '' : lines.find(placed));
  return (said || '').slice(0, 300);
}

// git writes a name with a letter outside ASCII in quotes, with the bytes as octal numbers.
const plainName = l => l.replace(/^(\+\+\+ )"(.*)"$/, (all, head, name) => head + Buffer.from(name.replace(/\\([0-7]{3})/g, (x, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\(["\\])/g, '$1'), 'latin1').toString('utf8'));
// The lines that a diff adds, and the lines beside a pure removal, as file -> set of line numbers after the change.
function changedLines(diff) {
  const files = new Map(); let at = null, n = 0, gone = false, left = 0, was = 0;
  for (const l of String(diff || '').split('\n')) {
    const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (hunk) { was = +(hunk[1] ?? 1); n = +hunk[2]; left = +(hunk[3] ?? 1); gone = false; continue; }
    // Inside a hunk a line is content, also when it starts with "+++" or "---".
    if (was > 0 || left > 0) {
      if (l[0] === '+') { if (at) at.add(n); n++; left--; gone = false; }
      else if (l[0] === '-') { gone = true; was--; if (at && !was && !left) at.add(n - 1); }
      else if (l[0] !== '\\') { if (gone && at) at.add(n - 1).add(n); gone = false; n++; was--; left--; }
      continue;
    }
    const to = /^\+\+\+ (?:b\/)?(.*?)\t?$/.exec(plainName(l));
    if (to) { if (to[1] === '/dev/null') at = null; else files.set(to[1], at = new Set()); }
  }
  return files;
}
// An agent writes a line as 12, "120-128", "L120" or "L120-L128".
const linesOf = line => (/(\d+)(?:\s*-\s*L?(\d+))?/i.exec(String(line ?? '')) || []).slice(1);
const placeOf = d => `${d.file}${linesOf(d.line).length ? `:${d.line}` : ''}`;
const isChanged = (files, file, line) => {
  const f = String(file || '').replace(/^\.\//, ''), [a, b] = linesOf(line);
  const key = f && (files.has(f) ? f : [...files.keys()].find(k => f.endsWith(`/${k}`)));
  if (!key || !a) return false;
  for (let i = +a; i <= Math.min(+(b || a), +a + 50); i++) if (files.get(key).has(i)) return true;
  return false;
};
// The words of a grade or of a reviewer's note that say that the fault is older than this change.
const OLDER = /(?<!\b(?:not|never|nor|than) (?:the |a )?)(?:\bnot (?:a regression (?:of|from)|caused by|introduced (?:by|in))|\b(?:did|does) not (?:cause|introduce) (?:it|this)|\bpredates? (?:this|the) (?:PR|pull request|change|diff|commit)|\bpre-?existing (?:bug|defect|fault|issue|problem|error|failure|gap|flaw|behaviou?r)\b|\b(?:is|was|are|were|be|as|likely|probably) pre-?existing\b|^\s*pre-?existing\s*[:.,;]|\(pre-?existing\)|\balready (?:so |there |present |broken )?on (?:the )?base|\bbase(?: commit| branch)? (?:does|did|sends|sent|saves|saved|has|had|gives|gave|keeps|kept|returns|returned|shows|showed|behaves|behaved) (?:it )?the same|\bfails (?:the same way )?on (?:the )?base (?:commit )?too|\bthe same on (?:the )?base)/i;
const saysOlder = t => { t = String(t || '').replace(/\s+/g, ' '); const m = OLDER.exec(t); return m ? t.slice(Math.max(0, t.lastIndexOf('. ', m.index) + 1), m.index + m[0].length + 80).split('. ')[0].trim().slice(0, 240) : ''; };

// "Bug from this PR" needs evidence that the change caused it. Either the test passes on the base commit and fails here, or
// the grade names a changed line that makes the fault and nobody says that the fault is older. markBase has
// already moved every bug whose test fails on the base commit with the same message. A bug without the evidence becomes
// a question, or "already on the base branch" when a reader says it is older and its line did not change.
export function settleCause(grades, { RUN, state }) {
  let diff = ''; try { diff = fs.readFileSync(path.join(RUN, 'diff.patch'), 'utf8'); } catch {}
  const files = changedLines(diff), { weak, suspects } = readCritique(RUN), ff = state.failfirst || {};
  const bugs = grades.filter(g => g.class === 'product defect' && g.id !== 'BUILD');
  const by = g => (g.caused_by && typeof g.caused_by === 'object' && !Array.isArray(g.caused_by) ? g.caused_by : {});
  const named = g => { const c = by(g); return [[c.file, c.line], [g.file, g.line]].find(([f, l]) => isChanged(files, f, l)); };
  // Grades that share one cause share its line: the grader links them with same_as.
  const group = g => bugs.filter(x => x === g || x.id === g.same_as || x.same_as === g.id || (g.same_as && x.same_as === g.same_as));
  const settled = bugs.map(g => {
    if (ff[g.id] === 'passes on base') return [g, 'product defect', 'the same test passes on the base commit and fails here'];
    const c = by(g), line = named(g) || group(g).map(named).find(Boolean);
    const notes = [...weak, ...suspects].filter(x => String(x.id) === g.id).map(x => x.why);
    const older = [...notes, g.note, g.title, g.actual, g.trigger, g.diff_misses, c.why].map(saysOlder).find(Boolean) || (String(c.on_base || '').trim().toLowerCase() === 'wrong' ? `the base commit handles it the same way${c.why ? `: ${String(c.why).slice(0, 200)}` : ''}` : '');
    const ran = ff[g.id] ? 'the test fails on the base commit with another message, or cannot run there' : 'the test did not run on the base commit';
    if (older && !line) return [g, 'pre-existing defect', `by reading, not by a run: this change did not touch the line, and the reviewer wrote "${older}"`];
    if (older) return [g, 'needs confirmation', `${ran}, and the reviewer wrote "${older}"`];
    if (!line) return [g, 'needs confirmation', `${ran}, and no line that this pull request changed is named as the cause`];
    return [g, 'product defect', `changed line \`${line[0]}:${line[1]}\`; ${ran}`];
  });
  for (const [g, kind, why] of settled) { g.class = kind; g.cause = why; if (kind === 'pre-existing defect') g.base = why; }
  return settled.filter(([, kind]) => kind !== 'product defect').map(([g]) => g);
}
// plan.json is a file an agent wrote, so a wrong shape must not stop a report.
function planOf(RUN) {
  let plan; try { plan = RUN && JSON.parse(fs.readFileSync(path.join(RUN, 'plan.json'), 'utf8')); } catch {}
  if (!plan || typeof plan !== 'object') plan = {};
  const scenarios = (Array.isArray(plan.scenarios) ? plan.scenarios : []).filter(s => s && typeof s === 'object' && s.id !== undefined).map(s => ({ ...s, id: String(s.id), behavior: String(s.behavior || s.title || '') }));
  return { ...plan, scenarios };
}
// critique.json comes from an agent. null, or a part with the wrong shape, counts as empty.
export function readCritique(RUN) {
  let c; try { c = JSON.parse(fs.readFileSync(path.join(RUN, 'critique.json'), 'utf8')); } catch {}
  const list = k => (c && Array.isArray(c[k]) ? c[k].filter(x => x && typeof x === 'object') : []);
  return { ux: list('ux'), weak: list('weak'), suspects: list('suspects').filter(x => x.id), fixed_tests: list('fixed_tests') };
}
// The round-2 checks: the suspects, and every test that ran without a line in plan.json or critique.json, so that no result
// is left out of the count.
function suspectsOf(RUN, scenarios, byId) {
  const { suspects } = readCritique(RUN), known = new Set([...scenarios, ...suspects].map(x => String(x.id)));
  return [...suspects, ...Object.keys(byId).filter(id => !known.has(id)).map(id => ({ id, behavior: byId[id][0].title.slice(id.length).replace(/^:?\s*/, '') }))];
}
// Worst first. A bug with no severity sits between high and medium, so it keeps its full section.
const RANK = { critical: 0, high: 1, medium: 3, low: 4 };
const rank = d => RANK[String(d.severity || '').toLowerCase()] ?? 2;
// One cause is one bug, and same_as links a grade to the grade that shows the same cause. The class of either can change
// after the grader wrote the link: an assumed step, a single failure, the base commit or the second reviewer. So the links
// are settled here, where they are counted. In each class a cause keeps one grade that counts, and the others point at it.
export function groupCauses(grades) {
  const byId = new Map(grades.map(g => [g.id, g])), next = g => String(g.same_as || '').trim();
  const cause = g => {
    const seen = [g.id];
    while (byId.has(next(g))) {
      g = byId.get(next(g));
      const at = seen.indexOf(g.id);
      if (at >= 0) return seen.slice(at).sort()[0]; // a loop of links is one cause
      seen.push(g.id);
    }
    return g.id;
  };
  const groups = {};
  for (const g of grades) { const k = `${cause(g)}|${g.class}`; (groups[k] = groups[k] || []).push(g); }
  const lead = new Map();
  for (const [k, list] of Object.entries(groups)) { const head = list.find(g => k === `${g.id}|${g.class}`) || [...list].sort((a, b) => rank(a) - rank(b))[0]; for (const g of list) lead.set(g, head); }
  return grades.map(g => ({ ...g, same_as: lead.get(g) === g ? '' : lead.get(g).id }));
}

// verdictDir: where check-run.md and check-run.json go. run.mjs passes a folder outside the checkout for an untrusted run.
export async function postReport({ RUN, DIR, state, sh, log, verdictDir = RUN }) {
  const { UNTRUSTED, PREVIEW, EVIDENCE_URL } = mode();
  const plan = planOf(RUN);
  // A test with no scenario id, such as the sign-in step of the repo's own setup project, is no check: it gets no column, and its
  // pictures and trace can show an account. A Playwright config without project names gives an empty one.
  const rows = JSON.parse(fs.readFileSync(path.join(RUN, 'results.json'), 'utf8')), own = rows.filter(r => scenarioId(r.title)), others = failedOthers(rows);
  const results = own.map(r => ({ ...r, project: String(r.project || 'default') }));
  const graded = cleanGrades(JSON.parse(fs.readFileSync(path.join(RUN, 'grades.json'), 'utf8')));
  settleCause(graded, { RUN, state });
  // The base commit builds and this one does not, twice, and a compiler or a tool says why: that is a bug of this change, and
  // no test had to find it. Without that message nobody can tell, so the build counts as not tested.
  const noBuild = state.build_failed && !state.build_failed.repaired ? state.build_failed : null, said = noBuild ? toolError(noBuild.error) : '';
  const buildBug = !!said && noBuild.base === 'builds';
  const buildOpen = !noBuild || buildBug ? '' : noBuild.base === 'fails' ? 'the base commit does not build either' : noBuild.base !== 'builds' ? 'it is not known whether the base commit builds' : 'the base commit builds, but the output here holds no message of a compiler or a tool, so the cause is not known';
  if (buildBug) graded.push(...cleanGrades([{ id: 'BUILD', class: 'product defect', severity: 'Critical', title: 'The build fails with this change', steps: [`Run \`${noBuild.command.slice(0, 160)}\` on this commit`], expected: 'The build finishes, as it does on the base commit.', actual: said, source: 'the same command on the base commit', cause: 'the same build passes on the base commit and failed twice here' }]));
  const grades = groupCauses(graded);
  const sha7 = state.sha.slice(0, 7);

  // 1. Evidence branch: screenshots, a GIF per failing run, traces and the plan.
  const ev = fs.mkdtempSync(path.join(os.tmpdir(), 'qe-ev-'));
  const rel = `pr-${state.pr}/${sha7}`;
  const dst = path.join(ev, rel);
  fs.mkdirSync(dst, { recursive: true });
  const files = {};
  results.forEach(r => {
    const id = scenarioId(r.title);
    const key = `${id}-${r.project}`, fkey = safe(key);
    // One check can have several results at one size: a second try, or two tests. The pictures of a failure are the evidence.
    const bad = r.status !== 'passed' && r.status !== 'skipped';
    if (!files[key] || (bad && !files[key].bad)) files[key] = { shots: [], gif: null, trace: null, bad };
    if (!bad && files[key].bad) return;
    for (const a of (Array.isArray(r.attachments) ? r.attachments : []).filter(x => x && x.path && x.type)) {
      const src = path.join(RUN, 'evidence', a.path);
      if (!fs.existsSync(src) || (UNTRUSTED && !inside(path.join(RUN, 'evidence'), src))) continue;
      if (a.type.startsWith('image/')) {
        const n = `${fkey}-${files[key].shots.length + 1}${safe(path.extname(a.path)) || '.png'}`;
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
  // The programs of the prove stage and what they printed, so that a reader can check each verdict.
  if (graded.some(g => g.probe) && fs.existsSync(path.join(RUN, 'probes'))) fs.cpSync(path.join(RUN, 'probes'), path.join(dst, 'probes'), { recursive: true });
  // The natural-language cases, as the external runner got them: the files a QE team takes over.
  let cases = []; try { cases = JSON.parse(fs.readFileSync(path.join(RUN, 'runner-results.json'), 'utf8')); } catch {}
  cases = (Array.isArray(cases) ? cases : []).filter(c => c && /^S\d{1,3}$/.test(String(c.id)) && Array.isArray(c.steps));
  for (const c of cases) { const src = path.join(RUN, 'evidence', 'runner', c.id, 'inputs', 'flow.json'); if (fs.existsSync(src) && (!UNTRUSTED || inside(path.join(RUN, 'evidence'), src))) { fs.mkdirSync(path.join(dst, 'cases'), { recursive: true }); fs.copyFileSync(src, path.join(dst, 'cases', `${c.id}.flow.json`)); c.file = `cases/${c.id}.flow.json`; } }
  // One look file per project, whatever its name. The transcripts beside them stay on this machine, and so does what a link points at.
  const looks = fs.readdirSync(RUN, { withFileTypes: true }).filter(f => f.isFile() && /^look-.*\.json$/.test(f.name) && !f.name.endsWith('-agent.json')).map(f => f.name);
  for (const f of ['plan.json', 'runner-results.json', 'grades.json', 'critique.json', ...looks, 'markup.json', 'timeline.jsonl']) if (fs.existsSync(path.join(RUN, f))) fs.copyFileSync(path.join(RUN, f), path.join(dst, f));
  // The full file stays in the run folder: the error of a failed sign-in can print an account.
  fs.writeFileSync(path.join(dst, 'results.json'), JSON.stringify(own, null, 2));
  const branch = 'yolo-merge-qe';
  // The factory's writes list decides what leaves the machine. QE_PREVIEW=1 or an empty list writes the report locally only.
  const writes = new Set(PREVIEW ? [] : (state.writes || ['check_run', 'evidence_branch']));
  let evSha = 'local', url = EVIDENCE_URL ? () => EVIDENCE_URL : n => `file://${path.join(dst, n)}`;
  const img = n => (evSha === "local" ? url(n) : `${url(n)}?raw=true`);
  // One address cannot serve a picture, so with QE_EVIDENCE_URL a picture becomes a link.
  const embed = (alt, n) => (!url(n) ? `${alt}: \`${n}\`` : EVIDENCE_URL ? `[${alt}](${EVIDENCE_URL})` : `![${alt}](${img(n)})`);
  // A file that did not leave this computer has no address, so a posted report gives its name.
  const link = (text, n) => (url(n) ? `[${text}](${url(n)})` : `${text}: \`${n || 'report-evidence/'}\``);
  let kept = null; // why the evidence was not pushed
  if (writes.has('evidence_branch')) {
    // The user's own hooks run on this commit and push: one can be a secret scanner or a rule of the company. Git itself says in
    // its trace whether a hook refused. Then the evidence stays here, and the report still comes out.
    // "env" adds the trace to the environment that sh gives a command, so git gets no more than that.
    const trace = path.join(ev, '.git', 'qe-trace.jsonl'), git = (...a) => sh('env', [`GIT_TRACE2_EVENT=${trace}`, 'git', '-C', ev, ...a]);
    try {
      sh('git', ['init', '-q', '-b', branch, ev]);
      const remote = addRemote({ sh, DIR, ev, repo: state.repo });
      let hasBranch = false; try { git('fetch', '-q', '--depth', '1', remote, branch); hasBranch = true; } catch {}
      if (hasBranch) git('reset', '-q', '--soft', 'FETCH_HEAD');
      git('add', '-f', rel); // -f: the user's own ignore rules say nothing about evidence
      // Not signed: the author is "yolo-merge QE", and the user's key must not vouch for a commit that the user did not write.
      git('-c', 'user.name=yolo-merge QE', '-c', 'user.email=qe@users.noreply.github.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', `QE evidence for #${state.pr} at ${sha7}`);
      git('push', '-q', remote, `HEAD:refs/heads/${branch}`);
      evSha = git('rev-parse', 'HEAD').trim();
      url = n => `https://github.com/${state.repo}/blob/${evSha}/${rel}/${n}`;
      log('report', `evidence pushed to ${branch} at ${evSha.slice(0, 7)}`);
    } catch (e) {
      // A scanner can print the very secret that it found. So the words go into a file that no run ever pushes, and into a report
      // on this computer, never into the timeline or a posted report.
      const all = [e.stderr, e.stdout].filter(Boolean).join('\n') || String(e.message || ''), lines = all.split('\n').map(l => l.trim()).filter(Boolean);
      const said = lines.find(l => !/^error: failed to push/.test(l)) || lines[0] || 'no reason given';
      fs.writeFileSync(path.join(RUN, 'evidence-push.log'), all);
      kept = { hook: refusedBy(trace), said: said.replace(/`/g, "'").slice(0, 300) };
      fs.cpSync(dst, path.join(RUN, 'report-evidence'), { recursive: true });
      if (writes.has('check_run')) url = () => '';
      log('report', `evidence not pushed, ${kept.hook ? `your own ${kept.hook} hook stopped it` : 'git could not push it'}. In the run folder: evidence-push.log has the reason, report-evidence/ has the files`);
    }
  }

  // The pictures of one check: a size where it failed comes first.
  const evidenceOf = id => { const all = Object.keys(files).filter(k => k.startsWith(`${id}-`) && (files[k].gif || files[k].shots.length)).map(k => files[k]); return all.find(f => f.bad) || all[0]; };

  // 2. Check run text.
  const { byId, statusOf } = statuses(results);
  // One cause is one bug: a grade with same_as is another case that shows a bug already counted.
  const broken = grades.filter(g => g.class === 'product defect'), defects = broken.filter(g => !g.same_as);
  const testDefects = grades.filter(g => g.class === 'test defect');
  const confirm = grades.filter(g => g.class === 'needs confirmation' || g.class === 'environment');
  // A real bug that also fails on the base commit: reported in full, never counted against this merge.
  const preExisting = grades.filter(g => g.class === 'pre-existing defect' && !g.same_as);
  const crit = { ...readCritique(RUN), suspects: suspectsOf(RUN, plan.scenarios, byId) };
  const viewports = [...new Set(results.map(r => r.project))];
  const every = [...plan.scenarios, ...crit.suspects], total = every.length, having = s => every.filter(x => statusOf(x.id) === s).length;
  const ok = having('passed'), unproven = having('unproven'), open = every.filter(x => NO_RUN.includes(statusOf(x.id))).length;
  // A failure that the grader left out is not known to be a bug, and the run is not clean.
  const ungraded = every.filter(x => failedCheck(statusOf(x.id)) && !grades.some(g => g.id === x.id));
  // The driver's own checks in the running app. They come from the sandbox.
  const appChecks = Object.keys(state.fullapp || {}).map(scn => { try { return [scn, JSON.parse(fs.readFileSync(path.join(RUN, 'evidence', 'fullapp-out', scn, 'checks.json'), 'utf8')).checks.filter(Boolean)]; } catch { return [scn, []]; } });
  const appFailed = appChecks.filter(([scn, c]) => state.fullapp[scn].exit !== 0 || c.some(x => !x.pass)).length;
  const unsightly = crit.ux.filter(x => String(x.grade).toLowerCase() === 'broken').length;
  const asks = confirm.filter(g => g.class === 'needs confirmation').sort((a, b) => rank(a) - rank(b)), env = confirm.length - asks.length;
  const missed = uncovered(plan);
  // A finding that someone already wrote on the pull request is confirmed here, not found here.
  // One cause is one bug, so a report of any case of it counts for the bug.
  const knownOf = d => { const all = [d, ...grades.filter(g => d.id && g.same_as === d.id && g.class === d.class)].map(g => g.known).filter(Boolean); return all.find(k => k.match === 'same') || all[0]; };
  const again = defects.filter(g => (knownOf(g) || {}).match === 'same').length;
  // Everything that keeps a run from being clean, in the words of the title.
  const unsettled = [
    others && others.short,
    ungraded.length && `${ungraded.length} failed, not graded`,
    asks.length && `${asks.length} need${asks.length > 1 ? '' : 's'} a decision${asks[0].severity.toLowerCase() in RANK ? ` (${asks[0].severity.toLowerCase()})` : ''}`,
    env && `${env} stopped by the environment`,
    testDefects.length && `${testDefects.length} with a wrong test`,
    unproven && `${unproven} not proved, the check cannot fail`,
    missed.length && `${missed.length} asked for and not tested`,
    appFailed && `${appFailed} failed in the running app`,
    unsightly && `${unsightly} broken on screen`,
    buildOpen && `the build not tested${noBuild.base === 'fails' ? ', it fails on the base commit too' : ''}`,
  ].filter(Boolean);
  const count = [`${ok}/${total} checks passed`, ...(open && open < total ? [`${open} not tested`] : []), ...unsettled].join(' · '), onBase = `${preExisting.length} bug${preExisting.length > 1 ? 's' : ''} already on the base branch`;
  // "No bugs" needs at least one check that passed and nothing unsettled. A run that proved nothing never reads as a clean one.
  const title = defects.length ? `${defects.length} bug${defects.length > 1 ? 's' : ''} from this PR${again ? ` (${again === defects.length ? '' : `${again} `}already reported)` : ''} · ${count}`
    : preExisting.length ? `${ok && !unsettled.length ? 'No bugs from this PR · ' : ''}${onBase} · ${count}`
    : open === total ? [`Nothing tested · 0/${total} checks ran to a result`, ...unsettled].join(' · ')
    : `${unsettled.length ? 'Not settled' : ok ? 'No bugs found' : 'No check passed'} · ${count}`;
  const L = [];
  L.push(`**Route:** ${state.route.label} (${state.route.reason}) · **Head:** \`${sha7}\` · **Environment:** cloud sandbox, built from the PR head in ${state.sandbox.setup_s}s${state.sandbox.start_ok ? ', the app started there' : ''}`);
  // A change shows an effect when at least one scenario ends differently on the two commits.
  const onBoth = Object.entries(state.failfirst || {}).filter(([id]) => !NO_RUN.includes(statusOf(id))), failBoth = onBoth.filter(([, v]) => v !== 'passes on base').length;
  if (onBoth.length && onBoth.every(([id, v]) => (v !== 'passes on base') === failedCheck(statusOf(id)))) L.push('', `**Effect of the change:** not shown. ${failBoth ? `All ${onBoth.length} scenarios end the same way with and without this change: ${onBoth.length - failBoth} pass and ${failBoth} fail on both commits` : `No scenario fails on the base commit, so all ${onBoth.length} pass with and without this change`}.`);
  if (state.build_failed) L.push('', state.build_failed.repaired ? `**Build:** the first build command failed, \`${state.build_failed.command.slice(0, 160)}\`. A smaller build worked, and the tests ran on that.` : `**Build:** the build failed, \`${state.build_failed.command.slice(0, 160)}\`. Only code-level tests ran. ${buildOpen ? `The build is not tested: ${buildOpen}.` : 'The base commit builds with the same command.'}`);
  if (state.as_of) L.push('', '**Earlier commit:** tested with the pull request text of that time. Nothing newer was read.');
  if (kept) L.push('', `**Evidence:** not pushed. ${kept.hook ? `Your own \`${kept.hook}\` hook stopped it` : 'Git could not push it'}${writes.has('check_run') ? '. The reason is in `evidence-push.log`' : `: \`${kept.said}\``}. The files are in \`report-evidence/\` in the run folder.`);
  if (others) L.push('', `**Other tests:** ${others.text}`);
  const unfinished = Object.entries(state.failed || {});
  if (unfinished.length) L.push('', `**Stages that did not finish:** ${unfinished.map(([id, f]) => `${id} (${clip(f.reason, 160)})`).join('; ')}`);
  if ((state.left_out || []).length) L.push('', `**Not sent to the sandbox, because the names or contents look like secrets:** ${state.left_out.map(f => `\`${f}\``).join(', ')}`);
  L.push('');
  L.push(`| Bugs from this PR | Already on base | Passed | Test defects | Needs confirmation | Not tested |`);
  L.push(`|---|---|---|---|---|---|`);
  L.push(`| **${defects.length}** | ${preExisting.length} | ${ok}/${total} | ${testDefects.length} | ${confirm.length} | ${open} |`);
  L.push('');
  const ff = state.failfirst || {};
  L.push(`**Sizes:** ${viewports.filter(v => v !== 'runner').join(', ') || 'none'}${cases.length ? ` · **Natural-language cases:** ${cases.filter(c => c.result === 'FLOW_PASSED').length}/${cases.length} passed in an external runner` : ''} · **Fail-first:** ${Object.values(ff).filter(v => v !== 'passes on base').length}/${Object.keys(ff).length} scenarios fail on the base commit${state.failfirst_note ? ` (${state.failfirst_note})` : ''}${defects.some(g => g.id !== 'BUILD') ? ` · **Second opinion:** ${defects.every(g => g.second_opinion || g.id === 'BUILD') ? 'every bug re-checked blind by a model from another family' : 'none, so these bugs come from one model family'}` : ''}`);
  L.push('');
  const sameCause = d => grades.filter(g => g.same_as === d.id && g.class === d.class);
  const shown = g => ({ ...g, steps: g.steps.map(md), ...Object.fromEntries(['title', 'workflow', 'trigger', 'diff_misses', 'expected', 'actual', 'source', 'fix', 'base', 'cause', 'note'].filter(k => g[k]).map(k => [k, md(g[k])])) });
  const saidIn = d => { const k = knownOf(d), words = `${k.where}${k.who ? ` by ${k.who.replace(/[^\w[\]-]/g, '')}` : ''}`; return /^https:\/\/[^\s()<>]+$/.test(k.url) ? `[${words}](${k.url})` : words; };
  const knownTail = d => (knownOf(d) ? ` · ${knownOf(d).match === 'same' ? 'already reported in' : 'close to a report in'} ${saidIn(d)}` : '');
  // The plan's own test command calls the code directly. Only a browser or the runner sees the product.
  const codeOnly = d => !!plan.run_command && d.id !== 'BUILD' && !(byId[d.id] || []).some(r => r.project === 'runner');
  const bug = raw => {
      const d = shown(raw);
      const e = evidenceOf(d.id);
      L.push(`### ${d.id}: ${d.title}`);
      if (d.severity) L.push(`**Severity:** ${d.severity}  `);
      if (knownOf(d)) L.push(`**${knownOf(d).match === 'same' ? 'Already reported' : 'Close to an earlier report'}:** ${saidIn(d)}  `);
      if (codeOnly(d)) L.push('**Shown by:** a test that calls the code. Not seen in the running product.  ');
      if (d.workflow) L.push(`**Workflow:** ${d.workflow}  `);
      const start = String((plan.scenarios.find(s => s.id === d.id) || {}).start_state || '');
      if (start) L.push(`**Start:** ${start === 'normal' ? 'normal use' : `put in place: ${start.replace(/[^a-z ]/gi, '')}`}  `);
      if (d.trigger) L.push(`**What sets it off:** ${d.trigger}  `);
      const also = sameCause(d);
      if (also.length) L.push(`**Same cause:** ${also.map(g => `${g.id}, ${md(g.title)}`).join('; ')}  `);
      if (d.probe) L.push(`**Printed by a program that ran the real dependency:** \`${code(d.probe.seen)}\`  `);
      if (d.diff_misses) L.push(`**Why reading the diff misses it:** ${d.diff_misses}  `);
      if (d.file) L.push(`**Where:** \`${placeOf(d)}\``);
      L.push('');
      if (d.steps.length) L.push('**Steps**', ...d.steps.map((s, i) => `${i + 1}. ${s}`), '');
      L.push(`**Expected:** ${d.expected}  `);
      L.push(`**Actual:** ${d.actual}  `);
      L.push(`**Source of the expectation:** ${d.source || 'not given'}`);
      if (d.fix) L.push(`**Likely fix:** ${d.fix}`);
      if (e) {
        L.push('');
        if (e.gif) L.push(embed(`${d.id} recording`, e.gif));
        else L.push(embed(`${d.id} screenshot`, e.shots[e.shots.length - 1]));
        L.push(`${link('All screenshots', '')} · ${e.trace ? `${link('Trace', e.trace)} (open with \`npx playwright show-trace\`)` : ''}`);
      }
      if (d.second_opinion) L.push(`**Second opinion:** ${d.second_opinion.reviewer} says ${d.second_opinion.verdict}`);
      if (d.base) L.push(`**On the base commit:** ${d.base}`);
      else if (d.cause) L.push(`**Why it is from this PR:** ${d.cause}`);
      L.push('');
  };
  // Critical and high get a full section, and so does a bug with no severity. Medium and low get one line.
  const bugs = all => {
    const sorted = [...all].sort((a, b) => rank(a) - rank(b)), minor = sorted.filter(d => rank(d) >= 3);
    sorted.filter(d => rank(d) < 3).forEach(bug);
    if (!minor.length) return;
    L.push(`**${minor.length} medium or low**`, '');
    for (const d of minor) L.push(`- ${d.id} · ${d.severity} · ${flat(d.title, 300)}${d.file ? ` · \`${placeOf(d)}\`` : ''}${sameCause(d).length ? ` · same cause: ${sameCause(d).map(g => g.id).join(', ')}` : ''}${knownTail(d)}${codeOnly(d) ? ' · shown by a code test only' : ''}${d.probe ? ` · a program printed: \`${code(d.probe.seen, 300)}\`` : ''}${d.cause ? ` · ${d.class === 'product defect' ? 'from this PR' : 'on base'}: ${flat(d.cause, 400)}` : ''}`);
    L.push('');
  };
  // Each requirement and each behavior, from its scenarios. A cell is one line of table text.
  const flat = (t, n = 160) => md(String(t ?? '').replace(/\s+/g, ' ').slice(0, n)).replace(/\|/g, '\\|');
  const code = (t, n) => String(t ?? '').replace(/\s+/g, ' ').replace(/`/g, "'").slice(0, n);
  const stateOf = (list, words) => {
    const bad = list.filter(s => broken.some(d => d.id === s.id));
    if (bad.length) return `${words.bug} · ${bad.map(s => s.id).join(', ')}`;
    if (!list.length) return words.none;
    if (list.every(s => NO_RUN.includes(statusOf(s.id)))) return 'not tested';
    return list.every(s => statusOf(s.id) === 'passed') ? `${words.ok} · ${list.map(s => s.id).join(', ')}` : words.open;
  };
  const asked = Array.isArray(plan.requirements) ? plan.requirements.filter(q => q && q.id).slice(0, 10) : [];
  if (asked.length) {
    L.push('## Asked for', '', '| Requirement | Quote | State |', '|---|---|---|');
    for (const q of asked) L.push(`| ${flat(q.id, 8)} | ${flat(q.quote)} | ${stateOf(plan.scenarios.filter(s => covers(s, q.id)), { bug: 'not met', none: `not tested · ${flat((missed.find(m => m.id === String(q.id)) || {}).why || 'the plan has no case and gives no reason', 300)}`, ok: 'met', open: 'not settled' })} |`);
    L.push('');
  }
  const behaviors = (Array.isArray(plan.behaviors) ? plan.behaviors : []).filter(Boolean);
  if (behaviors.length) {
    L.push('## Coverage by behavior', '', '| Behavior | State |', '|---|---|');
    for (const b of behaviors) L.push(`| ${flat(b.behavior)} | ${stateOf(plan.scenarios.filter(s => s.behavior === b.behavior || s.behavior === b.id), { bug: 'bug', none: 'not tested', ok: 'passed', open: 'not settled' })} |`);
    L.push('');
  }
  // Cost as the tools reported it. Nothing is estimated, and the sandbox is not priced until it is deleted.
  let usd = state.model && typeof state.model.cost_usd === 'number' ? state.model.cost_usd : null;
  for (const f of fs.readdirSync(RUN)) if (f.endsWith('-agent.json')) { try { const c = JSON.parse(fs.readFileSync(path.join(RUN, f), 'utf8')).total_cost_usd; if (typeof c === 'number') usd = (usd || 0) + c; } catch {} }
  // spent: the time of the earlier commands of this run, when it stopped and went on.
  const minutes = state.began ? Math.max(1, Math.round(((state.spent || 0) + Date.now() - Date.parse(state.began)) / 60000)) : null;
  const per = n => `${minutes ? `${Math.round(minutes / n)} min` : 'time not recorded'} · ${usd === null ? 'model cost not reported' : `model ${(usd / n).toFixed(2)} USD`}`;
  L.push(`**Time and cost:** ${per(1)}, sandbox not priced yet · **Per confirmed bug:** ${defects.length ? per(defects.length) : 'no confirmed bug'}`, '');
  if (defects.length) { L.push('## Bugs this PR adds'); bugs(defects); }
  if (preExisting.length) { L.push('## Bugs already on the base branch'); L.push('Real bugs that this PR did not cause, so they do not block this merge. The same test fails on the base commit, unless the bug says that this comes from reading.'); L.push(''); bugs(preExisting); }
  if (markup.some(a => a.issues.length) || appFailed) {
    L.push('## In the running app');
    L.push(`The whole product ran in the sandbox with mocked backends (${Object.entries(state.fullapp || {}).map(([k, v]) => `${k}: ${v.exit === 0 ? 'ran' : 'driver failed'}`).join(', ')}). The driver's own checks are exact; the notes on the screenshots come from a model that reads images and are not graded results.`);
    L.push('');
    for (const [scn, c] of appChecks) {
      const bad = c.filter(x => !x.pass);
      if (bad.length) L.push(`**${scn} checks that failed:** ${bad.map(x => `\`${x.id}\``).join(', ')}`, '');
    }
    for (const a of markup.filter(x => x.issues.length)) {
      L.push(`**${a.scenario}** · ${a.shot}`);
      a.issues.forEach((x, i) => L.push(`${i + 1}. **${md(x.kind)}: ${md(x.title)}.** ${md(x.detail)}`));
      const pic = fs.existsSync(path.join(dst, `app-${safe(a.scenario)}-${safe(a.overlay)}`)) ? a.overlay : a.shot;
      L.push('', embed(`${a.scenario} marked up`, `app-${safe(a.scenario)}-${safe(pic)}`), '');
    }
  }
  // A note that blames older code never stands beside a bug from this PR. Only a run on the base commit outweighs such a note.
  crit.weak = crit.weak.map(x => (broken.some(g => g.id === String(x.id)) && saysOlder(x.why) ? { ...x, why: 'The reviewer took this for an older fault. The run on the base commit shows that it is not: the test passes there.' } : x));
  if (crit.ux.length || crit.weak.length) {
    L.push('## Seen in the screenshots and the tests');
    L.push('Notes of the reviewer that opened the evidence. An issue marked broken keeps the run from being clean.', '');
    for (const x of [...crit.ux].sort((a, b) => (String(b.grade).toLowerCase() === 'broken') - (String(a.grade).toLowerCase() === 'broken'))) L.push(`- **${flat(x.id, 12)}** (${flat(x.grade, 12)}) ${flat(x.element, 120)}: ${flat(x.cause, 300)}${x.fix ? ` Likely fix: ${flat(x.fix, 200)}` : ''}`);
    if (crit.weak.length) L.push('', `<details><summary>${crit.weak.length} checks that prove less than their title, or only guard old behavior</summary>`, '', ...crit.weak.map(x => `- ${flat(x.id, 12)}: ${flat(x.why, 300)}`), '', '</details>');
    L.push('');
  }
  if (cases.length) {
    // One line of text per step, so the case reads the way a tester would run it by hand.
    const one = t => flat(t, 300);
    const WORD = { FLOW_PASSED: 'passed', FLOW_FAILED: 'failed', FLOW_BLOCKED: 'blocked', FLOW_UNVERIFIED: 'unverified', TIMED_OUT: 'timed out', NO_RESULT: 'no result', UNSTABLE: 'unstable' };
    L.push('## Cases for QE');
    L.push('Natural-language cases that an external runner drove in a real browser against this build. Each one is a file a QE team can keep and run again. The runner judges its own steps, so a failed case counts as a bug only after the grading above.');
    L.push('');
    for (const c of cases) {
      L.push(`**${c.id}: ${one(c.behavior)}** · ${WORD[c.result] || 'no result'}${c.file ? ` · ${link('case file', c.file)}` : ''}`);
      L.push('');
      // A passed case counts for more when the same steps with a wrong outcome were seen to fail.
      const again = c.second ? `second run: ${WORD[c.second.result] || 'no result'}${c.confirmed ? ' at the same step' : ''} · ` : '';
      L.push(`${again}able to fail: ${c.can_fail === true ? 'yes' : c.can_fail === false ? 'no' : 'not shown'}`);
      L.push('');
      L.push('| # | Step | Expected | Result |', '|---|---|---|---|');
      c.steps.slice(0, 12).forEach((x, i) => L.push(`| ${i + 1} | ${one(x.name)} | ${one(x.expected)} | ${one(x.outcome)}${x.outcome !== 'passed' && x.reason ? `: ${one(x.reason)}` : ''} |`));
      L.push('');
    }
  }
  // ---- Coverage as a text UI. People read the panel; agents read the fixed words (PASS FAIL SKIP) or the JSON block.
  const checks = [
    ...plan.scenarios.map(x => ({ id: x.id, round: 1, behavior: String(x.behavior) })),
    ...crit.suspects.map(x => ({ id: String(x.id), round: /^P\d+-/.test(x.id) ? 3 : 2, behavior: String(x.behavior || '') })).sort((a, b) => a.round - b.round),
  ];
  const cell = (id, vp) => { const rs = (byId[id] || []).filter(r => r.project === vp); if (!rs.length) return '-'; if (rs.every(r => r.status === 'skipped')) return 'SKIP'; return rs.every(r => r.status === 'passed' || r.status === 'skipped') ? 'PASS' : 'FAIL'; };
  const VERDICT = { 'product defect': 'BUG from this PR', 'pre-existing defect': (state.stack || []).length ? 'inherited from below' : 'bug already on base', 'needs confirmation': 'owner decides', 'test defect': 'test was wrong', environment: 'environment' };
  for (const c of checks) {
    c.sizes = Object.fromEntries(viewports.map(vp => [vp, cell(c.id, vp)]));
    c.base = ff[c.id] ? (ff[c.id] === 'passes on base' ? 'PASS' : 'FAIL') : '-';
    const g = grades.find(x => x.id === c.id);
    c.verdict = g ? VERDICT[g.class] || g.class : (Object.values(c.sizes).includes('FAIL') ? 'not graded' : statusOf(c.id) === 'unproven' ? 'cannot fail' : Object.values(c.sizes).includes('PASS') ? 'ok' : 'not tested');
    if (g && g.file) c.where = placeOf(g);
    const e = evidenceOf(c.id);
    if (e) c.evidence = url(e.gif || e.shots[e.shots.length - 1]);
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
  if (state.reuse) T.push(`REUSED   same patch as run ${state.reuse.from}: plan and tests reused, run again on this commit`, '');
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
    if (c.round === 3 && c === checks.find(x => x.round === 3)) T.push('  -- regression: tests of the pull requests below this one --');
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
  for (const c of checks) L.push(`| ${c.id} | ${flat(c.behavior)} | ${c.verdict} | ${c.where ? `\`${c.where}\`` : ''} | ${c.evidence ? `[open](${c.evidence})` : ''} |`);
  L.push('', '</details>', '');
  // For agents: the same data as JSON. Hidden on the page, returned by the checks API.
  const machine = { schema: 'yolo-merge-qe/v1', repo: state.repo, pr: state.pr, head: state.sha, base: state.base, route: state.route.label, verdict: title, sizes: viewports, stack: (state.stack || []).map(x => ({ pr: x.pr, head: x.head })), reuse: state.reuse || null,
    checks: checks.map(({ id, round, behavior, sizes, base, verdict, where, evidence }) => ({ id, round, behavior, sizes, base, verdict, where, evidence })) };
  // Unicode escapes keep the JSON valid and make '<', '>' and '--' impossible inside the comment.
  const machineBlock = `<!-- yolo-merge-qe/v1\n${JSON.stringify(machine).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/-/g, '\\u002d')}\n-->`;
  if (testDefects.length || confirm.length) {
    L.push('## Not counted against the merge');
    for (const g of [...testDefects, ...confirm]) L.push(`- **${g.id}** (${g.class}${g.note ? ', ' + flat(g.note, 300) : ''}): ${flat(g.title, 300)}. ${flat(g.actual, 2000)}${knownTail(g)}${g.cause ? ` Not called a bug from this PR: ${flat(g.cause, 600)}.` : ''}${g.probe && g.probe.verdict === 'not a bug' ? ` A program with the real dependency showed the opposite: ${flat(g.probe.why, 300)}` : ''}`);
    L.push('');
  }
  L.push(`Every result carries a machine check and saved evidence: ${EVIDENCE_URL ? `[evidence artifact](${EVIDENCE_URL})` : ['plan.json', 'results.json', 'timeline.jsonl'].map(f => link(f.split('.')[0], f)).join(' · ')}.`);
  const room = 64000 - machineBlock.length;
  const summary = room > 2000 ? fit(L.join('\n'), room) + '\n' + machineBlock : fit(L.join('\n'), 64000);

  // GitHub refuses the whole check run when one line is not a number, and an agent may write "120-128".
  const lineOf = d => +linesOf(d.line)[0];
  const annotations = [...defects, ...preExisting].filter(d => d.file && lineOf(d) > 0).slice(0, 50).map(d => ({ path: d.file, start_line: lineOf(d), end_line: lineOf(d), annotation_level: d.class === 'pre-existing defect' ? 'warning' : 'failure', title: `${d.id}: ${d.title}`.slice(0, 255), message: `Expected: ${d.expected}\nActual: ${d.actual}`.slice(0, 64000) }));
  // Green only when every stage finished and every check ran and passed. An untested check is never a pass.
  const conclusion = defects.length ? 'failure' : (grades.length || ok < total || !total || unfinished.length || unsettled.length ? 'neutral' : 'success');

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
    body: JSON.stringify({ name: 'yolo-merge QE', head_sha: state.sha, status: 'completed', conclusion, ...(url('') ? { details_url: url('') } : {}), output: { title, summary, annotations } }),
  });
  const cr = await res.json();
  if (!res.ok) throw new Error(`check run ${res.status}: ${JSON.stringify(cr).slice(0, 300)}`);
  log('report', `check run ${cr.html_url}`);
  fs.rmSync(ev, { recursive: true, force: true });
  return { check_run: cr.html_url, evidence: url(''), conclusion, title };
}

// A run that stopped still reports: the stage and the reason, what ran with which result, and the stages to run again.
// A failure without a grade is never called a bug, and nothing here reads as a finished run.
// grades: what the grade stage wrote, when it finished and a later stage did not.
// results: the rows of the tests that ran. next: the ids of the stages to run again. waits: a usage limit or a passing
// model error stopped it, or 'time' when the run was cut off, so there is nothing to fix. planned: false when the plan on disk belongs to an earlier run.
const clip = (t, n) => { t = String(t).replace(/\s+/g, ' '); return t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n - 3) > n / 2 ? t.lastIndexOf(' ', n - 3) : n - 3) + '...'; };
export async function postBlocked({ RUN, state, stage, reason, results = [], grades = [], next = [], waits = false, planned = true, log, verdictDir = RUN }) {
  const { PREVIEW, UNTRUSTED } = mode();
  const plan = planOf(planned ? RUN : ''), scenarios = plan.scenarios;
  const sha7 = (state.sha || '').slice(0, 7), s = n => (n === 1 ? '' : 's');
  const { byId, statusOf } = statuses(results), did = Object.keys(byId).length > 0;
  const checks = [...scenarios, ...(did ? suspectsOf(RUN, scenarios, byId) : [])].map(c => ({ ...c, id: String(c.id), behavior: String(c.behavior || ''), status: statusOf(String(c.id)) }));
  const passed = checks.filter(c => c.status === 'passed'), open = checks.filter(c => NO_RUN.includes(c.status)), failed = checks.filter(c => failedCheck(c.status)), unproven = checks.filter(c => c.status === 'unproven');
  const gradeOf = c => grades.find(g => g.id === c.id), ungraded = failed.filter(c => !gradeOf(c)), bugs = groupCauses(grades).filter(g => g.class === 'product defect' && !g.same_as);
  const outcome = !did && ['runbook', 'env', 'run', 'collect'].includes(stage) ? 'Testing blocked' : 'Stopped';
  const why = String(reason || 'unknown').replace(/\s+/g, ' ').slice(0, 300);
  const sent = ['run', 'collect'].includes(stage);
  const title = did ? `Stopped at ${stage} · ${bugs.length ? `${bugs.length} bug${s(bugs.length)} from this PR · ` : ''}${passed.length}/${checks.length} checks passed${ungraded.length ? ` · ${ungraded.length} failed, not graded` : ''}${open.length ? ` · ${open.length} not tested` : ''} · run not finished`
    : `${outcome} at ${stage} · ${scenarios.length} scenario${s(scenarios.length)} planned, ${sent ? 'no result came back' : 'not run'}`;
  const ran = checks.length - open.length;
  const verdict = !did ? (sent ? 'no test result came back' : 'no test ran')
    : `${ran} of ${checks.length} checks ran: ${passed.length} passed, ${failed.length} failed${unproven.length ? `, ${unproven.length} passed with a check that cannot fail` : ''}. ${!failed.length ? 'The run did not finish, so this is not a clean result.' : ungraded.length === failed.length ? 'No failure was graded, so none is known to be a bug or a wrong test.' : `Graded: ${failed.length - ungraded.length} of ${failed.length}. Bugs from this PR: ${bugs.length}.`}`;
  // Text of the tests goes into a code block, so it must not hold the marks that end one.
  const plain = (t, n) => clip(String(t ?? '').replace(/\u001b\[[0-9;]*m/g, '').replace(/`/g, "'"), n);
  const w = Math.max(60, ...checks.map(c => 8 + Math.min(70, c.behavior.length)));
  const P = [`yolo-merge QE  ${state.repo}#${state.pr} @ ${sha7}${state.route ? `  route: ${state.route.label}` : ''}`, '='.repeat(w + 14),
    `VERDICT  ${outcome.toUpperCase()}: ${verdict}`, `STOPPED  ${stage}: ${why}`, ...(state.build_failed && !state.build_failed.repaired ? [`BUILD    failed: ${plain(state.build_failed.command, 160)}`] : []), ...(failedOthers(results) ? [`OTHER    ${failedOthers(results).text}`] : []), ...(next.length ? [`TO RUN   ${next.join(', ')}`] : []), ''];
  const row = (c, end) => `  ${c.id.padEnd(5)} ${plain(c.behavior, w - 10).padEnd(w - 8)}${end}`;
  const WORD = { passed: 'PASS', unproven: 'CANNOT FAIL', failed: 'FAIL', timedOut: 'TIMED OUT', interrupted: 'NO VERDICT', skipped: 'SKIP', 'not tested': 'not run' }, ff = state.failfirst || {};
  if (did) {
    P.push(`${(grades.length ? 'CHECKS' : 'CHECKS (nothing is graded)').padEnd(w)}${'RESULT'.padEnd(12)}BASE`);
    for (const c of checks) P.push(row(c, `${(WORD[c.status] || 'FAIL').padEnd(12)}${ff[c.id] ? (ff[c.id] === 'passes on base' ? 'PASS' : 'FAIL') : '-'}`));
    P.push('', '  BASE: the same test on the base commit. A test for new behavior is expected to fail there.', '');
    for (const c of failed) {
      const g = gradeOf(c);
      if (g) { P.push(`GRADED  ${c.id} · ${g.class}${g.severity ? ` · ${plain(g.severity, 20)}` : ''} · ${plain(g.title, 160)}`, `        Expected: ${plain(g.expected, 220)}`, `        Actual: ${plain(g.actual, 220)}`); continue; }
      const bad = byId[c.id].filter(r => r.status !== 'passed' && r.status !== 'skipped'), said = String(bad[0].error || '').split('\n').find(l => l.trim());
      P.push(`NOT GRADED  ${c.id} · ${[...new Set(bad.map(r => r.project))].join(', ')} · ${plain(said || 'no error text', 220)}`);
    }
    if (failed.length) P.push('');
  } else if (checks.length) {
    P.push(`${`PLANNED (${sent ? 'no result' : 'not run'})`.padEnd(w)}LEVEL`);
    for (const c of checks) P.push(row(c, c.level || ''));
    P.push('');
  }
  // The plan wrote these before any test ran.
  for (const n of Array.isArray(plan.not_tested) ? plan.not_tested : []) P.push(`${did ? 'PLAN NOTE ' : 'NOT TESTED'}  ${plain(typeof n === 'string' ? n : (n && (n.what || n.scenario)) || JSON.stringify(n), 120)}`);
  const word = c => (!did ? 'not run' : c.status === 'passed' ? 'passed, run not finished' : open.includes(c) ? 'not tested' : c.status === 'unproven' ? 'cannot fail' : (gradeOf(c) || {}).class || 'not graded');
  const machine = { schema: 'yolo-merge-qe/v1', repo: state.repo, pr: state.pr, head: state.sha, base: state.base, route: state.route && state.route.label, verdict: title, outcome: outcome === 'Testing blocked' ? 'blocked' : 'stopped', stopped: { stage, reason: why, waits: !!waits }, next,
    checks: checks.map(c => ({ id: c.id, behavior: c.behavior, level: c.level, ...(did ? { result: c.status } : {}), verdict: word(c) })) };
  const machineBlock = `<!-- yolo-merge-qe/v1\n${JSON.stringify(machine).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/-/g, '\\u002d')}\n-->`;
  // An untrusted run starts from an empty folder every time, so it has nothing to go on from.
  const again = [waits === 'time' ? 'The run was cut off. There is nothing to fix.' : waits ? 'The model was not available. There is nothing to fix: wait, then go on.' : 'Fix the cause, then go on.',
    UNTRUSTED || !next.length ? 'The next run starts again from the first stage.'
      : `${state.key ? 'Run the same command again on this commit. It keeps the finished stages and runs only the ones named under TO RUN. ' : (state.stages || {}).plan ? '' : 'Run the same command again. '}To run them by name: \`node pr-review/qe/run.mjs ${next.join(',')}\` with the same flags. To start again from the first stage: the same command with \`--fresh yes\`.`];
  const text = ['```text', ...P, '```', '', again.join(' '), '', `In the run folder: ${did ? '`results.json` has every result, `evidence/` has the output, and ' : ''}\`${stage === 'env' ? 'evidence/env-setup.log' : /^(run|collect)/.test(stage) ? 'evidence/run.log' : 'timeline.jsonl'}\` is the log for this stage.`].join('\n');
  const room = 64000 - machineBlock.length, summary = room > 2000 ? `${fit(text, room)}\n\n${machineBlock}` : fit(text, 64000);
  const writes = new Set(PREVIEW ? [] : (state.writes || ['check_run', 'evidence_branch']));
  if (!writes.has('check_run') || !state.sha) {
    const out = path.join(verdictDir, 'check-run.md');
    fs.mkdirSync(verdictDir, { recursive: true });
    fs.writeFileSync(out, `# ${title}\n\n${summary}\n`);
    fs.writeFileSync(path.join(verdictDir, 'check-run.json'), JSON.stringify({ title, summary, conclusion: 'neutral', annotations: [] }));
    log('report', `stopped report written to ${out}, nothing posted`);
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
  log('report', `stopped check run ${cr.html_url}`);
  return { check_run: cr.html_url, conclusion: 'neutral', title };
}
