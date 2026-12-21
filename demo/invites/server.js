'use strict';
// Demo app for yolo-merge QE runs: a team invite list. Data lives in memory and resets on restart.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROLES = ['Viewer', 'Editor', 'Admin'];
const SEATS = 5;
let members = [];
let nextId = 1;

const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
const readBody = req => new Promise(ok => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e5) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { ok({}); } }); });

function invite({ email, role }) {
  email = String(email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { code: 400, error: 'Enter a valid email address.' };
  if (!ROLES.includes(role)) return { code: 400, error: 'Pick a role.' };
  if (members.some(m => m.email === email)) return { code: 409, error: 'This person is already on the team.' };
  if (members.length > SEATS) return { code: 409, error: `The team is full (${SEATS} seats).` };
  const m = { id: nextId++, email, role };
  members.push(m);
  return { code: 201, member: m };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(path.join(__dirname, 'index.html'))); }
  if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true });
  if (req.method === 'GET' && url.pathname === '/api/members') return send(res, 200, { members, seats: SEATS });
  if (req.method === 'POST' && url.pathname === '/api/members') { const r = invite(await readBody(req)); return send(res, r.code, r.error ? { error: r.error } : r.member); }
  const del = /^\/api\/members\/(\d+)$/.exec(url.pathname);
  if (req.method === 'DELETE' && del) { const n = members.length; members = members.filter(m => m.id !== +del[1]); return send(res, members.length < n ? 200 : 404, { ok: members.length < n }); }
  if (req.method === 'POST' && url.pathname === '/api/reset') { members = []; nextId = 1; return send(res, 200, { ok: true }); }
  send(res, 404, { error: 'Not found' });
});
server.listen(+process.env.PORT || 4173, process.env.HOST || '127.0.0.1', () => console.log(`invites demo on ${server.address().port}`));
