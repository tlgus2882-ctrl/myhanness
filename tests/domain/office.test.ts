import { expect, test } from 'vitest';
import { furnitureFor, roomsFor, type ToolEntry } from '../../src/domain/office';
import { ALLOWLIST } from '../../src/domain/allowlist';

const t = (id: string, category: ToolEntry['category']): ToolEntry => ({ id, name: id, category, install: { via: 'cli', argv: [] } });
test.each([
  ['notion', 'docs', 'cabinet', 'ceo'], ['slack', 'chat', 'phone', 'ceo'], ['github', 'code', 'board', 'team-a'],
  ['vercel', 'deploy', 'rack', 'server'], ['supabase', 'db', 'vault', 'data'],
])('%s → %s 가구, %s 방', (id, cat, kind, room) => {
  expect(furnitureFor(t(id, cat as any), true)).toMatchObject({ kind, room });
});
test('모르는 도구는 대표실의 상자', () => expect(furnitureFor(t('zzz', 'other'), true)).toMatchObject({ kind: 'box', room: 'ceo' }));
test('연결 안 된 도구는 창고', () => expect(furnitureFor(t('notion', 'docs'), false).room).toBe('warehouse'));
test('작은 구성엔 B팀 방이 없다', () => {
  expect(roomsFor('small')).not.toContain('team-b');
  expect(roomsFor('large')).toEqual(expect.arrayContaining(['team-a', 'team-b', 'server', 'data', 'warehouse']));
});
test('허용 목록은 CLI가 있으면 CLI 설치', () => {
  const gh = ALLOWLIST.find(x => x.id === 'github')!;
  expect(gh.install.via).toBe('cli');
});
test('MCP 항목은 모두 --scope local', () => {
  for (const x of ALLOWLIST.filter(x => x.install.via === 'mcp')) expect(x.install.argv).toContain('--scope');
});
