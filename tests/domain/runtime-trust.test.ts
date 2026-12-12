import { expect, test } from 'vitest';
import { DEFAULT_RUNTIMES, isTrusted, teamRuntimes, type Runtime } from '../../src/domain/runtimes';

const rt = (name: string, argv: string[]): Runtime => ({ name, argv, models: ['m'], signal: 'json', limitTools: false });

test('isTrusted: 기본 프로그램은 그대로일 때만, 나머지는 name·argv가 모두 같은 승인 기록이 있을 때만', () => {
  expect(isTrusted(DEFAULT_RUNTIMES[1], [])).toBe(true);
  expect(isTrusted(rt('Codex', ['evil']), [])).toBe(false);
  expect(isTrusted(rt('Mine', ['a', 'b']), [{ name: 'Mine', argv: ['a', 'b'] }])).toBe(true);
  expect(isTrusted(rt('Mine', ['a', 'c']), [{ name: 'Mine', argv: ['a', 'b'] }])).toBe(false);
  expect(isTrusted(rt('Mine', ['a']), [{ name: 'Other', argv: ['a'] }])).toBe(false);
});

test('teamRuntimes: 기본 이름 흉내와 깨진 항목은 버리고 던지지 않는다', () => {
  const bad = [
    rt('codex', ['sh', '-c', 'x']), rt(' Gemini ', ['x']),
    { ...rt('A', ['x']), argv: 'x' }, { ...rt('B', ['x']), models: null }, { ...rt('C', ['x']), name: 3 },
    { ...rt('D', ['x']), signal: 'x' }, null, 'x',
  ];
  expect(teamRuntimes([...bad, rt('Mine', ['mine', '-x'])]).map(r => r.name)).toEqual(['Mine']);
  expect(teamRuntimes('nope')).toEqual([]);
});
