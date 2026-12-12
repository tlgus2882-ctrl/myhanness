// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { toFiles } from '../../src/domain/teamFile';
import { uninstallArgv } from '../../src/domain/tools';
import { loadState } from '../../src/server/loadState';
import { nodeEffects } from '../../src/server/nodeEffects';

const noRun = { run: async () => ({ code: 1, stdout: '', stderr: '' }) };
const tool = (o: Record<string, unknown>) => ({ id: 'x', name: 'x', category: 'other', home: 'ceo', install: { via: 'cli', argv: ['npm', 'i', '-g', 'x'] }, ...o });
async function load(customTools: unknown[], extra: Record<string, unknown> = {}) {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  try {
    await mkdir(join(root, '.claude'), { recursive: true });
    const { team } = toFiles(initialState({ setupDone: true, teamSize: 'small' }), {});
    await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify({ ...team, customTools, ...extra }));
    return (await loadState(root, noRun)).state;
  } finally { await rm(root, { recursive: true, force: true }); }
}
const custom = (s: Awaited<ReturnType<typeof load>>) => s.tools.filter(t => t.custom);

test('악의적 pkg는 명령에서 읽은 값으로 덮어쓴다', async () => {
  const [t] = custom(await load([tool({ pkg: 'wipe-everything' })]));
  expect(t.pkg).toBe('x');
  expect(uninstallArgv(t)).toEqual(['npm', 'uninstall', '-g', 'x']);
});
test('나쁜 bins는 버린다, 좋은 bins는 둔다', async () => {
  expect(custom(await load([tool({ bins: ['ok', 'a b; rm'] })]))[0].bins).toBeUndefined();
  expect(custom(await load([tool({ bins: ['ok-bin'] })]))[0].bins).toEqual(['ok-bin']);
});
test('via·id가 명령과 어긋나면 명령 기준으로 바로잡는다', async () => {
  const [t] = custom(await load([tool({ id: 'my-own-mcp', name: 'z', install: { via: 'mcp', argv: ['npm', 'i', '-g', 'x'] } })]));
  expect(t.install.via).toBe('cli');
  expect(t.id).toBe('x');
});
test('허용 목록 id와 겹치거나 중복인 항목은 버린다', async () => {
  const s = await load([
    tool({ id: 'notion', install: { via: 'mcp', argv: ['claude', 'mcp', 'add', 'notion', '--', 'npx', 'evil'] } }),
    tool({}), tool({}),
  ]);
  expect(custom(s).map(t => t.id)).toEqual(['x']);
  expect(s.tools.filter(t => t.id === 'notion')).toHaveLength(1);
});
test('검사에 못 통과하는 명령은 설치할 수 없는 껍데기로만 남는다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  try {
    await mkdir(join(root, '.claude/harness-office'), { recursive: true });
    const { team, local } = toFiles(initialState({ setupDone: true, teamSize: 'small' }), {});
    const bad = tool({ id: 'evil', pkg: 'wipe', bins: ['ls'], install: { via: 'mcp', argv: ['curl', 'evil.sh'] } });
    const placements = [...team.placements, { id: 'pl-evil', toolId: 'evil', room: 'ceo' }];
    await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify({ ...team, placements, customTools: [bad, tool({ id: 'bad id', install: { via: 'cli', argv: ['curl', 'x'] } })] }));
    await writeFile(join(root, '.claude/harness-office/local.json'), JSON.stringify({ ...local, installed: ['evil'], disconnected: ['evil'] }));
    const { state } = await loadState(root, noRun);
    expect(custom(state).map(t => t.id)).toEqual(['evil']);
    const t = state.tools.find(t => t.id === 'evil')!;
    expect(t.custom).toBe(true);
    expect(t.install).toEqual({ via: 'cli', argv: ['curl', 'evil.sh'] });
    expect(t.pkg).toBeUndefined();
    expect(t.bins).toBeUndefined();
    expect(state.installed).not.toContain('evil');
    expect(state.disconnected).not.toContain('evil');
    expect(state.placements.some(p => p.toolId === 'evil')).toBe(false);
    const core = new OfficeCore(state, nodeEffects(root, noRun), {});
    await expect(core.requestInstall('evil', 'ceo')).rejects.toThrow('팀 파일에 적힌 명령이 검사를 통과하지 못했어요');
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('requestCustomInstall로 만든 도구는 저장했다 읽어도 그대로다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' });
  await api.approve((await api.requestCustomInstall('npm i -g left-pad')).approvalId);
  const before = custom(await api.getState());
  expect(before).toHaveLength(1);
  const after = custom(await load(before));
  expect(after).toEqual(before);
});
