// Run: node --test demo/
const test = require('node:test');
const assert = require('node:assert');
const Module = require('node:module');

// Stub express so the test needs no dependencies.
const routes = {};
const fakeRouter = {};
for (const m of ['get', 'post', 'delete']) {
  fakeRouter[m] = (path, handler) => { routes[`${m} ${path}`] = handler; };
}
const origLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'express') return { Router: () => fakeRouter };
  return origLoad.call(this, request, ...rest);
};
require('./admin.js');
Module._load = origLoad;

test('DELETE /admin/users/:id passes id as a bound parameter, not in the SQL text', async () => {
  const payload = '1 OR 1=1; DROP TABLE users';
  let call;
  const req = { params: { id: payload }, db: { query: async (sql, args) => { call = { sql, args }; } } };
  const res = { json() {} };
  await routes['delete /admin/users/:id'](req, res);
  assert.ok(!call.sql.includes(payload), 'payload must not be interpolated into SQL');
  assert.strictEqual(call.sql, 'DELETE FROM users WHERE id = $1');
  assert.deepStrictEqual(call.args, [payload]);
});
