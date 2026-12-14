import { test, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const NOTE = '모든 직원은 기본으로 Read·Grep·Glob·Bash를 써요(리뷰어 포함). 코드 직원은 Edit·Write도 써요';
async function open(setTool: (orig: () => Promise<void>) => Promise<void>) {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' });
  const orig = api.setEmployeeTool.bind(api);
  api.setEmployeeTool = (id, t, on) => setTool(() => orig(id, t, on));
  render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /어드바이저, 어드바이저/ }));
  return api;
}
test('권한 설명 한 줄', async () => {
  await open(f => f());
  expect(screen.getByRole('dialog')).toHaveTextContent(NOTE);
});
test('체크를 누르면 끝날 때까지 적용 중… 이고 잠긴다', async () => {
  let done!: () => void;
  await open(f => new Promise<void>(r => { done = () => void f().then(() => r()); }));
  const box = screen.getByRole('checkbox', { name: /Notion/ });
  await userEvent.click(box);
  expect(screen.getByText('적용 중…')).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: /Notion/ })).toBeDisabled();
  done();
  await waitFor(() => expect(screen.queryByText('적용 중…')).toBeNull());
  expect(screen.getByRole('checkbox', { name: /Notion/ })).toBeEnabled();
});
test('요청이 실패해도 적용 중…이 사라지고 다시 누를 수 있다', async () => {
  await open(() => Promise.reject(new Error('안 돼요')));
  await userEvent.click(screen.getByRole('checkbox', { name: /Notion/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('안 돼요');
  expect(screen.queryByText('적용 중…')).toBeNull();
  expect(screen.getByRole('checkbox', { name: /Notion/ })).toBeEnabled();
});
