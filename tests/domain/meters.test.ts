import { expect, test } from 'vitest';
import { appendLog, contrastRatio, filterLog, meter, type LogEntry } from '../../src/domain/meters';

test('남은 양은 정수, 모르면 null', () => {
  expect(meter(38.00000001)).toEqual({ left: 62, tone: 'ok' });
  expect(meter(72)).toMatchObject({ tone: 'warn' });
  expect(meter(80)).toMatchObject({ tone: 'bad' });
  expect(meter(130)).toMatchObject({ left: 0 });
  expect(meter(null)).toBeNull();
});
test('기록은 500줄까지', () => {
  let log: LogEntry[] = [];
  for (let i = 0; i < 510; i++) log = appendLog(log, { at: '00:00', kind: '도구', text: String(i) });
  expect(log).toHaveLength(500); expect(log[0].text).toBe('10');
});
test('걸러 보기와 검색', () => {
  const log: LogEntry[] = [{ at: '1', kind: '결재', text: 'GitHub 승인' }, { at: '2', kind: '도구', text: 'gh pr' }];
  expect(filterLog(log, '전체', 'github')).toHaveLength(1);
  expect(filterLog(log, '도구', '')).toHaveLength(1);
});
test('대비 계산', () => {
  expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
  expect(contrastRatio('#f2f2f2', '#2a2d38')).toBeGreaterThan(4.5);
  expect(() => contrastRatio('#fff', '#000000')).toThrow();
});
