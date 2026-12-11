import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const tmpProject = async (): Promise<string> => {
  const p = await mkdtemp(join(tmpdir(), 'ho-'));
  await mkdir(join(p, '.claude', 'harness-office'), { recursive: true });
  return p;
};

export const runScript = (file: string, stdin: string, env: Record<string, string> = {}, timeoutMs = 5000) =>
  new Promise<{ code: number; stdout: string; ms: number }>((resolve) => {
    const t0 = Date.now();
    const c = spawn(process.execPath, [file], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'ignore'] });
    let stdout = '';
    const timer = setTimeout(() => c.kill(), timeoutMs);
    c.stdout.on('data', (d) => { stdout += d; });
    c.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? -1, stdout, ms: Date.now() - t0 }); });
    c.stdin.on('error', () => {});
    c.stdin.end(stdin);
  });

export const fakeServer = async (project: string) => {
  const hits: { path: string; auth?: string; body: unknown }[] = [];
  const srv = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      let body: unknown = raw;
      try { body = JSON.parse(raw); } catch { /* 원문 유지 */ }
      hits.push({ path: req.url ?? '', auth: req.headers.authorization, body });
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const port = (srv.address() as AddressInfo).port;
  await writeFile(join(project, '.claude', 'harness-office', 'server.json'), JSON.stringify({ port, token: 'tok', pid: process.pid }));
  return { hits, close: () => new Promise<void>((r) => srv.close(() => r())) };
};

/** 실제 서버 + OfficeCore(nodeEffects) + server.json. 훅 스크립트를 진짜 서버에 붙여 볼 때 쓴다 */
export const realServer = async (project: string) => {
  const { initialState, OfficeCore } = await import('../../src/app/OfficeCore');
  const { startServer } = await import('../../src/server/http');
  const { nodeEffects } = await import('../../src/server/nodeEffects');
  const runner = { run: async () => ({ code: 0, stdout: '', stderr: '' }) };
  const core = new OfficeCore(initialState({ setupDone: true }), nodeEffects(project, runner));
  const s = await startServer({ api: core, core, webRoot: null, token: 'tok', decisionWaitMs: 200 });
  await writeFile(join(project, '.claude', 'harness-office', 'server.json'), JSON.stringify({ port: s.port, token: 'tok', pid: process.pid }));
  return { core, port: s.port, close: s.close };
};
