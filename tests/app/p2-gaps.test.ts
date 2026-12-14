import { expect, test, vi } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

test('콘솔 구독을 해제하면 새 줄이 오지 않는다', async () => {
  const fx: Effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, save: async () => {}, deliver: async () => {}, localIgnored: async () => true };
  const core = new OfficeCore(initialState({ setupDone: true }), fx);
  const fn = vi.fn();
  const off = core.watchConsole('coordinator', fn);
  core.signal({ kind: 'hook', event: 'PreToolUse', session: 's1', tool: 'Edit', input: { file_path: '/x/a.ts' } });
  const before = fn.mock.calls.length;
  expect(before).toBeGreaterThan(0); // 구독 중에는 온다
  off();
  core.signal({ kind: 'hook', event: 'PreToolUse', session: 's1', tool: 'Edit', input: { file_path: '/x/b.ts' } });
  expect(fn.mock.calls.length).toBe(before);
});
