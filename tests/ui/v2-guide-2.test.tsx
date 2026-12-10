import { test, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

test('저장소 읽기가 실패해도 앱이 뜬다', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('x'); });
  render(<App api={new MockOfficeApi()} />);
  expect(await screen.findByRole('region', { name: '대표실' })).toBeInTheDocument();
});
test('저장소 쓰기가 실패해도 건너뛰기로 닫힌다', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('x'); });
  render(<App api={new MockOfficeApi()} />);
  await screen.findByRole('dialog', { name: /1\/8/ });
  await userEvent.click(screen.getByRole('button', { name: '건너뛰기' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});
test('첫 단계에도 스포트라이트가 있다', async () => {
  const { container } = render(<App api={new MockOfficeApi()} />);
  await screen.findByRole('dialog', { name: /1\/8/ });
  expect(container.querySelector('.guide-spot')).not.toBeNull();
});
test('Esc로 투어가 닫히고 기억하며, 다음 버튼에 포커스가 있다', async () => {
  render(<App api={new MockOfficeApi()} />);
  await screen.findByRole('dialog', { name: /1\/8/ });
  expect(screen.getByRole('button', { name: '다음' })).toHaveFocus();
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(localStorage.getItem('harness.guide.seen')).toBe('1');
});
test('한 단계 보기도 Esc로 닫힌다', async () => {
  localStorage.setItem('harness.guide.seen', '1');
  render(<App api={new MockOfficeApi()} />);
  await userEvent.click(await screen.findByRole('button', { name: /가이드/ }));
  await userEvent.click(screen.getByRole('menuitem', { name: '재화' }));
  expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus();
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
});
