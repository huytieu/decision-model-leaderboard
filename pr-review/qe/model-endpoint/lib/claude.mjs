// Run one headless Claude Code CLI call and return its parsed result.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const activeChildren = new Set();

/** Kill every CLI process still running. Called on gateway shutdown. */
export function killAll() {
  for (const child of activeChildren) {
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
  }
  activeChildren.clear();
}

export class Semaphore {
  constructor(max) {
    this.max = max;
    this.active = 0;
    this.waiters = [];
  }
  acquire() {
    if (this.active < this.max) {
      this.active += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => this.waiters.push(resolve));
  }
  release() {
    const next = this.waiters.shift();
    if (next) next();
    else this.active -= 1;
  }
}

export class GatewayError extends Error {
  constructor(message, { status = 500, type = 'server_error', retryable = false, code } = {}) {
    super(message);
    this.status = status;
    this.type = type;
    this.retryable = retryable;
    this.code = code;
  }
}

const NON_RETRYABLE = /hit your limit|usage limit|weekly limit|credit balance|not logged in|please run \/login|invalid api key|authentication_error|permission_error|invalid_request_error/i;
// Without a status from the API, only the text can tell.
const RETRYABLE = /overloaded|rate[ _-]?limit|too many requests|\b429\b|\b529\b|\b503\b|\b502\b|\b500\b|econnreset|etimedout|socket hang up|fetch failed|temporarily|try again|api_error|internal server error/i;

export function classifyFailure(text, apiStatus) {
  const t = String(text ?? '');
  if (NON_RETRYABLE.test(t)) {
    const quota = /limit|credit/i.test(t);
    return new GatewayError(`Claude Code CLI refused the request: ${t.slice(0, 300)}`, {
      status: quota ? 429 : 502,
      type: quota ? 'insufficient_quota' : 'upstream_error',
      retryable: false,
    });
  }
  if (apiStatus ? apiStatus >= 500 || apiStatus === 429 || apiStatus === 408 : RETRYABLE.test(t)) {
    return new GatewayError(`Claude Code CLI upstream busy: ${t.slice(0, 300)}`, {
      status: apiStatus === 429 ? 429 : 503,
      type: apiStatus === 429 ? 'rate_limit_exceeded' : 'overloaded',
      retryable: true,
    });
  }
  return new GatewayError(`Claude Code CLI failed: ${t.slice(0, 300)}`, { status: 502, type: 'upstream_error', retryable: false });
}

/**
 * Build CLI args. Isolation flags:
 *  --safe-mode              no CLAUDE.md, hooks, skills, plugins, MCP servers, custom commands or agents
 *  --tools ""               no built-in tools (no Bash, Read, Edit, WebFetch)
 *  --no-session-persistence nothing is written to ~/.claude/projects
 *  --system-prompt-file     replaces the Claude Code system prompt
 */
export function buildArgs({ model, systemFile, schema, effort }) {
  const args = [
    '-p',
    '--safe-mode',
    '--tools', '',
    '--no-session-persistence',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--verbose',
    '--model', model,
    '--system-prompt-file', systemFile,
  ];
  if (schema) args.push('--json-schema', JSON.stringify(schema));
  if (effort) args.push('--effort', effort);
  return args;
}

