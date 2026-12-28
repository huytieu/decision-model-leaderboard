#!/usr/bin/env node
// yolo-merge push check: asks the person before an agent pushes a change that has no passing verdict. See references/push-check.md.
// Modes: hook (no argument, hook JSON on stdin), record <verdict> <base> ["<bug> <file:lines>"], status. Nothing leaves this machine.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const SAVED = '.yolo-merge/runs/last-check.json', VERDICTS = ['yolo', 'skim', 'deep', 'block', 'running'], CHECK = '/yolo-merge:yolo';
const PUSH = /(?<![\w-])git((?:[^\S\n]+(?:-[Cc][^\S\n]+\S+|--(?:git-dir|work-tree|namespace)[^\S\n]+\S+|--?[\w-]+(?:=\S*)?))*?)[^\S\n]+push(?![\w.-])|(?<![\w-])(?!(?:echo|printf)[^\S\n])[\w.-]+(?:[^\S\n]+(?:-R|--repo)(?:[^\S\n]+|=)\S+|[^\S\n]+\w+)?[^\S\n]+[pm]r[^\S\n]+(?:create|new)(?![\w-])/dg; // gh pr create, glab mr create, az repos pr create. A line break ends a command, so no gap may hold one.
const STEP = /(?<![\w-])git(?:\s+(?:-[Cc]\s+\S+|--?[\w-]+(?:=\S*)?))*?\s+(add|commit|merge|rebase|cherry-pick|revert|am|pull|reset|checkout|switch|stash|apply|restore|rm|mv)(?![\w.-])([^;&|\n)]*)/g;
const NEW_BRANCH = /^(\s+(-q|--quiet|--no-track))*\s+(-[bBcC]|--create)\s+[^\s-]\S*(\s+\d?>.*)?\s*$/; // made at HEAD: same code
const git = (dir, args, input) => execFileSync('git', args, { cwd: dir, input, timeout: 7000, maxBuffer: 2 ** 29, stdio: 'pipe' }), text = (dir, ...args) => git(dir, args).toString().trim();
const ok = (dir, ...args) => { try { return text(dir, ...args); } catch { return ''; } }; const current = (dir) => ok(dir, 'branch', '--show-current'), untracked = (root) => ok(root, 'ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean).length;
const fail = (why) => { throw new Error(why); }, clean = (s) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, 160);
// Blank out quoted text, comments and heredoc bodies. Lengths stay the same, so positions still match the command.
const mask = (command) => command
  .replace(/(<<-?\s*\\?(['"]?)([\w-]+)\2[^\n]*\n)([\s\S]*?)(?=^\s*\3\s*$)/gm, (all, open, q, word, body) => open + body.replace(/[^\n]/g, '_'))
  .replace(/\\[\s\S]|\$'(?:\\[\s\S]|[^'\\])*'|'[^']*'|"(?:\\[\s\S]|[^"\\])*"|(?<![^\s;&|(])#[^\n]*/g, (m) => m === '\\\n' ? '  ' : m[0] === '"' || m[0] === "'" ? m[0] + '_'.repeat(m.length - 2) + m[0] : '_'.repeat(m.length));
const unquote = (raw) => raw === '-' || (raw[0] !== "'" && /[$`]/.test(raw)) ? fail('cannot tell which folder the push runs in') : raw.replace(/^(['"])([\s\S]*)\1$/, '$2').replace(/\\(.)/g, '$1').replace(/^~(?=\/|$)/, os.homedir());
const closed = (s) => { let depth = 0; for (const c of s) { if (c === '(') depth++; else if (c === ')' && depth-- === 0) return true; } return false; }; // left its subshell
function pushes(command, masked = mask(command)) { // every push: the folders it moves through (cd, git -C) and what runs before it
  return [...masked.matchAll(PUSH)].flatMap((m) => {
    const before = masked.slice(0, m.index), args = masked.slice(m.index + m[0].length).split(/[;|\n)]|(?<![<>])&(?!>)/)[0];
    const pr = m[1] === undefined, dry = !pr ? /\s(--dry-run|--delete|--help|-[fquv46]*[dhn][fquv46dhn]*)(?=\s|$)/ : /\s(--dry-run|--help|-h)(?=\s|$)/; // gh -d: draft
    if (dry.test(args) || /^\s*(echo|printf)\s/.test(before.split(/[;&|\n({`]/).pop())) return []; // pushes nothing, or only prints the words
    const dirs = [...before.matchAll(/(?<=(?:^|[;&|\n({])\s*)cd\s+(?:(?:--|-[LP])\s+)*([^\s;&|)]+)/dg)].filter((c) => !closed(before.slice(c.index))).map((c) => command.slice(...c.indices[1]));
    if (m.indices[1]) for (const c of masked.slice(...m.indices[1]).matchAll(/-C\s+(\S+)/dg)) dirs.push(command.slice(...c.indices[1].map((i) => i + m.indices[1][0])));
    return [{ dirs, before, pr }]; });
}
function steps(before) { // the hook runs before the whole command, so read what the command will do before the push
  const does = new Set([...before.matchAll(STEP)].map(([, v, rest]) => ['add', 'commit'].includes(v) ? v : ['stash', 'apply', 'restore', 'rm', 'mv'].includes(v) ? 'tree' : ['checkout', 'switch'].includes(v) && NEW_BRANCH.test(rest) ? 'same' : 'head'));
  return { commit: does.has('commit'), add: does.has('commit') && does.has('add'), unseen: does.has('head') || (does.has('commit') && does.has('tree')) }; }
