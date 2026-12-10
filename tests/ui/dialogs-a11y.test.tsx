import { test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Office } from '../../src/ui/Office';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const mk = () => new MockOfficeApi({ teamSize: 'small' });

test('취소하면 포커스가 연 버튼으로 돌아온다', async () => {
  render(<Office api={mk()} />);
  const btn = await screen.findByRole('button', { name: /Notion 들이기/ });
  await userEvent.click(btn);
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '취소' }));
  expect(btn).toHaveFocus();
});
test('Esc로 닫아도 포커스가 돌아온다', async () => {
  render(<Office api={mk()} />);
  const btn = (await screen.findAllByRole('button', { name: /워커/ }))[0];
  await userEvent.click(btn);
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(btn).toHaveFocus();
});
test('Tab은 대화창 안에서 맴돈다', async () => {
  render(<Office api={mk()} />);
  await userEvent.click(await screen.findByRole('button', { name: /Notion 들이기/ }));
  const d = screen.getByRole('dialog');
  within(d).getByRole('button', { name: '취소' }).focus();
  await userEvent.tab();
  expect(within(d).getByRole('button', { name: '실행' })).toHaveFocus();
  await userEvent.tab({ shift: true });
  expect(within(d).getByRole('button', { name: '취소' })).toHaveFocus();
  await userEvent.tab();
  expect(d.contains(document.activeElement)).toBe(true);
});
test('실행을 두 번 눌러도 한 번만 승인하고 오류가 없다', async () => {
  const api = mk();
  const spy = vi.spyOn(api, 'approveInstall');
  render(<Office api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /Notion 들이기/ }));
  const run = within(screen.getByRole('dialog')).getByRole('button', { name: '실행' });
  await userEvent.dblClick(run);
  expect(spy).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alert')).toBeNull();
});
test('연결된 가구를 빼면 제거 명령을 보여 주고 실행하면 연결이 풀린다', async () => {
  const api = mk();
  render(<Office api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /Notion 들이기/ }));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '실행' }));
  await userEvent.click(await screen.findByRole('button', { name: 'notion 빼기' }));
  const d = screen.getByRole('dialog');
  expect(within(d).getByText(/claude mcp remove --scope local notion/)).toBeInTheDocument();
  await userEvent.click(within(d).getByRole('button', { name: '실행' }));
  expect((await api.getState()).furniture.find(f => f.toolId === 'notion')!.connected).toBe(false);
});
