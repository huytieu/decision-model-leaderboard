// yolo-merge: finds the base branch, names the code that a result was made on, marks a result when that code changed, and
// brings the results of an earlier commit of the branch into a new run folder.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const run = (input, at, ...a) => execFileSync('git', ['-C', at, ...a], { input, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'ignore'] });
const git = (...a) => run('', ...a);
const names = t => t.split('\0').filter(Boolean);
const rootOf = dir => git(dir, 'rev-parse', '--show-toplevel').trimEnd();
const differs = (root, from) => names(git(root, 'diff', '--name-only', '--no-renames', '--no-ext-diff', '--ignore-submodules=untracked', '-z', from));
// The branch that this one merges into: { ref, guessed }, or null. Without a name it is the branch that a remote calls its
// default. A branch can have a copy here, on origin and, in a fork, on upstream. A copy that is only behind another one is
// stale, and a diff against it shows other people's work. push-check.mjs is installed alone, so it holds its own copy.
export function findBase(dir, named) {
  const q = (...a) => { try { return git(dir, ...a).trim(); } catch { return ''; } };
  const sha = r => (r && !r.startsWith('-') ? q('rev-parse', '-q', '--verify', `${r}^{commit}`) : '');
  const all = q('remote').split('\n').filter(Boolean), two = all.filter(r => r === 'origin' || r === 'upstream').sort(), remotes = two.length || all.length !== 1 ? two : all;
  const newest = refs => { const at = [...new Set(refs)].map(r => [r, sha(r)]).filter(x => x[1]); return at.find(([, a]) => !at.some(([, b]) => a !== b && q('merge-base', a, b) === a))?.[0]; };
  const branch = q('branch', '--show-current');
  const copies = n => (q('show-ref', '--verify', `refs/heads/${n}`) || !sha(n) ? [q('rev-parse', '--abbrev-ref', `${n}@{upstream}`), ...remotes.map(r => `${r}/${n}`)] : []);
  // The branch here counts beside its pushed copies only when the user named it. On the base branch itself it never does,
  // because a branch compared with itself shows nothing.
  const find = n => (named && n !== branch ? newest([n, ...copies(n)]) : newest(copies(n)) || newest([n]));
  if (named) { const ref = find(named); return ref ? { ref, guessed: false } : null; }
  const heads = remotes.map(r => q('symbolic-ref', '-q', '--short', `refs/remotes/${r}/HEAD`)), known = remotes.findIndex((r, i) => sha(heads[i]));
  if (known >= 0) return { ref: newest(remotes.map((r, i) => heads[i] || r + heads[known].slice(remotes[known].length))), guessed: false };
  const only = q('for-each-ref', '--format=%(refname:short)', 'refs/remotes').split('\n').filter(b => b && !remotes.some(r => b === `${r}/${branch}`));
  const ref = [q('config', '--get', 'init.defaultBranch'), 'main', 'master'].filter(Boolean).map(find).find(Boolean) || (only.length === 1 ? only[0] : '');
  return ref ? { ref, guessed: true } : null;
}

