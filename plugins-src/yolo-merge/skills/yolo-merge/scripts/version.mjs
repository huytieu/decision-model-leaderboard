// yolo-merge: names the code that a result was made on, so a result from before a fix can be marked. It only reads.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// "a1b2c3d" for a clean checkout, "a1b2c3d+1f3a9c2e" with uncommitted changes, "" when git gives no answer.
// The skill's own files do not count: .yolo-merge/ and new test files with the yolo-merge prefix.
export function codeVersion(dir) {
  const git = (at, ...a) => execFileSync('git', ['-C', at, ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const root = git(dir, 'rev-parse', '--show-toplevel').trimEnd(), head = git(root, 'rev-parse', '--short=7', 'HEAD').trim();
    const mine = ['--', '.', ':(exclude).yolo-merge'];
    const diff = git(root, 'diff', '--no-ext-diff', '--no-textconv', '--binary', 'HEAD', ...mine);
    const added = git(root, 'ls-files', '-z', '--others', '--exclude-standard', ...mine).split('\0').filter(f => f && !path.basename(f).startsWith('yolo-merge'));
    if (!diff && !added.length) return head;
    const hash = createHash('sha256').update(diff);
    for (const f of added) { hash.update(`\0${f}\0`); if (fs.lstatSync(path.join(root, f)).isFile()) hash.update(fs.readFileSync(path.join(root, f))); }
    return `${head}+${hash.digest('hex').slice(0, 8)}`;
  } catch { return ''; }
}