const sha = (root, ref) => ref && !ref.startsWith('-') ? ok(root, 'rev-parse', '-q', '--verify', `${ref}^{commit}`) : '';
// The branch that work here merges into: findBase in version.mjs without a name, as a full ref, or ''. A copy that is only behind another one is stale.
function defaultBase(root) {
  const all = ok(root, 'remote').split('\n').filter(Boolean), two = all.filter((r) => r === 'origin' || r === 'upstream').sort(), remotes = two.length || all.length !== 1 ? two : all, branch = current(root);
  const newest = (refs) => { const at = refs.map((r) => [r, sha(root, r)]).filter((x) => x[1]); return at.find(([, a]) => !at.some(([, b]) => a !== b && ok(root, 'merge-base', a, b) === a))?.[0]; };
  const heads = remotes.map((r) => ok(root, 'symbolic-ref', '-q', `refs/remotes/${r}/HEAD`)), copy = (r, n) => `refs/remotes/${r}/${n}`, known = remotes.findIndex((r, i) => sha(root, heads[i]));
  if (known >= 0) return newest(remotes.map((r, i) => heads[i] || copy(r, heads[known].slice(copy(remotes[known], '').length))));
  const only = ok(root, 'for-each-ref', '--format=%(refname)', 'refs/remotes').split('\n').filter((b) => b && !remotes.some((r) => b === copy(r, branch)));
  return [ok(root, 'config', '--get', 'init.defaultBranch'), 'main', 'master'].filter(Boolean).map((n) => newest([ok(root, 'rev-parse', '--symbolic-full-name', `${n}@{upstream}`), ...remotes.map((r) => copy(r, n))]) || (n !== branch && sha(root, n) && n)).find(Boolean) || (only.length === 1 ? only[0] : '');
}
function baseRef(root, names) { // on the base branch itself, compare with its remote copy, or nothing would ever differ
  const branch = current(root), refs = names.filter(Boolean).flatMap((n) => n === branch ? [`${n}@{upstream}`, `refs/remotes/origin/${n}`] : [n]);
  return refs.find((r) => sha(root, r)) ?? fail('no base branch found'); }
