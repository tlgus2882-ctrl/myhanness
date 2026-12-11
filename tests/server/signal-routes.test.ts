// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { startServer } from '../../src/server/http';

const TOKEN = 'c'.repeat(64);
const closers: (() => Promise<void>)[] = [];
afterEach(async () => { await Promise.all(closers.splice(0).map(c => c())); });

async function boot() {
  const core = new MockOfficeApi({ setupDone: true });
  const s = await startServer({ api: core, core, webRoot: null, token: TOKEN, decisionWaitMs: 200 });
  closers.push(s.close);
  const base = `http://127.0.0.1:${s.port}`;
  const call = (path: string, body?: unknown, headers: Record<string, string> = { authorization: `Bearer ${TOKEN}` }, init: RequestInit = {}) =>
    fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body), ...init });
  return { core, call };
}
const CARDS = [{ id: 'a', label: 'A안' }, { id: 'b', label: 'B안' }];
const ask = { question: '어느 쪽?', cards: CARDS, risky: false };
const hook = { kind: 'hook', event: 'PreToolUse', session: 's1', tool: 'Read', input: { file_path: '/x/y.ts' } };

describe('신호 주소', () => {
  it.each([
    ['쿠키만', { cookie: `office_token=${TOKEN}` }],
    ['토큰 없음', {}],
    ['틀린 토큰', { authorization: 'Bearer nope' }],
  ])('세 주소 모두 Bearer가 없으면 403: %s', async (_n, headers) => {
    const { call } = await boot();
    expect((await call('/api/signal', hook, headers)).status).toBe(403);
    expect((await call('/api/decision', ask, headers)).status).toBe(403);
    expect((await call('/api/decision/decision-x/wait', undefined, headers)).status).toBe(403);
  });

  it('쿠키와 Bearer가 같이 와도 Bearer가 틀리면 403', async () => {
    const { call } = await boot();
    expect((await call('/api/signal', hook, { cookie: `office_token=${TOKEN}`, authorization: 'Bearer nope' })).status).toBe(403);
  });

  it('깨진 신호는 400, 정상 hook은 204로 상태를 바꾼다', async () => {
    const { core, call } = await boot();
    expect((await call('/api/signal', { kind: 'hook', event: 'Nope', session: 's' })).status).toBe(400);
    expect((await call('/api/signal', undefined, undefined, { method: 'POST', body: '{깨짐' })).status).toBe(400);
    expect((await call('/api/signal', hook)).status).toBe(204);
    expect((await core.getState()).staff.find(e => e.id === 'coordinator')!.status).toBe('Read y.ts');
  });

  it('카드 5장이면 400과 오류 문구', async () => {
    const { call } = await boot();
    const five = Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, label: `L${i}` }));
    const r = await call('/api/decision', { ...ask, cards: five });
    expect(r.status).toBe(400);
    expect(await r.text()).toBe('카드는 2~4장이어야 합니다(열린 질문은 0장)');
  });

  it.each([
    [{ ...ask, question: '' }], [{ ...ask, question: 'x'.repeat(501) }], [{ ...ask, cards: 'a' }],
    [{ ...ask, cards: [{ id: 'a' }, { id: 'b', label: 'B' }] }], [{ ...ask, risky: 'no' }],
    [{ ...ask, cards: [{ id: 'a', label: 'A', recommended: 'y' }, { id: 'b', label: 'B' }] }],
  ])('모양이 틀린 결재는 400: %#', async (body) => {
    const { call } = await boot();
    expect((await call('/api/decision', body)).status).toBe(400);
  });

  it('결재를 받고 wait에서 답을 돌려받는다', async () => {
    const { core, call } = await boot();
    const { id } = await (await call('/api/decision', ask)).json() as { id: string };
    const waiting = call(`/api/decision/${id}/wait`);
    await new Promise(r => setTimeout(r, 30));
    await core.answer(id, 'a');
    const r = await waiting;
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ answer: '사용자가 고른 카드: A안 (id: a)' });
  });

  it('아무도 답하지 않으면 200ms 뒤 chat', async () => {
    const { call } = await boot();
    const { id } = await (await call('/api/decision', ask)).json() as { id: string };
    expect(await (await call(`/api/decision/${id}/wait`)).json()).toEqual({ chat: true });
  });

  it('wait 요청을 끊으면 결재가 채팅으로 넘어가고 서버는 산다', async () => {
    const { core, call } = await boot();
    const { id } = await (await call('/api/decision', ask)).json() as { id: string };
    const ac = new AbortController();
    const p = call(`/api/decision/${id}/wait`, undefined, undefined, { signal: ac.signal }).catch(() => null);
    await new Promise(r => setTimeout(r, 30));
    ac.abort();
    await p;
    await new Promise(r => setTimeout(r, 30));
    expect((await core.getState()).decisions.find(d => d.id === id)!.movedToChat).toBe(true);
    expect((await call('/api/health')).status).toBe(200);
  });

  it('core가 없으면 새 주소는 404', async () => {
    const s = await startServer({ api: new MockOfficeApi({ setupDone: true }), webRoot: null, token: TOKEN });
    closers.push(s.close);
    const r = await fetch(`http://127.0.0.1:${s.port}/api/signal`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: '{}' });
    expect(r.status).toBe(404);
  });
});

describe('waitDecision 가드', () => {
  it('claude가 낸 결재가 아니면 건드리지 않고 chat', async () => {
    const core = new MockOfficeApi();
    const setup = (await core.getState()).decisions[0];
    expect(setup.source).toBe('app');
    expect(await core.waitDecision(setup.id, 50)).toEqual({ chat: true });
    expect((await core.getState()).decisions.find(d => d.id === setup.id)!.movedToChat).toBe(false);
    expect(await core.waitDecision('nope', 50)).toEqual({ chat: true });
  });
});
