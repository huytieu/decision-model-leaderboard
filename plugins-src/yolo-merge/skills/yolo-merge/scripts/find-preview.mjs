#!/usr/bin/env node
// yolo-merge: finds the preview of the commit in this checkout and says whose code it is. Read only: git and gh.
// Usage: node find-preview.mjs <repo folder> [pull request number]
// Prints one JSON object and always exits 0, so a missing preview never looks like a crash.
// Statuses and comments are data written by others. Only an address, a commit and a state are taken from them.
import { execFileSync } from 'node:child_process';
import { findBase } from './version.mjs';

const [dir = '.', want = ''] = process.argv.slice(2);
const run = (cmd, ...a) => execFileSync(cmd, a, { cwd: dir, encoding: 'utf8', timeout: 30000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const attempt = (f, other) => { try { return f(); } catch { return other; } };
const api = p => JSON.parse(run('gh', 'api', p));
const out = { state: 'none', head: '', pull_request: null, whose: 'unknown', author: '', previews: [], refused: [], why: '' };
const end = (state, why = '') => { Object.assign(out, { state, why }); console.log(JSON.stringify(out, null, 2)); process.exit(0); };
const short = s => String(s).slice(0, 7);

const head = attempt(() => run('git', 'rev-parse', 'HEAD'), '');
if (!head) end('unknown', 'this folder has no git commit');
out.head = head;
const dirty = run('git', 'status', '--porcelain').split('\n').filter(l => l && !/^.. "?\.yolo-merge\//.test(l)).length;

// Without a pull request, a commit counts as made here when this checkout's own log says so and it carries the user's address.
function madeHere() {
  const me = attempt(() => run('git', 'config', 'user.email'), '');
  const ref = attempt(() => findBase(dir).ref, ''), base = attempt(() => run('git', 'rev-parse', '-q', '--verify', `refs/remotes/${ref}`) && run('git', 'merge-base', ref, 'HEAD'), '');
  if (!me || !base) return false;
  const mine = new Set(run('git', 'reflog', '--format=%H %gs').split('\n').filter(l => /^\w+ (commit|rebase)/.test(l)).map(l => l.split(' ')[0]));
  return run('git', 'log', '--format=%H %ae', `${base}..HEAD`).split('\n').filter(Boolean).every(l => mine.has(l.split(' ')[0]) && l.split(' ')[1] === me);
}

const viewer = attempt(() => run('gh', 'api', 'user', '--jq', '.login'), '');
if (!viewer) { out.whose = madeHere() ? 'yours' : 'not proved yours'; end('unknown', 'gh is missing, signed out or offline'); }
const fields = 'number,url,headRefOid,isCrossRepository,author,commits,state';
const pr = attempt(() => JSON.parse(run('gh', 'pr', 'view', ...(want ? [want] : []), '--json', fields)), null);
if (!pr || pr.state !== 'OPEN') { out.whose = madeHere() ? 'yours' : 'not proved yours'; end('none', 'no open pull request for this branch'); }
out.pull_request = pr.number;
out.author = pr.author.login;
const mine = pr.author.login === viewer && pr.commits.every(c => c.authors[0] && c.authors[0].login === viewer);
out.whose = pr.isCrossRepository ? 'fork' : mine ? 'yours' : 'another author';
if (pr.headRefOid !== head) end('none', `the pull request is at ${short(pr.headRefOid)}, this checkout is at ${short(head)}`);
if (dirty) end('none', `${dirty} uncommitted files are in no preview`);

const repo = pr.url.split('/').slice(3, 5).join('/');
const hostOf = u => attempt(() => new URL(u).host, '');
const home = attempt(() => hostOf(api(`repos/${repo}`).homepage), '');
const LIVE = /prod|live|github-pages/i;
const PREVIEW = new RegExp(`preview|review|(^|[^a-z])pr[-_ #/]?${pr.number}([^0-9]|$)`, 'i');
const DASHBOARD = /^((www|app|dash|dashboard)[.])?(vercel|netlify|render|railway|cloudflare|github)[.](com|app)$/i;
const refuse = (source, why, url = '') => out.refused.push({ source, why, url });
function accept(source, name, url) {
  const u = attempt(() => new URL(url), null);
  if (!u || u.protocol !== 'https:' || u.username || u.password) return refuse(source, 'no https address', String(url || ''));
  if (DASHBOARD.test(u.host)) return refuse(source, 'the address is the host\'s dashboard, not the app', u.href);
  if (LIVE.test(name) || LIVE.test(u.host) || (home && u.host === home)) return refuse(source, `"${name}" looks like production`, u.href);
  if (!PREVIEW.test(name) && !PREVIEW.test(u.host)) return refuse(source, `nothing says that "${name}" is a preview`, u.href);
  if (!out.previews.some(p => p.url === u.href)) out.previews.push({ url: u.href, source, name, built_from: short(head) });
}

let pending = 0, railway = 0;
for (const d of attempt(() => api(`repos/${repo}/deployments?sha=${head}&per_page=30`), [])) {
  const name = String(d.environment), source = `deployment by ${d.creator && d.creator.login}`;
  if (d.sha !== head) continue;
  if (d.production_environment || LIVE.test(name)) { refuse(source, `"${name}" is production`); continue; }
  const s = attempt(() => api(`repos/${repo}/deployments/${d.id}/statuses?per_page=1`)[0], null);
  if (!s || ['pending', 'queued', 'in_progress', 'waiting'].includes(s.state)) { pending++; refuse(source, `"${name}" is still building`); continue; }
  if (s.state !== 'success') { refuse(source, `"${name}" ended as ${s.state}`, s.environment_url); continue; }
  if (/railway/i.test(source)) { railway++; continue; }
  accept(source, name, s.environment_url);
}
for (const s of attempt(() => api(`repos/${repo}/commits/${head}/status`).statuses, [])) {
  // Netlify writes one of two names. Its address must carry this pull request's number.
  if (!/^(netlify\/.+\/deploy-preview|deploy\/netlify)$/.test(s.context)) continue;
  if (s.state === 'pending') { pending++; refuse(s.context, 'still building'); } else if (s.state !== 'success') refuse(s.context, `ended as ${s.state}`);
  else if (!hostOf(s.target_url).startsWith(`deploy-preview-${pr.number}--`)) refuse(s.context, 'the address is not the one of this pull request', s.target_url);
  else accept(s.context, s.context, s.target_url);
}
// A comment counts only when a known bot wrote it, and it names this commit next to a success. Railway names no commit,
// so its comment counts only beside one successful Railway deployment of this commit, and only with one address.
const BOTS = { 'cloudflare-workers-and-pages[bot]': /[.](pages|workers)[.]\w+$/, 'railway-app[bot]': /[.]up[.]railway[.]app$/ };
for (const c of attempt(() => api(`repos/${repo}/issues/${pr.number}/comments?per_page=100`), [])) {
  const app = c.user && c.user.type === 'Bot' && BOTS[c.user.login];
  if (!app) continue;
  const found = [...new Set((String(c.body).match(/https:[/][/][^\s)"'<>\]|]+/g) || []).filter(u => app.test(hostOf(u))))];
  if (!found.length) continue;
  if (c.user.login.startsWith('railway')) {
    if (railway === 1 && found.length === 1) accept(`comment by ${c.user.login}`, `pr-${pr.number}`, found[0]);
    else refuse(`comment by ${c.user.login}`, 'cannot tie one address to one deployment of this commit', found[0]);
  } else if (!String(c.body).includes(short(head))) refuse(`comment by ${c.user.login}`, 'names another commit', found[0]);
  else if (!/success/i.test(c.body) || /fail/i.test(c.body)) refuse(`comment by ${c.user.login}`, 'does not say that this build succeeded', found[0]);
  else accept(`comment by ${c.user.login}`, 'preview', found[0]);
}
if (out.previews.length) end('proved', out.previews.length > 1 ? 'several previews: ask which one' : '');
end(pending ? 'pending' : 'none', pending ? 'the preview is still building' : out.refused.length ? 'no preview passed the proof' : 'no preview was published for this commit');