/** One CLI attempt. Resolves with the parsed result event, rejects with GatewayError. */
function attempt({ cfg, call, model, signal, timeoutMs, systemFile, schema }) {
  return new Promise((resolve, reject) => {
    const args = buildArgs({ model, systemFile, schema, effort: call.effort });
    const message = {
      type: 'user',
      message: { role: 'user', content: call.blocks },
    };
    // stdin is a pipe we write and close ourselves; it is never inherited.
    const env = { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };
    if (!cfg.keepApiKey) {
      // For a machine with a CLI login: a stale key in the shell would override that login.
      delete env.ANTHROPIC_API_KEY;
      delete env.ANTHROPIC_AUTH_TOKEN;
    }
    const child = spawn(cfg.claudeBin, args, { cwd: cfg.cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    activeChildren.add(child);
    child.on('close', () => activeChildren.delete(child));
    let stdout = '';
    let stderr = '';
    let finished = false;
    let timedOut = false;
    let aborted = false;
    const done = (fn, value) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      fn(value);
    };
    const kill = () => {
      try { child.kill('SIGTERM'); } catch { /* already gone */ }
      setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* already gone */ } }, 3000).unref();
    };
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, timeoutMs);
    const onAbort = () => {
      aborted = true;
      kill();
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; if (stderr.length > 20000) stderr = stderr.slice(-20000); });
    child.stdin.on('error', () => { /* child exited before reading stdin */ });
    child.on('error', (err) => {
      done(reject, new GatewayError(`cannot start ${cfg.claudeBin}: ${err.message}`, { status: 500, type: 'server_error' }));
    });
    child.on('close', (code) => {
      if (timedOut) return done(reject, new GatewayError(`gateway timeout after ${timeoutMs} ms`, { status: 504, type: 'timeout' }));
      if (aborted) return done(reject, new GatewayError('client closed the request', { status: 499, type: 'client_closed' }));
      const events = [];
      for (const line of stdout.split('\n')) {
        const s = line.trim();
        if (!s) continue;
        try { events.push(JSON.parse(s)); } catch { /* ignore non JSON noise */ }
      }
      const init = events.find((e) => e.type === 'system' && e.subtype === 'init');
      const result = [...events].reverse().find((e) => e.type === 'result');
      if (init) {
        const extra = (init.tools ?? []).filter((t) => t !== 'StructuredOutput');
        if (extra.length > 0 || (init.mcp_servers ?? []).length > 0) {
          return done(reject, new GatewayError(
            `isolation check failed: CLI exposed tools ${JSON.stringify(init.tools)} and MCP servers ${JSON.stringify(init.mcp_servers)}`,
            { status: 500, type: 'server_error' },
          ));
        }
      }
      if (!result) {
        const why = (stderr || stdout || `exit code ${code}`).trim();
        const e = classifyFailure(why, undefined);
        // The CLI ended before its session began, so it refused its arguments. The one that differs per request is the schema,
        // such as one with a $ref into $defs. The looser shape has none.
        if (!init && code && schema && !e.retryable) e.schemaProblem = true;
        return done(reject, e);
      }
      if (result.is_error || (result.subtype && result.subtype !== 'success')) {
        const why = `${result.subtype ?? ''} ${typeof result.result === 'string' ? result.result : ''} ${stderr}`.trim();
        if (/structured_output|schema/i.test(why) && /invalid|retries|validation/i.test(why)) {
          const e = new GatewayError(`structured output failed: ${why.slice(0, 300)}`, { status: 502, type: 'upstream_error', retryable: false });
          e.schemaProblem = true;
          return done(reject, e);
        }
        const e = classifyFailure(why, result.api_error_status);
        // The API does not know the model, or the message names it. A limit or a busy service says nothing about the name.
        e.modelRefused = !e.retryable && e.type !== 'insufficient_quota' && (result.api_error_status === 404 || why.toLowerCase().includes(model.toLowerCase()));
        return done(reject, e);
      }
      done(resolve, { result, init });
    });
    child.stdin.end(`${JSON.stringify(message)}\n`);
  });
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
  });
}

/**
 * Run the CLI for one call with retry on overload or rate limit.
 * `call` comes from buildChatCall. `schemaFor(strict)` returns the JSON schema or undefined.
 * Returns { structured, resultText, usage, costUsd, durationMs, attempts, numTurns }.
 */
export async function runClaude({ cfg, call, model, signal, schemaFor, note }) {
  mkdirSync(cfg.cwd, { recursive: true });
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'claude-gateway-'));
  const systemFile = path.join(tmp, 'system.txt');
  const started = Date.now();
  const deadline = started + cfg.timeoutMs;
  let attempts = 0;
  let strict = true;
  try {
    const effectiveCall = note ? { ...call, blocks: [...call.blocks, { type: 'text', text: `\n\nNote: ${note}` }] } : call;
    writeFileSync(systemFile, call.system);
    for (;;) {
      attempts += 1;
      const remaining = deadline - Date.now();
      if (remaining < 2000) throw new GatewayError(`gateway timeout after ${cfg.timeoutMs} ms`, { status: 504, type: 'timeout' });
      try {
        const schema = schemaFor ? schemaFor(strict) : undefined;
        const { result } = await attempt({ cfg, call: effectiveCall, model, signal, timeoutMs: remaining, systemFile, schema });
        const u = result.usage ?? {};
        const cacheRead = u.cache_read_input_tokens ?? 0;
        const cacheCreate = u.cache_creation_input_tokens ?? 0;
        const usage = {
          prompt_tokens: (u.input_tokens ?? 0) + cacheRead + cacheCreate,
          completion_tokens: u.output_tokens ?? 0,
          cached_tokens: cacheRead,
          cache_creation_tokens: cacheCreate,
          reasoning_tokens: u.output_tokens_details?.thinking_tokens ?? 0,
        };
        return {
          structured: result.structured_output,
          resultText: typeof result.result === 'string' ? result.result : '',
          usage,
          costUsd: result.total_cost_usd ?? 0,
          durationMs: Date.now() - started,
          attempts,
          numTurns: result.num_turns ?? 0,
          cliModel: result.modelUsage ? Object.keys(result.modelUsage)[0] : undefined,
        };
      } catch (err) {
        if (err.schemaProblem && strict && schemaFor) {
          strict = false; // retry with a looser schema: arguments are checked by the gateway instead
          continue;
        }
        if (!err.retryable || attempts > cfg.retries) throw err;
        const wait = cfg.backoffMs * 2 ** (attempts - 1) + Math.floor(Math.random() * 500);
        if (Date.now() + wait >= deadline) throw err;
        await sleep(wait, signal);
        if (signal?.aborted) throw new GatewayError('client closed the request', { status: 499, type: 'client_closed' });
      }
    }
  } finally {
    try { rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ }
  }
}
