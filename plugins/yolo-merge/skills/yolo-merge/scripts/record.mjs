#!/usr/bin/env node
// yolo-merge: runs one check command and saves the facts itself, so "ran" rests on a file the agent did not write.
// Usage: node record.mjs <run folder> <case id> -- <command> [arguments]
// Writes evidence/<case id>.log (the output) and evidence/<case id>.json (the facts). Exits with the command's own code.
// It starts the command without a shell. For a pipe or a variable, pass a file of the repo that holds the command.
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { codeNow, takeEarlierRun, uncommitted } from './version.mjs';

const [dir, id, dash, cmd, ...args] = process.argv.slice(2);
if (!dir || !/^[A-Za-z0-9][\w.-]*$/.test(id || '') || dash !== '--' || !cmd) {
  console.error('usage: node record.mjs <run folder> <case id> -- <command> [arguments]');
  process.exit(2);
}
const git = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }).trim(); } catch { return null; } };
const open = () => { try { const { changed, added } = uncommitted(process.cwd()); return changed.length + added.length; } catch { return null; } };

const from = takeEarlierRun(dir, [id]);
if (from) console.log(`yolo-merge QE · the plan and the earlier results come from the run of ${from}`);
const out = path.join(dir, 'evidence');
fs.mkdirSync(out, { recursive: true });
// An earlier record of the same case stays, under the next free number.
let n = '';
while (fs.existsSync(path.join(out, `${id}${n}.json`))) n = n ? `-${Number(n.slice(1)) + 1}` : '-2';
const name = `${id}${n}`, logFile = path.join(out, `${name}.log`);
const facts = { id, command: [cmd, ...args], folder: process.cwd(), commit: git('rev-parse', 'HEAD'), uncommitted_files: open(), ...codeNow(process.cwd()), started: new Date().toISOString() };

// A reader such as head can close early. The command and its record go on.
for (const s of [process.stdout, process.stderr]) s.on('error', () => {});
// The user reads this line while the command runs. It is not part of the log.
console.log(`yolo-merge QE · Code case ${id} runs on this computer · ${[cmd, ...args].join(' ').slice(0, 120)}`);
const log = fs.openSync(logFile, 'w'), hash = createHash('sha256');
const started = Date.now();
const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
for (const [from, to] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) from.on('data', d => { fs.writeSync(log, d); hash.update(d); to.write(d); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill(s));
let failed = null;
child.on('error', e => { failed = e.code || 'error'; });
child.on('close', (code, signal) => {
  fs.closeSync(log);
  Object.assign(facts, { exit: failed ? null : code, signal: signal || null, start_error: failed, ms: Date.now() - started, commit_after: git('rev-parse', 'HEAD'), log: `evidence/${name}.log`, log_sha256: hash.digest('hex') });
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(facts, null, 2) + '\n');
  console.log(`\nrecorded evidence/${name}.json · exit ${failed || (code ?? signal)}`);
  if (failed) console.log(`${cmd} did not start: ${failed}. Check its name and folder. On Windows, a command that is a .cmd or .bat file needs "cmd /c" in front`);
  process.exitCode = failed ? 127 : code ?? 1;
});
