#!/usr/bin/env node
'use strict';
const { entries, tasks, bench, usecases, pick, find, decide } = require('../index.js');
const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest.splice(i, 2)[1] : d; };
const SITE = 'https://decision.land/';
const pad = (s, n) => String(s ?? '').slice(0, n).padEnd(n);

const help = `decision-model-leaderboard (alias: dml)

  pick "<task>"            best decision model for a task, with runner-up and open-source option
  list [--category c] [--kind k]   list entries (categories: decision-api, reward-model, judge-model,
                           guard-classifier, router, classifier, typed-output-lib, eval-harness, dataset, benchmark)
  show "<name>"            one entry in full
  bench                    live benchmark table
  usecases [team]          example requests by team (marketing, sales, seo, support, product, dev,
                           testing, ops, data, safety, finance, hr, legal, agents)
  ask "<statement>" [--state "<text>"] [--model m]   probability a statement is true (OpenRouter decisions)
  mcp                      start the MCP server on stdio (tools: pick_model, find_use_cases, search_catalog,
                           benchmark, build_request, ask)
  compare "<statement>" [--state "<text>"]           same question across every OpenRouter decision model

Site: ${SITE}`;

async function main() {
  if (cmd === 'mcp') {
    require('./mcp.js');
  } else if (cmd === 'pick') {
    const hits = pick(rest.join(' '));
    if (!hits.length) return console.log(`No task matched. Tasks: ${tasks.map(t => t.task).join('; ')}`);
    for (const t of hits.slice(0, 3)) {
      console.log(`\n${t.task}\n  best:        ${t.best}\n  runner-up:   ${t.runner_up}\n  open source: ${t.oss}\n  why:         ${t.why}`);
      if (t.recipe) console.log(`  question:    ${JSON.stringify(t.recipe.question)}\n  threshold:   ${t.recipe.threshold}`);
      if (t.seen_in_wild && t.seen_in_wild.length) console.log(`  seen in:     ${t.seen_in_wild.slice(0, 3).map(x => `${x.name} (${x.url})`).join(', ')}`);
    }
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
    const model = flag('model', 'google/gemini-decision-1');
    const statement = rest.join(' ');
    const models = cmd === 'compare'
      ? ['google/gemini-decision-1', 'typesafe/jev-1.14', 'openai/gpt-6-luna-decisions']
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
