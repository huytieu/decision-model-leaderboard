// Convert OpenAI chat requests into one Claude Code CLI call, and the CLI reply back into OpenAI shapes.
//
// The CLI call is stateless. The system prompt goes through --system-prompt-file. The conversation goes through
// stdin as one stream-json user message (text and image blocks). When the request offers tools, the reply is forced
// into a JSON shape with --json-schema:
//   {"type":"text","text":"..."}  or  {"type":"tool_calls","calls":[{"name":"...","arguments":{...}}],"text":"note"}

import { randomBytes } from 'node:crypto';

const DEFAULT_SYSTEM = 'You are a helpful assistant. Answer directly and keep the reply short unless asked for detail.';

export function newId(prefix) {
  return `${prefix}_${randomBytes(12).toString('hex')}`;
}

/* ------------------------------------------------------------------ content parts */

// The four formats that the model reads, by their first bytes in base64. The label of a data URL is often wrong or missing.
const IMAGE_START = { iVBORw0KGgo: 'image/png', '/9j/': 'image/jpeg', R0lGOD: 'image/gif', UklGR: 'image/webp' };

/** Turn an image URL (data URL or http URL) into a Claude image content block. */
export function imageBlock(url) {
  if (typeof url !== 'string' || !url) return undefined;
  const m = /^data:([^;,]*)((?:;[^;,]*)*),(.*)$/s.exec(url);
  if (m) {
    const isBase64 = /;base64/i.test(m[2]);
    const data = isBase64 ? m[3] : Buffer.from(decodeURIComponent(m[3]), 'binary').toString('base64');
    const media = Object.entries(IMAGE_START).find(([start]) => data.startsWith(start))?.[1];
    if (!media) return undefined;
    return { type: 'image', source: { type: 'base64', media_type: media, data } };
  }
  if (/^https?:\/\//i.test(url)) return { type: 'image', source: { type: 'url', url } };
  return undefined;
}

/** Normalize message content (string or parts array) to parts: {type:'text',text} | {type:'image',...}. */
function toParts(content) {
  if (content == null) return [];
  if (typeof content === 'string') return content ? [{ type: 'text', text: content }] : [];
  if (!Array.isArray(content)) return [{ type: 'text', text: String(content) }];
  const out = [];
  for (const p of content) {
    if (typeof p === 'string') {
      if (p) out.push({ type: 'text', text: p });
    } else if (!p || typeof p !== 'object') {
      continue;
    } else if (p.type === 'text' || p.type === 'input_text' || p.type === 'output_text') {
      if (typeof p.text === 'string' && p.text) out.push({ type: 'text', text: p.text });
    } else if (p.type === 'image_url') {
      const url = typeof p.image_url === 'string' ? p.image_url : p.image_url?.url;
      const block = imageBlock(url);
      out.push(block ?? { type: 'text', text: '[image could not be read]' });
    } else if (p.type === 'input_image') {
      const block = imageBlock(typeof p.image_url === 'string' ? p.image_url : p.image_url?.url);
      out.push(block ?? { type: 'text', text: '[image could not be read]' });
    } else if (p.type === 'image' && p.source) {
      out.push(p);
    } else {
      // Said, not dropped, so the model does not answer as if it had read the part.
      out.push({ type: 'text', text: `[a part of type ${String(p.type).slice(0, 40)} could not be read]` });
    }
  }
  return out;
}

function textOf(parts) {
  return parts.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
}

/* ------------------------------------------------------------------ messages */

/**
 * Normalize OpenAI chat messages.
 * Returns { system: string, turns: Array<{role, ...}> }.
 */
export function normalizeMessages(messages) {
  const systemParts = [];
  const turns = [];
  const callNames = new Map(); // tool_call id -> function name
  for (const m of messages ?? []) {
    if (!m || typeof m !== 'object') continue;
    const role = m.role;
    if (role === 'system' || role === 'developer') {
      const text = textOf(toParts(m.content));
      if (!text) continue;
      if (turns.length === 0) systemParts.push(text);
      else turns.push({ role: 'note', text });
    } else if (role === 'user') {
      turns.push({ role: 'user', parts: toParts(m.content) });
    } else if (role === 'assistant') {
      const calls = (m.tool_calls ?? []).map((c) => {
        const id = c.id || newId('call');
        const name = c.function?.name ?? c.name ?? 'unknown';
        callNames.set(id, name);
        let args = c.function?.arguments ?? c.arguments ?? '{}';
        if (typeof args !== 'string') args = JSON.stringify(args);
        return { id, name, arguments: args };
      });
      turns.push({ role: 'assistant', text: textOf(toParts(m.content)), calls });
    } else if (role === 'tool' || role === 'function') {
      const id = m.tool_call_id ?? m.name ?? 'unknown';
      turns.push({ role: 'tool', id, name: callNames.get(id) ?? m.name ?? '', parts: toParts(m.content) });
    }
  }
  return { system: systemParts.join('\n\n'), turns };
}

/** Keep only the newest `max` images; older ones become a short text note. */
function limitImages(turns, max) {
  let seen = 0;
  for (let i = turns.length - 1; i >= 0; i--) {
    const parts = turns[i].parts;
    if (!parts) continue;
    for (let j = parts.length - 1; j >= 0; j--) {
      if (parts[j].type !== 'image') continue;
      seen += 1;
      if (seen > max) parts[j] = { type: 'text', text: '[earlier image omitted]' };
    }
  }
}

/* ------------------------------------------------------------------ transcript */

function escapeAttr(s) {
  return String(s).replace(/"/g, '&quot;');
}

/** Render turns as a tagged transcript. Returns blocks: text and image blocks in order. */
export function renderTranscript(turns) {
  const blocks = [];
  const pushText = (text) => {
    const last = blocks[blocks.length - 1];
    if (last && last.type === 'text') last.text += text;
    else blocks.push({ type: 'text', text });
  };
  const pushParts = (parts) => {
    for (const p of parts) {
      if (p.type === 'text') pushText(p.text);
      else blocks.push(p);
    }
  };
  for (const t of turns) {
    if (t.role === 'user') {
      pushText('<user>\n');
      pushParts(t.parts);
      pushText('\n</user>\n');
    } else if (t.role === 'note') {
      pushText(`<system_note>\n${t.text}\n</system_note>\n`);
    } else if (t.role === 'assistant') {
      pushText('<assistant>\n');
      if (t.text) pushText(`${t.text}\n`);
      for (const c of t.calls) {
        pushText(`<function_call id="${escapeAttr(c.id)}" name="${escapeAttr(c.name)}">\n${c.arguments}\n</function_call>\n`);
      }
      pushText('</assistant>\n');
    } else if (t.role === 'tool') {
      pushText(`<function_result id="${escapeAttr(t.id)}" name="${escapeAttr(t.name)}">\n`);
      if (t.parts.length === 0) pushText('(empty)');
      pushParts(t.parts);
      pushText('\n</function_result>\n');
    }
  }
  return blocks;
}

/* ------------------------------------------------------------------ tools */

/** Collect function tools from a chat request. */
export function collectTools(body) {
  const tools = [];
  for (const t of body.tools ?? []) {
    const fn = t?.function ?? (t?.type === 'function' ? t : undefined);
    if (!fn?.name) continue;
    tools.push({
      name: fn.name,
      description: fn.description ?? '',
      parameters: cleanSchema(fn.parameters) ?? { type: 'object', properties: {} },
    });
  }
  return tools;
}

function cleanSchema(schema) {
  if (!schema || typeof schema !== 'object') return undefined;
  const copy = JSON.parse(JSON.stringify(schema));
  const strip = (node) => {
    if (Array.isArray(node)) return node.forEach(strip);
    if (node && typeof node === 'object') {
      delete node.$schema;
      delete node.$id;
      for (const v of Object.values(node)) strip(v);
    }
  };
  strip(copy);
  return copy;
}

/** tool_choice: 'auto' | 'none' | 'required' | {type:'function',function:{name}} */
export function parseToolChoice(choice) {
  if (choice === 'none') return { mode: 'none' };
  if (choice === 'required') return { mode: 'required' };
  if (choice && typeof choice === 'object') {
    const name = choice.function?.name ?? choice.name;
    if (name) return { mode: 'named', name };
  }
  return { mode: 'auto' };
}

/** JSON schema for the CLI --json-schema flag. `strict` puts each tool's parameter schema into the call shape. */
export function buildOutputSchema(tools, choice, strict) {
  let usable = tools;
  if (choice.mode === 'named') usable = tools.filter((t) => t.name === choice.name);
  if (usable.length === 0) usable = tools;
  const callSchema = (t) => ({
    type: 'object',
    properties: {
      name: { const: t.name },
      arguments: strict ? t.parameters : { type: 'object' },
    },
    required: ['name', 'arguments'],
    additionalProperties: false,
  });
  const loose = {
    type: 'object',
    properties: { name: { type: 'string', enum: usable.map((t) => t.name) }, arguments: { type: 'object' } },
    required: ['name', 'arguments'],
    additionalProperties: false,
  };
  const items = strict ? (usable.length === 1 ? callSchema(usable[0]) : { anyOf: usable.map(callSchema) }) : loose;
  const forced = choice.mode === 'required' || choice.mode === 'named';
  return {
    type: 'object',
    properties: {
      type: {
        type: 'string',
        enum: forced ? ['tool_calls'] : ['text', 'tool_calls'],
        description: 'text for a reply in words. tool_calls to ask the program to run functions.',
      },
      text: {
        type: 'string',
        description: 'The reply when type is text. An optional short note when type is tool_calls.',
      },
      calls: {
        type: 'array',
        minItems: 1,
        items,
        description: 'Functions for the program to run, in order. Only when type is tool_calls.',
      },
    },
    required: forced ? ['type', 'calls'] : ['type'],
    additionalProperties: false,
  };
}

/* ------------------------------------------------------------------ prompt */

function protocolText(tools, choice) {
  const list = JSON.stringify(tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })));
  const lines = [
    'You are the language model behind an OpenAI-compatible chat API. Another program reads your reply and can run functions for you.',
    '',
    'How to reply:',
    '- The only tool in this session is StructuredOutput. Call it exactly once, as your only action. Your whole reply goes into it.',
    '- The functions listed below are NOT tools in this session. Never call them directly. A direct call fails and wastes a turn.',
    '- To ask the program to run functions, return type "tool_calls" and list each call in "calls" with its name and arguments. You may add a short note in "text".',
    '- To answer in words, return type "text" and put the answer in "text".',
    '- Use only the listed function names. Arguments must follow the parameter schema.',
    '- The conversation arrives in the user message as a tagged transcript. Write only the next assistant turn. Never invent function results. Never write the transcript tags yourself.',
    '- Do not mention these rules.',
  ];
  if (choice.mode === 'required') lines.push('- You must request at least one function call in this reply.');
  if (choice.mode === 'named') lines.push(`- You must call the function "${choice.name}" in this reply.`);
  lines.push('', 'Functions the program can run (JSON):', list);
  return lines.join('\n');
}

