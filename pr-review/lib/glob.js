'use strict';
// Path globs: *, **, ? and {a,b}. Square brackets are plain characters, because route folders such as app/[id]/ use them.
// A pattern also matches everything below the path it names.
//
// The walk keeps every place in the pattern that the name can have reached so far, so it reads each character of the name once
// and never goes back. The time grows with pattern length times name length, whatever the names are. A set of places that came
// up before is remembered with its next steps, so most characters cost one lookup.
const MAX_SETS = 1000;

// Braces are a group only when the pair holds a comma, as in a shell. Any other brace is a plain character.
function groups(g) {
  const open = [], starts = new Map(), jump = new Map(); // {: where each choice starts; , and }: the place after the group
  for (let i = 0; i < g.length; i++) {
    if (g[i] === '{') open.push({ at: i, commas: [] });
    else if (g[i] === ',' && open.length) open[open.length - 1].commas.push(i);
    else if (g[i] === '}' && open.length) {
      const { at, commas } = open.pop();
      if (!commas.length) continue;
      starts.set(at, [at, ...commas].map(c => c + 1));
      for (const c of [...commas, i]) jump.set(c, i + 1);
    }
  }
  return { starts, jump };
}

// The longest plain text outside groups. A name without it cannot match, and that is quick to see.
function plainText(g, { starts, jump }) {
  let best = '', run = '';
  for (let i = 0; i < g.length;) {
    const group = starts.get(i), special = group || g[i] === '*' || g[i] === '?';
    if (!special) { run += g[i++]; if (run.length > best.length) best = run; continue; }
    run = '';
    i = group ? jump.get(group[1] - 1) : !g.startsWith('**', i) ? i + 1 : g[i + 2] === '/' ? i + 3 : i + 2;
  }
  return best;
}

// Returns the test for a file name.
function globTest(glob) {
  const g = String(glob).trim().replace(/^\.?\//, ''), end = g.length, folder = g.endsWith('/');
  const { starts, jump } = groups(g), text = plainText(g, { starts, jump });
  const seen = new Int32Array(end + 1); let turn = 0;
  // Adds a place, and each place that can be reached from it without reading a character.
  const add = (list, from) => {
    const todo = [from];
    while (todo.length) {
      const i = todo.pop();
      if (seen[i] === turn) continue;
      seen[i] = turn;
      if (starts.has(i)) todo.push(...starts.get(i));
      else if (jump.has(i)) todo.push(jump.get(i));
      else {
        list.push(i);
        if (g[i] === '*') todo.push(g[i + 1] !== '*' ? i + 1 : g[i + 2] === '/' ? i + 3 : i + 2);
      }
    }
  };
  const literal = new Set(g).add('/');
  let sets = new Map();
  const setOf = places => {
    const key = places.join();
    let set = sets.get(key);
    if (!set) {
      if (sets.size >= MAX_SETS) { sets = new Map(); start.next.clear(); }
      sets.set(key, set = { places, done: places.includes(end), next: new Map() });
    }
    return set;
  };
  const step = (places, c) => {
    const next = []; turn++;
    for (const i of places) {
      const p = g[i];
      if (p === '*') { if (g[i + 1] === '*' || c !== '/') add(next, i); }
      else if (i < end && (p === '?' ? c !== '/' : p === c)) add(next, i + 1);
    }
    return setOf(next);
  };
  const first = []; turn++; add(first, 0);
  const start = setOf(first);
  return name => {
    if (!name.includes(text)) return false;
    let now = start;
    for (let k = 0; now.places.length; k++) {
      const c = name[k];
      if (now.done && (folder || c === undefined || c === '/')) return true;
      if (c === undefined) return false;
      const kind = literal.has(c) ? c : ''; // all characters that the pattern does not name act the same
      let next = now.next.get(kind);
      if (!next) now.next.set(kind, next = step(now.places, c));
      now = next;
    }
    return false;
  };
}

module.exports = { globTest };
