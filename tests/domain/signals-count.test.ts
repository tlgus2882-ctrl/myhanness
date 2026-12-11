import { expect, test } from 'vitest';
import { parseSignal } from '../../src/domain/signals';

test('delivered count는 1..1000 정수만 받는다', () => {
  expect(parseSignal({ kind: 'delivered', count: 3 })).toEqual({ kind: 'delivered', count: 3 });
  for (const count of [0, 1001, 1.5, '2', null]) expect(parseSignal({ kind: 'delivered', count })).toBeNull();
  expect(parseSignal({ kind: 'delivered' })).toBeNull();
});
