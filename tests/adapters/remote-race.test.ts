// @vitest-environment node
import { expect, it } from 'vitest';
import { RemoteOfficeApi } from '../../src/adapters/remote/RemoteOfficeApi';
import { initialState } from '../../src/app/OfficeCore';

const A = { ...initialState({ setupDone: true }), progress: 1 }, B = { ...initialState({ setupDone: true }), progress: 2 };
// B를 보내고 열려 있는 스트림(다시 열기가 반복되지 않게)
const sse = (state: unknown) => new Response(new ReadableStream({ start: c => { c.enqueue(new TextEncoder().encode(`event: state\ndata: ${JSON.stringify(state)}\n\n`)); } }), { status: 200 });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

it('다시 열린 뒤 늦게 온 getState가 더 새 SSE 상태를 덮지 않는다', async () => {
  let opens = 0, releaseGet!: () => void;
  const f = (async (url: string) => {
    if (url.endsWith('/api/events')) return ++opens === 1 ? new Response('', { status: 200 }) : sse(B); // 첫 연결은 바로 끊긴다
    await new Promise<void>(r => { releaseGet = r; }); // getState 응답은 SSE 뒤로 미룬다
    return new Response(JSON.stringify({ ok: true, value: A }), { status: 200 });
  }) as unknown as typeof fetch;
  const api = new RemoteOfficeApi({ fetch: f, retryMs: 10 });
  const seen: unknown[] = [];
  const off = api.subscribe(s => seen.push(s.progress));
  await wait(100); // 두 번째 연결에서 B가 먼저 도착한다
  releaseGet(); await wait(20);
  expect(seen.at(-1)).toBe(2);
  off(); // 스트림은 abort로 닫힌다
});
