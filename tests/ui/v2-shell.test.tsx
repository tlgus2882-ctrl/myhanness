import { test, expect, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { Window } from '../../src/ui/Window';
import { PAIRS } from '../../src/ui/theme';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { contrastRatio } from '../../src/domain/meters';

test('테마의 모든 글자/바탕 짝은 4.5:1 이상', () => {
  for (const [fg, bg] of PAIRS) expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
});
test('계기판은 정수, 모르면 알 수 없음', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  expect(await screen.findByLabelText(/5시간 남은 양/)).toHaveTextContent(/^\D*\d+%$/);
  cleanup(); render(<App api={new MockOfficeApi({ usageUnknown: true })} />);
  expect(await screen.findByLabelText(/5시간 남은 양/)).toHaveTextContent('알 수 없음');
});
test('시계는 실제 시각', async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 11, 9, 5), toFake: ['Date'] });
  render(<App api={new MockOfficeApi()} />);
  expect(await screen.findByLabelText('지금 시각')).toHaveTextContent('09:05');
  vi.useRealTimers();
});
test('진행률을 모르면 %를 숨긴다', async () => {
  render(<App api={new MockOfficeApi()} />); // 시작 설정 중 → progress null
  expect(await screen.findByText('ADR')).not.toHaveTextContent('%');
});
test('창은 Esc와 ✕로 닫히고 높이가 화면 안에 묶인다', async () => {
  window.innerHeight = 1000;
  const onClose = vi.fn();
  render(<Window title="테스트" y={500} onClose={onClose}><p>내용</p></Window>);
  expect(screen.getByRole('dialog').style.maxHeight).toMatch(/^calc\((100vh - 508px|-508px \+ 100vh)\)$/); // jsdom이 calc를 다시 쓴다
  await userEvent.keyboard('{Escape}'); expect(onClose).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByLabelText('닫기')); expect(onClose).toHaveBeenCalledTimes(2);
});
