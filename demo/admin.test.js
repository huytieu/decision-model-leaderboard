// Run: node --test demo/
const test = require('node:test');
const assert = require('node:assert');
const Module = require('node:module');

// Stub express so the test needs no dependencies.
const routes = {};
const fakeRouter = {};
const used = [];
fakeRouter.use = (path, mw) => { used.push({ path, mw }); };
for (const m of ['get', 'post', 'delete']) {
  fakeRouter[m] = (path, handler) => { routes[`${m} ${path}`] = handler; };
}
const origLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'express') return { Router: () => fakeRouter };
  return origLoad.call(this, request, ...rest);
};
const adminRouter = require('./admin.js');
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

test('/admin routes are guarded by requireAdmin middleware', () => {
  assert.ok(used.some((u) => u.path === '/admin' && u.mw === adminRouter.requireAdmin));
});

test('requireAdmin: 401 anonymous, 403 non-admin, next() for admin', () => {
  const run = (session) => {
    const out = { next: false, status: null };
    adminRouter.requireAdmin({ session }, { sendStatus: (c) => { out.status = c; } }, () => { out.next = true; });
    return out;
  };
  assert.deepStrictEqual(run(undefined), { next: false, status: 401 });
  assert.deepStrictEqual(run({}), { next: false, status: 401 });
  assert.deepStrictEqual(run({ userId: 5 }), { next: false, status: 403 });
  assert.deepStrictEqual(run({ userId: 5, isAdmin: true }), { next: true, status: null });
});
