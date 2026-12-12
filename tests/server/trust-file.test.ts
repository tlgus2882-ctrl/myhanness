// @vitest-environment node
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { addTrusted, readTrusted, trustPath } from '../../src/server/trustFile';

let dir: string, prev: string | undefined;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'trust-')); prev = process.env.HARNESS_OFFICE_TRUST; process.env.HARNESS_OFFICE_TRUST = join(dir, 'sub', 'trust.json'); });
afterEach(async () => { if (prev === undefined) delete process.env.HARNESS_OFFICE_TRUST; else process.env.HARNESS_OFFICE_TRUST = prev; await rm(dir, { recursive: true, force: true }); });

test('없는 파일·깨진 JSON은 빈 기록', async () => {
  expect(trustPath()).toBe(join(dir, 'sub', 'trust.json'));
  expect(await readTrusted(dir)).toEqual([]);
  await addTrusted(dir, { name: 'A', argv: ['a'] });
  await writeFile(trustPath(), '{broken');
  expect(await readTrusted(dir)).toEqual([]);
});

test('addTrusted는 다른 프로젝트 항목과 알 수 없는 키를 지키고 같은 항목을 두 번 더하지 않는다', async () => {
  const a = await mkdtemp(join(dir, 'a-')), b = await mkdtemp(join(dir, 'b-'));
  await addTrusted(a, { name: 'A', argv: ['a', '1'] });
  const raw = JSON.parse(await readFile(trustPath(), 'utf8'));
  await writeFile(trustPath(), JSON.stringify({ ...raw, future: { x: 1 } }));
  await addTrusted(b, { name: 'B', argv: ['b'] });
  await addTrusted(b, { name: 'B', argv: ['b'] });
  expect(await readTrusted(a)).toEqual([{ name: 'A', argv: ['a', '1'] }]);
  expect(await readTrusted(b)).toEqual([{ name: 'B', argv: ['b'] }]);
  const out = JSON.parse(await readFile(trustPath(), 'utf8'));
  expect(out.future).toEqual({ x: 1 });
  expect(Object.keys(out.projects)).toContain(await realpath(a));
});
