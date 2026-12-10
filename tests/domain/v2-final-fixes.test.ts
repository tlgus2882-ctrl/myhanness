import { expect, test } from 'vitest';
import { meter } from '../../src/domain/meters';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { layoutRooms, DEFAULT_ROOMS } from '../../src/domain/rooms';
import { roomAt, walkPath } from '../../src/ui/useWalk';

test('meter: 유한하지 않은 값은 null, 0~100으로 자른다', () => {
  expect(meter(NaN)).toBeNull(); expect(meter(Infinity)).toBeNull(); expect(meter(-Infinity)).toBeNull();
  expect(meter(-20)).toEqual({ left: 100, tone: 'ok' });
  expect(meter(250)).toEqual({ left: 0, tone: 'bad' });
});
test('직원 이름 중복은 대소문자를 가리지 않는다', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  const s = await api.getState(), runtime = s.runtimes[0].name;
  await api.approve((await api.requestAddEmployee({ role: 'worker', name: 'Alice', tool: runtime, model: 'Sonnet', room: 'teamA' })).approvalId);
  await expect(api.requestAddEmployee({ role: 'worker', name: 'alice', tool: runtime, model: 'Sonnet', room: 'teamA' })).rejects.toThrow('이미 있는 이름');
});
test('걷는 도중 방을 바꾸면 지금 있는 곳에서 길을 낸다', () => {
  const { rects, corridor } = layoutRooms(DEFAULT_ROOMS), mid = corridor.y + corridor.h / 2;
  const inCeo: [number, number] = [rects.ceo.x + 2, rects.ceo.y + 2];
  expect(roomAt(rects, inCeo)).toBe('ceo');
  const corr: [number, number] = [rects.teamA.door, mid];
  expect(roomAt(rects, corr)).toBeNull();
  // 복도에 있던 스프라이트는 이전 목적지 방(ceo)의 문으로 되돌아가지 않는다
  const pts = walkPath(roomAt(rects, corr), 'teamB', rects, mid, [rects.teamB.x + 2, rects.teamB.y + 2]);
  expect(pts[0]).toEqual([rects.teamB.door, mid]);
});
