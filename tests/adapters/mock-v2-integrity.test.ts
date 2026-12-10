import { expect, test } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const mk = () => new MockOfficeApi({ setupDone: true, teamSize: 'small' });

test('같은 설치를 두 번 요청해도 두 번째 승인은 거부', async () => {
  const api = mk();
  const a = await api.requestInstall('slack'), b = await api.requestInstall('slack');
  await api.approve(a.approvalId);
  await expect(api.approve(b.approvalId)).rejects.toThrow();
  const s = await api.getState();
  expect(s.installed.filter(i => i === 'slack')).toHaveLength(1);
  expect(s.placements.filter(p => p.toolId === 'slack')).toHaveLength(1);
  expect(api.ran).toHaveLength(1);
});
test('직접 설치 중복 요청도 두 번째는 거부', async () => {
  const api = mk();
  const a = await api.requestCustomInstall('brew install ripgrep'), b = await api.requestCustomInstall('brew install ripgrep');
  await api.approve(a.approvalId);
  await expect(api.approve(b.approvalId)).rejects.toThrow();
  expect(api.ran).toHaveLength(1);
});
test('연결 끊기·삭제 중복 승인은 거부', async () => {
  const api = mk();
  const a = await api.requestDisconnect('github'), b = await api.requestDisconnect('github');
  await api.approve(a.approvalId);
  await expect(api.approve(b.approvalId)).rejects.toThrow();
  expect((await api.getState()).disconnected).toEqual(['github']);
  const d1 = await api.requestDelete('vercel'), d2 = await api.requestDelete('vercel');
  await api.approve(d1.approvalId);
  await expect(api.approve(d2.approvalId)).rejects.toThrow();
  expect(api.ran).toHaveLength(1);
});
test('프로그램 추가 중복 승인은 거부', async () => {
  const api = mk();
  const input = { name: 'Aider', cmd: 'aider --yes', signal: 'text' as const, models: '' };
  const a = await api.requestAddRuntime(input), b = await api.requestAddRuntime(input);
  await api.approve(a.approvalId);
  await expect(api.approve(b.approvalId)).rejects.toThrow();
  expect((await api.getState()).runtimes.filter(r => r.name === 'Aider')).toHaveLength(1);
});
test('방 제거 사이에 추가·크기 변경한 방은 살아남는다', async () => {
  const api = mk();
  const p = await api.requestRemoveRooms(['review'], { 'reviewer-security': 'teamA', 'reviewer-design': 'teamA' });
  const id = await api.addRoom({ name: '새방', kind: 'general', row: 1 });
  await api.resizeRoom('teamA', { w: 15 });
  await api.approve(p.approvalId);
  const s = await api.getState();
  expect(s.rooms.some(r => r.id === id)).toBe(true);
  expect(s.rooms.find(r => r.id === 'teamA')!.w).toBe(15);
});
test('방 제거 사이에 그 방으로 옮긴 직원도 유효한 방에 남는다', async () => {
  const api = mk();
  const p = await api.requestRemoveRooms(['review'], { 'reviewer-security': 'teamA', 'reviewer-design': 'teamA' });
  await api.requestAddEmployee({ role: 'reviewer', name: '신입', tool: 'Claude Code', model: 'Sonnet', room: 'teamA' }).then(x => api.approve(x.approvalId));
  const newbie = (await api.getState()).staff.find(e => e.name === '신입')!;
  await api.moveEmployee(newbie.id, 'review');
  await api.approve(p.approvalId);
  const s = await api.getState();
  const e = s.staff.find(x => x.id === newbie.id)!;
  expect(s.rooms.some(r => r.id === e.home)).toBe(true);
  expect(e.at).toBe(e.home);
});
test('나쁜 직원 이름은 거부', async () => {
  const api = mk();
  const add = (name: string) => api.requestAddEmployee({ role: 'advisor', name, tool: 'Claude Code', model: 'Sonnet', room: 'teamA' });
  for (const n of ['../x', 'a\nb', 'a/b', 'a;b', '어드바이저']) await expect(add(n)).rejects.toThrow();
  const a = await add('좋은이름'), b = await add('좋은이름');
  await api.approve(a.approvalId);
  await expect(api.approve(b.approvalId)).rejects.toThrow();
});
