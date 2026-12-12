// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';

import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { toFiles } from '../../src/domain/teamFile';
import { loadState } from '../../src/server/loadState';
import { nodeEffects } from '../../src/server/nodeEffects';

test('로컬 파일이 있으면 loadState는 claude mcp get을 부르지 않고, 뒤에서 확인하면 needsAuth가 채워진다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  const gets: string[][] = [];
  const runner = { run: async (argv: string[]) => {
    if (argv[0] === 'claude') { gets.push(argv); return { code: 0, stdout: 'Status: ! Needs authentication', stderr: '' }; }
    return { code: 1, stdout: '', stderr: '' };
  } };
  try {
    await mkdir(join(root, '.claude/harness-office'), { recursive: true });
    const { team, local } = toFiles(initialState({ setupDone: true, teamSize: 'small' }), {});
    await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify(team));
    await writeFile(join(root, '.claude/harness-office/local.json'), JSON.stringify({ ...local, installed: ['notion'] }));
    const l = await loadState(root, runner);
    expect(gets).toEqual([]);
    expect(l.state.needsAuth).toEqual([]);
    expect(l.authCheck).toEqual(['notion']);
    const core = new OfficeCore(l.state, nodeEffects(root, runner), l.setupAnswers);
    await Promise.all(l.authCheck.map(id => core.recheckTool(id)));
    expect((await core.getState()).needsAuth).toEqual(['notion']);
  } finally { await rm(root, { recursive: true, force: true }); }
});
