'use strict';
// One time limit for all work on text and patterns that come from a repository. A pattern such as (a+)+$ can keep Node busy for
// hours, and this server is one process for every install. Node stops the work itself, so no pattern needs to be judged first.
const vm = require('vm');

const REVIEW_MS = 250;

function newBudget(ms = REVIEW_MS) {
  let left = ms;
  return {
    // Runs fn, which must be synchronous. False when the time ran out: what fn stored so far stays. Its own errors pass through.
    run(fn) {
      if (left < 1) return false;
      const t = performance.now();
      try { vm.runInNewContext('f()', { f: fn }, { timeout: Math.ceil(left) }); return true; } catch (e) {
        if (e && e.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') { left = 0; return false; }
        throw e;
      } finally { left -= performance.now() - t; }
    },
  };
}

// Calls each(item) for every item. Returns the items it could not finish: too slow, too late, or a pattern the engine refuses.
function eachInTime(budget, items, each) {
  const failed = []; let at = 0;
  const done = budget.run(() => { for (; at < items.length; at++) { try { each(items[at], at); } catch { failed.push(items[at]); } } });
  return done ? failed : [...failed, ...items.slice(at)];
}

module.exports = { newBudget, eachInTime };
