// yolo-merge: names the code that a result was made on, marks a result when that code changed, and brings the results of
// an earlier commit of the branch into a new run folder.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const git = (at, ...a) => execFileSync('git', ['-C', at, ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const names = t => t.split('\0').filter(Boolean);
const rootOf = dir => git(dir, 'rev-parse', '--show-toplevel').trimEnd();
const differs = (root, from) => names(git(root, 'diff', '--name-only', '--no-renames', '--no-ext-diff', '-z', from));
// The skill's own files are not the code under test: .yolo-merge/ and test files with the yolo-merge prefix.
const mine = f => f.startsWith('.yolo-merge/') || path.basename(f).startsWith('yolo-merge');
// The content of a file as git names it, or null when it is gone.
const blob = (root, f) => {
  const st = fs.lstatSync(path.join(root, f), { throwIfNoEntry: false });
  return st?.isFile() ? git(root, 'hash-object', '--', f).trim() : st?.isSymbolicLink() ? `link:${fs.readlinkSync(path.join(root, f))}` : null;
};
const treeOf = (root, commit) => new Map(names(git(root, 'ls-tree', '-r', '-z', commit)).map(l => { const [info, f] = l.split('\t'); return [f, info.split(' ')[2]]; }));

// code: "a1b2c3d", or "a1b2c3d+1f3a9c2e" with uncommitted changes. code_files: the content of each file that is not as in that commit.
export function codeNow(dir, committed = false) {
  try {
    const root = rootOf(dir), head = git(root, 'rev-parse', '--short=7', 'HEAD').trim();
    const changed = committed ? [] : [...differs(root, 'HEAD'), ...names(git(root, 'ls-files', '-z', '--others', '--exclude-standard'))].filter(f => !mine(f));
    const code_files = Object.fromEntries([...new Set(changed)].sort().map(f => [f, blob(root, f)]));
    const text = JSON.stringify(code_files);
    return { code: text === '{}' ? head : `${head}+${createHash('sha256').update(text).digest('hex').slice(0, 8)}`, code_files };
  } catch { return { code: '', code_files: {} }; }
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
    return [...new Set([...differs(root, at), ...Object.keys(files)])].filter(f => !mine(f)).some(f => {
      const was = Object.hasOwn(files, f) ? files[f] : then.get(f) ?? null, now = blob(root, f);
      return was === null ? now !== null && head.has(f) : was !== now;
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
    let base = '';
    for (const ref of ['origin/HEAD', 'origin/main', 'origin/master', 'main', 'master']) { try { base = git(root, 'merge-base', 'HEAD', ref).trim(); break; } catch {} }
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
