// @vitest-environment node
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { addTrusted } from '../../src/server/trustFile';

let dir: string, prev: string | undefined;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'trust-')); prev = process.env.HARNESS_OFFICE_TRUST; process.env.HARNESS_OFFICE_TRUST = join(dir, 'trust.json'); });
afterEach(async () => { if (prev === undefined) delete process.env.HARNESS_OFFICE_TRUST; else process.env.HARNESS_OFFICE_TRUST = prev; await rm(dir, { recursive: true, force: true }); });

test('동시에 여러 번 더해도 파일이 깨지지 않고 다른 프로젝트 항목과 임시 파일이 남지 않는다', async () => {
  const path = process.env.HARNESS_OFFICE_TRUST!;
  await writeFile(path, JSON.stringify({ version: 1, projects: { '/other': { runtimes: [{ name: 'O', argv: ['o'] }] } } }));
  await Promise.all(Array.from({ length: 10 }, (_, i) => addTrusted(dir, { name: `R${i}`, argv: [`r${i}`] })));
  const out = JSON.parse(await readFile(path, 'utf8'));
  expect(out.projects['/other'].runtimes).toEqual([{ name: 'O', argv: ['o'] }]);
  expect((await readdir(dir)).filter(f => f.endsWith('.tmp'))).toEqual([]);
});
