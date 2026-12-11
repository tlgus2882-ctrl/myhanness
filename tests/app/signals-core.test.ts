import { expect, test, vi } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';
import { MSG_ID } from '../../src/domain/signals';

const mk = (setupDone = false) => {
  const deliver = vi.fn(async (_t: string, _i: string) => {});
  const save = vi.fn(async () => {});
  const fx: Effects = { run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, save, deliver, localIgnored: async () => true };
  return { core: new OfficeCore(initialState({ setupDone }), fx), deliver, save };
};
const last = async (c: OfficeCore) => (await c.getState()).log.at(-1)!;

test('말은 대기 중으로 남고 delivered 신호로 전달됨이 된다', async () => {
  const { core, deliver } = mk();
  await core.sendToCoordinator('hi');
  const id = deliver.mock.calls[0][1];
  expect(deliver.mock.calls[0][0]).toBe('hi');
  expect(id).toMatch(MSG_ID);
  expect(await last(core)).toMatchObject({ kind: '대화', text: '나: hi', id, waiting: true });
  core.signal({ kind: 'delivered', ids: ['msg-00000000-0000-0000-0000-000000000000'] });
  expect((await last(core)).waiting).toBe(true);
  core.signal({ kind: 'delivered', ids: [id] });
  expect((await last(core)).waiting).toBe(false);
});

test('usage·hook 신호는 상태와 콘솔에 반영되고 저장하지 않는다', async () => {
  const { core, save } = mk(true);
  await core.flush();
  const n = save.mock.calls.length;
  const lines: string[][] = [];
  core.watchConsole('coordinator', l => lines.push(l));
  core.signal({ kind: 'usage', fiveHour: 30, weekly: null, context: 12 });
  expect((await core.getState()).usage).toEqual({ fiveHour: 30, weekly: null, context: 12 });
  core.signal({ kind: 'hook', event: 'UserPromptSubmit', session: 's1' });
  expect((await core.getState()).staff.find(e => e.id === 'coordinator')?.status).toBe('일하는 중');
  core.signal({ kind: 'hook', event: 'PreToolUse', session: 's1', tool: 'Edit', input: { file_path: '/x/a.ts' } });
  expect(lines.at(-1)!.at(-1)).toMatch(/^\d\d:\d\d Edit a\.ts$/);
  await core.flush();
  expect(save.mock.calls.length).toBe(n);
});

test('count는 가장 오래된 대기 중 말부터 count개만 전달됨으로 바꾼다', async () => {
  const { core } = mk();
  for (const t of ['a', 'b', 'c']) await core.sendToCoordinator(t);
  core.signal({ kind: 'delivered', count: 2 });
  expect((await core.getState()).log.map(e => e.waiting)).toEqual([false, false, true]);
  core.signal({ kind: 'delivered', count: 5 });
  expect((await core.getState()).log.map(e => e.waiting)).toEqual([false, false, false]);
});

test('불러온 팀(직원 있음)에서도 신호를 받는다', async () => {
  const { core } = mk(true);
  expect((await core.getState()).staff.length).toBeGreaterThan(0);
  core.signal({ kind: 'hook', event: 'UserPromptSubmit', session: 's' });
  core.signal({ kind: 'hook', event: 'Stop', session: 's' });
  expect((await core.getState()).staff.find(e => e.id === 'coordinator')?.status).toBe('대기 중');
});
