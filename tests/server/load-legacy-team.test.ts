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

test('하네스 v1.2의 옛 팀 파일({teamSize})은 그 규모로 설정이 끝난 상태로 읽는다', async () => {
  for (const size of ['small', 'large'] as const) {
    const { state } = await load(JSON.stringify({ teamSize: size }));
    expect(state.teamSize).toBe(size);
    expect(state.setupStep).toBeNull();
    expect(state.staff.some(e => e.role === 'coordinator')).toBe(true);
    expect(state.staff.length).toBeGreaterThan(1);
  }
});

test('version이 없고 teamSize도 이상하면 여전히 거절한다', async () => {
  await expect(load(JSON.stringify({ teamSize: 'huge' }))).rejects.toThrow('version');
  await expect(load(JSON.stringify({}))).rejects.toThrow('version');
});