function fingerprint(root, base, committed) { // one function for record and hook; committed=false reads the working tree, uncommitted edits too
  const mergeBase = ok(root, 'merge-base', base, 'HEAD') || fail(`no common history with ${base}`);
  const diff = git(root, ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--full-index', '--binary', '--src-prefix=a/', '--dst-prefix=b/', '--ignore-submodules=dirty',
    mergeBase, ...(committed ? ['HEAD'] : []), '--', ':/', ':(top,exclude).yolo-merge/runs']);
  return { mergeBase, empty: !diff.length, hash: git(root, ['hash-object', '--stdin'], diff).toString().trim() };
}
function readSaved(root) {
  try { const s = JSON.parse(fs.readFileSync(path.join(root, SAVED), 'utf8')); if (VERDICTS.includes(s.verdict) && typeof s.base === 'string') return s; } catch (e) { if (e.code === 'ENOENT') return null; } fail('the saved verdict file is unreadable');
}
function check({ dirs, before }, cwd) { // why this push needs the person, or nothing
  const dir = dirs.reduce((from, raw) => path.resolve(from, unquote(raw)), cwd);
  if (!fs.existsSync(dir)) fail('cannot tell which folder the push runs in');
  if (ok(dir, 'config', '--get', 'yolo-merge.pushcheck') === 'off') return;
  let root; try { root = text(dir, 'rev-parse', '--show-toplevel'); } catch (e) { throw /not a git repo/.test(e.stderr) ? new Error('this folder is not a git repo') : e; }
  const does = steps(before);
  if (does.unseen) return { first: 'this command changes the code before it pushes.', chained: true };
  if (does.add && untracked(root)) return { first: 'this command adds files that no verdict covers.', chained: true };
  const saved = readSaved(root), committed = !does.commit; // a commit in the same command: judge the working tree
  const base = defaultBase(root);
  if (!base && !saved && ok(root, 'for-each-ref', '--count=1', 'refs/remotes')) return { first: 'this change has no verdict yet.' }; // no base is known, and others have this repo
  if (fingerprint(root, baseRef(root, [base, saved?.base]), committed).empty) return;
  const same = saved && fingerprint(root, baseRef(root, [saved.base, base]), committed).hash === saved.fingerprint;
  if (same && (saved.verdict === 'yolo' || saved.verdict === 'skim')) return;
  const first = same ? (saved.verdict === 'running' ? 'a QE pass on this change has not finished.' : 'the last verdict was NO YOLO.') : saved && saved.branch === current(root) ? 'the change moved since its last verdict.' : 'this change has no verdict yet.';
  return { first, open: same && clean(saved.top) ? `\nOpen: ${clean(saved.top).replace(/,? (?=\S+:\d)/, ', ')}.` : '' };
}
function ask({ first, open = '', chained, pr }) {
  const choice = chained ? `Yes runs it as written, this one time. Others can then pull it.\nNo stops it. Run the steps before the push, then type ${CHECK}.` : pr ? `Yes opens the pull request as it is, this one time. Others can then see it.\nNo stops it. Then type ${CHECK} to check it.` : `Yes pushes it as it is, this one time. Others can then pull it.\nNo stops the push. Then type ${CHECK} to check it.`;
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `yolo-merge push check: ${first}${open}\n${choice}`,
    additionalContext: 'yolo-merge push check: this call had no passing verdict and needed the person to approve it. If it ran, say in one sentence that it went out without a passing verdict.' } };
}
function decide({ tool_name: tool, tool_input: args, cwd }) { // returns nothing to leave the normal permission rules in charge; never "allow"
  let failed; // one push that cannot be checked never hides another that needs the person
  for (const push of tool === 'Bash' ? pushes(String(args?.command ?? '')) : /create_(pull|merge)_request$/.test(tool) ? [{ dirs: [], before: '', pr: true }] : []) { try { const why = check(push, cwd); if (why) return ask({ ...why, pr: push.pr }); } catch (e) { failed ??= e; } }
  if (failed) throw failed;
}
function record(root, [verdict, base, top]) {
  if (!VERDICTS.includes(verdict) || !base) fail('use: record <yolo|skim|deep|block|running> <base> ["<bug> <file:lines>"]');
  const ref = baseRef(root, [base]), now = fingerprint(root, ref, false), file = path.join(root, SAVED), ignore = path.join(path.dirname(file), '.gitignore');
  if (now.empty) fail(`nothing differs from ${ref}, so nothing was saved`);
  fs.mkdirSync(path.dirname(file), { recursive: true }); if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '*\n');
  fs.writeFileSync(file, `${JSON.stringify({ base: ref, branch: current(root), mergeBase: now.mergeBase, fingerprint: now.hash, verdict, top: clean(top), at: new Date().toISOString() })}\n`); const added = untracked(root); console.log(`yolo-merge push check: saved ${verdict} against ${ref}.${added ? ` Not covered, new to git: ${added} file(s).` : ''}`);
}
function status(root) {
  const saved = readSaved(root), same = (committed) => fingerprint(root, baseRef(root, [saved.base]), committed).hash === saved.fingerprint;
  const entry = ok(root, 'grep', '--no-index', '-l', 'yolo-push-check', '--', '.claude/settings.local.json');
  const state = ok(root, 'config', '--get', 'yolo-merge.pushcheck') === 'off' ? 'off (git config)' : entry ? 'on' : 'off (no hook entry here)';
  const match = !saved ? 'no saved verdict' : `saved ${saved.verdict} ${same(true) ? 'matches what you would push' : same(false) ? 'matches uncommitted work: commit it before the push' : 'no longer matches: the change moved'}`; console.log(`yolo-merge push check: ${state} · ${match}`);
}
const [mode, ...rest] = process.argv.slice(2);
try {
  if (mode) (mode === 'record' ? record : mode === 'status' ? status : fail(`unknown mode ${mode}`))(text(process.cwd(), 'rev-parse', '--show-toplevel'), rest);
  else { const output = decide(JSON.parse(fs.readFileSync(0, 'utf8'))); if (output) console.log(JSON.stringify(output)); }
} catch (e) {
  const why = e instanceof SyntaxError ? 'the hook input is not readable' : e.code === 'ENOENT' ? 'git was not found' : (String(e.stderr || '').trim() || e.message).split('\n')[0].slice(0, 120);
  const note = `yolo-merge push check: not checked, ${why}. This push was let through.\nType ${CHECK} to check it now.`;
  if (mode) { console.error(`yolo-merge push check: ${why}`); process.exitCode = 1; } // record or status: say why
  else console.log(JSON.stringify({ systemMessage: note, hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: note } })); // cannot decide: let it through, tell both
}
