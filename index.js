'use strict';
const fs = require('fs');
const path = require('path');
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', f), 'utf8')); } catch { return d; } };
const entries = load('entries.json', []).filter(e => e.verify !== 'Falsified');
const tasks = load('tasks.json', []);
const bench = load('bench-results.json', null);
const usecases = load('usecases.json', []);
const words = s => String(s || '').toLowerCase().match(/[a-z0-9]+/g) || [];

function pick(query) {
  const q = new Set(words(query));
  return tasks
    .map(t => ({ ...t, score: words(`${t.task} ${t.why} ${(t.keywords || []).join(' ')}`).filter(w => q.has(w)).length }))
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
