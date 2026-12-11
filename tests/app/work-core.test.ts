import { beforeEach, expect, test, vi } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { createStaff } from '../../src/domain/team';

type On = { line(raw: string): void; exit(r: { code: number; error?: string }): void };
let started: { job: any; on: On }[], delivered: string[], stopCalls: number;
const worker = (id: string, name: string, tool: string) =>
  ({ id, role: 'worker', name, tool, model: '프로그램 기본값', status: '대기 중', home: null, at: null, activity: null, tools: [] }) as any;
const mk = (withStart = true, tool = 'Codex') => {
  const fx: Effects = {
    run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
    save: async () => {}, localIgnored: async () => true,
    deliver: async t => { delivered.push(t); },
    ...(withStart ? { startWork: (job: any, on: On) => { started.push({ job, on }); return { stop: () => { stopCalls++; } }; } } : {}),
  };
  const s = initialState({ setupDone: true });
  s.staff = [...createStaff('small'), worker('worker-1', '워커 1', tool)];
  return new OfficeCore(s, fx);
};
let core: OfficeCore;
const emp = async (id: string) => (await core.getState()).staff.find(e => e.id === id)!;
const consoleLines = (id: string) => { let l: string[] = []; core.watchConsole(id, x => { l = x; })(); return l; };
beforeEach(() => { started = []; delivered = []; stopCalls = 0; core = mk(); });

test('Codex 직원에게 맡기면 바로 문장을 돌려주고 일하는 중이 된다', async () => {
  expect(core.assignWork('worker-1', '고쳐 줘')).toBe('워커 1에게 맡겼어요. 결과는 받은 편지함으로 전해져요.');
  expect(await emp('worker-1')).toMatchObject({ status: '일하는 중', activity: 'think', working: true });
  expect(started[0].job.task).toBe('고쳐 줘');
});
test('일하는 중이면 바쁘다', () => { core.assignWork('worker-1', 'a'); expect(core.assignWork('worker-1', 'b')).toBe('워커 1: 지금 일하는 중이에요.'); });
test('Claude 직원은 서브에이전트로', () => { expect(core.assignWork('advisor', 'a')).toBe('어드바이저: Claude 직원이에요. 서브에이전트로 맡겨 주세요.'); });
test('모르는 id면 맡길 수 있는 직원 목록', () => { expect(core.assignWork('nope', 'a')).toBe('없는 직원이에요. 맡길 수 있는 직원: worker-1'); });
test('줄은 상태와 콘솔로, 원문은 남기지 않는다', async () => {
  core.assignWork('worker-1', 'a');
  started[0].on.line(JSON.stringify({ type: 'item.started', item: { type: 'command_execution', command: 'ls' } }));
  expect((await emp('worker-1')).status).toBe('명령 실행 중');
  expect(consoleLines('worker-1').at(-1)).toMatch(/명령 실행: ls$/);
});
test('성공하면 결과가 받은 편지함으로, 대기 중이 된다', async () => {
  core.assignWork('worker-1', 'a');
  started[0].on.line(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: '다 했어요' } }));
  started[0].on.exit({ code: 0 });
  await core.flush();
  expect(delivered).toEqual(['워커 1의 결과: 다 했어요']);
  expect(await emp('worker-1')).toMatchObject({ status: '대기 중', activity: null, working: false });
  expect((await core.getState()).log.at(-1)).toMatchObject({ text: '워커 1의 결과: 다 했어요', waiting: true });
});
test('실패 이유', async () => {
  core.assignWork('worker-1', 'a'); started[0].on.exit({ code: 2, error: 'boom' }); await core.flush();
  core.assignWork('worker-1', 'a'); started[1].on.exit({ code: 2 }); await core.flush();
  expect(delivered).toEqual(['워커 1의 일이 실패했어요: boom', '워커 1의 일이 실패했어요: 종료 코드 2']);
});
test('Gemini 173은 한도', async () => {
  core = mk(true, 'Gemini');
  core.assignWork('worker-1', 'a'); started[0].on.exit({ code: 173 }); await core.flush();
  expect(delivered).toEqual(['워커 1의 일이 실패했어요: 사용 한도에 걸렸어요']);
});
test('멈추기는 stop을 부르고 멈춤 문장 하나만 보낸다', async () => {
  core.assignWork('worker-1', 'a'); await core.stopWork('worker-1'); await core.stopWork('worker-1');
  started[0].on.exit({ code: -1 }); await core.flush();
  expect(stopCalls).toBe(1); expect(delivered).toEqual(['워커 1의 일을 멈췄어요']);
});
test('일하지 않는 직원 멈추기는 아무 일도 없다', async () => { await core.stopWork('worker-1'); expect(delivered).toEqual([]); });
test('startWork가 없는 환경이면 맡기지 못한다', () => {
  core = mk(false);
  expect(core.assignWork('worker-1', 'a')).toBe('앱이 꺼져 있어요. 직접 하거나 서브에이전트로 맡겨 주세요.');
});
test('콘솔에 일 시작·일 끝 줄', () => {
  core.assignWork('worker-1', 'a');
  expect(consoleLines('worker-1').at(-1)).toMatch(/일 시작$/);
  started[0].on.exit({ code: 0 });
  expect(consoleLines('worker-1').at(-1)).toMatch(/일 끝$/);
});
test('on.line은 던지지 않는다', () => {
  core.assignWork('worker-1', 'a');
  expect(() => started[0].on.line(null as any)).not.toThrow();
});
test('전달이 실패해도 일하는 중에 멈추지 않는다', async () => {
  const fx = (core as any).effects; fx.deliver = vi.fn(async () => { throw new Error('x'); });
  core.assignWork('worker-1', 'a'); started[0].on.exit({ code: 0 }); await core.flush(); await new Promise(r => setTimeout(r));
  expect(await emp('worker-1')).toMatchObject({ working: false });
});