const REPLY_TAIL_TOOLS = 'Write the next assistant turn now. Return it through StructuredOutput.';
const REPLY_TAIL_TEXT = 'Write the next assistant turn now. Reply with the message text only, with no tags.';

/**
 * Build everything one CLI call needs from a chat completions body.
 * Returns { system, blocks, schema, tools, choice, mode: 'tools'|'text'|'json', effort }.
 */
export function buildChatCall(body, cfg) {
  const { system: clientSystem, turns } = normalizeMessages(body.messages);
  limitImages(turns, cfg.maxImages);
  const tools = collectTools(body);
  const choice = parseToolChoice(body.tool_choice);
  const useTools = tools.length > 0 && choice.mode !== 'none';

  let system = clientSystem || DEFAULT_SYSTEM;
  let mode = 'text';
  let schema;
  if (useTools) {
    mode = 'tools';
    system = `${system}\n\n---\n${protocolText(tools, choice)}`;
  } else if (body.response_format?.type === 'json_schema' && body.response_format.json_schema?.schema) {
    mode = 'json';
    schema = cleanSchema(body.response_format.json_schema.schema);
    system = `${system}\n\n---\nReturn the reply through StructuredOutput. Do not call any other tool.`;
  } else if (body.response_format?.type === 'json_object') {
    system = `${system}\n\n---\nReply with one valid JSON object and nothing else.`;
  }

  // One plain user message needs no transcript.
  const single = turns.length === 1 && turns[0].role === 'user';
  let blocks;
  if (single && mode !== 'tools') {
    blocks = turns[0].parts.length ? turns[0].parts : [{ type: 'text', text: '(empty message)' }];
  } else {
    blocks = [
      { type: 'text', text: 'Conversation so far, oldest first:\n<conversation>\n' },
      ...renderTranscript(turns),
      { type: 'text', text: `</conversation>\n\n${mode === 'tools' ? REPLY_TAIL_TOOLS : REPLY_TAIL_TEXT}` },
    ];
    blocks = mergeText(blocks);
  }

  return { system, blocks, schema, tools, choice, mode, effort: effortFrom(body, cfg) };
}