// The skill's own files are not the code under test: .yolo-merge/, and a new test file with yolo-merge in its name, spelled as the
// language needs it: test_yolo_merge_x.py, YoloMergeXTest.java. A file of the project with such a name counts, because a
// commit already holds it.
const mine = f => f.startsWith('.yolo-merge/');
const probe = f => /yolo[-_]?merge/i.test(path.basename(f)) && /test|spec|e2e/i.test(f);
// A submodule is its commit, as in the tree, plus its own edits when it has some.
const submodule = at => { const edits = git(at, 'diff', 'HEAD', '--binary', '--no-ext-diff', '--no-color', '--ignore-submodules=untracked', '--submodule=diff'); return git(at, 'rev-parse', 'HEAD').trim() + (edits && `+${createHash('sha256').update(edits).digest('hex').slice(0, 8)}`); };
// The content of each file as git names it, or null when it is gone. One git call takes all names, one on each line, so a
// name with a line break or a quote mark in front goes alone.
const blobs = (root, files) => {
  const all = new Map(), lines = [];
  for (const f of files) {
    const st = fs.lstatSync(path.join(root, f), { throwIfNoEntry: false });
    if (st?.isDirectory() && fs.existsSync(path.join(root, f, '.git'))) all.set(f, submodule(path.join(root, f)));
    else if (!st?.isFile()) all.set(f, st?.isSymbolicLink() ? `link:${fs.readlinkSync(path.join(root, f))}` : null);
    else if (/[\r\n]|^"/.test(f)) all.set(f, git(root, 'hash-object', '--', f).trim());
    else lines.push(f);
  }
  if (lines.length) run(`${lines.join('\n')}\n`, root, 'hash-object', '--stdin-paths').trim().split('\n').forEach((h, i) => all.set(lines[i], h));
  return all;
};
const treeOf = (root, commit) => new Map(names(git(root, 'ls-tree', '-r', '-z', commit)).map(l => { const [info, f] = l.split('\t'); return [f, info.split(' ')[2]]; }));

// What the commit does not hold: tracked files that changed, and new files that git does not know yet.
export function uncommitted(dir) {
  const root = rootOf(dir), known = differs(root, 'HEAD').filter(f => !mine(f)), head = known.some(probe) ? treeOf(root, 'HEAD') : null;
  return { root, changed: known.filter(f => !probe(f) || head.has(f)), added: names(git(root, 'ls-files', '-z', '--others', '--exclude-standard')).filter(f => !mine(f) && !probe(f)) };
}

// code: "a1b2c3d", or "a1b2c3d+1f3a9c2e" with uncommitted changes. code_files: the content of each file that is not as in that commit.
export function codeNow(dir, committed = false) {
  try {
    const head = git(dir, 'rev-parse', '--short=7', 'HEAD').trim(), now = committed ? null : uncommitted(dir);
    const code_files = now ? Object.fromEntries([...blobs(now.root, [...now.changed, ...now.added])].sort(([a], [b]) => (a < b ? -1 : 1))) : {};
    const text = JSON.stringify(code_files);
    return { code: text === '{}' ? head : `${head}+${createHash('sha256').update(text).digest('hex').slice(0, 8)}`, code_files };
  } catch { return { code: '', code_files: {} }; }
}

// Files that differ between the code of two runs. An app that writes its own data while it runs (data.json, dev.db) has not
// changed its code, so files that are clearly data are left out. Any other file counts, also package.json or a schema.
const DATA = /\.(db|sqlite3?|db3|log|pid|ndjson|jsonl)$|\.(db|sqlite3?)-(wal|shm|journal)$|(^|\/)(data|db|database|store|storage)\.json$|(^|\/)(data|db|database|storage|uploads)\/([^/]+\/)*[^/]+\.json$/i;
export function codeChanged(a, b) {
  if (a?.code === b?.code) return [];
  if (!a?.code || !b?.code || !a.code_files || !b.code_files || a.code.split('+')[0] !== b.code.split('+')[0]) return ['the commit'];
  return [...new Set([...Object.keys(a.code_files), ...Object.keys(b.code_files)])].filter(f => !DATA.test(f) && a.code_files[f] !== b.code_files[f]);
}

// Was this result made on other code than the code here now? The content decides, so a commit or a git add alone changes
// nothing. A file that is new since the result counts once it is committed.
export function madeOnOlderCode(dir, x) {
  const code = x?.code || String(x?.commit || '').slice(0, 7), files = x?.code_files || {};
  if (!code) return false;
  let root; try { root = rootOf(dir); } catch { return false; }
  try {
    const at = code.split('+')[0], then = treeOf(root, at), head = treeOf(root, 'HEAD');
    if (code !== at && !x.code_files) return true;
    const now = blobs(root, new Set([...differs(root, at), ...Object.keys(files)].filter(f => !mine(f))));
    return [...now].some(([f, is]) => {
      const was = Object.hasOwn(files, f) ? files[f] : then.get(f) ?? null;
      return was === null ? is !== null && head.has(f) && !probe(f) : was !== is;
    });
  } catch { return true; } // a commit that this repo no longer holds
}

// After a commit the run folder is new. It takes the plan and the results from the newest earlier run of this branch whose
// plan holds these cases, and returns the name of that run, or "". A file that the new folder already holds stays.
export function takeEarlierRun(dir, ids) {
  const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  if (fs.existsSync(path.join(dir, 'plan.json'))) return '';
  try {
    const runs = path.dirname(path.resolve(dir)), root = rootOf(runs), head = git(root, 'rev-parse', 'HEAD').trim();
    const folders = fs.readdirSync(runs).filter(n => /^[0-9a-f]{7,40}$/.test(n) && fs.existsSync(path.join(runs, n, 'plan.json')));
    let base = ''; try { base = git(root, 'merge-base', 'HEAD', findBase(root).ref).trim(); } catch {}
    const commits = git(root, 'rev-list', '--topo-order', 'HEAD', ...(base && base !== head ? [`^${base}`] : [])).trim().split('\n');
    // An amend or a rebase replaces a commit, so the branch's own log counts too. A first run on uncommitted work sits
    // under the merge base.
    let log = []; try { log = git(root, 'log', '-g', '-n', '50', '--format=%H', git(root, 'symbolic-ref', '-q', 'HEAD').trim(), '--').trim().split('\n'); } catch {}
    const holds = n => { const has = json(path.join(runs, n, 'plan.json'))?.scenarios; return Array.isArray(has) && ids.every(id => has.some(x => x?.id === id)); };
    const from = [...commits, ...log, base].filter(c => c && c !== head).map(c => folders.find(n => c.startsWith(n))).find(n => n && holds(n));
    if (!from) return '';
    // Panels, logs and the page belong to the run that made them.
    const stay = ['timeline.jsonl', 'report.html', 'panel.txt', 'qe-panel.txt', 'result.json', 'state.json'].map(f => path.join(runs, from, f));
    fs.cpSync(path.join(runs, from), dir, { recursive: true, force: false, filter: f => !stay.includes(f) && !fs.lstatSync(f).isSymbolicLink() });
    const file = path.join(dir, 'runner-results.json'), rows = json(file);
    if (Array.isArray(rows)) fs.writeFileSync(file, JSON.stringify(rows.map(r => (r.code ? r : { ...r, code: from })), null, 2));
    return from;
  } catch { return ''; }
}
