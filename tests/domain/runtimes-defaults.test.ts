import { expect, test } from 'vitest';
import { DEFAULT_RUNTIMES, withDefaultRuntimes } from '../../src/domain/runtimes';

test('Gemini가 기본 목록에 있다', () => {
  expect(DEFAULT_RUNTIMES.map(r => r.name)).toEqual(['Claude Code', 'Codex', 'Gemini']);
});
test('저장된 목록에 없는 기본만 뒤에 붙인다', () => {
  const mine = { name: 'My', argv: ['my'], models: ['x'], signal: 'text' as const, limitTools: false };
  const r = withDefaultRuntimes([DEFAULT_RUNTIMES[0], mine]);
  expect(r.map(x => x.name)).toEqual(['Claude Code', 'My', 'Codex', 'Gemini']);
  expect(withDefaultRuntimes(DEFAULT_RUNTIMES)).toEqual(DEFAULT_RUNTIMES);
});
