// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { addTrusted, readGeminiTrust, readTrusted, setGeminiTrust, trustPath } from '../../src/server/trustFile';

let dir: string, prev: string | undefined;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'gtrust-')); prev = process.env.HARNESS_OFFICE_TRUST; process.env.HARNESS_OFFICE_TRUST = join(dir, 'sub', 'trust.json'); });
afterEach(async () => { if (prev === undefined) delete process.env.HARNESS_OFFICE_TRUST; else process.env.HARNESS_OFFICE_TRUST = prev; await rm(dir, { recursive: true, force: true }); });
const rt = { name: 'G', argv: ['g'] };

test('기록 없음 → null, 쓰고 바꾸기', async () => {
  expect(await readGeminiTrust(dir)).toBeNull();
  await setGeminiTrust(dir, 'abc'); expect(await readGeminiTrust(dir)).toBe('abc');
  await setGeminiTrust(dir, 'def'); expect(await readGeminiTrust(dir)).toBe('def');
});
test('프로그램 승인과 지문은 서로 지운다 없다', async () => {
  await addTrusted(dir, rt); await setGeminiTrust(dir, 'abc');
  expect(await readTrusted(dir)).toEqual([rt]); expect(await readGeminiTrust(dir)).toBe('abc');
  await rm(trustPath());
  await setGeminiTrust(dir, 'abc'); await addTrusted(dir, rt);
  expect(await readTrusted(dir)).toEqual([rt]); expect(await readGeminiTrust(dir)).toBe('abc');
});
test('다른 프로젝트와 알 수 없는 키를 지킨다', async () => {
  await setGeminiTrust(dir, 'abc');
  const all = JSON.parse(await readFile(trustPath(), 'utf8'));
  all.extra = 1; all.projects['/other'] = { runtimes: [], gemini: { fingerprint: 'x' } };
  await writeFile(trustPath(), JSON.stringify(all));
  await setGeminiTrust(dir, 'def');
  const after = JSON.parse(await readFile(trustPath(), 'utf8'));
  expect(after.extra).toBe(1); expect(after.projects['/other'].gemini.fingerprint).toBe('x');
  expect(await readGeminiTrust(dir)).toBe('def');
});
