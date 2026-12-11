// @vitest-environment node
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { toFiles } from '../../src/domain/teamFile';
import { loadState } from '../../src/server/loadState';
import { nodeEffects } from '../../src/server/nodeEffects';
import type { Runner } from '../../src/server/runner';

type Out = { code: number; stdout?: string; stderr?: string };
class FakeRunner implements Runner {
  calls: string[] = [];
  constructor(public table: Record<string, Out> = {}) {}
  async run(argv: string[]) {
    const k = argv.join(' '); this.calls.push(k);
    const o = this.table[k] ?? { code: 0 };
    return { code: o.code, stdout: o.stdout ?? '', stderr: o.stderr ?? '' };
  }
}

const roots: string[] = [], cores: OfficeCore[] = [];
afterEach(async () => { for (const c of cores.splice(0)) await c.flush(); for (const r of roots.splice(0)) await rm(r, { recursive: true, force: true }); });

async function project(table: Record<string, Out> = {}, installed = ['github'], files: Record<string, string> = {}) {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  roots.push(root);
  const { team, local } = toFiles({ ...initialState({ setupDone: true }), installed }, {});
  const all: Record<string, string> = {
    '.claude/harness-team.json': JSON.stringify(team), '.claude/harness-office/local.json': JSON.stringify(local), ...files,
  };
  for (const [rel, text] of Object.entries(all)) {
    await mkdir(join(root, rel, '..'), { recursive: true });
    await writeFile(join(root, rel), text);
  }
  const runner = new FakeRunner(table);
  const open = async () => { const l = await loadState(root, runner); const c = new OfficeCore(l.state, nodeEffects(root, runner), l.setupAnswers); cores.push(c); return c; };
  return { root, runner, open, api: await open(), read: (rel: string) => readFile(join(root, rel), 'utf8') };
}
const exists = (p: string) => access(p).then(() => true, () => false);
const SETTINGS = '.claude/settings.local.json';

