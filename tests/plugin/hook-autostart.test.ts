import { readFile, utimes, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { runScript, tmpProject } from './helpers';

const HOOK = join(process.cwd(), 'plugins/harness-office/hooks/signal.mjs');
const prompt = JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: 's' });
const stop = JSON.stringify({ hook_event_name: 'Stop', session_id: 's' });

const closedPort = async () => {
  const s = createServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const port = (s.address() as AddressInfo).port;
  await new Promise<void>((r) => s.close(() => r()));
  return port;
};
const setup = async (port?: number) => {
  const p = await tmpProject();
  const fake = join(await mkdtemp(join(tmpdir(), 'ho-open-')), 'open.mjs');
  await writeFile(fake, "import{appendFileSync}from'node:fs';appendFileSync(process.argv[2]+'/opened.txt',process.argv[2]+'\\n');");
  if (port !== undefined) await writeFile(join(p, '.claude', 'harness-office', 'server.json'), JSON.stringify({ port, token: 't' }));
  const run = (input = prompt) => runScript(HOOK, input, { CLAUDE_PROJECT_DIR: p, HARNESS_OFFICE_OPEN: fake });
  return { p, run, lock: join(p, '.claude', 'harness-office', 'autostart.lock') };
};
const opened = async (p: string, wait = 2000) => {
  for (let t = 0; t <= wait; t += 50) {
    try { return (await readFile(join(p, 'opened.txt'), 'utf8')).split('\n').filter(Boolean); } catch { if (t < wait) await new Promise((r) => setTimeout(r, 50)); }
  }
  return [];
};
const settle = () => new Promise((r) => setTimeout(r, 400));

describe('hook autostart', () => {
  it('서버가 꺼져 있으면 UserPromptSubmit에서 open을 한 번 띄운다', async () => {
    const { p, run } = await setup(await closedPort());
    const r = await run();
    expect(r.code).toBe(0);
    expect(r.ms).toBeLessThan(1500);
    expect(r.stdout).toBe('');
    expect(await opened(p)).toEqual([p]);
  });

  it('30초 안에 다시 말하면 띄우지 않는다', async () => {
    const { p, run } = await setup(await closedPort());
    await run();
    expect(await opened(p)).toHaveLength(1);
    await run();
    await settle();
    expect(await opened(p, 0)).toHaveLength(1);
  });

  it('잠금이 30초보다 오래됐으면 다시 띄운다', async () => {
    const { p, run, lock } = await setup(await closedPort());
    await run();
    await opened(p);
    const old = new Date(Date.now() - 60_000);
    await utimes(lock, old, old);
    await run();
    for (let i = 0; i < 40 && (await opened(p, 0)).length < 2; i++) await new Promise((r) => setTimeout(r, 50));
    expect(await opened(p, 0)).toHaveLength(2);
  });

  it('server.json이 없으면 띄우지 않는다', async () => {
    const { p, run } = await setup();
    const r = await run();
    await settle();
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('');
    expect(await opened(p, 0)).toEqual([]);
  });

  it('Stop 이벤트에서는 띄우지 않는다', async () => {
    const { p, run } = await setup(await closedPort());
    await run(stop);
    await settle();
    expect(await opened(p, 0)).toEqual([]);
  });

  it('연결은 받지만 답하지 않으면(시간 초과) 띄우지 않는다', async () => {
    const hang = createServer(() => {});
    await new Promise<void>((r) => hang.listen(0, '127.0.0.1', r));
    try {
      const { p, run } = await setup((hang.address() as AddressInfo).port);
      const r = await run();
      await settle();
      expect(r.code).toBe(0);
      expect(await opened(p, 0)).toEqual([]);
    } finally { hang.close(); }
  });
});
