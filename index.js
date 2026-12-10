'use strict';
const fs = require('fs');
const path = require('path');
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', f), 'utf8')); } catch { return d; } };
const entries = load('entries.json', []).filter(e => e.verify !== 'Falsified');
const tasks = load('tasks.json', []);
const bench = load('bench-results.json', null);
const usecases = load('usecases.json', []);
const offers = load('offers.json', { offers: [] });
const office = load('office.json', null);
const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'for', 'in', 'on', 'with', 'is', 'my', 'which', 'what', 'vs', 'by', 'at', 'from']);
const SYN = { ticket: ['intent', 'classif'], support: ['intent', 'classif'], label: ['classif', 'tag'], categor: ['classif'], spam: ['moderat'], toxic: ['moderat', 'harm'], safety: ['moderat', 'harm'], guard: ['moderat', 'injection'], jailbreak: ['injection'], dedupe: ['duplicat'], dedup: ['duplicat'], rank: ['rerank', 'relevance'], search: ['relevance', 'retrieval'], rag: ['retrieval', 'relevance'], grade: ['rubric', 'scor'], rate: ['rubric', 'scor'], review: ['rubric'], judge: ['pairwise', 'preference'], compare: ['pairwise'], fact: ['claim', 'verif'], hallucination: ['claim', 'verif'], llm: ['model', 'rout'], agent: ['tool', 'action'], image: ['image'], video: ['video'], flaky: ['flaky'], test: ['test'] };
const stem = w => w.replace(/(ations|ation|ings|ing|ers|er|ies|es|ed|s)$/, '') || w;
const words = s => (String(s || '').toLowerCase().match(/[a-z0-9]+/g) || []).filter(w => !STOP.has(w)).map(stem);
const expand = ws => ws.flatMap(w => [w, ...(SYN[w] || [])]);

function pick(query) {
  const own = new Set(words(query)), q = new Set(expand([...own])), syn = new Set([...q].filter(w => !own.has(w)));
  const hits = (ws, set) => ws.filter(w => set.has(w) || [...set].some(x => x.length >= 5 && (w.startsWith(x) || x.startsWith(w)))).length;
  return tasks
    .map(t => {
      const head = words(`${t.task} ${(t.keywords || []).join(' ')}`), body = words(t.why);
      // words the user typed count 3 in the task name and keywords; synonyms count 1
      return { ...t, score: 3 * hits(head, own) + hits(head, syn) + hits(body, q) };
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


// Paid offers (request-only until checkout is live). Returns a prefilled GitHub issue URL, price and payment note.
// Paid offers (request-only until checkout is live). Private offers (reports, sponsored runs, placements, fast-track) return a prefilled mailto, never a public GitHub issue.
const FORM_FIELDS = {
  'founder-knight.yml': ['name', 'color', 'checkout', 'contact'],
  'battle-request.yml': ['use_case', 'data', 'contact'], 'bounty.yml': ['amount', 'work'], 'waitlist.yml': ['product', 'use', 'contact'],
};
function requestService(type, fields = {}) {
  const o = offers.offers.find(x => x.type === type || x.id === type);
  if (!o) return { error: `Unknown type ${type}`, types: offers.offers.map(x => x.type) };
  const subject = `decision.land: ${o.name}`;
  const mail = `mailto:${offers.contact_email}?subject=${encodeURIComponent(subject)}` + (o.mail_body ? `&body=${encodeURIComponent(o.mail_body)}` : '');
  let request_url;
  if (o.private) request_url = mail;
  else {
    const q = new URLSearchParams({ template: o.template, title: o.template === 'waitlist.yml' ? `Waitlist: ${o.name}` : `${o.name}: ${fields.title || fields.name || fields.company || fields.model || fields.slot || ''}`.trim() });
    if (o.template === 'waitlist.yml') q.set('product', o.name);
    for (const k of FORM_FIELDS[o.template] || []) if (fields[k] != null && fields[k] !== '' && !(o.template === 'waitlist.yml' && k === 'product')) q.set(k, String(fields[k]).slice(0, 1500));
    request_url = `https://github.com/${offers.repo}/issues/new?${q.toString()}`;
  }
  return {
    offer: o.name, type: o.type, price_usd: o.price_usd, billing: o.billing, live: !!o.live, summary: o.summary, checkout_url: o.checkout_url || null, private: !!o.private,
    request_url, email: mail, page: o.page || null,
    payment_note: offers.payment_note, integrity_policy: offers.integrity_policy,
    next_step: o.checkout_url ? 'Show checkout_url to your user; they pay there. request_url is for questions.' : o.private ? 'Show the request_url (a prefilled email to hello@decision.land) to your user. Teams and vendors page: https://decision.land/teams/. Nothing is charged until they agree to an invoice.' : 'Show the request_url to your user. They open it to join the waitlist or send the request. Nothing is charged until they agree to an invoice.',
  };
}

module.exports = { entries, tasks, bench, usecases, offers, office, pick, find, decide, requestService };
