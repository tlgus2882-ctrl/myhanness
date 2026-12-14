import { expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { installRisks } from '../../src/domain/installRisks';

const fx: Effects = {
  run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
  save: async () => {}, deliver: async () => {}, localIgnored: async () => true, installVersion: () => '9.9.9',
};
const core = (limit = true) => {
  const s = initialState({ setupDone: true });
  s.runtimes = s.runtimes.map(r => ({ ...r, limitTools: limit }));
  return new OfficeCore(s, fx);
};

test('직접 설치 미리보기 = 명령 + 위험 줄', async () => {
  const c = 'brew install owner/tap/pkg';
  expect((await core().requestCustomInstall(c)).preview).toEqual([c, ...installRisks(c.split(' '), 'cli')]);
});
test('허용 목록 MCP는 바뀌는 것과 받는 직원 줄', async () => {
  const c = core(), s = await c.getState();
  const names = s.staff.filter(e => s.runtimes.find(r => r.name === e.tool)?.limitTools).map(e => e.name);
  expect(names.length).toBeGreaterThan(0);
  const p = (await c.requestInstall('slack')).preview;
  expect(p.some(l => l.startsWith('바뀌는 것:'))).toBe(true);
  expect(p).toContain(`이 도구를 쓸 수 있게 되는 직원: ${names.join(', ')} (직원 창에서 뺄 수 있어요)`);
});
test('권한 제한 직원이 없으면 받는 직원 줄이 없다', async () => {
  const p = (await core(false).requestInstall('slack')).preview;
  expect(p.some(l => l.startsWith('바뀌는 것:'))).toBe(true);
  expect(p.some(l => l.startsWith('이 도구를 쓸 수 있게'))).toBe(false);
});
test('다른 이름 Context7은 CVE 버전이면 거절', async () => {
  await expect(core().requestCustomInstall('claude mcp add d -- npx -y @upstash/context7-mcp@2.1.2')).rejects.toThrow('CVE-2026-75130');
  await expect(core().requestCustomInstall('claude mcp add d -- npx -y @upstash/context7-mcp@4.9.8')).resolves.toBeDefined();
});
