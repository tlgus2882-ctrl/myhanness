import { expect, test } from 'vitest';
import type { Effects } from '../../src/app/effects';
import { initialState, OfficeCore } from '../../src/app/OfficeCore';

const fx = (over: Partial<Effects> = {}): Effects => ({ run: async () => {}, detectBins: async () => [], setDeny: async () => {}, writeAgent: async () => {}, removeAgent: async () => {}, save: async () => {}, deliver: async () => {}, localIgnored: async () => true, ...over });
const answers = async (c: OfficeCore) => (await c.getState()).log.filter(l => l.kind === '결재');

test('Claude 결재 답을 전하지 못하면 결재 기록이 남지 않는다', async () => {
  const core = new OfficeCore(initialState({ setupDone: true }), fx({ deliver: async () => { throw new Error('실패'); } }));
  const id = core.askDecision({ question: '진행할까요?', cards: [{ id: 'a', label: '가' }, { id: 'b', label: '나' }], risky: false });
  await expect(core.answer(id, 'a')).rejects.toThrow('실패');
  expect(await answers(core)).toEqual([]);
});

test('마지막 설정 답이 반영되지 못하면 결재 기록이 남지 않고, 다시 답하면 한 줄만 남는다', async () => {
  let fail = true;
  const core = new OfficeCore(initialState(), fx({ writeAgent: async () => { if (fail) throw new Error('실패'); } }));
  const reply = async () => {
    const d = (await core.getState()).decisions[0];
    await (d.cards.length ? core.answer(d.id, d.cards[0].id) : core.answerText(d.id, '작게'));
  };
  let ok = 0;
  for (let i = 0; i < 10; i++) { try { await reply(); ok++; } catch { break; } }
  expect((await answers(core)).length).toBe(ok); // 실패한 마지막 답은 기록되지 않았다
  expect((await core.getState()).decisions).toHaveLength(1); // 아직 결재가 남아 있다
  fail = false;
  await reply();
  expect((await answers(core)).length).toBe(ok + 1);
});
