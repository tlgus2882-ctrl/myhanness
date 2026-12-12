// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { loadState } from '../../src/server/loadState';

test('첫 열기: 설치된 MCP마다 claude mcp get은 한 번, 제한 시간이 붙는다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  const calls: { argv: string[]; timeoutMs?: number }[] = [];
  try {
    const { state } = await loadState(root, { run: async (argv, o) => {
      calls.push({ argv, timeoutMs: o.timeoutMs });
      return argv[0] === 'claude' ? { code: 0, stdout: 'Status: ! Needs authentication', stderr: '' } : { code: 1, stdout: '', stderr: '' };
    } });
    const gets = calls.filter(c => c.argv[0] === 'claude');
    const ids = gets.map(c => c.argv[3]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('notion');
    expect(state.needsAuth).toContain('notion');
    for (const c of gets) expect(c.timeoutMs).toBeLessThanOrEqual(10000);
  } finally { await rm(root, { recursive: true, force: true }); }
});
