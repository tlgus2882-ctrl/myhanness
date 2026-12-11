// @vitest-environment node
import { request } from 'node:http';
import { afterEach, expect, it } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { startServer } from '../../src/server/http';

const TOKEN = 'a'.repeat(64);
let close: (() => Promise<void>) | null = null;
afterEach(async () => { await close?.(); close = null; });
const get = (port: number, path: string, headers: Record<string, string> = {}) => new Promise<number>((ok, bad) => {
  const r = request({ host: '127.0.0.1', port, path, headers }, res => { res.resume(); res.on('end', () => ok(res.statusCode!)); });
  r.on('error', bad); r.end();
});

it('쓴 코드로 다시 열어도 쿠키가 있으면 /로 보내고, 없으면 403', async () => {
  const s = await startServer({ api: new MockOfficeApi({ setupDone: true }), webRoot: null, token: TOKEN });
  close = s.close;
  expect(await get(s.port, '/?code=bad', { Cookie: `office_token=${TOKEN}` })).toBe(302);
  expect(await get(s.port, '/?code=bad')).toBe(403);
  expect(await get(s.port, '/?code=bad', { Cookie: 'office_token=nope' })).toBe(403);
});
