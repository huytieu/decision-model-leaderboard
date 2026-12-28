#!/usr/bin/env node
// yolo-merge: prints the code at each place that a saved panel cites, so a wrong line shows before anybody reads the panel.
// Usage: node cited.mjs <panel file>
// It only reads files that git knows in this repo, and sends nothing.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const inSubmodules = () => { try { return git('-C', root, 'ls-files', '-z', '--recurse-submodules').split('\0'); } catch { return []; } };
let panel, root, files;
try {
  panel = fs.readFileSync(process.argv[2], 'utf8');
  root = git('rev-parse', '--show-toplevel').trimEnd();
  files = [...new Set([...git('-C', root, 'ls-files', '-z', '-co', '--exclude-standard').split('\0'), ...inSubmodules()].filter(Boolean))];
} catch (e) { console.log(`not checked: ${String(e.message).split('\n')[0]}`); process.exit(0); }

// Never printed: env files, keys, certificates, and files that hold tokens or credentials. Source code with such a word in
// its name, such as src/token.ts, is code under review and is printed.
const SOURCE = /\.([cm]?[jt]sx?|py|rb|go|rs|java|kt|swift|cs|php|c|cc|cpp|h|scala|vue|svelte|css|scss)$/i;
const secret = f => /\.env|^\.(\w*rc|pgpass|htpasswd|git-credentials)$|^\.yarnrc|\.tfstate\b|\.(pem|key|keys|p8|p12|pfx|jks|keystore|kdbx|crt|cer|der|csr|ppk|asc|gpg|tfvars|tfstate)$|^id_(rsa|dsa|ecdsa|ed25519)/i.test(path.basename(f))
  || (!SOURCE.test(f) && /token|credential|secret|passw|service.?account|(^|[^a-z])keys?([^a-z]|$)|(^|\/)\.(ssh|aws|gnupg)\//i.test(f));
// A long path can go on in the next panel row. A web address is not a place in the code.
const text = panel.replace(/([/-])\n[│ ]+/g, '$1').replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, ' ');
const spaced = files.filter(f => /\s/.test(f)).flatMap(f => [f, path.basename(f)]).filter(f => /\s/.test(f)).sort((a, b) => b.length - a.length);
const seen = new Set();
let marked = 0;
const mark = (place, why) => { marked++; console.log(`\n✗ ${place}  ${why}`); };
for (const { 0: all, 1: raw, 2: spans, index } of text.matchAll(/([^\s:]+):(\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)/g)) {
  const known = n => files.includes(n) ? [n] : files.filter(f => f.endsWith(`/${n}`));
  const bare = raw.replace(/^[('"`]+/, ''), before = text.slice(0, index + raw.length);
  const name = spaced.find(f => before.endsWith(f) && /^$|[\s('"`[]/.test(before.at(-f.length - 1) || '')) || (known(raw).length ? raw : bare);
  if (!known(name).length && text[index + all.length] === '/') continue; // a host, its port and a path
  if (!name.includes('/') && !/\.[a-z]\w*$/i.test(name) && !known(name).length) continue; // a time or a ratio
  for (const span of spans.split(',')) {
    const place = `${name}:${span}`;
    if (seen.has(place)) continue;
    seen.add(place);
    const found = known(name);
    if (!found.length && !name.includes('/') && !files.some(f => path.extname(f) === path.extname(name))) { console.log(`\n? ${place}  no file here has such an ending: a host and its port, or a wrong name`); continue; }
    if (found.length > 1) { mark(place, `${found.length} files have this name. Write the full path`); continue; }
    const full = found.length && path.join(root, found[0]), on = full && fs.lstatSync(full, { throwIfNoEntry: false });
    // A sparse checkout leaves files out of the folder. Git marks them with S and still holds them.
    const sparse = full && !on && git('-C', root, 'ls-files', '-t', '--', `:(literal)${found[0]}`).startsWith('S ');
    if (!sparse && !(on && on.isFile())) { mark(place, 'no such file. Right only for a file that this branch deletes'); continue; }
    let body; try { body = sparse ? git('-C', root, 'show', `:${found[0]}`) : fs.readFileSync(full, 'utf8'); } catch { mark(place, 'this file cannot be read here'); continue; }
    const lines = body ? body.replace(/\n$/, '').split('\n') : [];
    const [from, to = from] = span.split('-').map(Number);
    if (from < 1 || to < from || to > lines.length) { mark(place, `outside the file, which has ${lines.length} lines`); continue; }
    console.log(`\n${found[0]}:${span}`);
    if (secret(found[0])) { console.log('  not printed: it can hold a secret'); continue; }
    for (let n = Math.max(1, from - 2); n <= Math.min(lines.length, to + 2); n++) {
      if (n > from + 7 && n < to) { if (n === from + 8) console.log('   …'); continue; }
      console.log(`${n >= from && n <= to ? '>' : ' '} ${n}  ${lines[n - 1].slice(0, 240)}`);
    }
  }
}
console.log(`\n${seen.size} places cited · ${marked} marked ✗`);
