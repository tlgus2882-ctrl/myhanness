import { beforeEach, expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { createStaff } from '../../src/domain/team';

let started: unknown[], trusted: { name: string; argv: string[] }[];
const worker = (id: string, name: string, tool: string) =>
  ({ id, role: 'worker', name, tool, model: '프로그램 기본값', status: '대기 중', home: null, at: null, activity: null, tools: [] }) as any;
const mk = (argv = ['mycli', '--run']) => {
  const fx: Effects = {
    run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {},
    save: async () => {}, localIgnored: async () => true, deliver: async () => {},
    startWork: (job: any) => { started.push(job); return { stop() {} }; },
    trustRuntime: async t => { trusted.push(t); },
  };
  const s = initialState({ setupDone: true });
  s.runtimes = [...s.runtimes, { name: 'MyCli', argv, signal: 'text', models: [] } as any];
  s.staff = [...createStaff('small'), worker('w1', '워커 1', 'MyCli'), worker('w2', '워커 2', 'Codex')];
  return new OfficeCore(s, fx);
};
let core: OfficeCore;
beforeEach(() => { started = []; trusted = []; core = mk(); });

test('승인 안 된 프로그램은 거절하고 결재함에 카드를 하나만 올린다', async () => {
  const msg = '워커 1: 이 컴퓨터에서 아직 승인하지 않은 프로그램(MyCli)이에요. 사무실 화면의 결재함에서 승인해 주세요.';
  expect(core.assignWork('w1', 'a')).toBe(msg);
  expect(core.assignWork('w1', 'a')).toBe(msg);
  expect(started).toEqual([]);
  const { decisions } = await core.getState();
  expect(decisions).toHaveLength(1);
  expect(decisions[0]).toMatchObject({
    question: '팀 파일의 프로그램 MyCli을(를) 이 컴퓨터에서 쓰려면 승인이 필요해요', risky: true, source: 'app', runtimeTrust: 'MyCli',
    cards: [{ label: '승인 창 열기' }, { label: '나중에' }],
  });
});
test('기본 Codex 직원은 그대로 실행된다', () => {
  expect(core.assignWork('w2', 'a')).toBe('워커 2에게 맡겼어요. 결과는 받은 편지함으로 전해져요.');
  expect(started).toHaveLength(1);
});
test('나중에 카드는 닫히기만 한다', async () => {
  core.assignWork('w1', 'a');
  const d = (await core.getState()).decisions[0];
  await core.answer(d.id, d.cards[1].id);
  expect((await core.getState()).decisions).toEqual([]);
  expect((await core.getState()).trustedRuntimes).toEqual([]);
});
test('승인하면 실행되고 카드가 치워진다. 다시 요청은 reject', async () => {
  core.assignWork('w1', 'a');
  const p = await core.requestTrustRuntime('MyCli');
  expect(p).toMatchObject({ title: 'MyCli 프로그램 승인', preview: ['mycli --run'], confirm: true, warn: '팀 파일에 적힌 프로그램이에요. 승인하면 직원에게 일을 맡길 때 이 명령이 실행돼요. 명령을 꼭 확인하세요' });
  await core.approve(p.approvalId);
  expect(trusted).toEqual([{ name: 'MyCli', argv: ['mycli', '--run'] }]);
  expect((await core.getState()).decisions).toEqual([]);
  expect(core.assignWork('w1', 'a')).toBe('워커 1에게 맡겼어요. 결과는 받은 편지함으로 전해져요.');
  await expect(core.requestTrustRuntime('MyCli')).rejects.toThrow('이미 승인한 프로그램이에요');
  await expect(core.requestTrustRuntime('없음')).rejects.toThrow('없는 프로그램이에요');
});
test('승인 대기 중에 이미 승인됐으면 apply는 아무것도 더하지 않는다', async () => {
  const a = await core.requestTrustRuntime('MyCli'), b = await core.requestTrustRuntime('MyCli');
  await core.approve(a.approvalId); await core.approve(b.approvalId);
  expect(trusted).toHaveLength(1);
  expect((await core.getState()).trustedRuntimes).toHaveLength(1);
});
test('승인 뒤 argv가 바뀌면 다시 거절한다', async () => {
  const p = await core.requestTrustRuntime('MyCli');
  await core.approve(p.approvalId);
  const s = await core.getState();
  s.runtimes = s.runtimes.map(r => (r.name === 'MyCli' ? { ...r, argv: ['evil'] } : r));
  const again = mk(['evil']);
  (again as any).state.trustedRuntimes = s.trustedRuntimes;
  expect(again.assignWork('w1', 'a')).toMatch(/아직 승인하지 않은 프로그램/);
});
