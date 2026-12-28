#!/usr/bin/env node
// OpenAI-compatible gateway over the headless Claude Code CLI (claude -p).
// The QE factory starts it for an external runner that speaks the chat completions protocol (run.mjs, stage "runner").
// Start by hand: node pr-review/qe/model-endpoint/server.mjs   (default http://127.0.0.1:8787/v1)
// Settings are GATEWAY_* environment variables, read in lib/config.mjs.

import http from 'node:http';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig, resolveModel, familyAlias, CLI_ALIASES, GATEWAY_ROOT } from './lib/config.mjs';
import { Semaphore, GatewayError, runClaude, killAll } from './lib/claude.mjs';
import { buildChatCall, buildOutputSchema, parseReply, ReplyError, newId } from './lib/convert.mjs';
import { chatCompletion, chatChunks, writeSse, sendJson, errorBody } from './lib/openai.mjs';
import { handleResponses } from './lib/responses.mjs';

const MAX_BODY_BYTES = 128 * 1024 * 1024;

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new GatewayError('request body too large', { status: 413, type: 'invalid_request_error' });
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new GatewayError('request body is not valid JSON', { status: 400, type: 'invalid_request_error' });
  }
}

export function createGateway(cfg = loadConfig()) {
  const semaphore = new Semaphore(cfg.maxConcurrency);
  const refused = new Map(); // a model name that the CLI did not take -> the alias that runs for it
  const stats = { started: Date.now(), requests: 0, active: 0, errors: 0 };

  async function logLine(entry) {
    const { t0, logged, ...line } = entry;
    try {
      await mkdir(path.dirname(cfg.logFile), { recursive: true });
      await appendFile(cfg.logFile, `${JSON.stringify(line)}\n`);
    } catch (err) {
      console.error('log write failed:', err.message);
    }
  }

  /**
   * Run one chat call through the CLI, with one repair retry when the reply shape is wrong.
   * Returns { reply: {text, calls}, run }.
   */
  async function completeChat(call, model, signal) {
    const schemaFor = call.mode === 'tools'
      ? (strict) => buildOutputSchema(call.tools, call.choice, strict)
      : call.mode === 'json'
        ? () => call.schema
        : undefined;
    let note;
    let totalCost = 0;
    let lastRun;
    for (let tries = 0; tries < 2; tries++) {
      const run = await runClaude({ cfg, call, model, signal, schemaFor, note });
      totalCost += run.costUsd;
      lastRun = run;
      try {
        const reply = parseReply(run, call);
        return { reply, run: { ...run, costUsd: totalCost, repaired: tries > 0 } };
      } catch (err) {
        if (!(err instanceof ReplyError) || tries === 1) {
          if (err instanceof ReplyError) {
            throw new GatewayError(`model reply was invalid: ${err.message}`, { status: 502, type: 'upstream_error' });
          }
          throw err;
        }
        note = `Your previous reply was rejected: ${err.message}. Return a valid reply through StructuredOutput.`;
      }
    }
    throw new GatewayError('model reply was invalid', { status: 502, type: 'upstream_error', lastRun });
  }

  // A name that the CLI refuses, such as one of a retired version, gets one more try with the alias of its family.
  async function completeWithModel(call, asked, signal, meta) {
    const use = (alias) => { meta.model = alias; meta.model_refused = asked; return completeChat(call, alias, signal); };
    if (refused.has(asked)) return use(refused.get(asked));
    try {
      return await completeChat(call, asked, signal);
    } catch (err) {
      const alias = err.modelRefused ? familyAlias(asked) : '';
      if (!alias) throw err;
      const out = await use(alias);
      refused.set(asked, alias);
      console.error(`the model ${asked} was refused, so ${alias} runs in its place`);
      return out;
    }
  }

  async function handleChat(req, res, body, meta) {
    const model = resolveModel(body.model, cfg);
    meta.model = model;
    meta.stream = Boolean(body.stream);
    const call = buildChatCall(body, cfg);
    meta.mode = call.mode;
    meta.tools = call.tools.length;
    meta.images = call.blocks.filter((b) => b.type === 'image').length;
    if (cfg.debug) {
      const dir = path.join(path.dirname(cfg.logFile), 'debug');
      await mkdir(dir, { recursive: true });
      const slim = call.blocks.map((b) => (b.type === 'image' ? { type: 'image', bytes: b.source?.data?.length ?? 0 } : b));
      await writeFile(path.join(dir, `${meta.id}.request.json`), JSON.stringify({ system: call.system, blocks: slim, schema: call.mode === 'tools' ? buildOutputSchema(call.tools, call.choice, true) : call.schema }, null, 2));
    }

    const ac = new AbortController();
    const onClose = () => { if (!res.writableEnded) ac.abort(); };
    res.on('close', onClose);
    const queuedAt = Date.now();
    await semaphore.acquire();
    meta.queueMs = Date.now() - queuedAt;
    stats.active += 1;
    let out;
    try {
      if (ac.signal.aborted) throw new GatewayError('client closed the request', { status: 499, type: 'client_closed' });
      out = await completeWithModel(call, model, ac.signal, meta);
    } finally {
      stats.active -= 1;
      semaphore.release();
      res.off('close', onClose);
    }
    const { reply, run } = out;
    Object.assign(meta, {
      ms: run.durationMs,
      prompt_tokens: run.usage.prompt_tokens,
      completion_tokens: run.usage.completion_tokens,
      cached_tokens: run.usage.cached_tokens,
      cost_usd: Number(run.costUsd.toFixed(6)),
      attempts: run.attempts,
      cli_turns: run.numTurns,
      repaired: run.repaired,
      cli_model: run.cliModel,
      finish: reply.calls.length ? 'tool_calls' : 'stop',
      tool_calls: reply.calls.length,
      status: 200,
    });
    if (cfg.debug) {
      const dir = path.join(path.dirname(cfg.logFile), 'debug');
      await writeFile(path.join(dir, `${meta.id}.reply.json`), JSON.stringify({ reply, usage: run.usage }, null, 2));
    }
    meta.wall_ms = Date.now() - meta.t0;
    meta.logged = true;
    await logLine(meta);
    const id = meta.id;
    const shown = body.model || model;
    if (body.stream) {
      const includeUsage = Boolean(body.stream_options?.include_usage);
      writeSse(res, chatChunks({ id, model: shown, text: reply.text, calls: reply.calls, usage: run.usage, costUsd: run.costUsd, includeUsage }));
    } else {
      sendJson(res, 200, chatCompletion({ id, model: shown, text: reply.text, calls: reply.calls, usage: run.usage, costUsd: run.costUsd }));
    }
  }

  const server = http.createServer(async (req, res) => {
    const started = Date.now();
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname.replace(/\/+$/, '').replace(/^\/v1(?=\/|$)/, '') || '/';
    const meta = { ts: new Date().toISOString(), id: newId('chatcmpl'), endpoint: `${req.method} ${url.pathname}`, t0: started };
    try {
      if (cfg.apiKey && route !== '/health') {
        const given = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
        if (given !== cfg.apiKey) throw new GatewayError('invalid api key', { status: 401, type: 'invalid_request_error', code: 'invalid_api_key' });
      }
      if (req.method === 'GET' && (route === '/' || route === '/health')) {
        return sendJson(res, 200, { ok: true, active: stats.active, requests: stats.requests, uptime_s: Math.round((Date.now() - stats.started) / 1000), max_concurrency: cfg.maxConcurrency });
      }
      if (req.method === 'GET' && route === '/models') {
        const data = CLI_ALIASES.map((a) => ({ id: `claude-${a}`, object: 'model', created: 0, owned_by: 'anthropic' }));
        return sendJson(res, 200, { object: 'list', data });
      }
      if (req.method === 'POST' && route === '/chat/completions') {
        stats.requests += 1;
        const body = await readBody(req);
        meta.requested_model = body.model;
        return await handleChat(req, res, body, meta);
      }
      if (req.method === 'POST' && route === '/responses') {
        stats.requests += 1;
        const body = await readBody(req);
        meta.requested_model = body.model;
        return await handleResponses({ req, res, body, meta, cfg, semaphore, completeChat, stats });
      }
      throw new GatewayError(`no route for ${req.method} ${url.pathname}`, { status: 404, type: 'invalid_request_error' });
    } catch (err) {
      const status = err instanceof GatewayError ? err.status : 500;
      if (status !== 404) stats.errors += 1;
      Object.assign(meta, { status, error: err.message, ms: meta.ms ?? Date.now() - started });
      if (!res.headersSent) {
        const headers = status === 429 || status === 503 ? { 'retry-after': '5' } : {};
        sendJson(res, status === 499 ? 408 : status, errorBody(err.message, err.type ?? 'server_error', err.code ?? null), headers);
      } else if (!res.writableEnded) {
        res.end();
      }
    } finally {
      if (meta.endpoint.startsWith('POST') && !meta.logged) {
        meta.wall_ms = Date.now() - started;
        await logLine(meta);
      }
    }
  });
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 70_000;
  server.requestTimeout = 0;
  return { server, cfg, stats };
}

async function main() {
  const cfg = loadConfig();
  const { server } = createGateway(cfg);
  server.listen(cfg.port, cfg.host, () => {
    console.log(`claude gateway listening on http://${cfg.host}:${cfg.port}/v1`);
    console.log(`  any Claude model id; other ids map to ${resolveModel('', cfg)}`);
    console.log(`  concurrency ${cfg.maxConcurrency}, timeout ${cfg.timeoutMs} ms, cwd ${cfg.cwd}`);
    console.log(`  log: ${cfg.logFile}`);
  });
  const stop = () => {
    killAll();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export { GATEWAY_ROOT };
