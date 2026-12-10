'use strict';
const { spawn } = require('child_process');
const path = require('path');
const MCP = path.join(__dirname, '..', 'bin', 'mcp.js');
// Send JSON-RPC messages to the real server over stdio and return the replies by id.
function rpc(messages, env = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [MCP], { env: { ...process.env, OPENROUTER_API_KEY: '', SUBQ_API_KEY: '', ...env } });
    let out = '';
    p.stdout.on('data', d => { out += d; });
    p.on('error', reject);
    p.on('close', () => resolve(Object.fromEntries(out.split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => [r.id, r]))));
    messages.forEach((m, i) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i + 1, ...m }) + '\n'));
    p.stdin.end();
  });
}
async function call(name, args) {
  const r = (await rpc([{ method: 'tools/call', params: { name, arguments: args } }]))[1];
  const text = r.result.content[0].text;
  let json = null; try { json = JSON.parse(text); } catch { /* error text */ }
  return { isError: r.result.isError, text, json };
}
module.exports = { rpc, call };
