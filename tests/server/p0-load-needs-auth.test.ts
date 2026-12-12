// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { loadState } from '../../src/server/loadState';

const load = async (res: { code: number; stdout: string; stderr: string }) => {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  try { return (await loadState(root, { run: async argv => (argv[0] === 'claude' ? res : { code: 1, stdout: '', stderr: '' }) })).state; }
  finally { await rm(root, { recursive: true, force: true }); }
};

test('Needs authentication이면 needsAuth에 넣는다', async () => {
  const s = await load({ code: 0, stdout: '  Status: ! Needs authentication\n', stderr: '' });
  expect(s.needsAuth).toContain('notion');
});
test.each([[{ code: 1, stdout: '', stderr: 'x' }], [{ code: 0, stdout: '', stderr: '' }]])('실패·빈 출력이면 넣지 않는다', async res => {
  expect((await load(res)).needsAuth).toEqual([]);
});
