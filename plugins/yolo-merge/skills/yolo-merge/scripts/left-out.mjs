#!/usr/bin/env node
// yolo-merge: lists places that handle the neighbors of a new name and leave the new name out.
// Example: a class gains a field, and its clone() still copies only the older fields.
// Usage: node left-out.mjs <merge base>
// It reads the diff and the files on disk with git. It changes nothing and sends nothing.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2];
if (!base || base.startsWith('-')) { console.error('usage: node left-out.mjs <merge base>'); process.exit(2); }
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
let root; try { root = git('rev-parse', '--show-toplevel').trim(); git('rev-parse', '--verify', '--quiet', `${base}^{commit}`); } catch { console.error(`could not check: ${root ? `no commit ${base} here` : 'not in a git repo'}`); process.exit(2); }
const SKIP = /(^|\/)(node_modules|dist|build|vendor|__snapshots__|migrations|drizzle\/meta|\.yolo-merge)\/|\.(lock|snap|min\.js|map|svg|md|mdx|txt|csv)$|(^|\/)(package-lock\.json|pnp[m]-lock\.yaml|yarn\.lock|openapi\.json)$/;
const TEST = /(^|\/)(tests?|__tests__|e2e|spec|fixtures|stories|benchmarks?)\/|\.(test|spec|stories)\.|_test\.|(^|\/)test_/;

