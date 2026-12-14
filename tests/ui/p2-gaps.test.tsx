import { test, expect, vi } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { RemoveEmployees } from '../../src/ui/StaffWindows';
import { ChatBar } from '../../src/ui/ChatBar';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const small = () => new MockOfficeApi({ setupDone: true, teamSize: 'small' });

test('프로그램을 바꾸면 모델이 그 프로그램의 첫 모델로 바뀐다', async () => {
  const api = small(); render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /어드바이저, 어드바이저/ }));
  const model = async () => (await api.getState()).staff.find(e => e.id === 'advisor')!.model;
  const rts = (await api.getState()).runtimes;
  const other = rts.find(r => r.name !== 'Claude Code')!, claude = rts.find(r => r.name === 'Claude Code')!;
  await userEvent.selectOptions(screen.getByLabelText('AI 모델'), claude.models.at(-1)!);
  await userEvent.selectOptions(screen.getByLabelText('AI 프로그램'), other.name);
  await vi.waitFor(async () => expect(await model()).toBe(other.models[0]));
  await userEvent.selectOptions(screen.getByLabelText('AI 프로그램'), 'Claude Code');
  await vi.waitFor(async () => expect(await model()).toBe(claude.models[0]));
});

test('방 제거는 최종 승인 전에는 방이 그대로다', async () => {
  const api = small(); render(<App api={api} />);
  const st = await api.getState();
  const room = st.rooms.find(r => !r.fixed && r.kind !== 'ceo' && r.kind !== 'inbox' && !st.staff.some(e => e.home === r.id))!;
  await userEvent.click(await screen.findByRole('button', { name: '방' }));
  await userEvent.click(screen.getByRole('button', { name: '－ 방 제거' }));
  await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(room.name) }));
  await userEvent.click(screen.getByRole('button', { name: '선택한 방 제거' }));
  expect(await screen.findByText('정말 지울까요?')).toBeInTheDocument();
  expect((await api.getState()).rooms.map(r => r.id)).toContain(room.id);
  await userEvent.click(screen.getByRole('button', { name: '지우기' }));
  await vi.waitFor(async () => expect((await api.getState()).rooms.map(r => r.id)).not.toContain(room.id));
});

test('어드바이저를 모두 내보내면 상담 요청은 코디네이터가 받아요가 보인다', async () => {
  const api = small(); const state = await api.getState();
  const ids = state.staff.filter(e => e.role === 'advisor').map(e => e.id);
  expect(ids.length).toBeGreaterThan(0);
  render(<RemoveEmployees api={api} state={state} ids={ids} onClose={() => {}} />);
  expect(await screen.findByText(/상담 요청은 코디네이터가 받아요/)).toBeInTheDocument();
});

test('다른 AI를 추가하면 목록에 나타난다', async () => {
  const api = small(); render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /어드바이저, 어드바이저/ }));
  await userEvent.selectOptions(screen.getByLabelText('AI 프로그램'), '＋ 다른 AI 추가…');
  const d = await screen.findByRole('dialog', { name: '다른 AI 추가' });
  await userEvent.type(within(d).getByLabelText('이름'), 'Aider');
  await userEvent.type(within(d).getByLabelText('명령'), 'aider --yes');
  await userEvent.click(within(d).getByRole('button', { name: '확인' }));
  await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: '다른 AI 추가' })).toBeNull());
  await userEvent.click(await screen.findByRole('button', { name: /어드바이저, 어드바이저/ }));
  expect(await screen.findByRole('option', { name: 'Aider' })).toBeInTheDocument();
});

test('한글 입력 중 Enter는 보내지 않는다', async () => {
  const api = small(); const send = vi.spyOn(api, 'sendToCoordinator');
  render(<ChatBar api={api} state={await api.getState()} open={() => {}} />);
  const input = screen.getByLabelText('코디네이터에게 말하기');
  fireEvent.change(input, { target: { value: '안녕' } });
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
  expect(send).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(send).toHaveBeenCalledTimes(1);
});

test('Enter와 클릭이 겹쳐도 한 번만 보낸다', async () => {
  const api = small(); const send = vi.spyOn(api, 'sendToCoordinator').mockReturnValue(new Promise(() => {}));
  render(<ChatBar api={api} state={await api.getState()} open={() => {}} />);
  const input = screen.getByLabelText('코디네이터에게 말하기');
  fireEvent.change(input, { target: { value: '안녕' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await userEvent.click(screen.getByRole('button', { name: '보내기' }));
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(send).toHaveBeenCalledTimes(1);
});
