// 결재 MCP 서버: ask_decision 하나. 앱 서버에 결재 카드를 만들고 답을 기다려 돌려준다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const CHAT_FALLBACK = '앱에서 답이 오지 않았어요. 채팅에서 사용자에게 직접 물어 주세요.';
const TOOL = {
  name: 'ask_decision',
  description: '사용자에게 결재를 받는다. 앱 결재함에 카드로 보이고, 사용자가 고른 답을 돌려준다. 답이 없으면 채팅에서 직접 물으라는 결과를 돌려준다.',
  inputSchema: {
    type: 'object',
    properties: {
      question: { type: 'string' },
      cards: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, label: { type: 'string' }, detail: { type: 'string' }, recommended: { type: 'boolean' } }, required: ['id', 'label'] } },
      risky: { type: 'boolean' },
      open: { type: 'boolean' },
    },
    required: ['question', 'cards', 'risky'],
  },
};
const send = (o) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
const out = (text, isError) => ({ content: [{ type: 'text', text }], ...(isError ? { isError } : {}) });
const ac = new AbortController();
const inflight = new Map(); // requestId -> AbortController

const ask = async (args, ac) => {
  try {
    const dir = join(process.env.CLAUDE_PROJECT_DIR ?? process.cwd(), '.claude', 'harness-office', 'server.json');
    const { port, token } = JSON.parse(readFileSync(dir, 'utf8'));
    const base = `http://127.0.0.1:${port}`;
    const headers = { Authorization: `Bearer ${token}` };
    const { question, cards, risky, open } = args ?? {};
    const r = await fetch(`${base}/api/decision`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ question, cards, risky, open }), signal: ac.signal });
    if (r.status === 400) return out(`결재를 만들지 못했어요: ${await r.text()}`, true);
    if (!r.ok) return out(CHAT_FALLBACK);
    const { id } = await r.json();
    // 클라이언트 제한 없음: 서버가 decisionWaitMs 안에 답한다
    const w = await fetch(`${base}/api/decision/${encodeURIComponent(id)}/wait`, { headers, signal: ac.signal });
    if (!w.ok) return out(CHAT_FALLBACK);
    const body = await w.json();
    return out(typeof body.answer === 'string' ? body.answer : CHAT_FALLBACK);
  } catch {
    return out(CHAT_FALLBACK);
  }
};

process.stdin.on('end', () => { ac.abort(); setTimeout(() => process.exit(0), 50); });
createInterface({ input: process.stdin }).on('line', async (line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m === null || typeof m !== 'object' || Array.isArray(m)) return;
  if (m.method === 'notifications/cancelled') return inflight.get(m.params?.requestId)?.abort();
  if (m.id === undefined || !m.method) return; // 알림·응답
  if (m.method === 'ping') return send({ id: m.id, result: {} });
  if (m.method === 'initialize') send({ id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'harness-office-decision', version: '0.0.1' } } });
  else if (m.method === 'tools/list') send({ id: m.id, result: { tools: [TOOL] } });
  else if (m.method === 'tools/call' && m.params?.name === 'ask_decision') {
    const c = new AbortController(); inflight.set(m.id, c);
    ac.signal.addEventListener('abort', () => c.abort());
    const r = await ask(m.params.arguments, c); inflight.delete(m.id);
    if (!c.signal.aborted) send({ id: m.id, result: r }); // 취소된 호출엔 응답하지 않는다
  }
  else send({ id: m.id, error: { code: -32601, message: 'Method not found' } });
});
