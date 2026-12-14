import { expect, it, vi } from 'vitest';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { parseSignal } from '../../src/domain/signals';

it('context 신호 모양', () => {
  expect(parseSignal({ kind: 'context', context: 26 })).toEqual({ kind: 'context', context: 26 });
  for (const c of [101, -1, '5', null, undefined]) expect(parseSignal({ kind: 'context', context: c })).toBeNull();
});
it('context 신호는 컨텍스트만 바꾸고 한도 값과 받은 시각은 그대로 둔다', async () => {
  const saveUsage = vi.fn(async () => {});
  const core = new OfficeCore({ ...initialState({ setupDone: true }), usage: { fiveHour: 20, weekly: 22, context: 13 }, usageAt: '2026-12-14T07:48:40.000Z' }, { saveUsage } as never);
  core.signal({ kind: 'context', context: 26 });
  const s = await core.getState();
  expect(s.usage).toEqual({ fiveHour: 20, weekly: 22, context: 26 });
  expect(s.usageAt).toBe('2026-12-14T07:48:40.000Z');
  expect(typeof s.contextAt).toBe('string');
  expect(saveUsage).toHaveBeenCalledWith({ fiveHour: 20, weekly: 22, context: 26 }, '2026-12-14T07:48:40.000Z');
  core.signal({ kind: 'context', context: 26 });
  expect(saveUsage).toHaveBeenCalledTimes(1);
});
