'use strict';
// Principle rule packs: yes/no questions a decision model answers per hunk. Packs live in ../rules/<pack>.json.
const fs = require('fs');
const path = require('path');
const { globRe } = require('./learned.js');
const { newBudget } = require('./budget.js');

const RULES_DIR = path.join(__dirname, '..', 'rules');
const SEVERITIES = ['high', 'medium', 'low'];
const CONFIG_NAMES = ['.decision-land.yaml', '.decision-land.yml', '.decision-land.json'];

function validateRule(r, where = 'rule') {
  const bad = m => { throw new Error(`${where} ${r && r.id ? r.id : '?'}: ${m}`); };
  if (!r || typeof r !== 'object') bad('not an object');
  for (const k of ['id', 'title', 'question']) if (typeof r[k] !== 'string' || !r[k].trim()) bad(`missing ${k}`);
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(r.id)) bad('id must be letters, digits, - or _');
  if (!SEVERITIES.includes(r.severity)) bad('severity must be high, medium or low');
  if (r.applies_to !== undefined) { try { new RegExp(r.applies_to); } catch { bad('applies_to is not a valid regex'); } }
  if (r.status !== undefined && r.status !== 'experimental') bad('status can only be experimental');
  return r;
}

function loadPack(name, dir = RULES_DIR) {
  if (!/^[\w-]+$/.test(name)) throw new Error(`bad pack name ${name}`);
  const file = path.join(dir, name + '.json');
  if (!fs.existsSync(file)) throw new Error(`unknown rule pack ${name}`);
  const pack = JSON.parse(fs.readFileSync(file, 'utf8'));
  const seen = new Set();
  const rules = (pack.rules || []).map(r => {
    validateRule({ ...r, pack: name }, `pack ${name}`);
    if (seen.has(r.id)) throw new Error(`pack ${name}: duplicate id ${r.id}`);
    seen.add(r.id);
    return { ...r, pack: name };
  });
  return { name, description: pack.description || '', sources: pack.sources || [], rules };
}

function listPacks(dir = RULES_DIR) {
  try { return fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort(); } catch { return []; }
}

// ---- tiny YAML subset: scalars, inline [a, b] lists, block lists of scalars, block lists of one-level maps, # comments.
function scalar(s) {
  s = s.trim();
  if (s === '') return '';
  if ((s[0] === '"' && s.endsWith('"') && s.length > 1)) { try { return JSON.parse(s); } catch { return s.slice(1, -1); } }
  if (s[0] === "'" && s.endsWith("'") && s.length > 1) return s.slice(1, -1).replace(/''/g, "'");
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}
function stripComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c;
    else if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}
