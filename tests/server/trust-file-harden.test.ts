// @vitest-environment node
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { addTrusted, readTrusted, trustPath } from '../../src/server/trustFile';

let dir: string, prev: string | undefined;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'trust-h-')); prev = process.env.HARNESS_OFFICE_TRUST; process.env.HARNESS_OFFICE_TRUST = join(dir, 'trust.json'); });
afterEach(async () => { if (prev === undefined) delete process.env.HARNESS_OFFICE_TRUST; else process.env.HARNESS_OFFICE_TRUST = prev; await chmod(join(dir, 'ro'), 0o700).catch(() => {}); await rm(dir, { recursive: true, force: true }); });
const t = { name: 'M', argv: ['m'] };
let root: string; // 승인 파일 경로 밖의 프로젝트 폴더
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'trust-root-')); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

test('쓸 수 없는 폴더면 한국어 오류로 던지고 승인은 남지 않는다', async () => {
  await mkdir(join(dir, 'ro')); await chmod(join(dir, 'ro'), 0o500);
  const p = join(dir, 'ro', 'sub', 'trust.json');
  process.env.HARNESS_OFFICE_TRUST = p;
  await expect(addTrusted(root, t)).rejects.toThrow(`이 컴퓨터에 승인 기록을 쓰지 못했어요(${p}). 폴더 권한을 확인해 주세요`);
  expect(await readTrusted(root)).toEqual([]);
});
test('일반 파일 밑 경로도 같은 오류', async () => {
  await writeFile(join(dir, 'file'), 'x');
  process.env.HARNESS_OFFICE_TRUST = join(dir, 'file', 'trust.json');
  await expect(addTrusted(root, t)).rejects.toThrow('이 컴퓨터에 승인 기록을 쓰지 못했어요');
});
test('상대 경로 환경변수는 무시하고 기본 경로를 쓴다', () => {
  process.env.HARNESS_OFFICE_TRUST = 'rel/trust.json';
  expect(trustPath()).toMatch(/\.harness-office[\\/]trust\.json$/);
});
test('깨진 승인 파일은 덮어쓰기 전에 .broken-<시각>으로 옮긴다', async () => {
  const p = join(dir, 'trust.json');
  await writeFile(p, '{not json');
  await addTrusted(root, t);
  const names = await readdir(dir);
  const broken = names.find(n => /^trust\.json\.broken-\d+$/.test(n));
  expect(broken).toBeTruthy();
  expect(await readFile(join(dir, broken!), 'utf8')).toBe('{not json');
  expect(await readTrusted(root)).toEqual([t]);
});
