import { expect, it } from 'vitest';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

it('상태줄 usage 신호도 컨텍스트 받은 시각을 새로 한다', async () => {
  const core = new OfficeCore({ ...initialState({ setupDone: true }), contextAt: '2026-12-14T00:00:00.000Z' }, {} as never);
  core.signal({ kind: 'usage', fiveHour: 1, weekly: 2, context: 3 });
  const s = await core.getState();
  expect(s.contextAt).toBe(s.usageAt);
});
