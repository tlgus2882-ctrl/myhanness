import { expect, test } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Window } from '../../src/ui/Window';
import { App } from '../../src/ui/App';
import { ChatBar } from '../../src/ui/ChatBar';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('left를 주면 왼쪽에 붙는다', () => {
  const { unmount } = render(<Window title="t" onClose={() => {}} left><p>x</p></Window>);
  const d = screen.getByRole('dialog');
  expect(d.style.left).toBe('12px'); expect(d.style.right).toBe('auto');
  unmount();
  render(<Window title="t" onClose={() => {}}><p>x</p></Window>);
  expect(screen.getByRole('dialog').style.left).toBe('');
});
test('오른쪽 절반에서 가구를 누르면 창이 왼쪽에', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  const s = await api.getState();
  render(<App api={api} />);
  const rooms = await screen.findAllByRole('region');
  fireEvent.doubleClick(rooms[0], { clientX: window.innerWidth - 10 });
  expect((await screen.findByRole('dialog')).style.left).toBe('12px');
  expect(s.rooms.length).toBeGreaterThan(0);
});
test('왼쪽 절반에서 누르면 기본 위치', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  render(<App api={api} />);
  const rooms = await screen.findAllByRole('region');
  fireEvent.doubleClick(rooms[0], { clientX: 5 });
  expect((await screen.findByRole('dialog')).style.left).toBe('');
});
test('최근 기록 span에 title', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  const state = await api.getState();
  state.log.push({ text: '아주 긴 기록 한 줄' } as any);
  const { container } = render(<ChatBar api={api} state={state} open={() => {}} />);
  const sp = container.querySelectorAll('.recent > span');
  expect(sp.length).toBeGreaterThan(0);
  sp.forEach(s => expect(s.getAttribute('title')).toBe(s.firstChild!.textContent));
});
