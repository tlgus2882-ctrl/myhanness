// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CHAT_FALLBACK, initialState, OfficeCore } from '../../src/app/OfficeCore';
import { startServer } from '../../src/server/http';
import { nodeEffects } from '../../src/server/nodeEffects';
import { tmpProject } from './helpers';

const SCRIPT = join(process.cwd(), 'plugins/harness-office/mcp/decision.mjs');
const cards = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, label: `카드${i}` }));
const cleanups: (() => unknown)[] = [];
afterEach(async () => { for (const c of cleanups.splice(0)) await c(); });

const server = async (project: string, decisionWaitMs: number) => {
  const runner = { run: async () => ({ code: 0, stdout: '', stderr: '' }) };
  const core = new OfficeCore(initialState({ setupDone: true }), nodeEffects(project, runner));
  const s = await startServer({ api: core, core, webRoot: null, token: 'tok', decisionWaitMs });
  await writeFile(join(project, '.claude', 'harness-office', 'server.json'), JSON.stringify({ port: s.port, token: 'tok', pid: process.pid }));
  cleanups.push(s.close);
  return { core, close: s.close };
};

const mcp = (project: string) => {
  const c: ChildProcess = spawn(process.execPath, [SCRIPT], { env: { ...process.env, CLAUDE_PROJECT_DIR: project }, stdio: ['pipe', 'pipe', 'ignore'] });
  cleanups.push(() => c.kill());
  const lines: any[] = []; let buf = ''; const waiting = new Map<number, (m: any) => void>(); const seen = new Map<number, any>(); let id = 0;
  c.stdout!.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
      seen.set(m.id, m); lines.push(m); waiting.get(m.id)?.(m);
    }
  });
  const exited = new Promise<number | null>((r) => c.on('close', r));
  const req = (method: string, params?: unknown) => {
    const n = ++id;
    c.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n');
    return new Promise<any>((r) => { if (seen.has(n)) r(seen.get(n)); else waiting.set(n, r); });
  };
  const ask = (a: unknown) => req('tools/call', { name: 'ask_decision', arguments: a });
  return { c, req, ask, exited, lines, raw: (l: string) => c.stdin!.write(l + '\n'), id: () => id };
};
const args = { question: '어느 쪽?', cards: cards(2), risky: false };
const text = (m: any) => m.result.content[0].text;
const until = async (f: () => boolean) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 30)); };

describe('결재 MCP 서버', () => {
  it('initialize와 tools/list, 모르는 메서드', async () => {
    const m = mcp(await tmpProject());
    expect((await m.req('initialize', { protocolVersion: '2025-06-18', capabilities: {} })).result.capabilities.tools).toBeDefined();
    const l = await m.req('tools/list');
    expect(l.result.tools.map((t: any) => t.name)).toEqual(['ask_decision']);
    expect((await m.req('nope')).error.code).toBe(-32601);
  });

  it('사용자가 답하면 그 글이 결과가 된다', async () => {
    const p = await tmpProject(); const s = await server(p, 5000); const m = mcp(p);
    const r = m.ask(args);
    await until(() => ((s.core as any).state.decisions as any[]).some(d => d.source === 'claude'));
    const d = ((s.core as any).state.decisions as any[]).find(x => x.source === 'claude')!;
    await new Promise((r) => setTimeout(r, 100));
    await s.core.answerText(d.id, '좋아요');
    expect(text(await r)).toBe('사용자가 직접 적은 답: 좋아요');
  });

  it('카드 5장은 400을 오류로 돌려준다', async () => {
    const p = await tmpProject(); await server(p, 200); const m = mcp(p);
    const r = await m.ask({ ...args, cards: cards(5) });
    expect(r.result.isError).toBe(true);
    expect(text(r)).toBe('결재를 만들지 못했어요: 카드는 2~4장이어야 합니다(열린 질문은 0장)');
  });

  it('답이 없으면 채팅으로', async () => {
    const p = await tmpProject(); await server(p, 200); const m = mcp(p);
    const r = await m.ask(args);
    expect(text(r)).toBe(CHAT_FALLBACK); expect(r.result.isError).toBeUndefined();
  });

  it('서버가 없으면 바로 채팅으로', async () => {
    const m = mcp(await tmpProject());
    expect(text(await m.ask(args))).toBe(CHAT_FALLBACK);
  });

  it('기다리는 중 서버가 닫혀도 채팅으로', async () => {
    const p = await tmpProject(); const s = await server(p, 5000); const m = mcp(p);
    const r = m.ask(args);
    await until(() => ((s.core as any).state.decisions as any[]).some(d => d.source === 'claude'));
    await s.close();
    expect(text(await r)).toBe(CHAT_FALLBACK);
  });

  it('기다리는 중 stdin을 닫으면 끝나고 결재는 채팅으로 넘어간다', async () => {
    const p = await tmpProject(); const s = await server(p, 5000); const m = mcp(p);
    void m.ask(args);
    await until(() => ((s.core as any).state.decisions as any[]).some(d => d.source === 'claude'));
    await new Promise((r) => setTimeout(r, 200));
    m.c.stdin!.end();
    expect(await m.exited).toBe(0);
    await until(() => !!((s.core as any).state.decisions as any[]).find(d => d.source === 'claude')?.movedToChat);
    expect(((s.core as any).state.decisions as any[]).find(d => d.source === 'claude')?.movedToChat).toBe(true);
  });

  it('ping은 기다리는 중에도 바로 답한다', async () => {
    const p = await tmpProject(); const s = await server(p, 5000); const m = mcp(p);
    void m.ask(args);
    await until(() => ((s.core as any).state.decisions as any[]).some(d => d.source === 'claude'));
    expect((await m.req('ping')).result).toEqual({});
  });

  it('객체가 아닌 줄은 무시한다', async () => {
    const m = mcp(await tmpProject());
    for (const l of ['null', '5', '[1]']) m.raw(l);
    expect((await m.req('tools/list')).result.tools).toHaveLength(1);
    expect(m.lines).toHaveLength(1);
  });

  it('notifications/cancelled는 호출을 끊고 응답하지 않는다', async () => {
    const p = await tmpProject(); const s = await server(p, 5000); const m = mcp(p);
    void m.ask(args); const rid = m.id();
    await until(() => ((s.core as any).state.decisions as any[]).some(d => d.source === 'claude'));
    await new Promise((r) => setTimeout(r, 200));
    m.raw(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: rid } }));
    await until(() => !!((s.core as any).state.decisions as any[]).find(d => d.source === 'claude')?.movedToChat);
    expect(((s.core as any).state.decisions as any[]).find(d => d.source === 'claude')?.movedToChat).toBe(true);
    await new Promise((r) => setTimeout(r, 300));
    expect(m.lines.some((x) => x.id === rid)).toBe(false);
  });
});
