// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { initialState } from '../../src/app/OfficeCore';
import { createStaff } from '../../src/domain/team';
import { toFiles } from '../../src/domain/teamFile';
import { loadState } from '../../src/server/loadState';

test('저장된 working: true는 재시작 뒤 지워진다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  try {
    const s = initialState({ setupDone: true });
    s.staff = createStaff('small').map(e => ({ ...e, working: true }));
    const { team } = toFiles(s, {});
    await mkdir(join(root, '.claude'), { recursive: true });
    await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify(team));
    const l = await loadState(root, { run: async () => ({ code: 1, stdout: '', stderr: '' }) });
    expect(l.state.staff.length).toBeGreaterThan(0);
    expect(l.state.staff.every(e => e.working === false)).toBe(true);
  } finally { await rm(root, { recursive: true, force: true }); }
});
