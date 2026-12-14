import { expect, test } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

async function finish(size: 'small' | 'large') {
  const api = new MockOfficeApi();
  for (const id of ['source', 'type', 'level']) await api.answer(`setup-${id}`, (await api.getState()).decisions[0].cards[0].id);
  await api.answer('setup-team-size', size);
  await api.answer('setup-repo', (await api.getState()).decisions[0].cards[0].id);
  await api.answerText('setup-why', '진행 상황을 한눈에');
  return (await api.getState()).log.at(-1);
}
test('작은 구성: 직원 4명', async () => {
  expect(await finish('small')).toMatchObject({ kind: '직원', text: '시작 설정을 마쳤어요. 직원 4명이 출근했어요. 워커는 일이 생기면 들어와요.' });
});
test('큰 구성: 직원 6명', async () => {
  expect(await finish('large')).toMatchObject({ kind: '직원', text: '시작 설정을 마쳤어요. 직원 6명이 출근했어요. 워커는 일이 생기면 들어와요.' });
});
