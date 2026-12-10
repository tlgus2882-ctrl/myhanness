import { test, expect } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { ALLOWLIST } from '../../src/domain/allowlist';
import { assignRole, createTeam } from '../../src/domain/team';

test('팀 규모 카드의 직원 수는 실제 팀과 같다', async () => {
  const s = await new MockOfficeApi().getState();
  const cards = s.decisions[0].cards;
  for (const size of ['small', 'large'] as const) {
    expect(cards.find(c => c.id === size)!.detail).toContain(`직원 ${createTeam(size).employees.length}명`);
  }
});
test('도구 이름은 표시용 이름이다', () => {
  expect(ALLOWLIST.map(t => t.name)).toEqual(['GitHub', 'Vercel', 'Supabase', 'Notion', 'Slack', 'Context7', 'Serena']);
});
test('context7 설치 요청은 버전 확인 불가로 거부된다', async () => {
  await expect(new MockOfficeApi().requestInstall('context7')).rejects.toThrow(/버전/);
  await expect(new MockOfficeApi().requestInstall('github')).resolves.toBeDefined();
});
test('assignRole은 undefined 값을 무시한다', () => {
  const t = assignRole(createTeam('small'), 'worker-1', { model: 'opus', tool: undefined });
  const w = t.employees.find(e => e.id === 'worker-1')!;
  expect([w.model, w.tool]).toEqual(['opus', 'claude-code']);
  const t2 = assignRole(t, 'worker-1', { model: undefined });
  expect(t2.employees.find(e => e.id === 'worker-1')!.model).toBe('opus');
});
