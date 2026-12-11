// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { tmpProject } from './helpers';

const SCRIPT = join(process.cwd(), 'plugins/harness-office/mcp/work.mjs');
const OFF = '앱이 꺼져 있어요. 직접 하거나 서브에이전트로 맡겨 주세요.';
const cleanups: (() => unknown)[] = [];
afterEach(async () => { for (const c of cleanups.splice(0)) await c(); });

const call = async (project: string, method: string, params?: unknown) => {
  const c: ChildProcess = spawn(process.execPath, [SCRIPT], { env: { ...process.env, CLAUDE_PROJECT_DIR: project }, stdio: ['pipe', 'pipe', 'ignore'] });
  cleanups.push(() => c.kill());
  let buf = '';
  const p = new Promise<any>((r) => c.stdout!.on('data', (d) => { buf += d; if (buf.includes('\n')) r(JSON.parse(buf.split('\n')[0])); }));
  c.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) + '\n');
  return p;
};
const assign = (project: string, args = { employee: 'worker-1', task: '고쳐 줘' }) => call(project, 'tools/call', { name: 'assign_work', arguments: args });
const writeInfo = (project: string, info: object) => writeFile(join(project, '.claude', 'harness-office', 'server.json'), JSON.stringify(info));

const fake = async (project: string, status: number, reply: string) => {
  const hits: { path: string; auth?: string; body: any }[] = [];
  const srv = createServer((req, res) => {
    let raw = ''; req.on('data', (d) => { raw += d; });
    req.on('end', () => { hits.push({ path: req.url ?? '', auth: req.headers.authorization, body: JSON.parse(raw) }); res.writeHead(status).end(status === 200 ? JSON.stringify({ text: reply }) : reply); });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  cleanups.push(() => new Promise<void>((r) => { srv.close(() => r()); srv.closeAllConnections(); }));
  await writeInfo(project, { port: (srv.address() as AddressInfo).port, token: 'tok', pid: process.pid });
  return hits;
};

describe('assign_work MCP 도구', () => {
  it("work 서버 tools/list는 ['assign_work']", async () => {
    const r = await call(await tmpProject(), 'tools/list');
    expect(r.result.tools.map((t: any) => t.name)).toEqual(['assign_work']);
  });

  it('.mcp.json에 decision과 work 서버가 둘 다 있다', () => {
    const j = JSON.parse(readFileSync(join(process.cwd(), 'plugins/harness-office/.mcp.json'), 'utf8'));
    expect(Object.keys(j.mcpServers).sort()).toEqual(['decision', 'work']);
  });

  it('assign_work는 서버의 text를 돌려준다', async () => {
    const project = await tmpProject();
    const hits = await fake(project, 200, '워커 1에게 맡겼어요. 결과는 나중에.');
    const r = await assign(project);
    expect(r.result.content[0].text).toBe('워커 1에게 맡겼어요. 결과는 나중에.');
    expect(r.result.isError).toBeUndefined();
    expect(hits).toEqual([{ path: '/api/work', auth: 'Bearer tok', body: { employee: 'worker-1', task: '고쳐 줘' } }]);
  });

  it('server.json이 없으면 앱이 꺼진 문장', async () => {
    expect((await assign(await tmpProject())).result.content[0].text).toBe(OFF);
  });

  it('server.json의 pid가 죽었으면 앱이 꺼진 문장', async () => {
    const project = await tmpProject();
    await writeInfo(project, { port: 1, token: 'tok', pid: 999999 });
    expect((await assign(project)).result.content[0].text).toBe(OFF);
  });

  it('서버가 400이면 isError와 이유', async () => {
    const project = await tmpProject();
    await fake(project, 400, '신호 모양이 틀려요.');
    const r = await assign(project);
    expect(r.result.isError).toBe(true);
    expect(r.result.content[0].text).toContain('신호 모양이 틀려요.');
  });
});
