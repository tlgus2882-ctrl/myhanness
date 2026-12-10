import { expect, test } from 'vitest';
import { assignRole, createTeam, type Role } from '../../src/domain/team';

test('작은 구성은 코디네이터·워커·어드바이저·리뷰어', () => {
  const t = createTeam('small');
  expect([...new Set(t.employees.map(e => e.role))].sort()).toEqual(['advisor', 'coordinator', 'reviewer', 'worker']);
  expect(t.employees).toHaveLength(6);
});
test('큰 구성에만 오퍼레이터', () => {
  expect(createTeam('large').employees.some(e => e.role === 'operator')).toBe(true);
  expect(createTeam('small').employees.some(e => e.role === 'operator')).toBe(false);
});
test('기본 모델과 도구', () => {
  const by = (r: Role) => createTeam('large').employees.find(e => e.role === r)!;
  expect(by('worker').model).toBe('sonnet');
  expect(by('advisor').model).toBe('opus');
  expect(by('reviewer').model).toBe('sonnet');
  expect(by('coordinator').tool).toBe('claude-code');
});
test('역할 지정은 새 팀을 돌려주고 원본은 그대로', () => {
  const t = createTeam('small'); const w = t.employees.find(e => e.role === 'worker')!;
  const t2 = assignRole(t, w.id, { tool: 'codex', model: 'opus' });
  expect(t2.employees.find(e => e.id === w.id)).toMatchObject({ tool: 'codex', model: 'opus' });
  expect(w.tool).toBe('claude-code');
});
test('없는 직원 지정은 오류', () => expect(() => assignRole(createTeam('small'), 'nope', {})).toThrow());
test('큰 구성: 오퍼레이터 2·워커 3, 리뷰어 이름, id 유일', () => {
  const e = createTeam('large').employees;
  expect(e.filter(x => x.role === 'operator')).toHaveLength(2);
  expect(e.filter(x => x.role === 'worker')).toHaveLength(3);
  expect(e.filter(x => x.role === 'reviewer').map(x => x.name).sort()).toEqual(['디자이너 리뷰어', '보안 리뷰어']);
  expect(new Set(e.map(x => x.id)).size).toBe(e.length);
});
