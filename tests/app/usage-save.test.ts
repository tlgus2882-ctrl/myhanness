import { expect, it, vi } from 'vitest';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import type { Effects } from '../../src/app/effects';

const make = (saveUsage: Effects['saveUsage']) => {
  const fx: Effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, save: async () => {}, deliver: async () => {}, localIgnored: async () => true, saveUsage };
  return new OfficeCore(initialState({ setupDone: true }), fx);
};
const u = (n: number) => ({ kind: 'usage' as const, fiveHour: n, weekly: 1, context: 2 });

it('신호에 at을 채우고 값이 바뀔 때만 저장', async () => {
  const saveUsage = vi.fn(async () => {});
  const c = make(saveUsage);
  c.signal(u(10));
  expect((await c.getState()).usage.at).toMatch(/^\d{4}-/);
  expect(saveUsage).toHaveBeenCalledTimes(1);
  c.signal(u(10));
  expect(saveUsage).toHaveBeenCalledTimes(1);
  c.signal(u(11));
  expect(saveUsage).toHaveBeenCalledTimes(2);
});
it('저장이 실패해도 계기판은 갱신', async () => {
  const c = make(async () => { throw new Error('x'); });
  c.signal(u(10));
  await Promise.resolve(); await Promise.resolve();
  expect((await c.getState()).usage.fiveHour).toBe(10);
  expect((await c.getState()).log.some(e => e.text.includes('사용량을 저장하지 못했어요'))).toBe(true);
});
