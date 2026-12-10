import { expect, test } from 'vitest';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };
test('시작 설정 전에는 아무도 오지 않는다', () => {
  const api = new MockOfficeApi({ rng: seq(0) }); api.tick(60);
  return api.getState().then(s => expect(s.staff).toHaveLength(1));
});
test('워커는 3명까지 팀 방으로 들어온다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small', rng: seq(0) });
  for (let i = 0; i < 20; i++) api.tick(60);
  const w = (await api.getState()).staff.filter(e => e.role === 'worker');
  expect(w.length).toBeLessThanOrEqual(3);
  expect(w.every(e => ['teamA', 'teamB'].includes(e.home!))).toBe(true);
});
test('리뷰어가 없으면 리뷰 요청은 대표실로', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small', rng: seq(0.1, 0.7) });
  await api.approve((await api.requestRemoveEmployees(['reviewer-security', 'reviewer-design'])).approvalId);
  const seen = new Set<string | null>();
  for (let i = 0; i < 40; i++) { api.tick(60); (await api.getState()).staff.filter(e => e.role === 'worker').forEach(e => seen.add(e.at)); }
  expect(seen.has('review')).toBe(false);
});
test('표시 단계 1의 콘솔은 이슈·단계 줄만', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small', rng: seq(0) });
  await api.setDisplayLevel(1);
  const lines: string[] = []; api.watchConsole('advisor', l => lines.splice(0, lines.length, ...l));
  for (let i = 0; i < 10; i++) api.tick(60);
  expect(lines.every(l => /이슈|단계/.test(l))).toBe(true);
});
test('도구 요청 결재는 위험 결재라 추천이 없다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small', rng: seq(0.95) });
  for (let i = 0; i < 10; i++) api.tick(60);
  const d = (await api.getState()).decisions.find(x => x.toolRequest);
  expect(d?.risky).toBe(true); expect(d?.cards.some(c => c.recommended)).toBe(false);
});
test('도구 요청은 한 번에 하나만, 사용량은 100을 넘지 않는다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small', rng: seq(0.95) });
  for (let i = 0; i < 300; i++) api.tick(60);
  const s = await api.getState();
  expect(s.decisions.filter(x => x.toolRequest)).toHaveLength(1);
  expect(Math.max(s.usage.fiveHour!, s.usage.weekly!, s.usage.context!)).toBeLessThanOrEqual(100);
});
