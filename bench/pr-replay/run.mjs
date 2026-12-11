#!/usr/bin/env node
// Replays dataset.jsonl through reviewPR and scores it. Usage:
//   node run.mjs [--set revert|fixseq] [--limit N] [--concurrency 4] [--resume]
// revert (default): dataset.jsonl, bad vs clean verdict rates. fixseq: fixseq.jsonl, first-commit diff vs later in-PR fixes.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1] ?? true); };
const limit = Number(arg('limit', 0));
const concurrency = Number(arg('concurrency', 4));
const resume = process.argv.includes('--resume');
const SET = String(arg('set', 'revert'));
if (!['revert', 'fixseq'].includes(SET)) { console.error('--set must be revert or fixseq'); process.exit(2); }
const FIX = SET === 'fixseq';
const sfx = FIX ? '-fixseq' : '';

const reviewPath = path.resolve(here, '../../pr-review/lib/review.js');
if (!fs.existsSync(reviewPath)) {
  console.error('missing ' + reviewPath);
  process.exit(2);
}
if (!process.env.SUBQ_API_KEY) {
  try { process.env.SUBQ_API_KEY = fs.readFileSync(path.join(os.homedir(), 'code/scout-workspace/.subq-key'), 'utf8').trim(); } catch { /* reviewPR will report */ }
}
const mod = await import(pathToFileURL(reviewPath).href);
const reviewPR = mod.reviewPR ?? mod.default?.reviewPR;
const AREAS = mod.AREAS ?? mod.default?.AREAS ?? {};

let prs = fs.readFileSync(path.join(here, FIX ? 'fixseq.jsonl' : 'dataset.jsonl'), 'utf8')
  .split('\n').filter(Boolean).map((l) => JSON.parse(l));
if (limit) {
  // keep both labels represented when limiting
  if (FIX) {
    const pos = prs.filter((p) => p.has_fix).slice(0, Math.ceil(limit / 2));
    const neg = prs.filter((p) => !p.has_fix).slice(0, Math.floor(limit / 2));
    prs = [...pos, ...neg];
  } else {
    const bad = prs.filter((p) => p.label === 'bad').slice(0, Math.ceil(limit / 2));
    const clean = prs.filter((p) => p.label === 'clean').slice(0, Math.floor(limit / 2));
    prs = [...bad, ...clean];
  }
}

const resultsFile = path.join(here, `results${sfx}.jsonl`);
const key = (p) => `${p.repo}#${p.number}`;
const done = new Map();
if (resume && fs.existsSync(resultsFile)) {
  for (const l of fs.readFileSync(resultsFile, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l);
    if (!r.error) done.set(r.key, r);
  }
}
const out = fs.createWriteStream(resultsFile, { flags: resume ? 'a' : 'w' });
const results = [...done.values()];
const todo = prs.filter((p) => !done.has(key(p)));

async function work(p) {
  const row = { key: key(p), repo: p.repo, number: p.number, label: p.label };
  const inFiles = FIX ? p.first_commit_files : p.files;
  try {
    const r = await reviewPR({
      repo: p.repo, number: p.number, title: p.title, body: p.body,
      files: inFiles.map((f) => ({ filename: f.filename, patch: f.patch })), private: false,
    });
    Object.assign(row, {
      verdict: r.verdict, areas: r.areas, hotspots: r.hotspots, tests_needed: r.tests_needed,
      latency_ms: r.latency_ms, cost_usd: r.cost_usd, model: r.model,
    });
  } catch (e) {
    row.error = String(e && e.message || e);
  }
  results.push(row);
  out.write(JSON.stringify(row) + '\n');
  process.stderr.write(`\r${results.length}/${prs.length}`);
}

let next = 0;
await Promise.all(Array.from({ length: concurrency }, async () => {
  while (next < todo.length) await work(todo[next++]);
}));
await new Promise((r) => out.end(r));
process.stderr.write('\n');

