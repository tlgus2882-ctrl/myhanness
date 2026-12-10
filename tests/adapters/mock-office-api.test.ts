import { test, expect } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('제거 승인은 제거 명령을 기록하고 연결을 끊는다', async () => {
  const api = new MockOfficeApi({ teamSize: 'small' });
  const inst = await api.requestInstall('github');
  await api.approveInstall(inst.approvalId);
  expect((await api.getState()).furniture.find(f => f.toolId === 'github')?.connected).toBe(true);
  const rm = await api.requestRemove('github');
  await api.approveInstall(rm.approvalId);
  expect(api.log).toEqual([inst.argv, rm.argv]);
  expect(rm.argv).not.toEqual(inst.argv);
  expect((await api.getState()).furniture.find(f => f.toolId === 'github')?.connected).toBe(false);
});
test('늦은 두 번째 답은 accepted:false, 첫 답 유지', async () => {
  const api = new MockOfficeApi();
  expect(await api.answer('team-size', 'small')).toEqual({ accepted: true });
  expect(await api.answer('team-size', 'large')).toEqual({ accepted: false });
  const s = await api.getState();
  expect(s.decisions[0].answer?.cardId).toBe('small');
  expect(s.team?.size).toBe('small');
});
test('approveInstall은 모르는 id와 재사용 id를 거부한다', async () => {
  const api = new MockOfficeApi({ teamSize: 'small' });
  await expect(api.approveInstall('nope')).rejects.toThrow();
  const { approvalId } = await api.requestInstall('vercel');
  await api.approveInstall(approvalId);
  await expect(api.approveInstall(approvalId)).rejects.toThrow();
});
test('setDisplayLevel(2)는 거부된다', async () => {
  await expect(new MockOfficeApi().setDisplayLevel(2)).rejects.toThrow();
});
test('구독 해제 후에는 알림이 없다', async () => {
  const api = new MockOfficeApi();
  let n = 0;
  const off = api.subscribe(() => { n++; });
  await api.answer('team-size', 'small');
  expect(n).toBe(1);
  off();
  await api.setDisplayLevel(1);
  expect(n).toBe(1);
});
test('없는 결재에 답하면 거부된다', async () => {
  await expect(new MockOfficeApi().answer('x', 'y')).rejects.toThrow();
});
