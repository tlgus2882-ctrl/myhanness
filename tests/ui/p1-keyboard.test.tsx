import { test, expect, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

beforeEach(() => localStorage.clear());

test('Tab으로 확대 버튼에 간 뒤 스페이스바는 버튼을 누른다(50%가 아니다)', async () => {
  localStorage.setItem('harness.guide.seen', '1');
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await screen.findByRole('region', { name: '대표실' });
  const zoom = screen.getByLabelText('확대');
  for (let i = 0; i < 40 && document.activeElement !== zoom; i++) await userEvent.tab();
  expect(zoom).toHaveFocus();
  await userEvent.keyboard(' ');
  expect(screen.getByLabelText('확대 비율')).toHaveTextContent('125%');
});

test('가이드 창에서 Tab·Shift+Tab은 창 안을 돈다', async () => {
  render(<App api={new MockOfficeApi()} />);
  const dlg = await screen.findByRole('dialog', { name: /1\/8/ });
  const skip = screen.getByRole('button', { name: '건너뛰기' }), next = screen.getByRole('button', { name: '다음' });
  expect(dlg).toContainElement(next);
  expect(next).toHaveFocus();
  await userEvent.tab(); expect(skip).toHaveFocus();
  await userEvent.tab({ shift: true }); expect(next).toHaveFocus();
});

test('가이드 확대·축소 단계 글에 빈 곳에서 스페이스바가 든다', async () => {
  localStorage.setItem('harness.guide.seen', '1');
  render(<App api={new MockOfficeApi()} />);
  await userEvent.click(await screen.findByRole('button', { name: /가이드/ }));
  await userEvent.click(screen.getByRole('menuitem', { name: '확대·축소' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('빈 곳에서 스페이스바');
});

test('Tab 뒤 상태가 한 번 바뀌어도 스페이스바는 여전히 버튼을 누른다', async () => {
  localStorage.setItem('harness.guide.seen', '1');
  const api = new MockOfficeApi({ setupDone: true });
  render(<App api={api} />);
  await screen.findByRole('region', { name: '대표실' });
  const zoom = screen.getByLabelText('확대');
  for (let i = 0; i < 40 && document.activeElement !== zoom; i++) await userEvent.tab();
  expect(zoom).toHaveFocus();
  await act(() => api.resizeRoom('ceo', { w: 12 }));
  await userEvent.keyboard(' ');
  expect(screen.getByLabelText('확대 비율')).toHaveTextContent('125%');
});
