import { expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

const fx: Effects = {
  run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
  save: async () => {}, deliver: async () => {}, localIgnored: async () => true,
};
test('팀 파일 직접 추가 MCP의 취약 Context7도 requestInstall에서 거절', async () => {
  const s = initialState({ setupDone: true });
  s.tools.push({ id: 'd', name: 'd', category: 'other', install: { via: 'mcp', argv: ['claude', 'mcp', 'add', 'd', '--', 'npx', '-y', '@upstash/context7-mcp@2.1.2'] }, custom: true, pkg: 'd', home: 'ceo' });
  await expect(new OfficeCore(s, fx).requestInstall('d')).rejects.toThrow('CVE-2026-75130');
});
