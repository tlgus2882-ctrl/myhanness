import { test, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { InboxWindow } from '../../src/ui/InboxWindow';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

beforeEach(() => localStorage.clear());
test('가이드 1단계는 시작 설정부터 안내', async () => {
  render(<App api={new MockOfficeApi()} />);
  expect(await screen.findByRole('dialog', { name: /1\/8/ })).toHaveTextContent(/처음에는 여기서 시작 설정\(질문 6개\)부터 해요\. 결재 1건을 눌러 보세요\./);
});
test('설정을 마친 빈 결재함', async () => {
  localStorage.setItem('harness.guide.seen', '1');
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.click(await screen.findByRole('button', { name: /결재/ }));
  expect(await screen.findByText('시작 설정을 마쳤어요. 결재할 것이 생기면 여기에 올라와요.')).toBeInTheDocument();
});
test('설정 중 결재가 없으면 기존 문구', async () => {
  const api = new MockOfficeApi();
  const s = { ...(await api.getState()), decisions: [], setupStep: 0 };
  render(<InboxWindow api={api} state={s} onClose={() => {}} open={() => {}} />);
  expect(screen.getByText('결재할 것이 없어요')).toBeInTheDocument();
});
