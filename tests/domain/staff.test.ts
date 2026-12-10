import { expect, test } from 'vitest';
import { DEFAULT_ROOMS } from '../../src/domain/rooms';
import { canMove, createStaff, removable, suggestRoom } from '../../src/domain/team';
import { DEFAULT_RUNTIMES, validateRuntime } from '../../src/domain/runtimes';

test('처음 직원에는 워커가 없고 각자 방이 있다', () => {
  const s = createStaff('large');
  expect(s.some(e => e.role === 'worker')).toBe(false);
  expect(Object.fromEntries(s.map(e => [e.id, e.home]))).toMatchObject({ coordinator: 'ceo', advisor: 'advice', 'reviewer-security': 'review', 'operator-b': 'teamB' });
  expect(s[0]).toMatchObject({ tool: 'Claude Code', model: 'Sonnet', at: 'ceo', activity: null, tools: [] });
});
test('역할에 맞는 방, 없으면 팀 방', () => {
  expect(suggestRoom('reviewer', DEFAULT_ROOMS)).toBe('review');
  expect(suggestRoom('reviewer', DEFAULT_ROOMS, new Set(['review']))).toBe('teamA');
});
test('코디네이터·워커는 옮기지도 내보내지도 않는다', () => {
  const s = [...createStaff('small'), { ...createStaff('small')[1], id: 'w1', role: 'worker' as const }];
  expect(s.filter(canMove).map(e => e.role)).not.toContain('coordinator');
  expect(removable(s).map(e => e.role)).toEqual(expect.not.arrayContaining(['coordinator', 'worker']));
});
test('다른 AI 추가 검사', () => {
  expect(validateRuntime({ name: 'Gemini CLI', cmd: 'gemini -p', signal: 'json', models: '' }, DEFAULT_RUNTIMES)).toMatchObject({ argv: ['gemini', '-p'], models: ['프로그램 기본값'] });
  expect(validateRuntime({ name: 'X', cmd: 'x; rm -rf', signal: 'text', models: '' }, DEFAULT_RUNTIMES)).toHaveProperty('error');
  expect(validateRuntime({ name: 'Codex', cmd: 'codex', signal: 'text', models: '' }, DEFAULT_RUNTIMES)).toHaveProperty('error');
});
