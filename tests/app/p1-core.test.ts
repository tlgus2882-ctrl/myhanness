import { expect, test } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('직접 추가한 도구는 대표실에 놓인다', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  const p = await api.requestCustomInstall('brew install foo');
  await api.approve(p.approvalId);
  const s = await api.getState();
  expect(s.tools.find(t => t.id === 'foo')!.home).toBe('ceo');
  expect(s.placements).toContainEqual(expect.objectContaining({ toolId: 'foo', room: 'ceo' }));
});

test('카드로 답하면 결재 기록이 남는다', async () => {
  const api = new MockOfficeApi();
  const d = (await api.getState()).decisions[0];
  await api.answer(d.id, d.cards[0].id);
  const log = (await api.getState()).log.filter(l => l.kind === '결재');
  expect(log.map(l => l.text)).toContain(`${d.question} → ${d.cards[0].label}`);
});

test('글로 답하면 적은 글이 기록된다', async () => {
  const api = new MockOfficeApi();
  const d = (await api.getState()).decisions[0];
  await api.answerText(d.id, '작게 시작할게요');
  const log = (await api.getState()).log.filter(l => l.kind === '결재');
  expect(log.map(l => l.text)).toContain(`${d.question} → 작게 시작할게요`);
});
