import { expect, test, vi } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

const fx = (over: Partial<Effects> = {}): Effects => ({
  run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
  save: async () => {}, deliver: async () => {}, localIgnored: async () => true, ...over,
});

test('run이 실패하면 상태는 그대로, 승인은 버려진다', async () => {
  const api = new OfficeCore(initialState({ setupDone: true }), fx({ run: async () => { throw new Error('boom'); } }));
  const p = await api.requestInstall('slack');
  await expect(api.approve(p.approvalId)).rejects.toThrow('boom');
  expect((await api.getState()).installed).not.toContain('slack');
  await expect(api.approve(p.approvalId)).rejects.toThrow(/모르는 승인/);
});

test('이름을 모르는 끊긴 CLI 삭제는 run 전에 거절', async () => {
  const s = initialState({ setupDone: true });
  s.tools.push({ id: 'foo', name: 'foo', category: 'other', install: { via: 'cli', argv: ['brew', 'install', 'foo'] }, custom: true, pkg: 'foo', home: 'teamA', bins: [] });
  s.installed.push('foo'); s.disconnected.push('foo');
  const run = vi.fn(async () => {});
  const api = new OfficeCore(s, fx({ run }));
  const p = await api.requestDelete('foo');
  await expect(api.approve(p.approvalId)).rejects.toThrow(/실행 명령 이름/);
  expect(run).not.toHaveBeenCalled();
  expect((await api.getState()).installed).toContain('foo');
});
