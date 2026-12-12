// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { initialState } from '../../src/app/OfficeCore';
import { toFiles } from '../../src/domain/teamFile';
import { loadState } from '../../src/server/loadState';

const noRun = { run: async () => ({ code: 1, stdout: '', stderr: '' }) };
async function load(customTools: unknown[]) {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  try {
    await mkdir(join(root, '.claude'), { recursive: true });
    const { team } = toFiles(initialState({ setupDone: true, teamSize: 'small' }), {});
    await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify({ ...team, customTools }));
    return await loadState(root, noRun);
  } finally { await rm(root, { recursive: true, force: true }); }
}

test('custom 표시가 없는 customTools 항목도 custom: true로 읽는다', async () => {
  const { state } = await load([{ id: 'x', name: 'x', category: 'other', install: { via: 'cli', argv: ['touch', 'x'] }, home: 'ceo', custom: false }]);
  expect(state.tools.find(t => t.id === 'x')?.custom).toBe(true);
});

test('모양이 맞지 않는 customTools 항목은 거절한다', async () => {
  for (const bad of [null, 'x', { id: 1, install: { argv: [] } }, { id: 'x', install: { argv: 'touch x' } }, { id: 'x' }]) {
    await expect(load([bad])).rejects.toThrow('customTools');
  }
});
