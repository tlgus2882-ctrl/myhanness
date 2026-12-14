import { expect, test } from 'vitest';
import { DEFAULT_ROOMS, removeRooms, workRooms } from '../../src/domain/rooms';
import { meter } from '../../src/domain/meters';

test('고정 방을 지우려 하면 이유를 알려 준다', () => {
  expect(() => removeRooms(DEFAULT_ROOMS, ['ceo'], {}, {})).toThrow('고정된 방은 지울 수 없어요');
});
test('남는 일하는 방이 없으면 이유를 알려 준다', () => {
  const all = workRooms(DEFAULT_ROOMS).map(r => r.id);
  expect(() => removeRooms(DEFAULT_ROOMS, all, {}, {})).toThrow('직원이 옮겨 갈 방이 남지 않아요');
});
test('meter 경계값', () => {
  expect(meter(69.9)?.tone).toBe('ok');
  expect(meter(70)?.tone).toBe('warn');
  expect(meter(79.9)?.tone).toBe('warn');
  expect(meter(80)?.tone).toBe('bad');
  expect(meter(null)).toBeNull();
  expect(meter(NaN)).toBeNull();
  expect(meter(-5)?.left).toBe(100);
  expect(meter(150)?.left).toBe(0);
});
