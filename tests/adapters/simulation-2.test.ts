import { expect, test } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const fixed = (v: number) => () => v;
const opts = { setupDone: true, teamSize: 'small' as const };
const worker1 = async (api: MockOfficeApi) => (await api.getState()).staff.find(e => e.id === 'worker-1');
const dropReviewers = async (api: MockOfficeApi) =>
  api.approve((await api.requestRemoveEmployees(['reviewer-security', 'reviewer-design'])).approvalId);

test('리뷰 구간 값이면 리뷰어가 있을 때 워커는 review 방으로', async () => {
  const api = new MockOfficeApi({ ...opts, rng: fixed(0.3) });
  api.tick(60);
  expect((await worker1(api))?.at).toBe('review');
});
test('리뷰 구간 값이어도 리뷰어가 없으면 워커는 ceo로', async () => {
  const api = new MockOfficeApi({ ...opts, rng: fixed(0.3) });
  await dropReviewers(api);
  api.tick(60);
  expect((await worker1(api))?.at).toBe('ceo');
});
test('표시 단계 1: 콘솔에 줄이 쌓이고 모두 이슈·단계 줄', async () => {
  const api = new MockOfficeApi({ ...opts, rng: fixed(0.3) });
  await api.setDisplayLevel(1);
  let lines: string[] = []; api.watchConsole('advisor', l => { lines = l; });
  for (let i = 0; i < 5; i++) api.tick(60);
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.every(l => /이슈|단계/.test(l))).toBe(true);
});
test('끝난 워커는 leaving이 되고 다음 tick에 사라진다', async () => {
  const api = new MockOfficeApi({ ...opts, rng: fixed(0.05) });
  api.tick(60);
  expect((await worker1(api))?.activity).toBe('done');
  api.tick(60);
  expect((await worker1(api))?.leaving).toBe(true);
  api.tick(60);
  expect(await worker1(api)).toBeUndefined();
});
test('도구 요청에 답하면 묻던 워커가 ask에서 돌아온다', async () => {
  let v = 0.95;
  const api = new MockOfficeApi({ ...opts, rng: () => v });
  api.tick(60);
  expect((await worker1(api))?.activity).toBe('ask');
  const d = (await api.getState()).decisions.find(x => x.toolRequest)!;
  await api.answer(d.id, 'deny');
  v = 0.5; api.tick(60);
  expect((await worker1(api))?.activity).not.toBe('ask');
});
test('방문 중인 방이 지워져도 워커의 at은 있는 방', async () => {
  const api = new MockOfficeApi({ ...opts, rng: fixed(0.3) });
  api.tick(60);
  expect((await worker1(api))?.at).toBe('review');
  const moves = { 'reviewer-security': 'advice', 'reviewer-design': 'advice' };
  await api.approve((await api.requestRemoveRooms(['review'], moves)).approvalId);
  api.tick(60);
  const s = await api.getState();
  expect(s.rooms.some(r => r.id === (s.staff.find(e => e.id === 'worker-1')!.at))).toBe(true);
});