function inlineList(s) {
  const inner = s.trim().slice(1, -1);
  const out = []; let cur = '', q = null;
  for (const c of inner) {
    if (q) { cur += c; if (c === q) q = null; } else if (c === '"' || c === "'") { q = c; cur += c; } else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map(scalar);
}
const value = s => (s.trim().startsWith('[') && s.trim().endsWith(']') ? inlineList(s) : scalar(s));
function splitKV(s) {
  const m = /^([A-Za-z0-9_.-]+)\s*:(\s.*)?$/s.exec(s);
  return m ? [m[1], (m[2] || '').trim()] : null;
}

function parseYaml(text) {
  const lines = String(text).split(/\r?\n/).map(stripComment).filter(l => l.trim() !== '' && l.trim() !== '---').map(l => ({ indent: /^ */.exec(l)[0].length, t: l.trim() }));
  const out = {};
  let i = 0;
  while (i < lines.length) {
    const { indent, t } = lines[i];
    if (indent !== 0) throw new Error(`config: unexpected indent near "${t}"`);
    const kv = splitKV(t);
    if (!kv) throw new Error(`config: cannot read "${t}"`);
    const [k, rest] = kv;
    i++;
    if (rest !== '') { out[k] = value(rest); continue; }
    const items = [];
    while (i < lines.length && lines[i].indent > 0 || (i < lines.length && lines[i].t.startsWith('- '))) {
      const ln = lines[i];
      if (!ln.t.startsWith('-')) throw new Error(`config: expected list item near "${ln.t}"`);
      const body = ln.t.replace(/^-\s*/, '');
      const base = ln.indent;
      i++;
      const first = body && splitKV(body);
      if (!first) { items.push(value(body)); continue; }
      const obj = {};
      const put = ([kk, vv]) => { obj[kk] = value(vv); };
      put(first);
      while (i < lines.length && lines[i].indent > base && !lines[i].t.startsWith('- ')) {
        const kv2 = splitKV(lines[i].t);
        if (!kv2) throw new Error(`config: cannot read "${lines[i].t}"`);
        put(kv2); i++;
      }
      items.push(obj);
    }
    out[k] = items.length ? items : null;
  }
  return out;
}

// Parse .decision-land.yaml or .json text into a normalised config. Throws on invalid rules.
function parseConfig(text, name = '.decision-land.yaml') {
  text = String(text).replace(/^\uFEFF/, '');
  const raw = name.endsWith('.json') ? JSON.parse(text) : parseYaml(text);
  const asList = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
  const cfg = { packs: asList(raw.packs).map(String), ignore: asList(raw.ignore).map(String), rules: [], experimental: raw.experimental === true };
  for (const r of asList(raw.rules)) {
    const rule = { severity: 'medium', ...r, pack: 'custom' };
    validateRule(rule, 'custom rule');
    cfg.rules.push(rule);
  }
  return cfg;
}

const isIgnored = (file, ignore = []) => ignore.some(g => globRe(g).test(file));

// Resolve the rule list for a review: packs (cli override wins over config) plus custom rules.
function resolveRules({ config, packs, experimental } = {}) {
  const cfg = config || { packs: [], rules: [], ignore: [] };
  const names = [...new Set(packs && packs.length ? packs : cfg.packs || [])];
  const rules = [];
  const seen = new Set();
  const add = r => { if (!seen.has(r.id)) { seen.add(r.id); rules.push(r); } };
  // Experimental rules were mostly wrong on real code; they run only when the team opts in.
  const withExp = experimental || (cfg && cfg.experimental === true) || process.env.PR_REVIEW_EXPERIMENTAL === '1';
  for (const n of names) for (const r of loadPack(n).rules) if (withExp || r.status !== 'experimental') add(r);
  for (const r of cfg.rules || []) add(r);
  return { rules, ignore: cfg.ignore || [], packs: names, empty: names.filter(n => !rules.some(r => r.pack === n)) };
}

// Find and parse the repo config. getText(name) resolves to the file text or null when absent.
async function loadRepoConfig(getText, budget = newBudget()) {
  for (const name of CONFIG_NAMES) {
    let text = null;
    try { text = await getText(name); } catch { text = null; }
    if (text != null) { try { let config; if (!budget.run(() => { config = parseConfig(text, name); })) throw new Error('it took too long to read'); return { config, name }; } catch (e) { return { config: null, name, error: String(e.message).slice(0, 200) }; } }
  }
  return { config: null };
}

// Tests, scripts, examples and tooling break production rules on purpose (fixtures, local URLs, one-off scripts).
const NON_PROD = /(^|\/)(tests?|__tests__|spec|specs|testing|testdata|fixtures?|e2e|scripts?|tools?|tooling|examples?|benches|benchmarks?|docs?|\.github|ci)\/|[._-](test|spec)\.[a-z]+$|_test\.(go|py|rs)$|(^|\/)test_[^/]+\.py$|conftest\.py$/i;
// Compiles the pattern of a rule once and returns the test for a file name.
function fileTest(rule) {
  const re = rule.applies_to ? new RegExp(rule.applies_to, 'i') : null;
  return file => (!rule.skip_non_prod || !NON_PROD.test(file)) && (!re || re.test(file));
}
const appliesTo = (rule, file) => fileTest(rule)(file);

module.exports = { NON_PROD, loadPack, listPacks, validateRule, parseYaml, parseConfig, resolveRules, loadRepoConfig, isIgnored, appliesTo, fileTest, CONFIG_NAMES, SEVERITIES };
