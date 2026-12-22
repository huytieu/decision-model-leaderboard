#!/usr/bin/env node
// yolo-merge: lists the older users of shared code that this change edits, and the new rules inside that code.
// Example: a retry helper gains a limit for one feature, and a job that nobody touched now stops early.
// Usage: node older-users.mjs <merge base>
// It reads the diff and the files on disk with git. It changes nothing and sends nothing.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2];
if (!base || base.startsWith('-')) { console.error('usage: node older-users.mjs <merge base>'); process.exit(2); }
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } });
let root; try { root = git('rev-parse', '--show-toplevel').trim(); git('rev-parse', '--verify', '--quiet', `${base}^{commit}`); } catch { console.error(`could not check: ${root ? `no commit ${base} here` : 'not in a git repo'}`); process.exit(2); }
const MAX = 15, RULES = 3, HITS = 400;
const SKIP = /(^|\/)(node_modules|dist|build|vendor|third_party|generated|__generated__|__snapshots__|__mocks__|mocks?|drizzle\/meta|\.yolo-merge)\/|(^|\/)\.env|\.(lock|snap|min\.js|map|svg|md|mdx|txt|csv|d\.ts)$|[._](generated|gen|pb|g)\.\w+$|_pb2(_grpc)?\.py$|(^|\/)(package-lock\.json|pnp[m]-lock\.yaml|yarn\.lock|openapi\.json)$/;
const TEST = /(^|\/)(tests?|__tests__|e2e|spec|fixtures|stories|benchmarks?|testing|test-utils)\/|\.(test|spec|stories)\.|_test\.|(^|\/)(test_|conftest\.)|(Tests?|IT|Spec)\.(java|kt|scala|cs)$/;
const JS = /\.([cm]?[jt]sx?|vue|svelte)$/, PY = /\.py$/, JVM = /\.(java|kts?|scala|cs)$/, OTHER = /\.(go|rs|swift|php)$/, SQL = /\.sql$/, CONF = /\.(ya?ml|toml|properties|json|ini)$/;
const family = f => [JS, PY, JVM, OTHER].findIndex(x => x.test(f));
const isCode = f => JS.test(f) || PY.test(f) || JVM.test(f) || OTHER.test(f);
const COMMON = new Set('main init setup name value data type get set put add has run call open close start stop next read write load save send list find create update delete remove render build parse format apply handle execute process invoke equals hashCode toString constructor default index props state error result options config test page layout metadata loader action handler children then catch forEach filter reduce push'.split(' '));
const NOT_A_NAME = new Set('if for while switch catch return function await new else do try with when throw super import export typeof class synchronized using lock match and or not in is yield assert'.split(' '));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = (n, flags) => new RegExp(`(?<![\\w$])${esc(n)}(?![\\w$])`, flags);
const indentOf = l => /^\s*/.exec(l)[0].replace(/\t/g, '    ').length;
const REMARK = /^\s*(\/\/|\/\*|\*|#(?!\w+\()|"""|'''|--|<!--|\{\/\*)/;
const blank = l => !l.trim() || REMARK.test(l) || /^\s*[)}\]>;,]*\s*$/.test(l);
const REGISTER = /^([A-Za-z_$][\w$]*)\.(?:use|add|register|include|on|mount|install|configure)\w*\(/;
const IMPORT = /^\s*(import\b(?!\s*\()|from\s+[\w.]+\s+import|export\s+(type\s+)?(\*|\{[^}]*\})\s*(from|;|$)|package\s|using\s+[\w.]+;|use\s)/;

// Definitions of one file: name, kind, first and last line (from 0), and the class or object around it.
const MODS = '(?:(?:export|default|declare|public|private|protected|internal|static|final|abstract|override|open|suspend|inline|operator|async|readonly|sealed|data|tailrec|virtual|pub(?:\\([^)]*\\))?|unsafe|partial|synchronized)\\s+)*';
const DEFS = {
  js: [
    ['function', new RegExp(`^\\s*${MODS}function\\*?\\s+([\\w$]+)`)],
    ['class', new RegExp(`^\\s*${MODS}class\\s+([\\w$]+)`)],
    ['type', new RegExp(`^\\s*${MODS}(?:interface|enum|const enum|type)\\s+([\\w$]+)\\b(?!\\s*:)`)],
    ['function', /^(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*(?::[^=]+)?=\s*(?:(?:React\.)?(?:memo|forwardRef|useCallback|observer)\b.*|(?:async\s*)?(?:function\b.*|\([^)]*\)?(?:\s*:[^=]+)?(?:\s*=>.*)?|<[^>]*>\s*\(.*|[\w$]+\s*=>.*))$/],
    ['const', /^(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*(?::.*?)?=(?!=)/],
    ['method', new RegExp(`^\\s+${MODS}([\\w$]+)\\??\\s*[:=]\\s*(?:async\\s*)?(?:\\([^()]*\\)|[\\w$]+)\\s*(?::[^=]+)?=>`)],
    ['method', new RegExp(`^\\s+${MODS}(?:(?:get|set)\\s+)?\\*?#?([\\w$]+)\\s*(?:<[^>]*>)?\\((?!.*(?:=>\\s*[{(]?|function.*)$).*$`), true],
  ],
  py: [['function', /^\s*(?:async\s+)?def\s+(\w+)/], ['class', /^\s*class\s+(\w+)/], ['const', /^([A-Za-z_]\w*)\s*(?::[^=]+)?=(?!=)/]],
  jvm: [
    ['class', new RegExp(`^\\s*(?:@\\w+\\s+)*${MODS}(?:enum\\s+class|annotation\\s+class|class|interface|object|record|enum)\\s+(\\w+)`)],
    ['function', new RegExp(`^\\s*(?:@\\w+(?:\\([^)]*\\))?\\s+)*${MODS}fun\\s+(?:<[^>]*>\\s*)?(?:[\\w<>?, ]+\\.)?(\\w+)\\s*\\(`)],
    ['const', new RegExp(`^\\s*${MODS}(?:const\\s+)?(?:val|var)\\s+([A-Z][A-Z0-9_]+)\\b`)],
    ['const', new RegExp(`^\\s*${MODS}[\\w<>\\[\\], ]+\\s([A-Z][A-Z0-9_]+)\\s*=`)],
    ['method', new RegExp(`^\\s+${MODS}(?:<[^>]*>\\s*)?[\\w.]+(?:<.*?>)?(?:\\[\\])*\\s+(\\w+)\\s*\\((?!.*;\\s*$)`), true],
  ],
  other: [['function', new RegExp(`^\\s*${MODS}(?:func|fn|function)\\s+(?:\\([^)]*\\)\\s*)?(\\w+)`)], ['class', new RegExp(`^\\s*${MODS}(?:type|struct|class|enum|trait|interface|protocol)\\s+(\\w+)`)], ['const', /^(?:pub\s+)?(?:const|static|var|let)\s+(\w+)/]],
};
const parsed = new Map();
function defsOf(file, lines, key = file) {
  if (parsed.has(key)) return parsed.get(key);
  const py = PY.test(file), rules = DEFS[py ? 'py' : JS.test(file) ? 'js' : JVM.test(file) ? 'jvm' : 'other'], out = [], open = [];
  const code = l => l.replace(/\s+(\/\/|#\s).*$/, '').trimEnd();
  const more = l => /[{([`,=:?|&]$|=>$/.test(l), closer = l => /^\s*[)}\]`]/.test(l);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]; if (!line.trim() || line.length > 2000 || REMARK.test(line)) continue;
    let hit = null; for (const [kind, re, body] of rules) { const m = re.exec(line); if (m && !NOT_A_NAME.has(m[1]) && !(kind === 'method' && /^\s*(return|await|throw|new|else|yield)\b/.test(line))) { hit = { name: m[1], kind, body }; break; } }
    if (!hit) continue;
    // The end comes from the indent, so a brace inside a text does no harm.
    const own = indentOf(line); let end = i, head = i, last = code(line), opened = false;
    if (py) {
      const block = /^\s*(async\s+def|def|class)\b/.test(line); let sig = block && !/:$/.test(last);
      for (let j = i + 1; j < lines.length; j++) { const l = lines[j]; if (!l.trim()) continue; if (indentOf(l) <= own && !closer(l) && !/^\s*#/.test(l)) break; end = j; if (sig) { head = j; if (/:$/.test(code(l))) sig = false; } }
    } else {
      opened = /\{$/.test(last); let wait = more(last);
      for (let j = i + 1; wait && j < lines.length && j - i < 6000; j++) {
        const l = lines[j]; if (!l.trim() || indentOf(l) > own) { end = j; continue; }
        if (indentOf(l) < own && !closer(l)) continue; // text that starts at the margin
        if (!closer(l) && !/^\s*(\{|[.?:|&])/.test(l)) { if (/[=:|&?,]$|=>$/.test(last) || j === i + 1) break; continue; }
        end = j; last = code(l); if (!opened) head = j; if (/\{$/.test(last)) opened = true; wait = more(last) && !/,$/.test(last);
      }
      if (hit.body && !opened && !(JVM.test(file) && /=\s*$/.test(last))) continue; // a call, not a definition
    }
    while (open.length && open.at(-1).end < i) open.pop();
    const d = { name: hit.name, kind: hit.kind, start: i, end, head, up: open.at(-1) || null }; out.push(d); if (end > i) open.push(d);
  }
  parsed.set(key, out); return out;
}
const around = (defs, i) => { let d = null; for (const x of defs) { if (x.start > i) break; if (x.end >= i) d = x; } return d; };
// The part that others can reach: a function hides what is inside it, a class does not.
function reach(d) { const chain = []; for (let x = d; x; x = x.up) chain.unshift(x); const outer = chain.findIndex(x => x.kind === 'function' || x.kind === 'method'); if (outer < 0) return chain.slice(-1); return [chain[outer], ...chain.slice(outer + 1).filter(x => x.kind === 'method').slice(-1)]; }

// The diff: for each file, the new lines at the head and the old lines at the base.
const files = []; let cur = null, a = 0, b = 0, left = 0, right = 0;
for (const l of git('-C', root, 'diff', '--no-color', '--no-ext-diff', '--no-textconv', '-M', '-U0', '--src-prefix=a/', '--dst-prefix=b/', base).split('\n')) {
  if (left > 0 && l.startsWith('-')) { cur.gone.set(a++, l.slice(1)); left--; continue; }
  if (right > 0 && l.startsWith('+')) { cur.fresh.set(b++, l.slice(1)); right--; continue; }
  if (l.startsWith('diff --git ')) { cur = { was: null, now: null, gone: new Map(), fresh: new Map() }; files.push(cur); left = right = 0; continue; }
  if (l.startsWith('--- ')) { cur.was = l.startsWith('--- a/') ? l.slice(6).replace(/\t$/, '') : null; continue; }
  if (l.startsWith('+++ ')) { cur.now = l.startsWith('+++ b/') ? l.slice(6).replace(/\t$/, '') : null; continue; }
  const h = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
  if (h) { a = +h[1] - 1; left = h[2] === undefined ? 1 : +h[2]; b = +h[3] - 1; right = h[4] === undefined ? 1 : +h[4]; }
}
const cache = new Map();
const read = f => { if (!cache.has(f)) { let t = null; try { const p = path.join(root, f), s = fs.lstatSync(p); if (s.isFile() && s.size < 2e6) t = fs.readFileSync(p, 'utf8').split('\n'); } catch {} cache.set(f, t); } return cache.get(f); };
const changed = new Map(files.filter(f => f.now).map(f => [f.now, f]));

// New rules: a line that can stop, refuse, drop or repeat something.
const RULE = /^\s*(\}?\s*(else\s+)?if\b|elif\b|unless\b|guard\b|switch\b|when\b|throw\b|raise\b|return\b|continue\b|break\b|assert\b|require(NotNull)?\s*\(|check(NotNull)?\s*\()|\b(throw|raise)\s|\.(filter|filterNot|slice|take|takeWhile|limit|abort)\s*\(|\[\s*:\s*\w+\]|\b(WHERE|LIMIT|HAVING)\b|\b\w*(limit|timeout|max_?|min_?|retr(y|ies)|attempts|deadline)\w*\s*(=|:|<|>|\()|\?\s*[^.:?]+\s:\s/i;
const STOP = /\b(if|elif|throw|raise|guard|assert|filter|filterNot|when|continue|break|WHERE|LIMIT)\b|limit|timeout|retr/i;
const isRule = (l, d, lines, n) => { if (blank(l) || !RULE.test(l)) return false; if (/^\s*return\b/.test(l)) { let last = d.end; while (last > n && blank(lines[last])) last--; return last > n + 1 && !/[{([]$/.test(l.trim()); } if (/^\s*[\w$]+\s*[:=]\s*[{([]$/.test(l)) return false; return !/^\s*(readonly\s+)?\w+\??:\s*[\w<>[\]| ]+[;,]?$/.test(l); };
const WORDS = l => (l.replace(/\/\/.*$/, '').match(/[A-Za-z_$][\w$]{3,}/g) || []).filter(w => !COMMON.has(w) && !NOT_A_NAME.has(w) && !/^(const|this|self|true|false|null|None|undefined|string|number|boolean|async|return|void|static|public|private|override|length|String)$/.test(w));

// Names that were there at the base and that this change edits.
const symbols = new Map();
const add = s => { const k = `${s.file}\0${s.owner || ''}\0${s.name}`, old = symbols.get(k); if (!old) symbols.set(k, s); return symbols.get(k); };
const squash = ls => ls.filter(l => !REMARK.test(l)).join('').replace(/\s+/g, '').replace(/,(?=[)}\]])/g, '');
const grown = [], loose = []; // names in texts: events, tables, columns, config keys
for (const f of files) {
  const file = f.now || f.was; if (!file || TEST.test(file)) continue;
  if (SQL.test(file)) {
    const text = [...f.fresh.values()].filter(l => !/^\s*--/.test(l)).join('\n');
    for (const st of text.split(';')) {
      const t = /\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?["`[]?(?:\w+["`\]]?\.["`[]?)?(\w+)/i.exec(st) || /\b(?:create\s+trigger[\s\S]*?\bon|create\s+unique\s+index[\s\S]*?\bon|drop\s+table(?:\s+if\s+exists)?|create\s+or\s+replace\s+view|delete\s+from|truncate(?:\s+table)?|create\s+policy[\s\S]*?\bon|update)\s+(?:only\s+)?["`[]?(?:\w+["`\]]?\.["`[]?)?(\w+)/i.exec(st); if (!t) continue;
      const risky = /\b(drop|rename|not\s+null|check\s*\(|unique|foreign\s+key|references|trigger|policy|type|delete|truncate|update|view|set\s+default)\b/i.test(st); if (!risky) continue;
      const col = /\b(?:drop|rename)\s+column\s+(?:if\s+exists\s+)?["`[]?(\w+)/i.exec(st), name = col ? col[1] : t[1] || t[2];
      const line = [...f.fresh].find(([, l]) => word(name).test(l)); loose.push({ name, kind: col ? 'column' : 'table', file, start: line ? line[0] : 0, rules: line ? [line] : [] });
    }
    continue;
  }
  if (SKIP.test(file)) continue;
  if (CONF.test(file) && f.was && !/(^|\/)(package|tsconfig[\w.]*)\.json$|^\.github\//.test(file)) {
    const key = l => (/^\s*["']?([\w.-]{5,60})["']?\s*[:=]\s*\S/.exec(l) || [])[1], before = new Map([...f.gone.values()].map(l => [key(l), l]));
    for (const [n, l] of f.fresh) { const k = key(l); if (k && before.has(k) && /[_.-]|[a-z][A-Z]/.test(k) && before.get(k).trim() !== l.trim()) loose.push({ name: k, kind: 'config key', file, start: n, rules: [[n, l]] }); }
    continue;
  }
  if (!isCode(file) || !f.was) continue; // a new file has no older users
  let old; try { old = git('-C', root, 'show', `${base}:${f.was}`).split('\n'); } catch { continue; }
  const lines = f.now ? read(f.now) || [] : [], before = defsOf(f.was, old, `base:${f.was}`), after = f.now ? defsOf(f.now, lines) : [];
  // Two functions with one name are told apart by their order in the file.
  const ids = new Map(), index = defs => { const count = new Map(), out = new Map(); for (const d of defs) { let k = d.name; for (let x = d.up; x; x = x.up) k = `${x.name}.${k}`; const c = count.get(k) || 0; count.set(k, c + 1); ids.set(d, `${k}#${c}`); out.set(`${k}#${c}`, d); } return out; };
  const was = index(before), now = index(after), id = d => ids.get(d);
  const touch = (d, n, l, fresh) => {
    for (const r of d ? reach(d) : []) {
      const o = fresh ? was.get(id(r)) : r, h = fresh ? r : now.get(id(r)); if (!o) continue;
      const s = add({ name: r.name, kind: r.kind, owner: r.up ? (r.up.kind === 'class' ? r.up : reach(d)[0]).name : '', inClass: r.up?.kind === 'class', file: h ? f.now : file, was: o, now: h, lines, old, edits: 0, cut: 0, rules: [], words: new Set(), gone: !h });
      if (blank(l)) continue; s.edits++; if (!fresh) s.cut++; WORDS(l).forEach(w => s.words.add(w)); if (fresh && isRule(l, r, lines, n)) s.rules.push([n, l]);
    }
  };
  for (const [n, l] of f.gone) if (!IMPORT.test(l)) touch(around(before, n), n, l, false);
  for (const [n, l] of f.fresh) {
    if (IMPORT.test(l)) continue;
    const d = around(after, n); touch(d, n, l, true);
    // app.use(x) or server.add_middleware(x) at the top of a file changes every user of that object.
    const reg = !d && REGISTER.exec(l), made = reg && [old, lines].map(ls => ls.findIndex(x => new RegExp(`^\\s*(?:export\\s+)?(?:const\\s+|let\\s+|var\\s+)?${esc(reg[1])}\\s*(?::[^=]+)?=(?!=)`).test(x)));
    if (made && made[0] >= 0 && made[1] >= 0) {
      const [o, obj] = made.map(at => ({ name: reg[1], kind: 'const', start: at, end: at, head: at, up: null })); ids.set(obj, `made ${reg[1]}`); was.set(`made ${reg[1]}`, o);
      touch(obj, n, l, true); const s = symbols.get(`${f.now}\0\0${obj.name}`); if (s) { s.registers = true; if (!s.rules.some(x => x[0] === n)) s.rules.push([n, l]); } }
    // The body of an event that was already sent.
    for (let j = n; j >= 0 && n - j < 8; j--) { const e = /\b\w*(?:emit|publish|dispatch|broadcast|postMessage|enqueue|produce|sendMessage|track)\w*\(\s*(?:[\w$.]+,\s*)?["'`]([\w.:/-]{4,60})["'`]/i.exec(lines.slice(j, j + 3).join(' ')); if (e) { if (old.some(x => x.includes(e[1]))) loose.push({ name: e[1], kind: 'event', file, start: j, rules: [[n, l]] }); break; } if (n !== j && /^\s*\}?\)?;?\s*$/.test(lines[j] || '')) break; }
  }
}
for (const [k, s] of symbols) {
  if (!s.edits || s.name.length < 3 || (s.now && !s.registers && squash(s.old.slice(s.was.start, s.was.end + 1)) === squash(s.lines.slice(s.now.start, s.now.end + 1)))) { symbols.delete(k); continue; }
  // Only new members: an older user does not see them, and left-out.mjs covers the places that should.
  const list = s.now && /[=(]\s*(\[|new Set|new Map|\/|["'`]|frozenset|set\(|tuple|\()|\bsetOf|listOf|Set\.of|List\.of/.test(s.lines.slice(s.now.start, s.now.start + 2).join(' '));
  if (!s.cut && !s.registers && (s.kind === 'type' || ((s.kind === 'class' || (s.kind === 'const' && !list)) && !s.rules.some(([, l]) => STOP.test(l))))) { symbols.delete(k); grown.push(s); continue; }
  if (s.gone && s.now === undefined && s.lines.some(l => word(s.name).test(l))) { s.gone = false; s.moved = true; }
  if (s.now && /^\s*constructor\b|\bdef __init__/.test(s.lines[s.now.start]) && s.owner) { s.label = `${s.owner} constructor`; s.name = s.owner; s.kind = 'class'; }
  const sig = (ls, d) => new Set(WORDS(ls.slice(d.start, d.head + 1).join(' ').split(/=>|\{\s*$/)[0]));
  if (s.now && s.kind !== 'const' && s.kind !== 'type' && s.kind !== 'class') { const o = sig(s.old, s.was); s.params = [...sig(s.lines, s.now)].filter(w => !o.has(w) && /^[a-z_]/.test(w)); }
  const size = s.now ? s.now.end - s.now.start + 1 : s.was.end - s.was.start + 1; s.size = size;
  // A changed block that runs on every call matters more than a small part of a long function.
  s.score = 3 * Math.min(1, 2 * s.edits / size) + (s.rules.some(([, l]) => STOP.test(l)) ? 2 : s.rules.length ? 1 : 0) + (s.cut ? 1 : 0) + (s.gone ? 3 : 0) - (s.kind === 'type' ? 3 : 0) - (s.kind === 'const' && !s.cut && !s.rules.length ? 1 : 0);
}

const EXT = ['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'mts', 'cts', 'vue', 'svelte', 'py', 'java', 'kt', 'kts', 'scala', 'cs', 'go', 'rs', 'swift', 'php'].map(e => `*.${e}`);
function grep(names, where = EXT) {
  const out = []; if (!names.length) return out;
  // One pattern is five times faster than many -e. The whole-word check follows in usersOf.
  let text = ''; try { text = git('-C', root, '-c', 'core.quotePath=false', 'grep', '-n', '-I', '-E', '-e', names.map(esc).join('|'), '--', ...where); } catch {}
  for (const l of text.split('\n')) { const m = /^(.+?):(\d+):(.*)$/.exec(l); if (m && m[3].length < 1000 && !SKIP.test(m[1]) && !TEST.test(m[1])) out.push({ file: m[1], n: +m[2] - 1, text: m[3] }); }
  return out;
}
const stem = f => f.replace(/\.[^./]+$/, '').replace(/\/(index|__init__)$/, '');
const pkgs = new Map(), pkgOf = f => { let d = path.dirname(f); for (;;) { if (!pkgs.has(d)) { let n = ''; try { n = JSON.parse(fs.readFileSync(path.join(root, d, 'package.json'), 'utf8')).name || ''; } catch {} pkgs.set(d, n); } if (pkgs.get(d) || d === '.') return pkgs.get(d); d = path.dirname(d); } };
// Does this file get the name from the file that defines it? true, false, or null when that cannot be told.
function comesFrom(user, s, name) {
  if (user === s.file) return true;
  const all = (read(user) || []).join('\n'), w = word(name), leaf = path.basename(stem(s.file));
  if (JS.test(user)) {
    for (const m of all.matchAll(/(?:import|export)\s+([^;'"`]*?)\s+from\s*['"]([^'"]+)['"]|(?:const|let|var)\s+([^;=]*?)=\s*(?:await\s+)?(?:require|import)\(\s*['"]([^'"]+)['"]/g)) {
      const what = m[1] || m[3] || '', src = m[2] || m[4], space = /\*\s+as\s+([\w$]+)/.exec(what) || /^\s*([\w$]+)\s*$/.exec(what);
      if (!w.test(what) && !(space && new RegExp(`\\b${esc(space[1])}\\.${esc(name)}\\b`).test(all))) continue;
      const bare = src.replace(/\.[cm]?[jt]sx?$/, '');
      if (src.startsWith('.')) {
        const to = path.join(path.dirname(user), bare); if (stem(to) === stem(s.file) || to === stem(s.file)) return true;
        const hit = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '/index.ts', '/index.tsx', '/index.js'].map(e => to + e).find(p => read(p)); if (!hit) return null;
        return !defsOf(hit, read(hit)).some(d => d.name === name) && word(name).test(read(hit).join('\n')) || /export\s*\*/.test(read(hit).join('\n'));
      }
      const pkg = pkgOf(s.file); return !!(pkg && (bare === pkg || bare.startsWith(`${pkg}/`))) || bare.split('/').pop() === leaf || /^[@~#]?\//.test(bare) || /^(src|app)\//.test(bare);
    }
    return false;
  }
  if (PY.test(user)) {
    const mods = stem(s.file).split('/');
    for (const m of all.matchAll(/^\s*from\s+([\w.]+)\s+import\s*(\([^)]*\)|[^\n]*)/gm)) { const from = m[1].split('.').filter(Boolean); if (w.test(m[2])) {
      if (m[1].startsWith('.') || !from.length) return !from.length || mods.includes(from.at(-1));
      for (let d = path.dirname(user); ; d = path.dirname(d)) { const at = path.join(d, ...from); if (at === stem(s.file) || stem(s.file).startsWith(`${at}/`)) return true; if (read(`${at}.py`) || read(`${at}/__init__.py`)) return false; if (d === '.') break; }
      return mods.join('/').endsWith(from.join('/'));
    } if (word(leaf).test(m[2]) && all.includes(`${leaf}.${name}`)) return true; }
    return new RegExp(`import\\s+[\\w.]*\\b${esc(leaf)}\\b`).test(all) && all.includes(`${leaf}.${name}`);
  }
  if (JVM.test(user)) return path.dirname(user) === path.dirname(s.file) || new RegExp(`^import\\s+(static\\s+)?[\\w.]+\\.(${esc(name)}|\\*)`, 'm').test(all);
  return path.dirname(user) === path.dirname(s.file) ? true : null;
}
const callText = (f, n) => { const ls = read(f) || [], own = indentOf(ls[n] || ''); let t = ls[n] || ''; for (let j = n + 1; j < ls.length && j - n < 14 && /[({[,<]\s*$|^\s*<[\w.]+\s*$|=>$/.test(ls[n]); j++) { t += `\n${ls[j]}`; if (ls[j].trim() && indentOf(ls[j]) <= own) break; } return t; };
const touched = (f, d) => { const c = changed.get(f); if (!c || !d) return false; for (const n of c.fresh.keys()) if (n >= d.start && n <= d.end) return true; return false; };

// The places that use one name and that the change did not touch.
let unread = 0; const vague = new Set();
function usersOf(s, hits) {
  const { name } = s, w = word(name), method = s.kind === 'method' || (s.kind === 'function' && !!s.inClass), out = [], through = new Map(), seen = new Map();
  const near = method && new RegExp(`(\\.|::)\\s*${esc(name)}(?![\\w$])|\\b(def|fun|func|fn)\\s+${esc(name)}\\b|^\\s+[^=.]*\\b${esc(name)}\\s*\\(`), mine = hits.filter(h => family(h.file) === family(s.file) && (h.file === s.file || !near || near.test(h.text)) && w.test(h.text)); if (mine.length > HITS) { unread += mine.length - HITS; mine.sort((x, y) => (path.dirname(y.file) === path.dirname(s.file)) - (path.dirname(x.file) === path.dirname(s.file))); }
  const rivals = new Set(); let weak = 0;
  if (method) for (const h of mine) if (h.file !== s.file && new RegExp(`\\b(def|fun|func|fn)\\s+${esc(name)}\\s*\\(|^\\s+(?:async\\s+|public\\s+|private\\s+|static\\s+)*${esc(name)}\\s*\\([^)]*\\)\\s*(:.*)?\\{`).test(h.text)) rivals.add(h.file);
  for (const h of mine.slice(0, HITS)) {
    const c = changed.get(h.file); if ((c && c.fresh.has(h.n)) || REMARK.test(h.text) || IMPORT.test(h.text) || (s.registers && REGISTER.exec(h.text)?.[1] === name)) continue;
    const ls = read(h.file); if (!ls) continue;
    const defs = defsOf(h.file, ls), home = h.file === s.file, d = around(defs, h.n);
    if (defs.some(x => x.start === h.n && x.name === name)) continue;
    if (home && s.now && h.n >= s.now.start && h.n <= s.now.end && s.kind !== 'class') continue; // itself
    const at = h.text.search(w), pre = h.text.slice(0, at), post = h.text.slice(at + name.length);
    if (/^\s*[\w$]*,?\s*$/.test(h.text) && !home && ls.slice(Math.max(0, h.n - 40), h.n).reverse().find(l => /^\s*(import|from|export)\b|[;)]\s*$/.test(l))?.match(/^\s*(import|from|export)\b/)) continue; // inside an import list
    if ((pre.match(/["'`]/g) || []).length % 2 && !/\$\{[^}]*$/.test(pre)) continue; // inside a text
    const call = /^\s*(<[^>]*>)?\s*(\?\.)?\(/.test(post) || /<$/.test(pre); let score = 0;
    if (method) {
      if (!/(\.|::)\s*$/.test(pre) && !(JVM.test(h.file) && home && call)) continue; if (/^\s*(\??:|=(?!=))/.test(post) || (!call && !(/::\s*$/.test(pre) || (s.inClass && !/^\s*[.[?]/.test(post))))) continue; // a field with the same name
      const sure = home || (s.owner && ls.some(l => word(s.owner).test(l) || word(s.owner[0].toLowerCase() + s.owner.slice(1)).test(l))) || ls.some(l => /\b(import|from|require)\b/.test(l) && l.includes(`/${path.basename(stem(s.file))}`));
      if (!sure) { weak++; if (rivals.size || name.length < 8 || !/_|[a-z][A-Z]/.test(name)) continue; score -= 2; }
      if (home && !/\b(this|self|cls|super)\s*\??\.\s*$/.test(pre) && JS.test(h.file) && COMMON.has(name)) continue;
    } else {
      if (/\.\s*$/.test(pre) && home && !/\b(this|self|exports)\.\s*$/.test(pre)) continue; if (/^\s*\??:(?!:)/.test(post) && /(^|[{,(])\s*$/.test(pre)) continue; // a key with the same name
      if (!home && defs.some(x => x.name === name && !x.up)) continue;
      const from = comesFrom(h.file, s, name); if (from === false) continue; score += from ? 1 : -1;
    }
    if (/<\/$/.test(pre) || (JS.test(h.file) && s.kind !== 'type' && s.kind !== 'class' && /\btypeof\s+$|\bkeyof\s+$/.test(pre))) continue;
    const text = callText(h.file, h.n), args = text.slice(text.search(w) + name.length);
    const same = WORDS(args).find(x => x !== name && s.words.has(x)), missing = call && s.params && s.params.length && !s.params.some(p => word(p).test(args)) ? s.params[0] : '';
    score += (same ? 2 : 0) + (missing ? 1 : 0) + (call ? 1 : 0) + (home ? 0 : 1) - (touched(h.file, reach(d)[0]) ? 2 : 0);
    for (const r of reach(d).slice(0, 1)) if (home || call) through.set(`${h.file}\0${r.name}`, { r, file: h.file, score });
    const spot = `${h.file}\0${d ? `${d.start}` : `top${s.kind === 'const' ? '' : h.n}`}`, row = { ...h, score, same, missing, open: touched(h.file, reach(d)[0]) };
    if (!seen.has(spot)) { seen.set(spot, row); out.push(row); } else if (seen.get(spot).score < score) Object.assign(seen.get(spot), row);
  }
  if (weak && !out.length) vague.add(name);
  return { out, through: [...through.values()] };
}
if (!symbols.size && !loose.length && !grown.length) { console.log('no older user found · the change edits no shared name that was there before'); process.exit(0); }
const all = [...symbols.values()].sort((x, y) => y.score - x.score), list = all.slice(0, 60);
const hits = grep([...new Set(list.map(s => s.name))]);
for (const s of list) { const u = usersOf(s, hits); s.users = u.out; s.through = u.through; s.via = []; }
// Only its own file uses a helper: go up through its callers, twice at most.
for (let step = 0; step < 2; step++) {
  const next = list.filter(s => !s.users.some(u => !u.open && u.file !== s.file) && s.through.length && !(s.kind === 'type')).map(s => ({ s, up: s.through.filter(t => t.r.name !== s.name && !COMMON.has(t.r.name)).slice(0, 3) })).filter(x => x.up.length);
  if (!next.length) break; const more = grep([...new Set(next.flatMap(x => x.up.map(u => u.r.name)))]);
  for (const { s, up } of next) {
    s.through = []; for (const t of up) {
      if (list.some(o => o !== s && o.name === t.r.name && o.file === t.file && o.users.length)) continue; // listed under its own name
      const r = usersOf({ name: t.r.name, kind: t.r.kind, owner: t.r.up ? t.r.up.name : '', inClass: t.r.up?.kind === 'class', file: t.file, now: t.r, words: s.words }, more);
      s.users.push(...r.out.map(u => ({ ...u, via: t.r.name, score: u.score - 1 - step }))); s.through.push(...r.through);
    }
  }
}
// Names that live in texts.
const texts = [...new Map(loose.map(x => [`${x.kind}\0${x.name}`, x])).values()].filter(x => x.name.length > 3 && !COMMON.has(x.name)).slice(0, 20), textHits = grep(texts.map(x => x.name), [...EXT, '*.xml', '*.sql']);
for (const x of texts) {
  const w = word(x.name), quoted = new RegExp(`["'\`$\\[{(]${esc(x.name)}["'\`\\]})]|\\b(from|join|into|update|table)\\s+["\`]?(\\w+\\.)?${esc(x.name)}\\b`, 'i');
  const users = textHits.filter(h => !SQL.test(h.file) && h.file !== x.file && w.test(h.text) && !REMARK.test(h.text) && !(changed.get(h.file)?.fresh.has(h.n)) && (x.kind === 'column' || x.kind === 'config key' ? x.name.length > 4 : quoted.test(h.text))).map(h => ({ ...h, score: 1 }));
  list.push({ ...x, users, score: x.kind === 'event' ? 2 : 4, edits: 0 });
}
// One row for one place: a line that uses two edited names is one question.
const taken = new Set(); let found = 0;
const shown = list.filter(s => s.users.length).sort((x, y) => (y.score + Math.max(...y.users.map(u => u.score))) - (x.score + Math.max(...x.users.map(u => u.score))));
for (const s of shown) { s.users = s.users.filter(u => { const k = `${u.file}:${u.n}`; if (taken.has(k)) return false; taken.add(k); return true; }).sort((x, y) => y.score - x.score); found += s.users.length; s.pick = 0; }
// The best places of each name first, then more of them while there is room.
let room = MAX; for (const limit of [shown.length > 5 ? 2 : 3, 4, 6]) for (const s of shown) while (room && s.pick < Math.min(/version_*$/i.test(s.name) ? 1 : s.edits && s.edits / s.size < 0.05 ? 2 : limit, s.users.length)) { s.pick++; room--; }

const tidy = l => { const t = l.trim().replace(/\s+/g, ' '); return t.length > 140 ? `${t.slice(0, 137)}...` : t; };
let num = 0;
for (const s of shown.filter(x => x.pick)) {
  const where = s.now ? `${s.file}:${s.now.start + 1}-${s.now.end + 1}` : `${s.file}:${(s.start ?? s.was.start) + 1}`;
  console.log(`${s.label || (s.owner && s.owner !== s.name && s.inClass ? `${s.owner}.${s.name}` : s.name)}  ${s.gone ? `removed from ${s.file}` : s.moved ? `rebuilt in ${s.file}` : where}${s.edits && s.now ? ` · ${s.edits} changed lines in ${s.size}` : ` · ${s.kind || ''}`}`);
  const rules = [...(s.rules || [])].sort((x, y) => STOP.test(y[1]) - STOP.test(x[1])), top = rules.slice(0, RULES).sort((x, y) => x[0] - y[0]);
  for (const [n, l] of top) console.log(`  new rule  line ${n + 1}  ${tidy(/\($/.test(l) && s.lines ? s.lines.slice(n, n + 5).join(' ') : l)}`); if (rules.length > RULES) console.log(`  new rules there not listed: ${rules.length - RULES}`);
  for (const u of s.users.slice(0, s.pick)) console.log(`  U${++num}  ${u.file}:${u.n + 1}  ${tidy(u.text)}${u.via ? `\n      reaches it through ${u.via}` : ''}${u.missing ? `\n      does not pass ${u.missing}, which is new` : ''}`);
  if (s.users.length > s.pick) console.log(`  users of it not listed: ${s.users.length - s.pick}`);
}
const names = l => `${l.slice(0, 6).map(s => s.name || s).join(', ')}${l.length > 6 ? ` and ${l.length - 6} more` : ''}`;
const hidden = shown.filter(s => s.users.length && !s.pick), none = list.filter(s => !s.users.length && !vague.has(s.name));
if (!num) console.log(`no older user found · ${list.length} edited names checked`); else if (found > num) console.log(`${num} of ${found} places listed`);
if (hidden.length) console.log(`edited, with users not listed: ${names(hidden)}`);
if (none.length) console.log(`edited, no user found in this repo (a framework, a text or another repo may call it): ${names(none)}`);
if (grown.length) console.log(`only gained members, users not listed: ${names(grown)}`);
if (vague.size) console.log(`edited, name too common to trace: ${names([...vague])}`);
if (all.length > 60) console.log(`${all.length - 60} edited names not checked`);
if (unread) console.log(`${unread} lines with these names not read`);
