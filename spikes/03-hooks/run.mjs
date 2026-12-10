// usage: node run.mjs <scratch-dir>
// Writes the scratch project's .claude/settings.json (all 35 events -> log-hook.mjs), then drives
// `claude -p` headless: turn 1 edits a file, turn 2 launches a subagent.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, appendFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = resolve(process.argv[2]);
const hookJs = join(dirname(fileURLToPath(import.meta.url)), 'log-hook.mjs');
const EVENTS = ['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PostToolBatch', 'Notification', 'UserPromptSubmit', 'UserPromptExpansion', 'SessionStart', 'SessionEnd', 'Stop', 'StopFailure', 'Interrupt', 'SubagentStart', 'SubagentStop', 'PreCompact', 'PostCompact', 'PreModelSwitch', 'PostModelSwitch', 'PermissionRequest', 'PermissionDenied', 'Setup', 'TeammateIdle', 'TaskCreated', 'TaskCompleted', 'Elicitation', 'ElicitationResult', 'ConfigChange', 'WorktreeCreate', 'WorktreeRemove', 'InstructionsLoaded', 'CwdChanged', 'FileChanged', 'DirectoryAdded', 'MessageDisplay', 'PreSkillShellCommand'];
mkdirSync(join(dir, '.claude'), { recursive: true });
const hooks = Object.fromEntries(EVENTS.map((e) => [e, [{ hooks: [{ type: 'command', command: `SPIKE_LOG=${dir}/hooks.jsonl node ${hookJs}` }] }]]));
writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify({ hooks }, null, 2));
writeFileSync(join(dir, 'notes.txt'), 'hello\n');
for (const f of ['hooks.jsonl', 'stream.jsonl']) rmSync(join(dir, f), { force: true });

const p = spawn('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', 'haiku', '--allowedTools', 'Edit', 'Read', 'Agent', 'Task'], { cwd: dir });
let buf = ''; const waiters = [];
p.stdout.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    appendFileSync(join(dir, 'stream.jsonl'), line + '\n');
    try { if (JSON.parse(line).type === 'result') waiters.shift()?.(JSON.parse(line)); } catch {}
  }
});
p.stderr.on('data', (d) => process.stderr.write(d));
const send = (text) => new Promise((ok) => { waiters.push(ok); p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n'); });
console.log('edit  :', (await send('Use the Edit tool to change the word hello to goodbye in notes.txt (read it first). Then say done.')).result);
console.log('agent :', (await send('Use the Agent tool to launch one subagent (subagent_type general-purpose) that reads notes.txt and reports its content. Then say done.')).result);
p.stdin.end();
