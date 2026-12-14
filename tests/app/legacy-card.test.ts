import { expect, test, vi } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { legacySetupDecision } from '../../src/domain/setup';
import { toFiles } from '../../src/domain/teamFile';

const make = () => {
  const save = vi.fn(async (_s: unknown, _a: unknown) => {}), removeAgent = vi.fn(async () => {});
  const fx: Effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent, save, deliver: async () => {}, localIgnored: async () => true };
  const s = { ...initialState({ setupDone: true, teamSize: 'large' }), decisions: [legacySetupDecision('large')] };
  s.installed = [...s.installed, 'slack'];
  return { c: new OfficeCore(s, fx), s, save, removeAgent };
};

test('keep: 카드를 닫고 새 모양으로 저장', async () => {
  const { c, save } = make();
  await c.answer('legacy-setup', 'keep'); await c.flush();
  expect((await c.getState()).decisions).toHaveLength(0);
  expect(save).toHaveBeenCalled();
  expect(toFiles(save.mock.calls[0][0] as never, {}).team.version).toBe(1);
});

test('redo: 시작 설정으로 되돌리고 직원 파일을 지우고 저장', async () => {
  const { c, s, save, removeAgent } = make();
  const workers = s.staff.filter(e => e.role !== 'coordinator');
  await c.answer('legacy-setup', 'redo'); await c.flush();
  const st = await c.getState();
  expect(st.setupStep).toBe(0);
  expect(st.teamSize).toBeNull();
  expect(st.decisions.map(d => d.id)).toEqual(['setup-source']);
  expect(st.staff.every(e => e.role === 'coordinator')).toBe(true);
  expect(st.installed).toContain('slack');
  expect(workers.length).toBeGreaterThan(0);
  for (const e of workers) expect(removeAgent).toHaveBeenCalledWith(expect.objectContaining({ id: e.id }));
  expect(save).toHaveBeenCalled();
});

test('redo 뒤 다시 읽으면 시작 설정이 이어지고 옛 카드는 없다', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { loadState } = await import('../../src/server/loadState');
  const { mkdir, writeFile } = await import('node:fs/promises');
  const root = await mkdtemp(join(tmpdir(), 'office-'));
  try {
    await mkdir(join(root, '.claude'), { recursive: true });
    await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify({ teamSize: 'small' }));
    const run = { run: async () => ({ code: 1, stdout: '', stderr: '' }) };
    const first = await loadState(root, run);
    const fx: Effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, localIgnored: async () => true, deliver: async () => {},
      save: async (s, a) => { const f = toFiles(s, a); await writeFile(join(root, '.claude/harness-team.json'), JSON.stringify(f.team)); } };
    const c = new OfficeCore(first.state, fx, first.setupAnswers);
    await c.answer('legacy-setup', 'redo'); await c.flush();
    const { state } = await loadState(root, run);
    expect(state.setupStep).toBe(0);
    expect(state.decisions.map(d => d.id)).toEqual(['setup-source']);
  } finally { await rm(root, { recursive: true, force: true }); }
});
