import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('가구 창은 보기 전용', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.click(await screen.findByRole('button', { name: /GitHub 가구/ }));
  const d = screen.getByRole('dialog');
  expect(within(d).queryByRole('textbox')).toBeNull();
  expect(within(d).getByRole('log')).toBeInTheDocument();
  expect(within(d).getByRole('button', { name: '연결 끊기…' })).toBeInTheDocument();
});
test('끊으면 연결 안 됨 칸으로, 가구는 흐리게 남는다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.click(await screen.findByRole('button', { name: /GitHub 가구/ }));
  await userEvent.click(screen.getByRole('button', { name: '연결 끊기…' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Bash(gh *)');
  await userEvent.click(screen.getByRole('button', { name: '연결 끊기' }));
  expect(await screen.findByRole('button', { name: /GitHub 가구, 연결 안 됨/ })).toHaveClass('off');
});
test('목록 밖 도구: 이름은 명령에서, 두 번 확인', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: '＋ 목록에 없는 도구' }));
  await userEvent.type(screen.getByLabelText('설치 명령'), 'brew install ripgrep');
  expect(screen.getByRole('dialog')).toHaveTextContent('이름: ripgrep');
  expect(screen.queryByLabelText(/이름/, { selector: 'input' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: '다음: 명령 확인' }));
  expect(screen.getByRole('button', { name: '다음' })).toBeDisabled();
  await userEvent.click(screen.getByRole('checkbox', { name: '명령을 직접 확인했어요' }));
  await userEvent.click(screen.getByRole('button', { name: '다음' }));
  await userEvent.click(screen.getByRole('button', { name: '실행' }));
  expect((await api.getState()).installed).toContain('ripgrep');
});
test('셸 기호가 든 명령은 다음으로 못 간다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.click(await screen.findByRole('button', { name: '＋ 목록에 없는 도구' }));
  await userEvent.type(screen.getByLabelText('설치 명령'), 'brew install x; rm -rf ~');
  await userEvent.click(screen.getByRole('button', { name: '다음: 명령 확인' }));
  expect(screen.getByRole('dialog', { name: /직접 추가/ })).toHaveTextContent(/셸 기호/);
});
test('context7 설치는 이유만 보이고 실행 버튼이 없다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.click(await screen.findByRole('button', { name: /Context7/i }));
  const d = await screen.findByRole('dialog');
  expect(await within(d).findByRole('alert')).toBeInTheDocument();
  expect(within(d).queryByRole('button', { name: '실행' })).toBeNull();
});
