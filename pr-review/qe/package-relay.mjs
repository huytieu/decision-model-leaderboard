// Lets a sandbox install private GitHub Packages without a token. This process holds the token, on this machine, and
// answers only for the exact package files that the lock files name. Everything else is refused.
// A Gradle or Maven build has no lock file with addresses. There the relay serves package files, read only, of the
// repositories that the build files name, under /maven/<owner>/<repo>/.
// Env: RELAY_PORT, RELAY_TOKEN, RELAY_PATHS (a file, one path a line), RELAY_MAVEN ("owner/repo owner/repo").
import fs from 'node:fs';
import http from 'node:http';
import { Readable } from 'node:stream';

const ok = new Set(fs.readFileSync(process.env.RELAY_PATHS, 'utf8').split('\n').filter(Boolean));
const maven = (process.env.RELAY_MAVEN || '').split(' ').filter(Boolean);
const MAVEN_FILE = /^(?:[\w.+-]+\/)+[\w.+-]+\.(?:pom|jar|module|aar|zip|xml)(?:\.(?:sha1|sha256|sha512|md5|asc))?$/;
const basic = `Basic ${Buffer.from(`x:${process.env.RELAY_TOKEN}`).toString('base64')}`;
const headers = { authorization: `Bearer ${process.env.RELAY_TOKEN}` };
http.createServer(async (req, res) => {
  const end = (code, text) => { res.writeHead(code, { 'content-type': 'text/plain' }); res.end(text); };
  if (req.url === '/ready') return end(200, 'ready');
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return end(400, 'bad address'); }
  const at = maven.find(m => p.startsWith(`/maven/${m}/`)), file = at ? p.slice(`/maven/${at}/`.length) : '';
  const java = !!at && MAVEN_FILE.test(file) && !file.split('/').includes('..');
  if (!(java ? ['GET', 'HEAD'] : ['GET']).includes(req.method) || !(java || ok.has(p))) { console.log(`refused ${req.method} ${p}`); return end(403, 'not in the lock file'); }
  try {
    // The registry answers with a redirect to signed storage. fetch drops the token there, because the host changes.
    const r = await fetch(java ? `https://maven.pkg.github.com/${at}/${file}` : `https://npm.pkg.github.com${p}`, { method: req.method, headers: java ? { authorization: basic } : headers, signal: AbortSignal.timeout(120_000) });
    console.log(`${r.status} ${p}`);
    if (req.method === 'HEAD') { res.writeHead(r.status); return res.end(); }
    if (!r.ok || !r.body) return end(r.status, `registry answered ${r.status}`);
    const size = r.headers.get('content-length');
    res.writeHead(200, { 'content-type': 'application/octet-stream', ...(size && !r.headers.get('content-encoding') ? { 'content-length': size } : {}) });
    Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res);
  } catch (e) { console.log(`failed ${p} ${e.name}`); if (!res.headersSent) end(502, 'registry not reached'); else res.destroy(); }
}).listen(+process.env.RELAY_PORT, '127.0.0.1');
