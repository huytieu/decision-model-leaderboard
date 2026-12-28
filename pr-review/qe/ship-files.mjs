// What leaves this machine when a worktree goes to the sandbox: tracked files and untracked files git does not ignore.
// An ignored file never ships. A file that looks like a secret stays here, and the run names it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// The run folder and the runbook of this tool. Packages and test output that git tracks are part of the repo, so they ship.
const OURS = /(^|\/)\.yolo-merge(\/|$)/, LEFTOVER = /(^|\/)(node_modules|test-results)(\/|$)/;
const TEMPLATE = /\.(example|sample|template|dist|defaults?)$/i;
const SECRET = /^\.env([._-].+)?$|\.env$|\.(pem|key|p12|pfx|jks|keystore|tfvars|tfvars\.json|tfstate|tfstate\.backup)$|^id_(rsa|dsa|ecdsa|ed25519)|^\.(netrc|pgpass|pypirc|envrc|git-credentials)$|service[-_]?account[\w.-]*\.json$/i;
// "tokens.css" and "secret-manager.ts" are code. A data file named after a secret stays here whatever it holds. One named after
// a token, or a secret's sample or schema, stays only when it holds a long value.
const NAMED = /(credential|secret|token)/i, MAYBE = /^(?!.*(credential|secret))|example|sample|template|schema/i, DATA = /(^[^.]+|\.(json|ya?ml|txt|toml|ini|conf|cfg|csv))$/i;
// In a folder with such a name, a data file stays when it gives a password, a secret, a token or a key a literal value.
const FOLDER = /(^|\/)\.?(secrets?|credentials?|private)\//i;
const givesValue = p => { try { return /(password|passwd|pwd|secret|token|api[-_]?key|access[-_]?key)["']?\s*[:=]\s*["']?(?!\$\{|\{\{)(?=[^\s"',]*[^A-Za-z\s"',])[^\s"',]{6,}/i.test(fs.readFileSync(p, 'utf8')); } catch { return true; } };
// An npm or Yarn config with only a registry line, or a variable for its token, is safe to ship.
const literalToken = p => { try { return /(_authToken|_auth|_password|npmAuthToken|npmAuthIdent)["']?\s*[:=]\s*(?!\s*["']?\$\{)\S/.test(fs.readFileSync(p, 'utf8')); } catch { return true; } };

const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean);
const present = f => { try { return !fs.lstatSync(f).isDirectory(); } catch { return false; } };

// A long value of mixed letters and digits. A design token file, such as colors and fonts, has none.
const holdsValue = p => { try { return /["'=:\s](?=[\w+/.-]*\d)(?=[\w+/.-]*[A-Za-z])[\w+/.-]{24,}/.test(fs.readFileSync(p, 'utf8')); } catch { return true; } };

export function looksSecret(dir, file) {
  const n = path.basename(file);
  if (TEMPLATE.test(n) || /\.pub$/i.test(n)) return false;
  if (n === '.npmrc' || n === '.yarnrc.yml') return literalToken(path.join(dir, file));
  if (SECRET.test(n)) return true;
  if (!DATA.test(n)) return false;
  return (NAMED.test(n) && (!MAYBE.test(n) || holdsValue(path.join(dir, file)))) || (FOLDER.test(file) && givesValue(path.join(dir, file)));
}

// `files` ship. `left` looks like a secret and stays here, committed or not. `allowed` holds committed paths the user
// said yes to; an untracked match never ships.
export function shipFiles(dir, allowed = []) {
  const keep = f => !OURS.test(f) && present(path.join(dir, f));
  // --recurse-submodules lists the files of each checked-out submodule, which the app may need to build.
  const tracked = git(dir, 'ls-files', '-z', '--cached', '--recurse-submodules').filter(keep);
  const untracked = git(dir, 'ls-files', '-z', '--others', '--exclude-standard').filter(f => keep(f) && !LEFTOVER.test(f));
  const left = [...tracked.filter(f => looksSecret(dir, f) && !allowed.includes(f)), ...untracked.filter(f => looksSecret(dir, f))];
  return { files: [...new Set([...tracked, ...untracked])].filter(f => !left.includes(f)), left };
}

// The same check for a commit that is already unpacked in `dir`. The names come from git, the contents from `dir`.
export function shipCommit(repo, commit, dir, allowed = []) {
  const all = git(repo, 'ls-tree', '-r', '-z', '--name-only', commit).filter(f => !OURS.test(f) && present(path.join(dir, f)));
  const left = all.filter(f => looksSecret(dir, f) && !allowed.includes(f));
  return { files: all.filter(f => !left.includes(f)), left };
}
