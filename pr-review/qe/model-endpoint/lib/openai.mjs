// OpenAI-shaped responses: chat.completion objects, SSE chunks and error bodies.

export function usageObject(usage, costUsd) {
  return {
    prompt_tokens: usage.prompt_tokens,
    completion_tokens: usage.completion_tokens,
    total_tokens: usage.prompt_tokens + usage.completion_tokens,
    prompt_tokens_details: { cached_tokens: usage.cached_tokens ?? 0 },
    completion_tokens_details: { reasoning_tokens: usage.reasoning_tokens ?? 0 },
    // Non-standard: dollars reported by the Claude Code CLI for this request.
    cost_usd: costUsd,
  };
}

export function chatCompletion({ id, model, text, calls, usage, costUsd }) {
  const message = { role: 'assistant', content: text || (calls.length ? null : '') };
  if (calls.length) {
    message.tool_calls = calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments } }));
  }
  return {
    id,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, message, finish_reason: calls.length ? 'tool_calls' : 'stop' }],
    usage: usageObject(usage, costUsd),
  };
}

function splitText(text, size = 48) {
  const out = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

/** The list of SSE data objects for a streamed chat completion. */
export function chatChunks({ id, model, text, calls, usage, costUsd, includeUsage }) {
  const created = Math.floor(Date.now() / 1000);
  const base = { id, object: 'chat.completion.chunk', created, model };
  const chunks = [];
  chunks.push({ ...base, choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }] });
  for (const piece of splitText(text ?? '')) {
    chunks.push({ ...base, choices: [{ index: 0, delta: { content: piece }, finish_reason: null }] });
  }
  calls.forEach((c, i) => {
    chunks.push({
      ...base,
      choices: [{
        index: 0,
        delta: { tool_calls: [{ index: i, id: c.id, type: 'function', function: { name: c.name, arguments: '' } }] },
        finish_reason: null,
      }],
    });
    for (const piece of splitText(c.arguments, 256)) {
      chunks.push({
        ...base,
        choices: [{ index: 0, delta: { tool_calls: [{ index: i, function: { arguments: piece } }] }, finish_reason: null }],
      });
    }
  });
  chunks.push({ ...base, choices: [{ index: 0, delta: {}, finish_reason: calls.length ? 'tool_calls' : 'stop' }] });
  if (includeUsage) chunks.push({ ...base, choices: [], usage: usageObject(usage, costUsd) });
  return chunks;
}

export function writeSse(res, chunks) {
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });
  for (const c of chunks) res.write(`data: ${JSON.stringify(c)}\n\n`);
  res.write('data: [DONE]\n\n');
  res.end();
}

export function errorBody(message, type = 'server_error', code = null) {
  return { error: { message, type, param: null, code } };
}

export function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    ...extraHeaders,
  });
  res.end(payload);
}
