// @vitest-environment node
import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { toFiles } from '../../src/domain/teamFile';
import { loadState } from '../../src/server/loadState';
import { nodeEffects } from '../../src/server/nodeEffects';
import type { Runner } from '../../src/server/runner';

const runner: Runner = { run: async () => ({ code: 0, stdout: '', stderr: '' }) };
const roots: string[] = [];
afterEach(async () => { for (const r of roots.splice(0)) await rm(r, { recursive: true, force: true }); });

async function project() {
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  roots.push(root);
  const { team, local } = toFiles({ ...initialState({ setupDone: true }), installed: ['github'] }, {});
  for (const [rel, text] of Object.entries({ '.claude/harness-team.json': JSON.stringify(team), '.claude/harness-office/local.json': JSON.stringify(local) })) {
    await mkdir(join(root, rel, '..'), { recursive: true });
    await writeFile(join(root, rel), text);
  }
  const open = async () => { const l = await loadState(root, runner); return new OfficeCore(l.state, nodeEffects(root, runner), l.setupAnswers); };
  return { root, open };
}
const exists = (p: string) => access(p).then(() => true, () => false);
const hire = async (c: OfficeCore, name: string) => { await c.approve((await c.requestAddEmployee({ role: 'worker', name, tool: 'Claude Code', model: 'Sonnet', room: 'teamA' })).approvalId); await c.flush(); };

describe('재시작 뒤 id', () => {
  it('직원 id가 겹치지 않고 에이전트 파일이 둘 다 남는다', async () => {
    const { root, open } = await project();
    const a = await open(); await hire(a, '가'); 
    const b = await open(); await hire(b, '나');
    const ids = (await b.getState()).staff.filter(e => e.role === 'worker').map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(await exists(join(root, '.claude/agents', `${id}.md`))).toBe(true);
  });
  it('배치 id가 겹치지 않는다', async () => {
    const { open } = await project();
    const a = await open(); await a.placeTool('github', 'teamB'); await a.flush();
    const b = await open(); await b.placeTool('github', 'review'); await b.flush();
    const ids = (await b.getState()).placements.map(p => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('이전 프로세스의 승인 id는 거절된다', async () => {
    const { open } = await project();
    const a = await open(), b = await open(), req = (c: OfficeCore, name: string) => c.requestAddEmployee({ role: 'worker', name, tool: 'Claude Code', model: 'Sonnet', room: 'teamA' });
    const p = await req(a, '다'); await req(b, '마');
    await expect(b.approve(p.approvalId)).rejects.toThrow('모르는 승인');
  });
  it('모르는 역할·모델은 거절한다', async () => {
    const { open } = await project();
    const a = await open(), base = { name: '라', tool: 'Claude Code', model: 'Sonnet', room: 'teamA' } as const;
    await expect(a.requestAddEmployee({ ...base, role: 'x\nmodel: y' as never })).rejects.toThrow('알 수 없는 역할');
    await expect(a.requestAddEmployee({ ...base, role: 'worker', model: '../x' })).rejects.toThrow('쓸 수 없는 모델');
  });
});
