'use strict';
const fs = require('fs');
const path = require('path');
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', f), 'utf8')); } catch { return d; } };
const entries = load('entries.json', []).filter(e => e.verify !== 'Falsified');
const tasks = load('tasks.json', []);
const bench = load('bench-results.json', null);
const usecases = load('usecases.json', []);
const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'for', 'in', 'on', 'with', 'is', 'my', 'which', 'what', 'vs', 'by', 'at', 'from']);
const SYN = { ticket: ['intent', 'classif'], support: ['intent', 'classif'], label: ['classif', 'tag'], categor: ['classif'], spam: ['moderat'], toxic: ['moderat', 'harm'], safety: ['moderat', 'harm'], guard: ['moderat', 'injection'], jailbreak: ['injection'], dedupe: ['duplicat'], dedup: ['duplicat'], rank: ['rerank', 'relevance'], search: ['relevance', 'retrieval'], rag: ['retrieval', 'relevance'], grade: ['rubric', 'scor'], rate: ['rubric', 'scor'], review: ['rubric'], judge: ['pairwise', 'preference'], compare: ['pairwise'], fact: ['claim', 'verif'], hallucination: ['claim', 'verif'], llm: ['model', 'rout'], agent: ['tool', 'action'], image: ['image'], video: ['video'], flaky: ['flaky'], test: ['test'] };
const stem = w => w.replace(/(ations|ation|ings|ing|ers|er|ies|es|ed|s)$/, '') || w;
const words = s => (String(s || '').toLowerCase().match(/[a-z0-9]+/g) || []).filter(w => !STOP.has(w)).map(stem);
const expand = ws => ws.flatMap(w => [w, ...(SYN[w] || [])]);

function pick(query) {
  const q = new Set(expand(words(query)));
  return tasks
    .map(t => {
      const head = words(`${t.task} ${(t.keywords || []).join(' ')}`), body = words(t.why);
      const hit = ws => ws.filter(w => q.has(w) || [...q].some(x => x.length >= 5 && (w.startsWith(x) || x.startsWith(w)))).length;
      return { ...t, score: 3 * hit(head) + hit(body) };
    })
    .filter(t => t.score > 0)
    .sort((a, b) => b.score - a.score);
}

function find(name) {
  const n = name.toLowerCase();
  return entries.find(e => e.name.toLowerCase() === n) || entries.find(e => e.name.toLowerCase().includes(n));
}

async function decide({ state, questions, model = 'google/gemini-decision-1', apiKey = process.env.OPENROUTER_API_KEY }) {
  if (!apiKey) throw new Error('Set OPENROUTER_API_KEY');
  const r = await fetch('https://openrouter.ai/api/alpha/decisions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://github.com/huytieu/decision-model-leaderboard', 'X-OpenRouter-Title': 'Decision Model Leaderboard', 'X-OpenRouter-Categories': 'benchmark,research,cli' },
    body: JSON.stringify({ model, state, questions }),
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
}

module.exports = { entries, tasks, bench, usecases, pick, find, decide };
