import { test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('결재함 답이 거절되면 이유를 보인다', async () => {
  const api = new MockOfficeApi();
  api.answer = vi.fn().mockRejectedValue(new Error('서버가 거절했어요'));
  render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /결재함/ }));
  const d = screen.getByRole('dialog');
  const card = (await within(d).findAllByRole('button', { name: /./ })).find(b => b.classList.contains('card'))!;
  await userEvent.click(card);
  expect(await within(d).findByRole('alert')).toHaveTextContent('서버가 거절했어요');
  expect(card).toBeEnabled();
});

test('승인 실패 뒤 다시 요청', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  const real = api.approve.bind(api);
  api.approve = vi.fn().mockRejectedValueOnce(new Error('명령이 실패했어요: exit 1')).mockImplementation(real);
  const req = vi.spyOn(api, 'requestDisconnect');
  render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /GitHub 가구/ }));
  await userEvent.click(screen.getByRole('button', { name: '연결 끊기…' }));
  await userEvent.click(await screen.findByRole('button', { name: '연결 끊기' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('명령이 실패했어요: exit 1');
  expect(req).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole('button', { name: '다시 요청' }));
  await screen.findByRole('button', { name: '연결 끊기' });
  expect(req).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('dialog')).toHaveTextContent('permissions.deny');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('직원 추가 창은 입력에 맞춰 바뀔 것을 보인다', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: '직원' }));
  await userEvent.click(screen.getByRole('button', { name: '＋ 직원 추가' }));
  const d = screen.getByRole('dialog');
  await userEvent.type(within(d).getByLabelText('이름'), '새리뷰어');
  expect(within(d).getByText(/^\.claude\/agents\//)).toBeInTheDocument();
  const before = (await api.getState()).staff.length;
  await userEvent.click(within(d).getByRole('button', { name: '직원 추가' }));
  expect((await api.getState()).staff.length).toBe(before + 1);
});

test('명령 이름을 모르는 직접 추가 CLI는 이름 칸을 보인다', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  await api.approve((await api.requestCustomInstall('brew install ripgrep')).approvalId);
  (api as unknown as { set(p: object): void }).set({ tools: (await api.getState()).tools.map(t => (t.id === 'ripgrep' ? { ...t, bins: [] } : t)) });
  const spy = vi.spyOn(api, 'setToolBins');
  render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /ripgrep 가구/ }));
  await userEvent.type(await screen.findByLabelText('실행 명령 이름'), 'rg');
  await userEvent.click(screen.getByRole('button', { name: '이름 저장' }));
  expect(spy).toHaveBeenCalledWith('ripgrep', ['rg']);
});
