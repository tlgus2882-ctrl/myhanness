import { test, expect } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const menu = () => within(screen.getByRole('navigation', { name: '건설 메뉴' }));

test('직원 추가 확인을 빠르게 두 번 눌러도 한 번만 요청한다', async () => {
  const api = new MockOfficeApi({ setupDone: true }); const orig = api.requestAddEmployee.bind(api); let calls = 0;
  api.requestAddEmployee = async (i) => { calls++; await new Promise(r => setTimeout(r, 30)); return orig(i); };
  render(<App api={api} />);
  const before = (await api.getState()).staff.length;
  await userEvent.click(await screen.findByRole('button', { name: '직원' }));
  await userEvent.click(screen.getByRole('button', { name: '＋ 직원 추가' }));
  await userEvent.type(screen.getByLabelText('이름'), '새리뷰어');
  await userEvent.dblClick(within(screen.getByRole('dialog')).getByRole('button', { name: '직원 추가' }));
  await waitFor(async () => expect((await api.getState()).staff.length).toBe(before + 1));
  expect(calls).toBe(1);
});
test('이미 놓은 도구는 API 없이 안내', async () => {
  const api = new MockOfficeApi({ setupDone: true }); let calls = 0; const orig = api.placeTool.bind(api);
  api.placeTool = async (t, r) => { calls++; return orig(t, r); };
  render(<App api={api} />);
  await userEvent.click(await screen.findByRole('region', { name: '데이터실' }));
  await userEvent.click(menu().getByRole('button', { name: /GitHub/ }));
  await userEvent.click(menu().getByRole('button', { name: /GitHub/ }));
  expect(menu().getByText(/이미 이 방에 있어요/)).toBeInTheDocument(); expect(calls).toBe(1);
});
test('다른 거절 이유는 그대로 보인다', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  api.placeTool = async () => { throw new Error('X'); };
  render(<App api={api} />);
  await userEvent.click(await screen.findByRole('region', { name: '데이터실' }));
  await userEvent.click(menu().getByRole('button', { name: /GitHub/ }));
  expect(await menu().findByText(/X/)).toBeInTheDocument();
  expect(menu().queryByText(/이미 이 방에 있어요/)).toBeNull();
});
test('역할을 바꾸면 들어갈 방이 맞는 방으로 돌아간다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.click(await screen.findByRole('button', { name: '직원' }));
  await userEvent.click(screen.getByRole('button', { name: '＋ 직원 추가' }));
  const room = screen.getByLabelText('들어갈 방') as HTMLSelectElement;
  await userEvent.selectOptions(room, 'server');
  await userEvent.selectOptions(screen.getByLabelText('역할'), 'advisor');
  expect(room.value).toBe('advice');
});
