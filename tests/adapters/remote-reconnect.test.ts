// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { RemoteOfficeApi } from '../../src/adapters/remote/RemoteOfficeApi';
import type { OfficeState } from '../../src/app/OfficeApi';
import { startServer } from '../../src/server/http';

const A = 'a'.repeat(64), B = 'c'.repeat(64);
let closers: (() => Promise<void> | void)[] = [];
afterEach(async () => { for (const c of closers.splice(0).reverse()) await c(); });

const until = async (cond: () => boolean, ms = 3000) => {
  const t = Date.now();
  while (!cond()) { if (Date.now() - t > ms) throw new Error('시간 초과'); await new Promise(r => setTimeout(r, 10)); }
};

describe('RemoteOfficeApi 다시 붙기', () => {
  it('서버가 다시 뜨면 다시 붙고 상태를 다시 읽는다', async () => {
    const a = new MockOfficeApi({ setupDone: true });
    const sa = await startServer({ api: a, webRoot: null, token: A });
    const api = new RemoteOfficeApi({ base: `http://127.0.0.1:${sa.port}`, headers: { authorization: `Bearer ${A}` }, retryMs: 20 });
    const got: OfficeState[] = [];
    closers.push(api.subscribe(s => got.push(s)));
    await api.getState();
    await sa.close();

    const b = new MockOfficeApi({ setupDone: true });
    await b.addRoom({ name: '새방', kind: 'general', row: 0 });
    const want = (await b.getState()).rooms.length;
    const sb = await startServer({ api: b, webRoot: null, token: A, port: sa.port });
    closers.push(sb.close);
    await until(() => got.some(s => s.rooms.length === want));
    expect(want).toBeGreaterThan((await a.getState()).rooms.length);
  });

  it('토큰이 바뀐 서버면 재시도를 멈추고 안내한다', async () => {
    const a = new MockOfficeApi({ setupDone: true });
    const sa = await startServer({ api: a, webRoot: null, token: A });
    const fetchSpy = vi.fn((...x: Parameters<typeof fetch>) => fetch(...x));
    const api = new RemoteOfficeApi({ base: `http://127.0.0.1:${sa.port}`, headers: { authorization: `Bearer ${A}` }, retryMs: 20, fetch: fetchSpy });
    const got: OfficeState[] = [];
    closers.push(api.subscribe(s => got.push(s)));
    await api.getState();
    await sa.close();
    const sb = await startServer({ api: new MockOfficeApi({ setupDone: true }), webRoot: null, token: B, port: sa.port });
    closers.push(sb.close);
    await until(() => got.some(s => s.log.some(l => l.text.includes('서버 주소가 바뀌었어요'))));
    const n = fetchSpy.mock.calls.length;
    await new Promise(r => setTimeout(r, 200));
    expect(fetchSpy.mock.calls.length).toBe(n);
    expect(got.filter(s => s.log.some(l => l.text.includes('서버 주소가 바뀌었어요'))).length).toBe(1);
  });
});
