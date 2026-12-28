'use strict';
// QE route: which test playbook a PR needs. Path rules only, no model call, so it adds no cost or latency.
// A file the rules cannot place counts as backend: when in doubt, take the wider route.

// Built or copied code: it follows from a source change, so it counts only when the pull request has no other product change.
const SKIP = /(^|\/)(dist|vendor|node_modules)\/|\.min\.(js|css)$/i;
const LOCK = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|cargo\.lock|go\.sum|gemfile\.lock|composer\.lock)$/i;
const FE_DIR = /(^|\/)(frontend|web|webapp|client|ui)\//i;
// Order matters: a file's own type beats its folder, and anything unplaced is backend.
const LANES = [
  ['test', f => /(^|\/)(tests?|__tests__|__snapshots__|spec|e2e|cypress|playwright)\/|\.snap$|\.(test|spec)\.[a-z]+$|_test\.(go|py)$|(^|\/)test_[^/]+\.py$/i.test(f)],
  ['frontend', f => /\.(css|scss|sass|less|html|vue|svelte|jsx|tsx|astro|mdx)$/i.test(f)],
  ['docs', f => /\.(md|rst|adoc)$/i.test(f) || /(^|\/)\.github\/(?!workflows\/|actions\/)/i.test(f)],
  ['contract', f => /\.(proto|graphql|gql|avsc)$/i.test(f) || /(^|\/)(openapi|swagger|asyncapi)[^/]*\.(ya?ml|json)$/i.test(f)],
  ['data', f => /(^|\/)(migrations?|migrate|liquibase|flyway|alembic|changelogs?)\//i.test(f) || /\.sql$/i.test(f)],
  ['frontend', f => FE_DIR.test(f) && /\.(m?[jt]s|json|ya?ml)$/i.test(f)],
  ['config', f => /(^|\/)\.github\/|(^|\/)(dockerfile[^/]*|docker-compose[^/]*|\.env[^/]*)$|\.(tf|ya?ml|toml)$|(^|\/)(helm|k8s|deploy|infra)\//i.test(f)],
];

// A diff line that starts with an HTML tag: the file draws a screen, whatever its template language (Blade, ERB, Twig, JSX in .js).
const MARKUP = /^[ +-][ \t]*<\/?(html|head|body|main|nav|header|footer|section|article|aside|div|span|p|a|h[1-6]|ul|ol|li|table|thead|tbody|tr|td|th|form|fieldset|input|select|textarea|button|label|img|svg|dialog)(\s|\/?>|$)/m;

function laneOf(file) {
  if (SKIP.test(file)) return null;
  if (LOCK.test(file)) return 'backend'; // a dependency change reaches every caller
  for (const [lane, test] of LANES) if (test(file)) return lane;
  return 'backend';
}

const ROUTES = {
  frontend: { label: 'Frontend only', playbook: 'playbook-frontend', does: 'every UI state with worst-case mock data, layout shift on a slow connection, a UI critique' },
  backend: { label: 'Backend only', playbook: 'playbook-backend', does: 'every caller of the changed code, a contract diff, old clients and data, deploy order' },
  full: { label: 'Full flow', playbook: 'playbook-full-flow', does: 'both playbooks, then the seam between front and back end and journeys across the stack' },
  test: { label: 'Tests only', playbook: 'qe-playbook', does: 'run the new tests and prove each one can fail' },
  docs: { label: 'Docs only', playbook: null, does: 'no test run, unless a program reads a changed file, such as a prompt or a skill' },
};

function qeRoute(files) {
  const byLane = {}, skipped = [];
  for (const f of files || []) {
    const name = typeof f === 'string' ? f : f && f.filename;
    if (!name) continue;
    const lane = laneOf(name);
    if (lane) (byLane[lane] = byLane[lane] || []).push(name);
    if (lane === 'backend' && f.patch && MARKUP.test(f.patch)) (byLane.frontend = byLane.frontend || []).push(name); // both, the wider route
    if (!lane) skipped.push(name);
  }
  const has = l => !!byLane[l];
  if (skipped.length && Object.keys(byLane).every(l => l === 'test' || l === 'docs')) byLane.backend = skipped;
  const back = has('backend') || has('contract') || has('data') || has('config');
  let key;
  if (has('frontend') && back) key = 'full';
  else if (has('frontend')) key = 'frontend';
  else if (back) key = 'backend';
  else if (has('test')) key = 'test';
  else key = 'docs';
  const lanes = Object.keys(byLane).sort();
  const reason = lanes.length ? lanes.map(l => `${l} ${byLane[l].length}`).join(', ') : 'no reviewable files';
  return { route: key, ...ROUTES[key], lanes: byLane, reason };
}

module.exports = { qeRoute, laneOf, ROUTES };
