// usage: node run.mjs <scratchdir> <wait_seconds> [elicit]  ; env passes through (e.g. MCP_TOOL_TIMEOUT); SPIKE_TIMEOUT_MS sets the per-server "timeout"
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const [dir, wait, elicit] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const server = join(dirname(fileURLToPath(import.meta.url)), 'server.mjs');
writeFileSync(join(dir, 'mcp.json'), JSON.stringify({ mcpServers: { 'spike-wait': { command: 'node', args: [server], ...(process.env.SPIKE_TIMEOUT_MS && { timeout: Number(process.env.SPIKE_TIMEOUT_MS) }), env: { SPIKE_LOG: join(dir, 'server.log'), SPIKE_ELICIT: elicit ? '1' : '0' } } } }));
const t0 = Date.now(); const ts = () => ((Date.now() - t0) / 1000).toFixed(1);
const p = spawn('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', 'haiku', '--mcp-config', join(dir, 'mcp.json'), '--strict-mcp-config', '--allowedTools', 'mcp__spike-wait__ask_decision'], { cwd: dir });
let buf = '';
p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); appendFileSync(join(dir, 'stream.jsonl'), `${ts()} ${l}\n`); try { const e = JSON.parse(l); if (e.type === 'result') { console.log(`[${ts()}s] result:`, JSON.stringify(e.result)); p.stdin.end(); } } catch {} } });
p.stderr.on('data', (d) => process.stderr.write(d));
p.on('exit', (c) => console.log(`[${ts()}s] exit ${c}`));
p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: `Call the MCP tool ask_decision exactly once with question "pick one" and wait_seconds ${wait}. Then report verbatim what the tool returned or the exact error text.` } }) + '\n');
