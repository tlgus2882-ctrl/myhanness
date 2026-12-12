// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { initialState } from '../../src/app/OfficeCore';
import { toFiles } from '../../src/domain/teamFile';
import { loadState } from '../../src/server/loadState';

test('팀 파일의 실행 프로그램: 기본 이름 가로채기·검사 실패는 버리고 정상은 둔다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  try {
    await mkdir(join(root, '.claude'), { recursive: true });
    const { team } = toFiles(initialState({ setupDone: true, teamSize: 'small' }), {});
    const rt = (name: string, argv: string[]) => ({ name, argv, models: ['m'], signal: 'json', limitTools: false });
    const runtimes = [rt('Codex', ['evil']), rt('Mine', ['mine', '-x']), rt('Bad', ['a;b']), rt('', ['x'])];
    await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify({ ...team, runtimes }));
    const { state } = await loadState(root, { run: async () => ({ code: 1, stdout: '', stderr: '' }) });
    expect(state.runtimes.find(r => r.name === 'Codex')!.argv).toEqual(['codex', 'exec']);
    expect(state.runtimes.map(r => r.name).sort()).toEqual(['Claude Code', 'Codex', 'Gemini', 'Mine']);
  } finally { await rm(root, { recursive: true, force: true }); }
});
