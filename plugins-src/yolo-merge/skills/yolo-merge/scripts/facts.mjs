#!/usr/bin/env node
// yolo-merge: prints the git facts of step 1 in one call. It only reads, and sends nothing.
// Usage: node facts.mjs [base]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { findBase } from './version.mjs';

const git = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).trimEnd(); } catch { return null; } };
const row = (name, value) => console.log(`${name.padEnd(14)}${value}`);
const block = (name, text) => console.log(`\n== ${name}\n${text || 'none'}`);
const stop = why => { row('error', why); process.exit(0); };

row('started', Math.floor(Date.now() / 1000));
const root = git('rev-parse', '--show-toplevel');
if (root === null) stop('this folder is not a git repo');
process.chdir(root);
row('root', root);
row('shallow', git('rev-parse', '--is-shallow-repository'));
row('first run', fs.existsSync('.yolo-merge/runs') ? 'no' : 'yes');
const head = git('rev-parse', '--short=7', 'HEAD');
if (head === null) stop('this repo has no commit');
row('head', head);
const branch = git('branch', '--show-current');
row('branch', branch || 'detached');
row('runner model', git('config', '--get', 'yolo-merge.runner-model') || 'not set');
row('runner repo', git('config', '--get', 'yolo-merge.factory') || 'not set');

const named = process.argv[2], found = findBase(root, named), base = found?.ref;
if (!base) {
  const others = (git('for-each-ref', '--format=%(refname:short)', '--sort=-committerdate', 'refs/heads', 'refs/remotes') || '').split('\n').filter(b => b && b !== branch);
  stop(`no base branch found · tried ${named || 'origin/HEAD, main, master'}${others.length ? ` · branches here: ${others.slice(0, 8).join(', ')}` : ''}`);
}
row('base', base);
if (found.guessed) row('base note', 'a guess: no remote here says which branch is its default');
const mergeBase = git('merge-base', base, 'HEAD');
if (!mergeBase) stop(`no merge base with ${base}`);
row('merge base', mergeBase);

block('git status --short', git('status', '--short'));
block('new files', git('ls-files', '--others', '--exclude-standard'));
block('git diff --stat', git('diff', '--stat', mergeBase));
block('.yolo-merge.md on the base', git('show', `${mergeBase}:.yolo-merge.md`));
