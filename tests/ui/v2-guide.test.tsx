import { test, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

beforeEach(() => localStorage.clear());
test('처음엔 자동으로 시작하고, 건너뛰면 다시 안 뜬다', async () => {
  const { unmount } = render(<App api={new MockOfficeApi()} />);
  expect(await screen.findByRole('dialog', { name: /1\/8/ })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '건너뛰기' }));
  unmount(); render(<App api={new MockOfficeApi()} />);
  await screen.findByRole('region', { name: '대표실' });
  expect(screen.queryByRole('dialog', { name: /1\/8/ })).toBeNull();
});
test('가이드 메뉴에서 요소 하나만 볼 수 있다', async () => {
  localStorage.setItem('harness.guide.seen', '1');
  render(<App api={new MockOfficeApi()} />);
  await userEvent.click(await screen.findByRole('button', { name: /가이드/ }));
  expect(screen.getAllByRole('menuitem')).toHaveLength(9);
  await userEvent.click(screen.getByRole('menuitem', { name: '재화' }));
  expect(screen.getByRole('dialog')).toHaveTextContent(/5시간|주간|컨텍스트/);
  await userEvent.click(screen.getByRole('button', { name: '닫기' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});
test('8단계를 끝까지 넘기면 끝으로 닫히고 기억한다', async () => {
  render(<App api={new MockOfficeApi()} />);
  await screen.findByRole('dialog', { name: /1\/8/ });
  for (let i = 2; i <= 8; i++) { await userEvent.click(screen.getByRole('button', { name: '다음' })); expect(screen.getByRole('dialog', { name: new RegExp(`${i}/8`) })).toBeInTheDocument(); }
  await userEvent.click(screen.getByRole('button', { name: '끝' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(localStorage.getItem('harness.guide.seen')).toBe('1');
});
test('메뉴는 Esc로 닫힌다', async () => {
  render(<App api={new MockOfficeApi()} />);
  await userEvent.click(await screen.findByRole('button', { name: '건너뛰기' }));
  await userEvent.click(screen.getByRole('button', { name: /가이드/ }));
  expect(screen.getByRole('menu')).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('menu')).toBeNull();
});
