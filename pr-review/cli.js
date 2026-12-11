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
const json = args.includes('--json');
const flagVal = n => { const i = args.indexOf('--' + n); return i < 0 ? null : args[i + 1] || null; };
const packsFlag = flagVal('packs');
const packs = packsFlag ? packsFlag.split(',').map(s => s.trim()).filter(Boolean) : undefined;
const pos = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--packs');
const sh = (c, a) => execFileSync(c, a, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// Split a unified diff into [{filename, patch}].
function splitDiff(diff) {
  const out = [];
  for (const part of diff.split(/^diff --git /m).slice(1)) {
    const name = (/^\+\+\+ b\/(.+)$/m.exec(part) || /^a\/\S+ b\/(\S+)/.exec(part) || [])[1];
    const at = part.indexOf('\n@@');
    if (name && at >= 0) out.push({ filename: name, patch: part.slice(at + 1) });
  }
  return out;
}

async function local(base) {
  if (!base) {
    for (const b of ['origin/HEAD', 'origin/main', 'origin/master', 'main', 'master']) {
      try { base = sh('git', ['merge-base', b, 'HEAD']); break; } catch { /* next */ }
    }
  }
  if (!base) throw new Error('no base branch found; pass one: --local <base>');
  const files = splitDiff(sh('git', ['diff', '--unified=3', base])).slice(0, 300);
  if (!files.length) throw new Error('no changes against ' + base.slice(0, 12));
  let title = '';
  try { title = sh('git', ['log', '-1', '--format=%s']); } catch { /* none */ }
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
  const { config, error } = await loadRepoConfig(async n => { try { return sh('gh', ['api', '-H', 'Accept: application/vnd.github.raw+json', `repos/${repo}/contents/${n}?ref=${meta.head.sha}`]); } catch { return null; } });
  if (error) console.error('config ignored: ' + error);
  const result = await reviewPR({ repo, number: +number, title: meta.title, body: meta.body, files, private: !!repoMeta.private, config, packs });
  return { result, repo, number: +number, title: meta.title, url: meta.html_url };
}

(async () => {
  const r = args.includes('--local') ? await local(pos[0]) : await remote(pos[0] || '');
  if (json) return console.log(JSON.stringify(r.result, null, 2));
  if (args.includes('--markdown')) {
    const out = render(r.result, { repo: r.repo, number: r.number });
    return console.log(`${out.title}\n\n${out.summary}`);
  }
  console.log(tui(r.result, { repo: r.repo, number: r.number, title: r.title }));
})().catch(e => { console.error('failed: ' + String(e.message).replace(/Bearer \S+/g, 'Bearer ***').slice(0, 300)); process.exit(1); });
