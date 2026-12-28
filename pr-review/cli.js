#!/usr/bin/env node
'use strict';
// Rule packs: --packs twelve-factor,lean-code (overrides .decision-land.yaml). Available: see pr-review/rules/.
// Usage: pr-review owner/repo#123  (gh for the diff)  |  pr-review --local [base] [--json]  (your working tree vs base)
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { reviewPR } = require('./lib/review.js');
const { render } = require('./lib/render.js');
const { tui } = require('./lib/tui.js');
const { loadRepoConfig } = require('./lib/rules.js');

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`yolo-merge: YOLO or no YOLO? A decision model reads your diff and returns the verdict,
risk by area and likely bug types, with the file and line to read first.

  npx -y yolo-merge                  this branch vs its base (uncommitted changes included)
  npx -y yolo-merge main             this branch vs main
  npx -y yolo-merge owner/repo#123   a public GitHub PR (needs gh)
  --json | --markdown                machine output

Needs OPENROUTER_API_KEY (create one at https://openrouter.ai/keys). Your diff goes to
OpenRouter under your key; nothing goes to decision.land. About $0.0002 per PR.
No key? In Claude Code, add yolo-merge from the Claude plugin directory and type /yolo.
GitHub check on every PR: https://decision.land/pr/`);
  process.exit(0);
}
const KEY_HELP = `yolo-merge needs an OpenRouter key (about $0.0002 per PR):
  1. Create one at https://openrouter.ai/keys
  2. export OPENROUTER_API_KEY=<your key>
  3. npx -y yolo-merge
No key? In Claude Code, add yolo-merge from the Claude plugin directory and type /yolo.`;
const json = args.includes('--json');
const flagVal = n => { const i = args.indexOf('--' + n); return i < 0 ? null : args[i + 1] || null; };
const packsFlag = flagVal('packs');
const packs = packsFlag ? packsFlag.split(',').map(s => s.trim()).filter(Boolean) : undefined;
const pos = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--packs');
const sh = (c, a) => execFileSync(c, a, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// The name git printed: a tab ends a name with a space, and quotes surround a name with special characters.
function gitName(s) {
  s = s.replace(/\t$/, '');
  if (s[0] === '"') { try { s = JSON.parse(s); } catch { s = s.slice(1, -1); } }
  return s === '/dev/null' ? null : s.slice(2);
}
// Split a unified diff into [{filename, patch}].
function splitDiff(diff) {
  const out = [];
  for (const part of diff.split(/^diff --git /m).slice(1)) {
    const side = re => { const m = re.exec(part); return m && gitName(m[1]); };
    const name = side(/^\+\+\+ (.+)$/m) || side(/^--- (.+)$/m);
    const at = part.indexOf('\n@@');
    if (name && at >= 0) out.push({ filename: name, patch: part.slice(at + 1) });
  }
  return out;
}

async function local(base) {
  if (!base) {
    // The default branch as each remote names it, then as this git is set up, then the two usual names.
    const ask = a => { try { return sh('git', a).split('\n').filter(Boolean); } catch { return []; } };
    const names = [...ask(['config', 'init.defaultBranch']), 'main', 'master'];
    for (const b of [...ask(['for-each-ref', '--format=%(refname)', 'refs/remotes/*/HEAD']), ...names.map(n => 'origin/' + n), ...names]) {
      try { base = sh('git', ['merge-base', b, 'HEAD']); break; } catch { /* next */ }
    }
  } else { try { base = sh('git', ['merge-base', base, 'HEAD']); } catch { /* no common commit: compare with the base itself */ } }
  if (!base) throw new Error('no base branch found; pass one: --local <base>');
  const files = splitDiff(sh('git', ['-c', 'core.quotePath=false', 'diff', '--unified=3', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', base])).slice(0, 300);
  const untracked = sh('git', ['ls-files', '--others', '--exclude-standard']).split('\n').filter(Boolean).length;
  if (untracked) console.error(`${untracked} untracked file${untracked > 1 ? 's' : ''} not read. To include ${untracked > 1 ? 'them' : 'it'}, run: git add -N <file>`);
  if (!files.length) throw new Error('no changes against ' + base.slice(0, 12));
  let title = '';
  // Title: branch commits since base, else the branch name (never the base's last commit).
  let branch = '';
  try { branch = sh('git', ['rev-parse', '--abbrev-ref', 'HEAD']); } catch { /* detached */ }
  try { title = sh('git', ['log', '--format=%s', `${base}..HEAD`]).split('\n').filter(Boolean).pop() || ''; } catch { /* none */ }
  const dirty = (() => { try { return !!sh('git', ['status', '--porcelain']); } catch { return false; } })();
  if (!title) title = `${branch || 'working tree'}${dirty ? ' (uncommitted changes)' : ''}`;
  const repo = path.basename(process.cwd());
  // Local code is treated as private: it goes only to an OpenRouter decision model on the caller's own key.
  let top = process.cwd();
  try { top = sh('git', ['rev-parse', '--show-toplevel']); } catch { /* cwd */ }
  const { config, error } = await loadRepoConfig(async n => { try { return fs.readFileSync(path.join(top, n), 'utf8'); } catch { return null; } });
  if (error) console.error('config ignored: ' + error);
  const result = await reviewPR({ repo, number: 0, title, body: '', files, private: true, config, packs });
  return { result, repo, number: 0, title, url: '' };
}

async function remote(spec) {
  const m = /^([\w.-]+\/[\w.-]+)#(\d+)$/.exec(spec);
  if (!m) throw new Error('usage: pr-review owner/repo#123 | pr-review --local [base] [--json]');
  const [, repo, number] = m;
  const gh = p => JSON.parse(sh('gh', ['api', '--paginate', '--slurp', p]));
  const meta = JSON.parse(sh('gh', ['api', `repos/${repo}/pulls/${number}`]));
  const repoMeta = JSON.parse(sh('gh', ['api', `repos/${repo}`]));
  const files = gh(`repos/${repo}/pulls/${number}/files?per_page=100`).flat().slice(0, 300).map(f => ({ filename: f.filename, patch: f.patch, additions: f.additions, deletions: f.deletions }));
  const { config, error } = await loadRepoConfig(async n => { try { return sh('gh', ['api', '-H', 'Accept: application/vnd.github.raw+json', `repos/${repo}/contents/${n}?ref=${encodeURIComponent(meta.base.ref)}`]); } catch { return null; } });
  if (error) console.error('config ignored: ' + error);
  const result = await reviewPR({ repo, number: +number, title: meta.title, body: meta.body, files, private: !!repoMeta.private, config, packs });
  return { result, repo, number: +number, title: meta.title, url: meta.html_url };
}

(async () => {
  const r = args.includes('--local') ? await local(pos[0]) : await remote(pos[0] || '');
  if (r.result.unmatched.length) console.error('rules not checked, a pattern is too slow or too large: ' + r.result.unmatched.slice(0, 3).join(', '));
  if (json) return console.log(JSON.stringify(r.result, null, 2));
  if (args.includes('--markdown')) {
    const out = render(r.result, { repo: r.repo, number: r.number });
    return console.log(`${out.title}\n\n${out.summary}`);
  }
  console.log(tui(r.result, { repo: r.repo, number: r.number, title: r.title }));
})().catch(e => { if (/OPENROUTER_API_KEY is not set/.test(e.message)) { console.error(KEY_HELP); process.exit(2); } console.error('failed: ' + String(e.message).replace(/Bearer \S+/g, 'Bearer ***').slice(0, 300)); process.exit(1); });
