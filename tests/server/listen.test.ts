// @vitest-environment node
import { createServer } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { startPreferring } from '../../src/server/listen';

let closers: (() => Promise<void>)[] = [];
afterEach(async () => { await Promise.all(closers.map(c => c())); closers = []; });
const opts = () => ({ api: new MockOfficeApi({ setupDone: true }), webRoot: null, token: 'a'.repeat(64) });
const start = async (port?: number) => { const s = await startPreferring(opts(), port); closers.push(s.close); return s; };

describe('startPreferring', () => {
  it('비어 있는 저장 포트는 다시 쓴다', async () => {
    const first = await start(); const port = first.port;
    await first.close(); closers = [];
    expect((await start(port)).port).toBe(port);
  });
  it('쓰고 있는 포트면 다른 포트로 뜬다', async () => {
    const busy = await start();
    const s = await start(busy.port);
    expect(s.port).not.toBe(busy.port);
  });
  it('다른 오류는 그대로 던진다', async () => {
    const blocker = createServer(); await new Promise<void>(r => blocker.listen(0, '127.0.0.1', r));
    closers.push(() => new Promise<void>(r => blocker.close(() => r())));
    await expect(startPreferring(opts(), 70000)).rejects.toThrow();
  });
});
