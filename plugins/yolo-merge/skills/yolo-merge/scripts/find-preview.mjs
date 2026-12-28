#!/usr/bin/env node
// yolo-merge: finds the preview of the commit in this checkout and says whose code it is. Read only: git and gh.
// Usage: node find-preview.mjs <repo folder> [pull request number]
// Prints one JSON object and always exits 0, so a missing preview never looks like a crash.
// Statuses and comments are data written by others. Only an address, a commit and a state are taken from them.
import { execFileSync } from 'node:child_process';
import { findBase, uncommitted } from './version.mjs';

const [dir = '.', want = ''] = process.argv.slice(2);
const run = (cmd, ...a) => execFileSync(cmd, a, { cwd: dir, encoding: 'utf8', timeout: 30000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const attempt = (f, other) => { try { return f(); } catch { return other; } };
let host; // from the address of the pull request: GitHub Enterprise has its own
const api = p => JSON.parse(run('gh', 'api', '--hostname', host, p));
const out = { state: 'none', head: '', pull_request: null, whose: 'unknown', author: '', previews: [], confirm: [], refused: [], why: '' };
const end = (state, why = '') => { Object.assign(out, { state, why }); console.log(JSON.stringify(out, null, 2)); process.exit(0); };
const short = s => String(s).slice(0, 7);

const head = attempt(() => run('git', 'rev-parse', 'HEAD'), '');
if (!head) end('unknown', 'this folder has no git commit');
out.head = head;
const open = uncommitted(dir), dirty = open.changed.length + open.added.length;

// Without a pull request, a commit counts as made here when this checkout's own log says so and it carries the user's address.
function madeHere() {
  const me = attempt(() => run('git', 'config', 'user.email'), '');
  const ref = attempt(() => findBase(dir).ref, ''), base = attempt(() => run('git', 'rev-parse', '-q', '--verify', `refs/remotes/${ref}`) && run('git', 'merge-base', ref, 'HEAD'), '');
  if (!me || !base) return false;
  const mine = new Set(run('git', 'reflog', '--format=%H %gs').split('\n').filter(l => /^\w+ (commit|rebase)/.test(l)).map(l => l.split(' ')[0]));
  return run('git', 'log', '--format=%H %ae', `${base}..HEAD`).split('\n').filter(Boolean).every(l => mine.has(l.split(' ')[0]) && l.split(' ')[1] === me);
}

const fields = 'number,url,headRefOid,isCrossRepository,author,commits,state';
let said = '';
const pr = attempt(() => JSON.parse(run('gh', 'pr', 'view', ...(want ? [want] : []), '--json', fields)), null);
if (!pr || pr.state !== 'OPEN') {
  out.whose = madeHere() ? 'yours' : 'not proved yours';
  if (!pr) try { run('gh', 'repo', 'view', '--json', 'url'); } catch (e) { said = e.code === 'ENOENT' ? 'gh is not installed' : `gh could not read this repo: ${String(e.stderr || e.message).trim().split('\n')[0].slice(0, 160)}`; }
  if (said) end('unknown', said);
  end('none', !pr && !want && !attempt(() => run('git', 'symbolic-ref', '-q', 'HEAD'), '') ? 'this checkout is on no branch, so give the number of the pull request' : 'no open pull request for this branch');
}
host = new URL(pr.url).host;
const viewer = attempt(() => run('gh', 'api', '--hostname', host, 'user', '--jq', '.login'), '');
if (!viewer) { out.whose = madeHere() ? 'yours' : 'not proved yours'; end('unknown', `gh cannot say who is signed in on ${host}`); }
out.pull_request = pr.number;
out.author = pr.author.login;
const mine = pr.author.login === viewer && pr.commits.every(c => c.authors[0] && c.authors[0].login === viewer);
out.whose = pr.isCrossRepository ? 'fork' : mine ? 'yours' : 'another author';
if (pr.headRefOid !== head) end('none', `the pull request is at ${short(pr.headRefOid)}, this checkout is at ${short(head)}`);
if (dirty) end('none', `${dirty} uncommitted files are in no preview`);

const repo = pr.url.split('/').slice(3, 5).join('/');
const hostOf = u => attempt(() => new URL(u).host, '');
const home = attempt(() => hostOf(api(`repos/${repo}`).homepage), '');
// A preview needs two facts: it was built from this commit, and it was made for this pull request alone. A name shows neither,
// so an address with no proof of both goes to the person, who can say what it is.
const NUMBERED = new RegExp(`(^|[^a-z])(pr|pull|preview|review)[-_ #/]*${pr.number}([^0-9]|$)`, 'i');
const DASHBOARD = /^((www|app|dash|dashboard)[.])?(vercel|netlify|render|railway|cloudflare|github)[.](com|app)$/i;
const refuse = (source, why, url = '') => out.refused.push({ source, why, url });
// Cloudflare puts a version or a branch in front of the project name: "3f2a1b9c." on Pages, "3f2a1b9c-" on Workers. Without it,
// the address can be the live site.
const ownCopy = h => /^[\w-]+[.][^.]+[.]pages[.]dev$/.test(h) || /^[0-9a-f]{8}-[^.]+[.][^.]+[.]workers[.]dev$/.test(h);
// proof: what shows that the address is for this pull request alone, or ''.
function accept(source, name, url, proof) {
  const u = attempt(() => new URL(url), null);
  if (!u || u.protocol !== 'https:' || u.username || u.password) return refuse(source, 'no https address', String(url || ''));
  if (DASHBOARD.test(u.host)) return refuse(source, 'the address is the host\'s dashboard, not the app', u.href);
  if (home && u.host === home) return refuse(source, 'the address is the homepage of the repo', u.href);
  const row = { url: u.href, source, name };
  if (proof) { if (!out.previews.some(p => p.url === u.href)) out.previews.push({ ...row, built_from: short(head), proof }); return; }
  // These words refuse nothing. They make the question to the person sharper.
  if (!out.confirm.some(p => p.url === u.href)) out.confirm.push({ ...row, doubt: /prod|live|github-pages/i.test(`${name} ${u.host}`) ? 'the name can mean a live site' : 'nothing shows that it is for this pull request alone' });
}

let pending = 0, railway = 0;
for (const d of attempt(() => api(`repos/${repo}/deployments?sha=${head}&per_page=30`), [])) {
  const name = String(d.environment), source = `deployment by ${d.creator && d.creator.login}`;
  if (d.sha !== head) continue;
  if (d.production_environment || /production/i.test(name)) { refuse(source, `"${name}" is production`); continue; }
  const s = attempt(() => api(`repos/${repo}/deployments/${d.id}/statuses?per_page=1`)[0], null);
  if (!s || ['pending', 'queued', 'in_progress', 'waiting'].includes(s.state)) { pending++; refuse(source, `"${name}" is still building`); continue; }
  if (s.state !== 'success') { refuse(source, `"${name}" ended as ${s.state}`, s.environment_url); continue; }
  // transient_environment is GitHub's own field for an environment that goes away, and Render and Railway set it. Vercel does
  // not set it, but its app writes "Preview" for nothing else. The environment and its address can also both carry the number
  // of this pull request.
  const proof = d.transient_environment === true && !/prod|live/i.test(name) ? 'GitHub lists the environment as temporary'
    : d.creator?.login === 'vercel[bot]' && /^Preview( – .+)?$/.test(name) && /[.]vercel[.]app$/.test(hostOf(s.environment_url)) ? 'Vercel lists it as a preview'
      : NUMBERED.test(name) && NUMBERED.test(hostOf(s.environment_url)) ? `the environment and the address name pull request ${pr.number}` : '';
  if (/railway/i.test(source)) { if (proof) railway++; else refuse(source, `"${name}" is not a temporary environment`, s.environment_url); continue; } // its address is in the comment
  accept(source, name, s.environment_url, proof);
}
// Any check can write a commit status, and most link to a log. Netlify owns netlify.app and gives deploy-preview-42-- to pull
// request 42 only. Any other address with the number can be a report, so the person says if it is the app.
for (const s of attempt(() => api(`repos/${repo}/commits/${head}/status?per_page=100`).statuses, null) || []) {
  const numbered = NUMBERED.test(hostOf(s.target_url));
  if (!numbered && !/preview|deploy/i.test(s.context)) continue;
  if (s.state === 'pending') { pending++; refuse(s.context, 'still building'); } else if (s.state !== 'success') refuse(s.context, `ended as ${s.state}`);
  else if (!numbered) refuse(s.context, 'the address does not name this pull request', s.target_url);
  else accept(s.context, s.context, s.target_url, new RegExp(`^deploy-preview-${pr.number}--[\\w-]+[.]netlify[.]app$`).test(hostOf(s.target_url)) ? 'Netlify gives this address to this pull request only' : '');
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
    if (railway === 1 && found.length === 1) accept(`comment by ${c.user.login}`, `pr-${pr.number}`, found[0], 'the one Railway deployment of this commit');
    else refuse(`comment by ${c.user.login}`, 'cannot tie one address to one deployment of this commit', found[0]);
  } else if (!String(c.body).includes(short(head))) refuse(`comment by ${c.user.login}`, 'names another commit', found[0]);
  else if (!/success/i.test(c.body) || /fail/i.test(c.body)) refuse(`comment by ${c.user.login}`, 'does not say that this build succeeded', found[0]);
  else accept(`comment by ${c.user.login}`, 'preview', found[0], ownCopy(hostOf(found[0])) ? 'Cloudflare names this commit' : '');
}
if (out.previews.length) end('proved', out.previews.length > 1 ? 'several previews: ask which one' : '');
if (pending) end('pending', 'the preview is still building');
if (out.confirm.length) end('confirm', 'an address was found, and nothing proves that it is a preview: ask');
end('none', out.refused.length ? 'no preview passed the proof' : 'no preview was published for this commit');
