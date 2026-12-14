import { test, expect, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { InstallWindow, FurnitureWindow } from '../../src/ui/ToolWindows';
import { InboxWindow } from '../../src/ui/InboxWindow';
import { EmployeeWindow, RemoveEmployees, ROLE_KO } from '../../src/ui/StaffWindows';
import { ChatBar } from '../../src/ui/ChatBar';
import { createDecision } from '../../src/domain/decision';
import { ROLE_KO as DOMAIN_ROLE_KO } from '../../src/domain/team';
import { workRooms } from '../../src/domain/rooms';

const setup = async (opts: ConstructorParameters<typeof MockOfficeApi>[0] = { setupDone: true, teamSize: 'small' }) => {
  const api = new MockOfficeApi(opts);
  return { api, state: await api.getState() };
};

test('설치 창은 열 때 고른 방 이름을 보여 준다', async () => {
  const { api, state } = await setup();
  const room = workRooms(state.rooms)[0];
  const toolId = state.tools.find(t => !state.installed.includes(t.id))!.id;
  render(<InstallWindow api={api} state={state} toolId={toolId} selectedRoom={room.id} onClose={() => {}} />);
  expect(await screen.findByText(`놓을 방: ${room.name} (창을 연 뒤 고른 방은 반영되지 않아요)`)).toBeInTheDocument();
});

test('방을 고르지 않고 열면 놓을 방 줄이 없다', async () => {
  const { api, state } = await setup();
  const toolId = state.tools.find(t => !state.installed.includes(t.id))!.id;
  render(<InstallWindow api={api} state={state} toolId={toolId} selectedRoom={null} onClose={() => {}} />);
  await screen.findByRole('button', { name: '실행' });
  expect(screen.queryByText(/놓을 방/)).toBeNull();
});

test('가구 치우기가 실패하면 알린다', async () => {
  const { api, state } = await setup({ setupDone: true });
  vi.spyOn(api, 'unplace').mockRejectedValue(new Error('치울 수 없어요'));
  render(<FurnitureWindow api={api} state={state} placementId={state.placements.find(p => p.toolId === 'github')!.id} open={() => {}} onClose={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: '이 자리에서 치우기' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('치울 수 없어요');
  expect(screen.getByRole('button', { name: '이 자리에서 치우기' })).toBeEnabled();
});

test('결재함 도구 요청 카드는 id로 창을 연다', async () => {
  const { api, state } = await setup();
  const mk = (cards: { id: string; label: string }[]) => ({ ...state, decisions: [createDecision({ id: 'd1', question: '도구 요청', risky: true, source: 'claude', toolRequest: 'foo', cards })] });
  vi.spyOn(api, 'answer').mockResolvedValue({ accepted: true });
  const open = vi.fn();
  const { unmount } = render(<InboxWindow api={api} state={mk([{ id: 'add', label: '다른 글자' }, { id: 'deny', label: '안 써요' }])} onClose={() => {}} open={open} />);
  await userEvent.click(screen.getByRole('button', { name: '다른 글자' }));
  await waitFor(() => expect(open).toHaveBeenCalledWith({ kind: 'customTool', request: 'foo' }));
  unmount();
  const open2 = vi.fn();
  render(<InboxWindow api={api} state={mk([{ id: 'add', label: '직접 추가 창 열기' }, { id: 'deny', label: '안 써요' }])} onClose={() => {}} open={open2} />);
  await userEvent.click(screen.getByRole('button', { name: '안 써요' }));
  await waitFor(() => expect(api.answer).toHaveBeenCalledTimes(2));
  expect(open2).not.toHaveBeenCalled();
});

test('직원 창 선택 상자는 바꾸는 동안 잠긴다', async () => {
  const { api, state } = await setup();
  let fail!: (e: Error) => void;
  vi.spyOn(api, 'assignRole').mockReturnValue(new Promise<void>((_, rej) => { fail = rej; }));
  render(<EmployeeWindow api={api} state={state} employeeId="advisor" open={() => {}} onClose={() => {}} />);
  const boxes = () => [screen.getByLabelText('일하는 방'), screen.getByLabelText('AI 프로그램'), screen.getByLabelText('AI 모델')];
  const model = state.runtimes.find(r => r.name === state.staff.find(e => e.id === 'advisor')!.tool)!.models.at(-1)!;
  await userEvent.selectOptions(screen.getByLabelText('AI 모델'), model);
  boxes().forEach(b => expect(b).toBeDisabled());
  fail(new Error('실패'));
  await waitFor(() => boxes().forEach(b => expect(b).toBeEnabled()));
});

test('실패한 직원은 일하는 중으로 세지 않는다', async () => {
  const { api, state } = await setup();
  const staff = state.staff.map(e => (e.id === 'advisor' ? { ...e, activity: 'fail' as const } : e));
  render(<RemoveEmployees api={api} state={{ ...state, staff }} ids={['advisor']} onClose={() => {}} />);
  await screen.findByText('정말 내보낼까요?');
  expect(screen.queryByText(/지금 일하는 중이에요/)).toBeNull();
});

test('적용 중 표시는 status다', async () => {
  const { api, state } = await setup();
  vi.spyOn(api, 'setEmployeeTool').mockReturnValue(new Promise(() => {}));
  render(<EmployeeWindow api={api} state={state} employeeId="advisor" open={() => {}} onClose={() => {}} />);
  const box = screen.getAllByRole('checkbox').find(c => !(c as HTMLInputElement).disabled)!;
  await userEvent.click(box);
  expect(screen.getByRole('status')).toHaveTextContent('적용 중…');
});

test('대화창 실패 알림은 글을 고치면 사라지고 다시 실패하면 다시 보인다', async () => {
  const { api, state } = await setup();
  vi.spyOn(api, 'sendToCoordinator').mockRejectedValue(new Error('x'));
  render(<ChatBar api={api} state={state} open={() => {}} />);
  const box = screen.getByLabelText('코디네이터에게 말하기');
  await userEvent.type(box, '안녕{Enter}');
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  await userEvent.type(box, '!');
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(await screen.findByRole('alert')).toHaveTextContent('코디네이터에게 전하지 못했어요');
});

test('ROLE_KO는 domain에서 온다', () => {
  expect(ROLE_KO).toBe(DOMAIN_ROLE_KO);
});
