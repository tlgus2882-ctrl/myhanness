import { expect, test } from 'vitest';
import { answerDecision, createDecision, timeOut } from '../../src/domain/decision';

const base = { id: 'd1', question: '팀 규모?', risky: false, source: 'claude' as const,
  cards: [{ id: 'small', label: '작은 구성', recommended: true }, { id: 'large', label: '큰 구성' }] };
test('카드는 2~4장', () => {
  expect(() => createDecision({ ...base, cards: base.cards.slice(0, 1) })).toThrow();
  const five = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, label: id }));
  expect(() => createDecision({ ...base, cards: five })).toThrow();
});
test('카드 id는 유일', () => {
  expect(() => createDecision({ ...base, cards: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] })).toThrow();
});
test('위험한 결재에는 추천 금지', () => {
  expect(() => createDecision({ ...base, risky: true })).toThrow(/추천/);
});
test('먼저 답한 쪽이 이긴다', () => {
  const first = answerDecision(createDecision(base), 'large', 'chat');
  const late = answerDecision(first.decision, 'small', 'app');
  expect(first.accepted).toBe(true);
  expect(late.accepted).toBe(false);
  expect(late.decision.answer).toEqual({ cardId: 'large', via: 'chat' });
});
test('없는 카드는 오류', () => expect(() => answerDecision(createDecision(base), 'x', 'app')).toThrow());
test('시간 초과는 채팅으로 넘기고 자동 선택하지 않는다', () => {
  const d = timeOut(createDecision(base));
  expect(d).toMatchObject({ status: 'open', movedToChat: true });
  expect(d.answer).toBeUndefined();
});
test('이미 답한 결재는 시간 초과해도 그대로', () => {
  const a = answerDecision(createDecision(base), 'large', 'app').decision;
  expect(timeOut(a)).toEqual(a);
});
