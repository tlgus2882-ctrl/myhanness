import { expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

const make = () => {
  const st = { v: 'needsAuth' as 'needsAuth' | 'connected' };
  const fx: Effects = {
    run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
    save: async () => {}, deliver: async () => {}, localIgnored: async () => true, mcpStatus: async () => st.v,
  };
  const s = initialState({ setupDone: true });
  s.installed = s.installed.filter(i => i !== 'notion'); s.placements = s.placements.filter(p => p.toolId !== 'notion');
  return { st, core: new OfficeCore(s, fx) };
};

test('설치 직후 인증 필요면 needsAuth에 들고, 다시 확인하면 빠진다', async () => {
  const { st, core } = make();
  await core.approve((await core.requestInstall('notion')).approvalId);
  expect((await core.getState()).needsAuth).toContain('notion');
  st.v = 'connected';
  await core.recheckTool('notion');
  expect((await core.getState()).needsAuth).not.toContain('notion');
});

test('삭제하면 needsAuth에서 빠진다', async () => {
  const { core } = make();
  await core.approve((await core.requestInstall('notion')).approvalId);
  await core.approve((await core.requestDelete('notion')).approvalId);
  expect((await core.getState()).needsAuth).toEqual([]);
});

test('cli 도구는 다시 확인을 거절한다', async () => {
  await expect(make().core.recheckTool('github')).rejects.toThrow();
});
