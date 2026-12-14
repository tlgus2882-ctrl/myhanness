import { describe, expect, it } from 'vitest';
import { meterTitle, parseUsageFile } from '../../src/domain/usage';

const ok = { version: 1, fiveHour: 38, weekly: null, context: 22, at: '2026-12-14T01:00:00.000Z' };
describe('parseUsageFile', () => {
  it('정상', () => expect(parseUsageFile(JSON.stringify(ok))).toEqual({ usage: { fiveHour: 38, weekly: null, context: 22 }, at: ok.at }));
  it.each([['깨진 JSON', '{'], ['version 다름', JSON.stringify({ ...ok, version: 2 })], ['150', JSON.stringify({ ...ok, fiveHour: 150 })], ['문자열', JSON.stringify({ ...ok, weekly: '5' })]])('%s → null', (_, t) => expect(parseUsageFile(t)).toBeNull());
});
describe('meterTitle', () => {
  const at = new Date(2026, 11, 14, 9, 5).toISOString(), now = new Date(2026, 11, 14, 9, 10);
  const line2 = '\n이 프로젝트에서 마지막으로 상태줄을 그린 Claude 세션이 보낸 값이에요';
  it('세 종류', () => {
    expect(meterTitle('fiveHour', 38, at, now)).toBe('5시간 사용 한도 중 남은 양 62% · 09:05에 받은 값' + line2);
    expect(meterTitle('weekly', 38, at, now)).toBe('주간 사용 한도 중 남은 양 62% · 09:05에 받은 값' + line2);
    expect(meterTitle('context', 38, at, now)).toBe('컨텍스트(대화 기억 공간) 중 남은 양 62% · 09:05에 받은 값 · 세션마다 달라요' + line2);
  });
  it('30분 넘으면 오래된 값', () => expect(meterTitle('weekly', 38, at, new Date(2026, 11, 14, 9, 36)).split('\n')[0]).toMatch(/에 받은 값 \(오래된 값이에요\)$/));
  it('값 없음', () => expect(meterTitle('weekly', null, null, now)).toBe('아직 받은 값이 없어요. 상태줄을 걸면 Claude Code가 값을 보내요'));
});
