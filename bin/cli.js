#!/usr/bin/env node
'use strict';
const { entries, tasks, bench, usecases, pick, find, decide } = require('../index.js');
const core = require('../lib/core.js');
const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest.splice(i, 2)[1] : d; };
const SITE = 'https://decision.land/';
const pad = (s, n) => String(s ?? '').slice(0, n).padEnd(n);

const help = `decision-model-leaderboard (alias: dml)

  pick "<task>" [--json]   best decision model for a task: request, threshold, accuracy, cost, latency
  replay "<task>"          script that compares your current LLM with the pick on your own inputs
  list [--category c] [--kind k]   list entries (categories: decision-api, reward-model, judge-model,
                           guard-classifier, router, classifier, typed-output-lib, eval-harness, dataset, benchmark)
  show "<name>"            one entry in full
  bench                    live benchmark table
  usecases [team]          example requests by team (marketing, sales, seo, support, product, dev,
                           testing, ops, data, safety, finance, hr, legal, agents)
  ask "<statement>" [--state "<text>"] [--model m]   probability a statement is true (OpenRouter decisions)
  yolo [base] [--json]     can you yolo merge your branch? verdict, risky areas, likely bug types (needs OPENROUTER_API_KEY)
  yolo owner/repo#123      same for a public GitHub PR (uses gh)
  mcp                      start the MCP server on stdio (tools: pick_model, find_use_cases, search_catalog,
                           benchmark, build_request, replay_check, ask)
  compare "<statement>" [--state "<text>"]           same question across every OpenRouter decision model

Site: ${SITE}`;

async function main() {
  if (cmd === 'mcp') {
    require('./mcp.js');
  } else if (cmd === 'yolo' || cmd === 'pr') {
    const remote = rest.some(a => /^[\w.-]+\/[\w.-]+#\d+$/.test(a));
    process.argv = [process.argv[0], 'pr-review', ...(remote || rest.includes('--local') ? [] : ['--local']), ...rest];
    require('../pr-review/cli.js');
  } else if (cmd === 'pick') {
    const json = rest.includes('--json'); const q = rest.filter(x => x !== '--json').join(' ');
    const out = core.pickModel({ task: q });
    if (json) return console.log(JSON.stringify(out, null, 2));
    if (out.error) return console.log(out.error);
    if (!out.matched) return console.log(`no measured match for "${q}". Closest: ${out.closest.map(c => `${c.task} (${c.confidence})`).join('; ') || 'none'}`);
    for (const r of out.results) {
      const c = r.cost_per_1m_calls_usd, a = r.accuracy;
      console.log(`\n${r.task}  (match ${r.match_confidence})\n  best:        ${r.best}\n  model:       ${r.model.id || 'n/a'} via ${r.model.provider || 'n/a'}\n  endpoint:    ${r.request.endpoint}\n  runner-up:   ${r.runner_up}\n  open source: ${r.open_source_alternative.text || 'none'}${r.open_source_alternative.url ? ' ' + r.open_source_alternative.url : ''}\n  why:         ${r.why}\n  evidence:    ${r.evidence}`);
      console.log(`  accuracy:    ${a.value == null ? 'null (' + a.null_reason + ')' : a.value + ' on n=' + a.n + ' (' + a.dataset + ') ' + a.source}`);
      console.log(`  cost/1M:     ${c.usd == null ? 'null (' + c.null_reason + ')' : '$' + c.usd + ' estimate, ' + c.formula + ', price ' + c.price_source}`);
      console.log(`  latency p50: ${r.latency_p50_s.value == null ? 'null' : r.latency_p50_s.value + 's'}`);
      if (r.recipe) console.log(`  question:    ${JSON.stringify(r.recipe.question)}\n  threshold:   ${r.threshold.text}`);
      console.log(`  curl:        ${r.request.curl}`);
    }
  } else if (cmd === 'replay') {
    const out = core.replayCheck({ task: rest.join(' ') });
    console.log(out.error || `# ${out.steps.join('\n# ')}\n\n${out.script}`);
  } else if (cmd === 'list') {
    const c = flag('category'), k = flag('kind');
    const rows = entries.filter(e => (!c || e.category === c) && (!k || e.kind === k));
    rows.forEach(e => console.log(`${pad(e.name, 34)} ${pad(e.category, 17)} ${pad(e.license, 14)} ${e.url}`));
    console.log(`\n${rows.length} entries`);
  } else if (cmd === 'show') {
    const e = find(rest.join(' '));
    console.log(e ? JSON.stringify(e, null, 2) : 'Not found');
  } else if (cmd === 'usecases') {
    const team = rest[0];
    const rows = usecases.filter(u => !team || u.domain === team);
    for (const u of rows) console.log(`\n[${u.domain_name}] ${u.title}\n  ${u.decision}\n  model: ${u.pick}\n  request: ${JSON.stringify({ state: u.state, questions: u.questions })}`);
    console.log(`\n${rows.length} use cases`);
  } else if (cmd === 'bench') {
    if (!bench) return console.log(`No benchmark data bundled. See ${SITE}`);
    console.log(JSON.stringify(bench.summary || bench, null, 2));
  } else if (cmd === 'ask' || cmd === 'compare') {
    const state = flag('state', '');
    const model = flag('model', 'google/gemini-decision-2');
    const statement = rest.join(' ');
    const models = cmd === 'compare'
      ? ['google/gemini-decision-2', 'google/gemini-decision-1', 'typesafe/jev-1.14', 'openai/gpt-6-luna-decisions']
      : [model];
    for (const model of models) {
      const t0 = Date.now();
      try {
        const out = await decide({ model, state: state || statement, questions: { q: { type: 'noul', instructions: statement } } });
        console.log(`${pad(model, 30)} p=${out.answers.q.noul.toFixed(3)}  ${Date.now() - t0} ms`);
      } catch (err) { console.log(`${pad(model, 30)} error: ${err.message.slice(0, 120)}`); }
    }
  } else {
    console.log(help);
  }
}
main();