const byKey = new Map(prs.map((p) => [key(p), p]));
const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const rate = (n, d) => (d ? n / d : null);
const labelCounts = (rs) => rs.reduce((a, r) => ((a[r.verdict.label] = (a[r.verdict.label] || 0) + 1), a), {});
const ok = results.filter((r) => !r.error && r.verdict);
if (FIX) {
  // ---- fixseq scoring ----
  const HUNK_RE = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm;
  const hunksOf = (files) => {
    const hs = [];
    for (const f of files) {
      for (const m of (f.patch || '').matchAll(HUNK_RE)) {
        const a = +m[1], n = m[2] === undefined ? 1 : +m[2];
        hs.push({ file: f.filename, start: a, end: a + Math.max(n, 1) - 1 });
      }
    }
    return hs;
  };
  const SLACK = 5;
  const overlap = (h, r) => h.file === r.file && h.start - SLACK <= r.end && h.end + SLACK >= r.start;
  const isFix = (l) => l.kind === 'review_fix' || l.kind === 'self_fix';
  const fixRanges = (p) => {
    const inFirst = new Set(p.first_commit_files.map((f) => f.filename));
    const out = [];
    for (const l of p.later_fixes.filter(isFix)) {
      for (const f of l.files) if (inFirst.has(f.filename)) for (const [a, b] of f.old_ranges) out.push({ file: f.filename, start: a, end: b });
    }
    return out;
  };
  const rng = (() => { let s = 12345; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  const sample = (arr, k) => { const a = [...arr], o = []; while (o.length < k && a.length) o.push(a.splice(Math.floor(rng() * a.length), 1)[0]); return o; };

  const agg = { hs: 0, hs_hit: 0, fr: 0, fr_cov: 0, b_hs: 0, b_hs_hit: 0, b_fr_cov: 0, prs_prec: 0, prs_rec: 0 };
  const TRIALS = 50;
  let precSum = 0, precN = 0, bPrecSum = 0, recSum = 0, recN = 0, bRecSum = 0;
  const area = { flagged: 0, hit: 0, prs_with_flag: 0, base_hit: 0 };
  const vd = { review_fix: { n: 0, yolo: 0 }, self_fix: { n: 0, yolo: 0 }, no_fix: { n: 0, yolo: 0 }, any_fix: { n: 0, yolo: 0 } };
  const conf = { tp: 0, fp: 0, fn: 0, tn: 0 };
  for (const r of ok) {
    const p = byKey.get(r.key);
    if (!p) continue;
    const fr = fixRanges(p);
    const hot = (r.hotspots || []).map((h) => ({ file: h.file, start: h.start, end: h.end }));
    const all = hunksOf(p.first_commit_files);
    // precision (only meaningful when the PR has fix ranges in first-commit files; PRs without fixes count as 0 hits)
    if (hot.length) {
      const hit = hot.filter((h) => fr.some((x) => overlap(h, x))).length;
      agg.hs += hot.length; agg.hs_hit += hit; precSum += hit / hot.length; precN++;
      let bh = 0;
      for (let t = 0; t < TRIALS; t++) bh += sample(all, hot.length).filter((h) => fr.some((x) => overlap(h, x))).length / Math.max(1, Math.min(hot.length, all.length));
      bPrecSum += bh / TRIALS;
      agg.b_hs += hot.length; agg.b_hs_hit += (bh / TRIALS) * hot.length;
    }
    if (fr.length) {
      const cov = fr.filter((x) => hot.some((h) => overlap(h, x))).length;
      agg.fr += fr.length; agg.fr_cov += cov; recSum += cov / fr.length; recN++;
      let bc = 0;
      for (let t = 0; t < TRIALS; t++) { const pick = sample(all, hot.length); bc += fr.filter((x) => pick.some((h) => overlap(h, x))).length / fr.length; }
      bRecSum += bc / TRIALS; agg.b_fr_cov += (bc / TRIALS) * fr.length;
    }
    // areas
    const fixFiles = p.later_fixes.filter(isFix).flatMap((l) => l.files.map((f) => f.filename));
    const flagged = (r.areas || []).filter((a) => a.p >= 0.5);
    if (flagged.length) area.prs_with_flag++;
    for (const a of flagged) {
      area.flagged++;
      const re = AREAS[a.key]?.re;
      if (re && fixFiles.some((f) => re.test(f))) area.hit++;
    }
    // verdict
    const yolo = r.verdict.label === 'yolo_merge';
    const bump = (k) => { vd[k].n++; if (yolo) vd[k].yolo++; };
    if (p.has_review_fix) bump('review_fix');
    if (p.later_fixes.some((l) => l.kind === 'self_fix')) bump('self_fix');
    if (p.has_fix) bump('any_fix'); else bump('no_fix');
    // tests
    const pred = (r.tests_needed ?? 0) >= 0.5, truth = !!p.adds_tests_later;
    conf[pred ? (truth ? 'tp' : 'fp') : (truth ? 'fn' : 'tn')]++;
  }
  // base rate for area precision: share of all areas (any p) that a fix touched
  let areaAll = 0, areaAllHit = 0;
  for (const r of ok) {
    const p = byKey.get(r.key); if (!p) continue;
    const ff = p.later_fixes.filter(isFix).flatMap((l) => l.files.map((f) => f.filename));
    for (const a of r.areas || []) { areaAll++; const re = AREAS[a.key]?.re; if (re && ff.some((f) => re.test(f))) areaAllHit++; }
  }
  const nofix = vd.no_fix.n;
  const summary = {
    set: 'fixseq', generated_at: new Date().toISOString(),
    n_total: results.length, n_ok: ok.length, n_errors: results.length - ok.length,
    n_with_fix: vd.any_fix.n, n_with_review_fix: vd.review_fix.n, n_no_fix: vd.no_fix.n,
    hotspot: {
      slack_lines: SLACK, n_hotspots: agg.hs,
      precision_micro: rate(agg.hs_hit, agg.hs), precision_macro: rate(precSum, precN),
      baseline_precision_micro: rate(agg.b_hs_hit, agg.b_hs), baseline_precision_macro: rate(bPrecSum, precN),
      n_fix_ranges: agg.fr,
      recall_micro: rate(agg.fr_cov, agg.fr), recall_macro: rate(recSum, recN),
      baseline_recall_micro: rate(agg.b_fr_cov, agg.fr), baseline_recall_macro: rate(bRecSum, recN),
      note: 'baseline = same number of random hunks per PR (50 trials); precision counts PRs without fixes as zero hits',
    },
    area_hit: { threshold: 0.5, n_flagged: area.flagged, prs_with_flag: area.prs_with_flag, hit_rate: rate(area.hit, area.flagged), base_rate_all_areas: rate(areaAllHit, areaAll) },
    verdict: {
      review_fix_not_yolo_rate: rate(vd.review_fix.n - vd.review_fix.yolo, vd.review_fix.n),
      self_fix_not_yolo_rate: rate(vd.self_fix.n - vd.self_fix.yolo, vd.self_fix.n),
      any_fix_not_yolo_rate: rate(vd.any_fix.n - vd.any_fix.yolo, vd.any_fix.n),
      no_fix_yolo_rate: rate(vd.no_fix.yolo, nofix),
      by_label: { fix: labelCounts(ok.filter((r) => byKey.get(r.key)?.has_fix)), no_fix: labelCounts(ok.filter((r) => !byKey.get(r.key)?.has_fix)) },
    },
    tests_needed: { threshold: 0.5, ...conf, precision: rate(conf.tp, conf.tp + conf.fp), recall: rate(conf.tp, conf.tp + conf.fn) },
    median_latency_ms: median(ok.map((r) => r.latency_ms).filter((x) => typeof x === 'number')),
    total_cost_usd: ok.reduce((s, r) => s + (Number(r.cost_usd) || 0), 0),
    models: [...new Set(ok.map((r) => r.model).filter(Boolean))],
  };
  fs.writeFileSync(path.join(here, `summary${sfx}.json`), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}
const bad = ok.filter((r) => r.label === 'bad');
const clean = ok.filter((r) => r.label === 'clean');
const flagged = (r) => r.verdict.label === 'deep_review' || r.verdict.label === 'block';
const pHigh = (r) => {
  const d = r.verdict.dist;
  if (d && typeof d === 'object') return (Number(d.deep_review) || 0) + (Number(d.block) || 0);
  return flagged(r) ? 1 : 0;
};

const atThreshold = (t) => {
  const f = (r) => pHigh(r) > t;
  const tp = bad.filter(f).length, fp = clean.filter(f).length;
  return {
    threshold: t,
    catch_rate: rate(tp, bad.length),
    false_alarm_rate: rate(fp, clean.length),
    precision: rate(tp, tp + fp),
  };
};

const summary = {
  generated_at: new Date().toISOString(),
  n_total: results.length, n_ok: ok.length, n_errors: results.length - ok.length,
  n_bad: bad.length, n_clean: clean.length,
  by_label: { bad: labelCounts(bad), clean: labelCounts(clean) },
  catch_rate: rate(bad.filter(flagged).length, bad.length),
  false_alarm_rate: rate(clean.filter(flagged).length, clean.length),
  yolo_on_bad_rate: rate(bad.filter((r) => r.verdict.label === 'yolo_merge').length, bad.length),
  median_latency_ms: median(ok.map((r) => r.latency_ms).filter((x) => typeof x === 'number')),
  total_cost_usd: ok.reduce((s, r) => s + (Number(r.cost_usd) || 0), 0),
  models: [...new Set(ok.map((r) => r.model).filter(Boolean))],
  thresholds: [0.3, 0.4, 0.5, 0.6, 0.7].map(atThreshold),
};
fs.writeFileSync(path.join(here, `summary${sfx}.json`), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
