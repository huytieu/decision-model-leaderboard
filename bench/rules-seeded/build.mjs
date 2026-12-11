#!/usr/bin/env node
// Builds controls.jsonl (real hunks from bench/pr-replay/fixseq.jsonl) and positives.jsonl (the same kind of hunk with a
// seeded violation inserted). Deterministic: no randomness, re-running gives identical files.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SNIPPETS, MANIFEST_SNIPPETS } from './snippets.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { parseHunks } = require('../../pr-review/lib/review.js');
const { loadPack, listPacks } = require('../../pr-review/lib/rules.js');

const prs = fs.readFileSync(path.join(here, '../pr-replay/fixseq.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const LANG = (f) => (/\.py$/.test(f) ? 'py' : /\.go$/.test(f) ? 'go' : /\.(js|jsx|ts|tsx|mjs)$/.test(f) ? 'js' : /\.rs$/.test(f) ? 'rs' : null);
const MKIND = (f) => (/package\.json$/.test(f) ? 'json' : /(Cargo|pyproject)\.toml$/.test(f) ? 'toml' : /requirements[\w.-]*\.txt$/.test(f) ? 'txt' : null);
const adds = (h) => h.body.filter((l) => l[0] === '+').length;

const cand = [];
for (const p of prs) {
  for (const h of parseHunks(p.first_commit_files.map((f) => ({ filename: f.filename, patch: f.patch })))) {
    if (/(^|\/)(tests?|__tests__|vendor|node_modules)\//.test(h.file) || /\.test\.|_test\.go$|\.d\.ts$/.test(h.file)) continue;
    const a = adds(h);
    const lang = LANG(h.file), mk = MKIND(h.file);
    if (lang && a >= 2 && a <= 15 && h.text.length <= 900 && !(h.text.split('"""').length % 2 === 0) && !/^\+?\s*(\*|\/\*)/m.test(h.body.filter((l) => l[0] === '+').join('\n'))) cand.push({ ...h, lang, repo: p.repo, number: p.number });
    else if (mk && a >= 1 && a <= 8 && h.text.length <= 600 && h.body.some((l) => l[0] === '+' && /[="]/.test(l))) cand.push({ ...h, lang: 'manifest', mk, repo: p.repo, number: p.number });
  }
}
const pick = (pred, n) => {
  const per = {}, seen = new Set(), out = [];
  for (const h of cand.filter(pred)) {
    const k = h.file + ':' + h.start;
    if (seen.has(k) || (per[h.repo] = (per[h.repo] || 0)) >= 5) continue;
    seen.add(k); per[h.repo]++; out.push(h);
    if (out.length === n) break;
  }
  return out;
};
const pools = {
  py: pick((h) => h.lang === 'py', 16),
  go: pick((h) => h.lang === 'go', 14),
  js: [...pick((h) => h.lang === 'js' && /\.js$/.test(h.file), 6), ...pick((h) => h.lang === 'js' && /\.ts$/.test(h.file), 8), ...pick((h) => h.lang === 'js' && /\.tsx$/.test(h.file), 4)],
  rs: pick((h) => h.lang === 'rs', 4),
  manifest: [...pick((h) => h.mk === 'json', 4), ...pick((h) => h.mk === 'toml', 4)],
};
const controls = [];
const rec = (h, id, extra = {}) => ({ id, ...extra, lang: h.lang === 'manifest' ? 'manifest' : h.lang, file: h.file, start: h.start, end: h.end, text: h.text, source: `${h.repo}#${h.number}` });
let ci = 0;
const cid = new Map();
for (const group of Object.values(pools)) for (const h of group) { const id = 'c' + String(++ci).padStart(3, '0'); cid.set(h, id); controls.push(rec(h, id, { kind: 'control' })); }

const DECL = /^(def |class |func |type |function |@|var |const [A-Z_]+ =|\/\/|#|import |from )/;
function inject(h, lines, top) {
  const body = [...h.body];
  let at, indent = '';
  if (top) at = 0;
  else {
    at = body.map((l, i) => (l[0] === '+' ? i : -1)).filter((i) => i >= 0).pop() + 1;
    const last = body[at - 1].slice(1);
    indent = DECL.test(lines[0]) ? '' : /^\s*/.exec(last)[0];
  }
  const ins = lines.map((l) => '+' + (l === '' ? '' : indent + l));
  body.splice(at, 0, ...ins);
  const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/.exec(h.header);
  const header = `@@ -${m[1]}${m[2] !== undefined ? ',' + m[2] : ''} +${m[3]},${(m[4] === undefined ? 1 : +m[4]) + lines.length} @@${m[5]}`;
  return { header, body, end: h.end + lines.length, text: header + '\n' + body.join('\n') };
}

const positives = [];
const rules = listPacks().flatMap((n) => loadPack(n).rules);
let pi = 0;
rules.forEach((r, ri) => {
  if (r.id === 'tf-unpinned-version') {
    for (const [kind, snips] of Object.entries(MANIFEST_SNIPPETS)) {
      const hosts = pools.manifest.filter((h) => h.mk === kind);
      snips.forEach((lines, si) => {
        for (let k = 0; k < 2 && hosts.length; k++) {
          const h = hosts[(si * 2 + k) % hosts.length];
          const x = inject(h, lines, false);
          positives.push({ id: 'p' + String(++pi).padStart(3, '0'), kind: 'positive', rule: r.id, lang: 'manifest', variant: kind + si, host: cid.get(h), file: h.file, start: h.start, end: x.end, text: x.text, source: `${h.repo}#${h.number}` });
        }
      });
    }
    return;
  }
  const sn = SNIPPETS[r.id];
  if (!sn) throw new Error('no snippets for ' + r.id);
  for (const lang of ['py', 'js', 'go']) {
    const pool = pools[lang];
    for (let k = 0; k < 2; k++) {
      let x, h;
      for (let t = 0; t < pool.length; t++) { // next host that stays under the 1200-char hunk cap
        h = pool[(ri * 3 + k * 5 + t) % pool.length];
        x = inject(h, sn[lang], !!sn.top);
        if (x.text.length <= 1150) break;
        x = null;
      }
      if (!x) throw new Error(`no host fits ${r.id} ${lang}`);
      positives.push({ id: 'p' + String(++pi).padStart(3, '0'), kind: 'positive', rule: r.id, lang, variant: lang + k, host: cid.get(h), file: h.file, start: h.start, end: x.end, text: x.text, source: `${h.repo}#${h.number}` });
    }
  }
});
const w = (f, a) => fs.writeFileSync(path.join(here, f), a.map((x) => JSON.stringify(x)).join('\n') + '\n');
w('controls.jsonl', controls); w('positives.jsonl', positives);
const bylang = (a) => a.reduce((o, x) => ((o[x.lang] = (o[x.lang] || 0) + 1), o), {});
console.log({ controls: controls.length, positives: positives.length, controlsByLang: bylang(controls), positivesByLang: bylang(positives), rules: rules.length });
