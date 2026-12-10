import { expect, test } from 'vitest';
import { answerText, createDecision } from '../../src/domain/decision';
import { SETUP, setupDecision, teamSizeFromText } from '../../src/domain/setup';

test('시작 설정은 6개, 마지막은 열린 질문', () => {
  expect(SETUP.map(s => s.id)).toEqual(['source', 'type', 'level', 'team-size', 'repo', 'why']);
  expect(setupDecision(5)).toMatchObject({ id: 'setup-why', open: true, cards: [] });
  expect(setupDecision(3).cards.map(c => c.id)).toEqual(['small', 'large']);
});
test('열린 질문이 아니면 카드 0장은 거부', () => {
  expect(() => createDecision({ id: 'x', question: 'q', cards: [], risky: false, source: 'app' })).toThrow();
});
test('직접 답하기: 먼저 온 답만', () => {
  const d = setupDecision(0);
  const a = answerText(d, '다른 출처 쓸래요', 'app');
  expect(a.accepted).toBe(true);
  expect(answerText(a.decision, '늦은 답', 'chat').accepted).toBe(false);
  expect(() => answerText(d, '   ', 'app')).toThrow();
});
test('팀 규모 글 답', () => {
  expect(teamSizeFromText('큰 팀으로 해 줘')).toBe('large');
  expect(teamSizeFromText('혼자 해요')).toBe('small');
});
