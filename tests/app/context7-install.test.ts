import { expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import type { ToolEntry } from '../../src/domain/tools';
import { pinnedVersion } from '../../src/domain/pinnedVersion';

const mk = (withVersion: boolean, argvVersion?: string) => {
  const fx: Effects = {
    run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
    save: async () => {}, localIgnored: async () => true, deliver: async () => {},
    ...(withVersion ? { installVersion: (t: ToolEntry) => pinnedVersion(t.install.argv) } : {}),
  };
  const s = initialState({ setupDone: true });
  if (argvVersion) {
    const t = s.tools.find(x => x.id === 'context7')!;
    t.install.argv = t.install.argv.map(a => a.replace(/@4\.9\.8$/, `@${argvVersion}`));
  }
  return new OfficeCore(s, fx);
};

test('고정 버전을 읽으면 Context7 설치 확인이 뜬다', async () => {
  const p: any = await mk(true).requestInstall('context7');
  expect(JSON.stringify(p)).toContain('@upstash/context7-mcp@4.9.8');
});
test('취약 버전이 고정되어 있으면 거절', async () => {
  await expect(mk(true, '2.1.2').requestInstall('context7')).rejects.toThrow('CVE-2026-75130');
});
test('버전을 읽는 길이 없으면 거절', async () => {
  await expect(mk(false).requestInstall('context7')).rejects.toThrow('Context7 버전을 확인할 수 없어 설치하지 않습니다 (없음)');
});
