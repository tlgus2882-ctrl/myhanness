import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

const cards = [{ id: 'a', label: '가' }, { id: 'b', label: '나' }];
const ask = { question: '진행할까요?', cards, risky: false };
const mk = () => {
  const deliver = vi.fn(async (_t: string, _i: string) => {});
  const fx: Effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, save: async () => {}, deliver, localIgnored: async () => true };
  return { core: new OfficeCore(initialState({ setupDone: true }), fx), deliver };
};
const decs = async (c: OfficeCore) => (await c.getState()).decisions;
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

test('askDecision은 결재를 붙이고, 카드 수가 틀리면 throw하고 상태는 그대로', async () => {
  const { core } = mk();
  const id = core.askDecision(ask);
  expect((await decs(core)).at(-1)).toMatchObject({ id, source: 'claude', question: '진행할까요?' });
  const n = (await decs(core)).length;
  const five = Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, label: `${i}` }));
  expect(() => core.askDecision({ ...ask, cards: five })).toThrow('카드는 2~4장이어야 합니다(열린 질문은 0장)');
  expect((await decs(core)).length).toBe(n);
});

test('기다리는 중 카드·글 답은 호출로 돌아가고 결재는 빠진다', async () => {
  const { core } = mk();
  const id = core.askDecision(ask);
  const p = core.waitDecision(id, 180000);
  await core.answer(id, 'a');
  expect(await p).toEqual({ answer: '사용자가 고른 카드: 가 (id: a)' });
  expect((await decs(core)).some(d => d.id === id)).toBe(false);
  const id2 = core.askDecision({ question: 'q', cards: [], risky: false, open: true });
  const p2 = core.waitDecision(id2, 180000);
  await core.answerText(id2, ' 직접 ');
  expect(await p2).toEqual({ answer: '사용자가 직접 적은 답: 직접' });
});

test('시간이 지나면 chat이 되고, 늦은 답은 받은 편지함으로 간다', async () => {
  const { core, deliver } = mk();
  const id = core.askDecision(ask);
  const p = core.waitDecision(id, 180000);
  await vi.advanceTimersByTimeAsync(180000);
  expect(await p).toEqual({ chat: true });
  expect((await decs(core)).find(d => d.id === id)?.movedToChat).toBe(true);
  expect(await core.answer(id, 'b')).toEqual({ accepted: true });
  expect(deliver.mock.calls[0][0]).toBe('결재 "진행할까요?"의 답: 나');
  expect((await decs(core)).some(d => d.id === id)).toBe(false);
});

test('abort도 chat이 되고 늦은 글 답은 받은 편지함으로 간다', async () => {
  const { core, deliver } = mk();
  const id = core.askDecision(ask);
  const ac = new AbortController();
  const p = core.waitDecision(id, 180000, ac.signal);
  ac.abort();
  expect(await p).toEqual({ chat: true });
  expect((await decs(core)).find(d => d.id === id)?.movedToChat).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
  const id2 = core.askDecision({ question: 'q', cards: [], risky: false, open: true });
  await core.answerText(id2, '네');
  expect(deliver.mock.calls[0][0]).toBe('결재 "q"의 답: 네');
});

test('기다리는 호출이 없으면 받은 편지함, 모르는 id와 두 번째 대기는 바로 chat', async () => {
  const { core, deliver } = mk();
  const id = core.askDecision(ask);
  await core.answer(id, 'a');
  expect(deliver.mock.calls[0][0]).toBe('결재 "진행할까요?"의 답: 가');
  expect(await core.waitDecision('nope', 1000)).toEqual({ chat: true });
  const id2 = core.askDecision(ask);
  const p = core.waitDecision(id2, 1000);
  expect(await core.waitDecision(id2, 1000)).toEqual({ chat: true });
  await core.answer(id2, 'a');
  expect(await p).toMatchObject({ answer: expect.any(String) });
  expect(vi.getTimerCount()).toBe(0);
});
