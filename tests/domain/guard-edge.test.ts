import { expect, test } from 'vitest';
import { ALLOWLIST } from '../../src/domain/allowlist';
import { assertWritable, checkInstall } from '../../src/domain/guard';

const c7 = ALLOWLIST.find(x => x.id === 'context7')!;

test.each([
  '.envrc', '.env-prod', '.env_bak', '.env/token', 'a/.env.local/x', '.ENV',
  '.GitHub/Workflows/x', '.github//workflows/x', '.github/./workflows/x',
  '.env.example/../.env', 'secrets',
])('%s 는 쓰기 금지', p => {
  expect(() => assertWritable(p)).toThrow();
});
test.each(['.env.example', 'docs/.env.example', 'docs/.ENV.EXAMPLE'])('%s 는 쓸 수 있다', p => {
  expect(() => assertWritable(p)).not.toThrow();
});
test.each([undefined, '', 'abc'])('context7 버전 %j 는 확인 불가라 거부', v => {
  const r = checkInstall(c7, v);
  expect(r.ok).toBe(false);
});
test.each(['v2.1.2', 'V2.1.2', '2.1', '2.1.2-rc1'])('context7 %s 는 CVE 거부', v => {
  expect(checkInstall(c7, v)).toEqual({ ok: false, reason: expect.stringContaining('CVE-2026-75130') });
});
test.each(['v2.1.3', '2.1.3-rc1', '2.1.3+build5'])('context7 %s 는 허용', v => {
  expect(checkInstall(c7, v)).toEqual({ ok: true });
});
test('다른 도구는 버전 없이도 허용', () => {
  expect(checkInstall(ALLOWLIST.find(x => x.id === 'github')!)).toEqual({ ok: true });
});
