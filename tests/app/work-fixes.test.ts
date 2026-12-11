import { beforeEach, expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { createStaff } from '../../src/domain/team';
import { toFiles } from '../../src/domain/teamFile';

type On = { line(raw: string): void; exit(r: { code: number; error?: string }): void };
let started: { on: On }[], delivered: string[], stopCalls: number;
const worker = (id: string, name: string, tool: string) =>
  ({ id, role: 'worker', name, tool, model: '프로그램 기본값', status: '대기 중', home: null, at: null, activity: null, tools: [] }) as any;
const mk = (tool = 'Codex') => {
  const fx: Effects = {
    run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
    save: async () => {}, localIgnored: async () => true,
    deliver: async t => { delivered.push(t); },
    startWork: (_j: any, on: On) => { started.push({ on }); return { stop: () => { stopCalls++; } }; },
  };
  const s = initialState({ setupDone: true });
  s.staff = [...createStaff('small'), worker('worker-1', '워커 1', tool)];
  return new OfficeCore(s, fx);
};
let core: OfficeCore;
const emp = async (id: string) => (await core.getState()).staff.find(e => e.id === id)!;
beforeEach(() => { started = []; delivered = []; stopCalls = 0; core = mk('Gemini'); });

test('Gemini 173은 error가 있어도 한도 문장', async () => {
  core.assignWork('worker-1', 'a'); started[0].on.exit({ code: 173, error: 'x' }); await core.flush();
  core.assignWork('worker-1', 'a');
  started[1].on.line(JSON.stringify({ type: 'result', status: 'error', error: { message: 'boom' } }));
  started[1].on.exit({ code: 173 }); await core.flush();
  expect(delivered).toEqual(['워커 1의 일이 실패했어요: 사용 한도에 걸렸어요', '워커 1의 일이 실패했어요: 사용 한도에 걸렸어요']);
});

test('stopAllWork: 앱이 꺼졌다고 알리고 뒤늦은 exit는 두 번째 문장을 만들지 않는다', async () => {
  core.assignWork('worker-1', 'a');
  await core.stopAllWork();
  expect(stopCalls).toBe(1);
  expect(delivered).toEqual(['워커 1의 일을 멈췄어요 (앱이 꺼졌어요)']);
  expect(await emp('worker-1')).toMatchObject({ status: '대기 중', working: false });
  started[0].on.exit({ code: -1 }); await core.flush();
  expect(delivered).toHaveLength(1);
});

test('직원을 내보내면 그 직원의 일을 멈춘다', async () => {
  core = mk('Codex'); (core as any).state.staff.find((e: any) => e.id === 'worker-1').role = 'designer';
  core.assignWork('worker-1', 'a');
  const p = await core.requestRemoveEmployees(['worker-1']);
  await core.approve(p.approvalId);
  expect(stopCalls).toBe(1);
});

test('working은 저장하지 않는다', async () => {
  core.assignWork('worker-1', 'a');
  const { team } = toFiles(await core.getState(), {});
  expect(team.staff.find(e => e.id === 'worker-1')).not.toHaveProperty('working');
});
