import { expect, test } from 'vitest';
import { ALLOWLIST } from '../../src/domain/allowlist';
import { assertWritable, checkInstall, mergeDeny } from '../../src/domain/guard';

test('deny는 추가만', () => {
  expect(mergeDeny(['A', 'B'], ['A', 'B', 'C'])).toEqual(['A', 'B', 'C']);
  expect(mergeDeny(['A', 'B'], ['C', 'A', 'C', 'B'])).toEqual(['A', 'B', 'C']);
  expect(() => mergeDeny(['A', 'B'], ['A'])).toThrow(/B/);
});
test.each([
  '.github/workflows/ci.yml', '.env', '.env.local', 'secrets/key.pem',
  './.env', 'a/../.env', 'x//.env', '.github\\workflows\\ci.yml', './secrets//key.pem',
])('%s 는 쓰기 금지', p => {
  expect(() => assertWritable(p)).toThrow();
});
test.each(['../x', 'a/../../x', '/etc/passwd', 'C:\\x'])('%s 는 프로젝트 밖이라 금지', p => {
  expect(() => assertWritable(p)).toThrow();
});
test.each(['.env.example', './.env.example', 'src/a.ts', 'a/../src/b.ts'])('%s 는 쓸 수 있다', p => {
  expect(() => assertWritable(p)).not.toThrow();
});
test('Context7 2.1.2 이하는 설치 거부', () => {
  const c7 = ALLOWLIST.find(x => x.id === 'context7')!;
  expect(checkInstall(c7, '2.1.2')).toEqual({ ok: false, reason: expect.stringContaining('CVE-2026-75130') });
  expect(checkInstall(c7, '2.0.9')).toMatchObject({ ok: false });
  expect(checkInstall(c7, '2.1.3')).toEqual({ ok: true });
  expect(checkInstall(c7, '2.10.0')).toEqual({ ok: true });
});
test('다른 도구는 항상 설치 가능', () => {
  expect(checkInstall(ALLOWLIST.find(x => x.id === 'github')!, '0.0.1')).toEqual({ ok: true });
});
