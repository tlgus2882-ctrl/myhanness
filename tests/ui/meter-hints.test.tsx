import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TopBar } from '../../src/ui/TopBar';
import { initialState } from '../../src/app/OfficeCore';
import { meterTitle } from '../../src/domain/usage';

const bar = (over: object) => render(<TopBar api={{} as never} state={{ ...initialState({ setupDone: true }), ...over }} zoom={1} setZoom={() => {}} speed={1} setSpeed={() => {}} onGuide={() => {}} open={() => {}} />);

it('한도 값이 없으면 터미널에서만 받는다고 알려 준다', () => {
  bar({ usage: { fiveHour: null, weekly: null, context: 30 }, usageAt: null });
  expect(screen.getByLabelText('5시간 남은 양').getAttribute('title')).toBe(meterTitle('fiveHour', null, null, new Date()) + '\n' + '5시간·주간 한도는 터미널에서 claude를 쓸 때만 받아요(데스크톱 앱·VS Code에서는 오지 않아요)');
});
it('컨텍스트는 대화 기록으로 받은 시각을 쓴다', () => {
  const ctx = new Date().toISOString();
  bar({ usage: { fiveHour: 10, weekly: 20, context: 30 }, usageAt: '2026-12-14T00:00:00.000Z', contextAt: ctx });
  expect(screen.getByLabelText('컨텍스트 남은 양').getAttribute('title')).toBe(meterTitle('context', 30, ctx, new Date()));
});
it('30분 넘은 값은 흐리게', () => {
  bar({ usage: { fiveHour: 10, weekly: 20, context: 30 }, usageAt: new Date(Date.now() - 31 * 60_000).toISOString(), contextAt: new Date().toISOString() });
  expect(screen.getByLabelText('5시간 남은 양')).toHaveClass('stale');
  expect(screen.getByLabelText('컨텍스트 남은 양')).not.toHaveClass('stale');
});
it('표시 단계에 설명이 있다', () => {
  bar({});
  expect(screen.getByLabelText('표시 단계').getAttribute('title')).toBe('화면에 얼마나 자세히 보여 줄지예요. 1단계: 머리 위에 결재 대기·끝남·실패만. 2단계부터: 읽기·코딩 같은 활동도');
});
