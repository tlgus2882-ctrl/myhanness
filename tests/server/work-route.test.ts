// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { startServer } from '../../src/server/http';

const TOKEN = 'c'.repeat(64);
const closers: (() => Promise<void>)[] = [];
afterEach(async () => { await Promise.all(closers.splice(0).map(c => c())); });

async function boot() {
  const calls: [string, string][] = [];
  const core = { assignWork: (e: string, t: string) => { calls.push([e, t]); return '워커 1에게 맡겼어요. 결과는 받은 편지함으로 전해져요.'; } } as any;
  const s = await startServer({ api: new MockOfficeApi({ setupDone: true }), core, webRoot: null, token: TOKEN });
  closers.push(s.close);
  const post = (body: unknown, headers: Record<string, string> = { authorization: `Bearer ${TOKEN}` }) =>
    fetch(`http://127.0.0.1:${s.port}/api/work`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { calls, post, base: `http://127.0.0.1:${s.port}` };
}

describe('POST /api/work', () => {
  it('Bearer로 맡기면 core.assignWork의 문장을 돌려준다', async () => {
    const { calls, post } = await boot();
    const r = await post({ employee: 'worker-1', task: '고쳐 줘' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ text: '워커 1에게 맡겼어요. 결과는 받은 편지함으로 전해져요.' });
    expect(calls).toEqual([['worker-1', '고쳐 줘']]);
  });

  it('쿠키로는 403', async () => {
    const { calls, post } = await boot();
    expect((await post({ employee: 'worker-1', task: 'x' }, { cookie: `office_token=${TOKEN}` })).status).toBe(403);
    expect(calls).toEqual([]);
  });

  it.each([
    ['이상한 id', { employee: '../x', task: 'x' }],
    ['빈 할 일', { employee: 'a', task: '' }],
    ['공백 할 일', { employee: 'a', task: ' ' }],
    ['너무 긴 할 일', { employee: 'a', task: 'a'.repeat(8001) }],
    ['문자열이 아닌 할 일', { employee: 'a', task: 1 }],
    ['JSON 아님', '{깨짐'],
  ])('모양이 틀리면 400: %s', async (_n, body) => {
    const { calls, post } = await boot();
    expect((await post(body)).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('GET은 405', async () => {
    const { base } = await boot();
    expect((await fetch(`${base}/api/work`, { headers: { authorization: `Bearer ${TOKEN}` } })).status).toBe(405);
  });
});