// The shapes in which code names one member of a group: this.x = · x: type · "x", · x,
const SHAPES = [
  ['assign', /^\s*(?:this|self|cls|\w{1,24})\.([A-Za-z_]\w*)\s*=(?!=)/],
  ['member', /^\s*(?:(?:private|public|protected|internal|readonly|static|override|final|val|var|let|const|pub)\s+)*([A-Za-z_]\w*)\??\s*:(?!:)/],
  ['text', /^\s*(?:\w+\s*[:=]\s*)?["'`]([\w.:/-]{4,80})["'`]\s*[,\]:=)]?/],
  ['item', /^\s*([A-Za-z_]\w*)\s*(?:=\s*[^,()]+)?,\s*(?:\/\/.*|#.*)?$/],
];
const shapeOf = line => { for (const [kind, re] of SHAPES) { const m = re.exec(line); if (m) return { kind, name: m[1] }; } return null; };
const COMMON = new Set('type name value data this self true false null none default return const case class import from export async await string number boolean object array result error status index items props state label title options config children style className text open onClose dispatch disabled'.split(' '));

// Added lines, per file, by their line number on disk.
const added = new Map(); let file = null, at = 0;
for (const l of git('-C', root, 'diff', '--no-color', '--no-ext-diff', '-U0', base).split('\n')) {
  if (l.startsWith('+++ ')) { file = l.startsWith('+++ b/') ? l.slice(6) : null; continue; }
  const h = /^@@ -\S+ \+(\d+)/.exec(l); if (h) { at = +h[1]; continue; }
  if (file && l.startsWith('+')) { if (!SKIP.test(file) && !TEST.test(file)) { if (!added.has(file)) added.set(file, new Set()); added.get(file).add(at); } at++; }
}
const cache = new Map();
const read = f => { if (!cache.has(f)) { let t = null; try { const p = path.join(root, f), s = fs.lstatSync(p); if (s.isFile() && s.size < 2e6) t = fs.readFileSync(p, 'utf8').split('\n'); } catch {} cache.set(f, t); } return cache.get(f); };

// A new name with its older neighbors: same shape, close by, not added by this diff.
const REACH = 40, groups = new Map();
for (const [f, nums] of added) {
  const lines = read(f); if (!lines) continue;
  let before = ''; try { before = git('-C', root, 'show', `${base}:${f}`); } catch { continue; } // a new file has no older neighbors
  const known = new Set(before.match(/[\w.:/-]+/g) || []), words = new Set(before.match(/\w+/g) || []);
  for (const n of nums) {
    const s = shapeOf(lines[n - 1] || ''); if (!s || s.name.length < 4 || known.has(s.name) || words.has(s.name) || COMMON.has(s.name)) continue;
    const near = new Set(), indent = /^\s*/.exec(lines[n - 1])[0].length;
    for (const step of [-1, 1]) for (let i = n - 1 + step, k = 0; i >= 0 && i < lines.length && k < REACH; i += step, k++) {
      if (lines[i].trim() && /^\s*/.exec(lines[i])[0].length < indent) break; // left the block
      const o = shapeOf(lines[i]); if (o && o.kind === s.kind && !nums.has(i + 1) && o.name.length > 3 && !COMMON.has(o.name) && /^\s*/.exec(lines[i])[0].length === indent) near.add(o.name);
    }
    if (near.size >= 3) { const g = groups.get(s.name) || { from: `${f}:${n}`, near: new Set() }; near.forEach(x => g.near.add(x)); groups.set(s.name, g); }
  }
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), has = (line, w) => new RegExp(`(?<![\\w-])${esc(w)}(?![\\w-])`).test(line);
const found = [];
for (const [name, g] of [...groups].slice(0, 60)) {
  const near = [...g.near].slice(0, 40);
  let files = []; try { files = git('-C', root, 'grep', '-l', '-I', '-F', '-w', ...near.flatMap(x => ['-e', x])).split('\n').filter(Boolean); } catch { continue; }
  for (const f of files) {
    if (SKIP.test(f) || TEST.test(f)) continue;
    const lines = read(f); if (!lines) continue;
    // Runs of lines that name neighbors, at most 4 lines apart.
    let run = null; const runs = [];
    lines.forEach((line, i) => {
      const hit = near.filter(x => line.includes(x) && has(line, x)); if (!hit.length) return;
      if (run && i - run.to <= 4) { run.to = i; hit.forEach(x => run.names.add(x)); } else { run = { at: i, to: i, names: new Set(hit) }; runs.push(run); }
    });
    for (const r of runs) {
      // A few shared names mean little. Ask for most of the group, or a large part of it in the same file.
      const same = f === g.from.replace(/:\d+$/, ''), share = r.names.size / near.length;
      if (!(r.names.size >= 3 && share >= 0.8) && !(r.names.size >= 5 && share >= (same ? 0.5 : 0.6))) continue;
      const block = lines.slice(Math.max(0, r.at - 6), r.to + 7);
      if (block.some(l => l.includes(name))) continue;
      found.push({ name, from: g.from, place: `${f}:${r.at + 1}-${r.to + 1}`, size: r.names.size, of: near.length, same, some: [...r.names].slice(0, 3) });
    }
  }
}
// One row per place: a place that misses several new names is one question.
const places = new Map();
for (const x of found) { const p = places.get(x.place) || { ...x, names: [] }; p.names.push(x.name); if (x.size > p.size) Object.assign(p, { size: x.size, of: x.of, some: x.some }); places.set(x.place, p); }
const rows = [...places.values()].sort((a, b) => (b.same - a.same) || (b.size / b.of - a.size / a.of) || (b.size - a.size));
if (!rows.length) { console.log(`no place found · ${groups.size} new names with neighbors checked`); process.exit(0); }
// Where the same file reads the new name: a place that skips it can break these lines.
const uses = r => { const f = r.place.replace(/:\d+-\d+$/, ''), re = new RegExp(`\\.${esc(r.names[0])}\\s*(?:[.(\\[]|\\?\\.)`); return (read(f) || []).flatMap((l, i) => re.test(l) ? [i + 1] : []).slice(0, 4); };
rows.slice(0, 8).forEach((r, i) => { const u = uses(r); console.log(`L${i + 1}  ${r.place}\n  names ${r.size} of ${r.of} neighbors, such as ${r.some.join(', ')}\n  leaves out ${r.names.slice(0, 4).join(', ')} (added at ${r.from})${u.length ? `\n  the same file uses ${r.names[0]} at line ${u.join(', ')}` : ''}`); });
if (rows.length > 8) console.log(`${rows.length - 8} more places not listed`);