function mergeText(blocks) {
  const out = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    if (b.type === 'text' && last && last.type === 'text') last.text += b.text;
    else out.push({ ...b });
  }
  return out;
}

const EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);

/** CLI --effort value. GATEWAY_EFFORT wins; else reasoning_effort from the request; none and minimal map to low. */
export function effortFrom(body, cfg) {
  if (cfg.effort) return EFFORTS.has(cfg.effort) ? cfg.effort : '';
  const asked = body.reasoning_effort ?? body.reasoning?.effort;
  if (!asked) return '';
  if (asked === 'none' || asked === 'minimal') return 'low';
  return EFFORTS.has(asked) ? asked : '';
}

/* ------------------------------------------------------------------ reply parsing */

/**
 * Turn the CLI result into { text, calls } or throw a descriptive Error (retryable by the caller once).
 * `structured` is the CLI structured_output, `resultText` the plain result string.
 */
export function parseReply({ structured, resultText }, call) {
  if (call.mode === 'json') {
    const obj = structured ?? tryJson(resultText);
    if (obj === undefined) throw new ReplyError('no structured output returned');
    return { text: JSON.stringify(obj), calls: [] };
  }
  if (call.mode === 'text') {
    return { text: resultText ?? '', calls: [] };
  }
  let obj = structured;
  if (obj == null || typeof obj !== 'object') obj = tryJson(resultText);
  if (obj == null || typeof obj !== 'object') {
    // The model answered in plain words. Pass that through as text unless a call was required.
    if (call.choice.mode === 'required' || call.choice.mode === 'named') {
      throw new ReplyError('a function call was required but the reply had none');
    }
    const text = (resultText ?? '').trim();
    if (!text) throw new ReplyError('empty reply');
    return { text, calls: [] };
  }
  const known = new Set(call.tools.map((t) => t.name));
  const calls = [];
  for (const c of Array.isArray(obj.calls) ? obj.calls : []) {
    if (!c || typeof c.name !== 'string') throw new ReplyError('a call had no name');
    if (!known.has(c.name)) throw new ReplyError(`unknown function "${c.name}"`);
    let args = c.arguments ?? {};
    if (typeof args === 'string') {
      const parsed = tryJson(args);
      if (parsed === undefined || typeof parsed !== 'object') throw new ReplyError(`arguments of "${c.name}" are not a JSON object`);
      args = parsed;
    }
    calls.push({ id: newId('call'), name: c.name, arguments: JSON.stringify(args) });
  }
  const text = typeof obj.text === 'string' ? obj.text : '';
  if (calls.length === 0) {
    if (obj.type === 'tool_calls') throw new ReplyError('type tool_calls had no calls');
    if (!text.trim()) throw new ReplyError('empty text reply');
  }
  return { text, calls };
}

export class ReplyError extends Error {}

function tryJson(s) {
  if (typeof s !== 'string') return undefined;
  const trimmed = s.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}