describe('NodeEffects', () => {
  it('설치 실패면 도구가 설치됨이 되지 않고 이유를 알린다', async () => {
    const { api } = await project({ 'brew install ripgrep': { code: 1, stderr: 'boom' } });
    const p = await api.requestCustomInstall('brew install ripgrep');
    const err = await api.approve(p.approvalId).catch(e => e as Error);
    expect((err as Error).message).toContain('종료 코드 1');
    expect((err as Error).message).toContain('boom');
    expect((await api.getState()).installed).not.toContain('ripgrep');
  });

  it('npm 패키지의 bin 키로 명령 이름을 알아낸다', async () => {
    const { api } = await project({ 'npm view @anthropic-ai/claude-code bin --json': { code: 0, stdout: '{"claude":"cli.js"}' } });
    await api.approve((await api.requestCustomInstall('npm i -g @anthropic-ai/claude-code')).approvalId);
    expect((await api.getState()).tools.find(t => t.pkg === '@anthropic-ai/claude-code')?.bins).toEqual(['claude']);
    const p = await api.requestDisconnect((await api.getState()).tools.find(t => t.pkg === '@anthropic-ai/claude-code')!.id);
    expect(p.preview.join('\n')).toContain('Bash(claude *)');
  });

  it('brew와 pipx 결과에서도 이름을 읽는다', async () => {
    const { api } = await project({
      'brew list --formula ripgrep': { code: 0, stdout: '/opt/homebrew/Cellar/ripgrep/14/bin/rg\n/opt/homebrew/Cellar/ripgrep/14/share/doc\n' },
      'pipx list --json': { code: 0, stdout: JSON.stringify({ venvs: { black: { metadata: { main_package: { apps: ['black', 'bad name!'] } } } } }) },
    });
    await api.approve((await api.requestCustomInstall('brew install ripgrep')).approvalId);
    await api.approve((await api.requestCustomInstall('pipx install black')).approvalId);
    const tools = (await api.getState()).tools;
    expect(tools.find(t => t.id === 'ripgrep')?.bins).toEqual(['rg']);
    expect(tools.find(t => t.id === 'black')?.bins).toEqual(['black']);
  });

  it('이름을 못 알아내면 끊기를 거절한다', async () => {
    const { api } = await project({ 'brew list --formula ripgrep': { code: 1 } });
    await api.approve((await api.requestCustomInstall('brew install ripgrep')).approvalId);
    expect((await api.getState()).tools.find(t => t.id === 'ripgrep')?.bins).toEqual([]);
    await expect(api.requestDisconnect('ripgrep')).rejects.toThrow('실행 명령 이름을 몰라 연결을 끊을 수 없어요');
  });

  it('끊기·다시 연결은 settings.local.json만 바꾸고 다른 키를 지킨다', async () => {
    const first = { permissions: { allow: ['Read'], deny: ['Bash(rm *)'] }, x: 1 };
    const { api, read, root } = await project({}, ['github'], { [SETTINGS]: JSON.stringify(first) });
    await api.approve((await api.requestDisconnect('github')).approvalId);
    expect(JSON.parse(await read(SETTINGS)).permissions.deny).toEqual(['Bash(rm *)', 'Bash(gh *)']);
    await api.approve((await api.requestReconnect('github')).approvalId);
    expect(JSON.parse(await read(SETTINGS))).toEqual(first);
    expect(await exists(join(root, '.claude/settings.json'))).toBe(false);
  });

  it('깨진 settings.local.json은 그대로 두고 거절', async () => {
    const { api, read } = await project({}, ['github'], { [SETTINGS]: '{oops' });
    await expect(api.approve((await api.requestDisconnect('github')).approvalId)).rejects.toThrow();
    expect(await read(SETTINGS)).toBe('{oops');
  });

  it('직원 추가는 에이전트 파일을, 내보내기는 삭제를', async () => {
    const { api, root, read } = await project();
    await api.approve((await api.requestAddEmployee({ role: 'reviewer', name: '새 직원', tool: 'Claude Code', model: 'Sonnet', room: 'teamA' })).approvalId);
    const e = (await api.getState()).staff.find(x => x.name === '새 직원')!;
    expect(await read(`.claude/agents/${e.id}.md`)).toContain(`name: ${e.id}`);
    await api.approve((await api.requestRemoveEmployees([e.id])).approvalId);
    expect(await exists(join(root, `.claude/agents/${e.id}.md`))).toBe(false);
  });

  it('상태 변경은 팀 파일과 local.json에 저장되고 다시 읽힌다', async () => {
    const { api, open } = await project();
    const id = await api.addRoom({ name: '새 방', kind: 'general', row: 0 });
    await api.flush();
    expect((await (await open()).getState()).rooms.some(r => r.id === id)).toBe(true);
  });

  it('깨진 팀 파일이면 loadState가 거절', async () => {
    const { root, runner } = await project();
    await writeFile(join(root, '.claude/harness-team.json'), '{oops');
    await expect(loadState(root, runner)).rejects.toThrow(/harness-team\.json/);
  });

  it('팀 파일이 없으면 시작 설정 전 상태에서 시작하고 installed는 이 컴퓨터에서 알아낸다', async () => {
    const root = await mkdtemp(join(tmpdir(), 'office-')); roots.push(root);
    const runner = new FakeRunner({ 'which gh': { code: 1 }, 'claude mcp get notion': { code: 0 } });
    const { state } = await loadState(root, runner);
    expect(state.setupStep).toBe(0);
    expect(state.usage).toEqual({ fiveHour: null, weekly: null, context: null });
    expect(state.installed).toContain('notion');
    expect(state.installed).not.toContain('github');
    expect(state.placements.every(p => state.installed.includes(p.toolId))).toBe(true);
  });

  it('MCP를 설치하면 리뷰어 에이전트 파일에 mcp__<id>가 생긴다', async () => {
    const { api, read } = await project();
    await api.approve((await api.requestInstall('slack')).approvalId);
    expect(await read('.claude/agents/reviewer-security.md')).toContain('mcp__slack');
  });

  it('Codex로 바꾼 직원은 에이전트 파일이 지워진다', async () => {
    const { api, root } = await project();
    await api.approve((await api.requestInstall('slack')).approvalId);
    await api.assignRole('reviewer-security', { tool: 'Codex' });
    expect(await exists(join(root, '.claude/agents/reviewer-security.md'))).toBe(false);
  });

  it('끊긴 도구를 삭제하면 settings.local.json의 그 규칙도 빠진다', async () => {
    const { api, read } = await project();
    await api.approve((await api.requestDisconnect('github')).approvalId);
    await api.approve((await api.requestDelete('github')).approvalId);
    expect(JSON.parse(await read(SETTINGS)).permissions.deny).toEqual([]);
  });

  it('연달아 바뀌어도 마지막 상태가 저장된다', async () => {
    const { api, read } = await project();
    const ps = [await api.requestInstall('slack'), await api.requestInstall('serena'), await api.requestInstall('notion')];
    await Promise.all(ps.map(p => api.approve(p.approvalId)));
    await api.flush();
    expect(JSON.parse(await read('.claude/harness-office/local.json')).installed).toEqual((await api.getState()).installed);
  });

  it('gitignore에 없는 settings.local.json이면 끊기 미리보기에 경고', async () => {
    const { api } = await project({ 'git check-ignore -q .claude/settings.local.json': { code: 1 } });
    expect((await api.requestDisconnect('github')).warn).toContain('.gitignore에 없어요');
  });

  it('쓰기 금지 경로와 줄바꿈 있는 편지는 안전하게 처리된다', async () => {
    const { api, read, root } = await project();
    await api.sendToCoordinator('안녕\n하세요');
    await api.flush();
    expect(await read('.claude/harness-office/inbox.txt')).toBe('안녕 하세요\n');
    expect((await readdir(join(root, '.claude'))).some(n => n.endsWith('.tmp'))).toBe(false);
  });
});
