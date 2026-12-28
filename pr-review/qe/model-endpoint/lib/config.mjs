// Gateway configuration, read from the environment.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const GATEWAY_ROOT = path.resolve(here, '..');

// The short names of the Claude Code CLI, for the model list and for a request with a bare name. Any other Claude id works too.
export const CLI_ALIASES = ['haiku', 'sonnet', 'opus', 'fable'];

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

/** The CLI model for a requested id. A Claude id goes on as it is, any other id, such as one of another vendor, gets the default. */
export function resolveModel(requested, cfg) {
  return claudeModel(requested) || claudeModel(cfg.defaultModel) || String(cfg.defaultModel);
}

// "claude-opus" has no version, so it is the CLI alias "opus". A full name keeps its version. A provider prefix before the
// name, as in "anthropic/claude-opus", is dropped, except in the ids that the CLI itself takes for Bedrock (a dot, not a slash).
function claudeModel(id) {
  const key = String(id ?? '').trim().replace(/^[\w-]+\/(?=claude-)/i, '');
  if (CLI_ALIASES.includes(key.toLowerCase())) return key.toLowerCase();
  if (!/(^|[./])claude[-_ ]/i.test(key)) return '';
  const alias = /^claude[-_ ]([a-z]+)$/i.exec(key);
  return alias ? alias[1].toLowerCase() : key;
}

/** The CLI alias of the family that a full model name belongs to, or ''. For a name that the CLI does not take. */
export function familyAlias(model) {
  const words = String(model).toLowerCase().split(/[^a-z]+/);
  return CLI_ALIASES.includes(String(model).toLowerCase()) ? '' : CLI_ALIASES.find((a) => words.includes(a)) ?? '';
}
