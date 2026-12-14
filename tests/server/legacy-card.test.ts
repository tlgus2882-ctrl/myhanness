// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { loadState } from '../../src/server/loadState';

const noRun = { run: async () => ({ code: 1, stdout: '', stderr: '' }) };
async function load(text: string) {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  try {
    await mkdir(join(root, '.claude'), { recursive: true });
    await writeFile(join(root, '.claude/harness-team.json'), text);
    return await loadState(root, noRun);
  } finally { await rm(root, { recursive: true, force: true }); }
}

test('옛 팀 파일이면 안내 카드 하나', async () => {
  const { state } = await load(JSON.stringify({ teamSize: 'large' }));
  expect(state.decisions).toHaveLength(1);
  expect(state.decisions[0]).toMatchObject({ id: 'legacy-setup', question: '이전 하네스 설정(큰 구성)으로 시작 설정을 건너뛰었어요', legacySetup: true, source: 'app', risky: false });
  expect(state.decisions[0].cards.map(c => c.id)).toEqual(['keep', 'redo']);
});

test('새 모양 파일이면 카드 없음', async () => {
  const { state } = await load(JSON.stringify({ version: 1, teamSize: 'small', rooms: [], runtimes: [], displayLevel: 2, setupStep: null, setupAnswers: {}, placements: [], staff: [], customTools: [] }));
  expect(state.decisions.some(d => d.legacySetup)).toBe(false);
});
