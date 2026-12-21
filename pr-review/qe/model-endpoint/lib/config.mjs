// Gateway configuration, read from the environment.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const GATEWAY_ROOT = path.resolve(here, '..');

// Public model ids and the Claude Code CLI aliases they map to.
export const MODEL_IDS = {
  'claude-haiku': 'haiku',
  'claude-sonnet': 'sonnet',
  'claude-opus': 'opus',
};
export const CLI_ALIASES = ['haiku', 'sonnet', 'opus'];

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(env = process.env) {
  const cfg = {
    host: env.GATEWAY_HOST || '127.0.0.1',
    port: num(env.GATEWAY_PORT, 8787),
    maxConcurrency: num(env.GATEWAY_MAX_CONCURRENCY, 8),
    timeoutMs: num(env.GATEWAY_TIMEOUT_MS, 180_000),
    retries: Number.isFinite(Number(env.GATEWAY_RETRIES)) && env.GATEWAY_RETRIES !== undefined && env.GATEWAY_RETRIES !== ''
      ? Number(env.GATEWAY_RETRIES)
      : 3,
    backoffMs: num(env.GATEWAY_BACKOFF_MS, 2000),
    defaultModel: env.GATEWAY_DEFAULT_MODEL || 'sonnet',
    claudeBin: env.GATEWAY_CLAUDE_BIN || 'claude',
    // Fixed effort for every request: low, medium, high, xhigh or max. Empty means the CLI default.
    effort: env.GATEWAY_EFFORT || '',
    // Empty working directory outside the vault, so no project files or CLAUDE.md can load.
    cwd: env.GATEWAY_CWD || path.join(os.tmpdir(), 'claude-gateway-cwd'),
    logFile: env.GATEWAY_LOG_FILE || path.join(GATEWAY_ROOT, 'logs', 'requests.jsonl'),
    maxImages: num(env.GATEWAY_MAX_IMAGES, 20),
    // Optional bearer token. Empty means any key is accepted.
    apiKey: env.GATEWAY_API_KEY || '',
    // Set to 1 to pass ANTHROPIC_API_KEY and ANTHROPIC_AUTH_TOKEN to the CLI. By default they are removed.
    keepApiKey: env.GATEWAY_KEEP_API_KEY === '1',
    // Set to 1 to write each prompt and CLI result under logs/debug/.
    debug: env.GATEWAY_DEBUG === '1',
  };
  return cfg;
}

/** Map a requested model id to a CLI alias. Unknown ids use the default. */
export function resolveModel(requested, cfg) {
  const key = String(requested ?? '').toLowerCase().trim();
  if (MODEL_IDS[key]) return MODEL_IDS[key];
  if (CLI_ALIASES.includes(key)) return key;
  const m = /claude[-_ ].*?(haiku|sonnet|opus)/.exec(key);
  if (m) return m[1];
  return fallbackAlias(cfg);
}

export function fallbackAlias(cfg) {
  const key = String(cfg.defaultModel).toLowerCase();
  if (MODEL_IDS[key]) return MODEL_IDS[key];
  if (CLI_ALIASES.includes(key)) return key;
  return 'sonnet';
}
