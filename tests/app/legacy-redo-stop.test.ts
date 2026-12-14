import { expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { legacySetupDecision } from '../../src/domain/setup';
import { createStaff } from '../../src/domain/team';

const mk = (removeAgent: Effects['removeAgent'] = async () => {}) => {
  let stops = 0;
  const fx: Effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent, save: async () => {}, deliver: async () => {}, localIgnored: async () => true,
    startWork: () => ({ stop: () => { stops++; } }) };
  const s = { ...initialState({ setupDone: true, teamSize: 'small' }), decisions: [legacySetupDecision('small')] };
  s.staff = [...createStaff('small'), { id: 'worker-1', role: 'worker', name: '워커 1', tool: 'Codex', model: '프로그램 기본값', status: '대기 중', home: null, at: null, activity: null, tools: [] } as any];
  return { c: new OfficeCore(s, fx), stops: () => stops };
};

test('redo를 고르면 돌던 일을 먼저 멈춘다', async () => {
  const { c, stops } = mk();
  c.assignWork('worker-1', '고쳐 줘');
  await c.answer('legacy-setup', 'redo'); await c.flush();
  expect(stops()).toBe(1);
});

test('redo가 실패하면 시작 설정 답이 지워지지 않는다', async () => {
  const { c } = mk(async () => { throw new Error('실패'); });
  (c as any).setupAnswers = { source: { cardId: 'x' } };
  await expect(c.answer('legacy-setup', 'redo')).rejects.toThrow();
  expect((c as any).setupAnswers).toEqual({ source: { cardId: 'x' } });
});
