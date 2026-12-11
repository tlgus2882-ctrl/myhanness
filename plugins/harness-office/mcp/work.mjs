// 일 맡기기 MCP 서버: assign_work 하나. 앱 서버에 일을 넘기고 바로 돌아온다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const APP_OFF = '앱이 꺼져 있어요. 직접 하거나 서브에이전트로 맡겨 주세요.';
const TOOL = {
  name: 'assign_work',
  description: 'Claude가 아닌 직원(Codex, Gemini 등)에게 일을 맡긴다. 바로 돌아오고, 결과는 나중에 받은 편지함으로 전해진다.',
  inputSchema: { type: 'object', properties: { employee: { type: 'string' }, task: { type: 'string' } }, required: ['employee', 'task'] },
};
const send = (o) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
const out = (text, isError) => ({ content: [{ type: 'text', text }], ...(isError ? { isError } : {}) });

const assign = async (args) => {
  try {
    const { port, token, pid } = JSON.parse(readFileSync(join(process.env.CLAUDE_PROJECT_DIR ?? process.cwd(), '.claude', 'harness-office', 'server.json'), 'utf8'));
    process.kill(pid, 0); // pid가 없거나 죽었으면 throw
    const { employee, task } = args ?? {};
    const r = await fetch(`http://127.0.0.1:${port}/api/work`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ employee, task }), signal: AbortSignal.timeout(5000) });
    if (r.status === 400) return out(`맡기지 못했어요: ${await r.text()}`, true);
    if (!r.ok) return out(APP_OFF);
    const { text } = await r.json();
    return out(typeof text === 'string' ? text : APP_OFF);
  } catch {
    return out(APP_OFF);
  }
};

process.stdin.on('end', () => setTimeout(() => process.exit(0), 50));
createInterface({ input: process.stdin }).on('line', async (line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m === null || typeof m !== 'object' || Array.isArray(m)) return;
  if (m.id === undefined || !m.method) return; // 알림·응답
  if (m.method === 'ping') return send({ id: m.id, result: {} });
  if (m.method === 'initialize') send({ id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'harness-office-work', version: '0.2.0' } } });
  else if (m.method === 'tools/list') send({ id: m.id, result: { tools: [TOOL] } });
  else if (m.method === 'tools/call' && m.params?.name === 'assign_work') send({ id: m.id, result: await assign(m.params.arguments) });
  else send({ id: m.id, error: { code: -32601, message: 'Method not found' } });
});
