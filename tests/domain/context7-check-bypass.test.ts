import { expect, test } from 'vitest';
import { context7Check } from '../../src/domain/installRisks';

const a = (...rest: string[]) => ['claude', 'mcp', 'add', 'd', '--', 'npx', ...rest];
test('--package= 모양도 검사한다', () => {
  expect(context7Check(a('--package=@upstash/context7-mcp@2.1.2', 'context7-mcp')).ok).toBe(false);
  expect(context7Check(a('--package=@upstash/context7-mcp@4.9.8', 'context7-mcp'))).toEqual({ ok: true });
});
test('여러 개면 하나라도 실패하면 거절한다', () => {
  const r = context7Check(a('@upstash/context7-mcp@4.9.8', '@upstash/context7-mcp@2.1.2'));
  expect(r.ok).toBe(false);
  expect(!r.ok && r.reason).toContain('CVE-2026-75130');
});
