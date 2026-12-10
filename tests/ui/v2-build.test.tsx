import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('세 탭 모두 ＋ 칩이 있고 같은 창 모양', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  for (const [tab, add] of [['방', '방 추가'], ['직원', '직원 추가']]) {
    await userEvent.click(await screen.findByRole('button', { name: tab }));
    await userEvent.click(screen.getByRole('button', { name: `＋ ${add}` }));
    expect(screen.getByRole('dialog')).toHaveTextContent('바뀔 것');
    await userEvent.click(screen.getByRole('button', { name: '취소' }));
  }
});
test('방을 고른 뒤 연결된 도구를 누르면 그 방에 놓인다', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  await userEvent.click(await screen.findByRole('region', { name: '데이터실' }));
  await userEvent.click(within(screen.getByRole('navigation', { name: '건설 메뉴' })).getByRole('button', { name: /GitHub/ }));
  expect((await api.getState()).placements.some(p => p.toolId === 'github' && p.room === 'data')).toBe(true);
});
test('방 크기 −/＋', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  await userEvent.dblClick(await screen.findByRole('region', { name: '서버실' }));
  await userEvent.click(screen.getByRole('button', { name: '가로 늘리기' }));
  expect((await api.getState()).rooms.find(r => r.id === 'server')!.w).toBe(7);
});
test('직원 있는 방 제거: 갈 방을 정하고 함께 처리', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' }); render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: '방' }));
  await userEvent.click(screen.getByRole('button', { name: '－ 방 제거' }));
  await userEvent.click(screen.getByRole('checkbox', { name: /검수실/ }));
  await userEvent.click(screen.getByRole('button', { name: '선택한 방 제거' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('직원 2명은 어디로 갈까요?');
  await userEvent.click(screen.getByRole('button', { name: '직원 옮기고 지우기' }));
  expect((await api.getState()).rooms.some(r => r.id === 'review')).toBe(false);
});
test('대표실·결재함은 제거 목록에 없다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.click(await screen.findByRole('button', { name: '방' }));
  await userEvent.click(screen.getByRole('button', { name: '－ 방 제거' }));
  expect(screen.queryByRole('checkbox', { name: /대표실|결재함/ })).toBeNull();
});
