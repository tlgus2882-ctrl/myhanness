// usage: node run.mjs <scratch-dir>
// Headless: loads ./plugin with --plugin-dir and also puts the same hooks in the scratch project's
// .claude/settings.json (src=settings), so the two sources can be compared line by line.
// Turn 1 edits a file, turn 2 launches a subagent. Log: <scratch>/log.jsonl
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = resolve(process.argv[2]);
const plugin = join(dirname(fileURLToPath(import.meta.url)), 'plugin');
const hooks = JSON.parse(readFileSync(join(plugin, 'hooks/hooks.json'), 'utf8')).hooks;
const local = Object.fromEntries(Object.keys(hooks).map((e) => [e, [{ hooks: [{ type: 'command', command: `node "${plugin}/log.mjs" hook settings` }] }]]));
mkdirSync(join(dir, '.claude'), { recursive: true });
writeFileSync(join(dir, '.claude/settings.json'), JSON.stringify({ hooks: local }, null, 2));
writeFileSync(join(dir, 'notes.txt'), 'hello\n');
rmSync(join(dir, 'log.jsonl'), { force: true });

const p = spawn('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', 'haiku',
  '--plugin-dir', plugin, '--allowedTools', 'Edit', 'Read', 'Agent', 'Task'], { cwd: dir, env: { ...process.env, SPIKE_LOG: join(dir, 'log.jsonl') } });
let buf = ''; const waiters = [];
p.stdout.on('data', (d) => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    try { const m = JSON.parse(line); if (m.type === 'result') waiters.shift()?.(m); } catch {}
  }
});
p.stderr.on('data', (d) => process.stderr.write(d));
const send = (text) => new Promise((ok) => { waiters.push(ok); p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n'); });
console.log('edit  :', (await send('Use the Edit tool to change the word hello to goodbye in notes.txt (read it first). Then say done.')).result);
console.log('agent :', (await send('Use the Agent tool to launch one subagent (subagent_type general-purpose) that reads notes.txt and reports its content. Then say done.')).result);
p.stdin.end();
