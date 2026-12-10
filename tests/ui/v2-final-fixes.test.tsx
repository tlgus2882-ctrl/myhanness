import { test, expect } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { layoutRooms } from '../../src/domain/rooms';
import { CELL } from '../../src/ui/Sprite';

const zoomText = () => screen.getByLabelText('확대 비율');

test('I1 스페이스: 방금 누른 버튼을 또 누르지 않고 50%', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await screen.findByRole('region', { name: '대표실' });
  await userEvent.click(screen.getByLabelText('확대')); expect(zoomText()).toHaveTextContent('125%');
  await userEvent.keyboard(' '); expect(zoomText()).toHaveTextContent('50%');
});
test('I1 스페이스: 창 안 버튼에서는 확대를 건드리지 않는다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.dblClick(await screen.findByRole('region', { name: 'A팀' }));
  const dlg = screen.getByRole('dialog');
  within(dlg).getAllByRole('button')[0].focus();
  await userEvent.keyboard(' ');
  expect(zoomText()).toHaveTextContent('100%');
});
test('I2 책상 위치는 방 기준: 앞 방이 커져도 같은 방 안에 있다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' });
  const s0 = await api.getState();
  const emp = s0.staff.filter(e => e.home).at(-1)!, home = emp.home!;
  await api.setSeat(emp.id, [2, 2]);
  const { container } = render(<App api={api} />);
  await screen.findByRole('region', { name: 'A팀' });
  const idx = s0.staff.filter(e => e.home).indexOf(emp);
  const left = () => parseFloat((container.querySelectorAll('button.desk')[idx] as HTMLElement).style.left);
  const x0 = layoutRooms(s0.rooms).rects[home].x;
  expect(left()).toBe((x0 + 2) * CELL);
  await api.resizeRoom('ceo', { w: 12 }); await api.addRoom({ name: '새방', kind: 'general', row: 0 }); await api.resizeRoom('advice', { w: 9 });
  const s1 = await api.getState();
  const x1 = layoutRooms(s1.rooms).rects[home].x;
  expect(x1).not.toBe(x0);
  await waitFor(() => expect(left()).toBe((x1 + 2) * CELL));
});
test('I3 대상이 사라지면 창을 닫는다(Esc로 방 선택이 풀린다)', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' });
  render(<App api={api} />);
  await userEvent.dblClick(await screen.findByRole('region', { name: 'A팀' }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  const s = await api.getState();
  const moves = Object.fromEntries(s.staff.filter(e => e.home === 'teamA').map(e => [e.id, 'teamB']));
  await api.approve((await api.requestRemoveRooms(['teamA'], moves)).approvalId);
  await new Promise(r => setTimeout(r, 0));
  expect(screen.queryByRole('dialog')).toBeNull();
  const b = screen.getByRole('region', { name: 'B팀' });
  await userEvent.click(b); expect(b).toHaveClass('sel');
  await userEvent.keyboard('{Escape}'); expect(b).not.toHaveClass('sel');
});
test('I4 방 창을 열면 그 방이 선택되고, 방은 키보드로도 고른다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await screen.findByRole('region', { name: 'A팀' });
  await userEvent.click(screen.getByRole('button', { name: '방' }));
  await userEvent.click(screen.getByRole('button', { name: /^B팀/ }));
  expect(screen.getByRole('region', { name: 'B팀' })).toHaveClass('sel');
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '선택 해제' }));
  const a = screen.getByRole('region', { name: '상담실' });
  a.focus(); await userEvent.keyboard('{Enter}'); expect(a).toHaveClass('sel');
});
test('I9 결재함: 이미 답했어요와 적던 글은 결재마다 새로', async () => {
  const api = new MockOfficeApi();
  const real = api.answer.bind(api); let first = true;
  api.answer = async (id, c) => { if (first) { first = false; return { accepted: false }; } return real(id, c); };
  render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /결재함/ }));
  const dlg = screen.getByRole('dialog');
  await userEvent.type(screen.getByLabelText('직접 답하기'), '적던 글');
  await userEvent.click(within(dlg).getAllByRole('button').find(b => b.classList.contains('card'))!);
  expect(await screen.findByText('이미 답했어요')).toBeInTheDocument();
  const d = (await api.getState()).decisions[0];
  await real(d.id, d.cards[0].id);
  await new Promise(r => setTimeout(r, 0));
  expect(screen.queryByText('이미 답했어요')).toBeNull();
  expect(screen.getByLabelText('직접 답하기')).toHaveValue('');
});
