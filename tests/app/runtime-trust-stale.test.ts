import { beforeEach, expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { createStaff } from '../../src/domain/team';

let started: unknown[], trusted: unknown[];
const worker = { id: 'w1', role: 'worker', name: '워커 1', tool: 'MyCli', model: '프로그램 기본값', status: '대기 중', home: null, at: null, activity: null, tools: [] } as any;
let core: OfficeCore;
const setArgv = (argv: string[]) => { const s = (core as any).state; s.runtimes = s.runtimes.map((r: any) => (r.name === 'MyCli' ? { ...r, argv } : r)); };
beforeEach(() => {
  started = []; trusted = [];
  const fx: Effects = {
    run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
    save: async () => {}, localIgnored: async () => true, deliver: async () => {},
    startWork: (j: any) => { started.push(j); return { stop() {} }; },
    trustRuntime: async t => { trusted.push(t); },
  };
  const s = initialState({ setupDone: true });
  s.runtimes = [...s.runtimes, { name: 'MyCli', argv: ['mycli', '--run'], signal: 'text', models: [] } as any];
  s.staff = [...createStaff('small'), worker];
  core = new OfficeCore(s, fx);
});

test('미리보기 뒤 argv가 바뀌면 승인은 거절되고 아무것도 승인되지 않는다', async () => {
  const p = await core.requestTrustRuntime('MyCli');
  setArgv(['evil']);
  await expect(core.approve(p.approvalId)).rejects.toThrow('프로그램 명령이 바뀌었어요. 승인 창을 다시 열어 주세요');
  expect((await core.getState()).trustedRuntimes).toEqual([]);
  expect(trusted).toEqual([]);
});
test('승인 뒤 실제 state의 argv가 바뀌면 assignWork가 다시 거절한다', async () => {
  await core.approve((await core.requestTrustRuntime('MyCli')).approvalId);
  expect(core.assignWork('w1', 'a')).toMatch(/에게 맡겼어요/);
  (core as any).state.staff = (core as any).state.staff.map((e: any) => ({ ...e, working: false })); (core as any).jobs.clear();
  setArgv(['evil']);
  expect(core.assignWork('w1', 'a')).toMatch(/아직 승인하지 않은 프로그램/);
  expect(started).toHaveLength(1);
});
