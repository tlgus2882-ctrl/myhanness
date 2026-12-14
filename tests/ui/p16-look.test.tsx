import { test, expect, vi, afterEach } from 'vitest';
import { render, screen, renderHook, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { Sprite } from '../../src/ui/Sprite';
import { useWalk } from '../../src/ui/useWalk';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import type { Employee, Role } from '../../src/domain/team';

afterEach(() => vi.unstubAllGlobals());
const emp = (role: Role, activity: Employee['activity']): Employee =>
  ({ id: role, role, name: role, model: 'sonnet', tool: 'claude-code', status: '대기 중', home: 'a', at: 'a', activity, tools: [] });
const rects = { a: { x: 0, y: 0, w: 10, h: 10, door: 5 } };
const sprite = (e: Employee, level: 1 | 2 | 3) => <Sprite e={e} p={[2, 2]} rects={rects} mid={15} speed={1} level={level} onClick={() => {}} />;

test('역할마다 소품이 있다', () => {
  (['coordinator', 'operator', 'worker', 'advisor', 'reviewer'] as Role[]).forEach(r => {
    const { container, unmount } = render(sprite(emp(r, null), 2));
    const b = container.querySelector('button')!;
    expect(b).toHaveClass(r); expect(b.querySelector('.prop')).not.toBeNull(); unmount();
  });
});
test('코디네이터 책상은 크고 명패가 있다', async () => {
  const { container } = render(<App api={new MockOfficeApi({ setupDone: true, teamSize: 'small' })} />);
  await screen.findAllByTestId('employee');
  const c = container.querySelector('button.desk.coordinator')!;
  expect(c.querySelector('.nameplate')).toHaveTextContent('코디네이터');
  expect(container.querySelectorAll('.nameplate')).toHaveLength(1);
});
test('표시 단계 1에서는 이슈 사건 아이콘만', () => {
  const { rerender } = render(sprite(emp('worker', 'code'), 1));
  expect(screen.getByTestId('employee')).not.toHaveTextContent('⌨️');
  rerender(sprite(emp('worker', 'ask'), 1)); expect(screen.getByTestId('employee')).toHaveTextContent('❓');
  rerender(sprite(emp('worker', 'code'), 2)); expect(screen.getByTestId('employee')).toHaveTextContent('⌨️');
});
test('일시정지 버튼', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  const p = await screen.findByRole('button', { name: '일시정지' });
  expect(p).toHaveAttribute('title', '화면 속 걷기만 멈춰요. 일은 계속돼요');
  await userEvent.click(p);
  expect(p).toHaveAttribute('aria-pressed', 'true'); expect(screen.getByRole('button', { name: '1x' })).toHaveAttribute('aria-pressed', 'false');
});
test('일시정지면 걷지 않고, 다시 누르면 걷는다', () => {
  let q: FrameRequestCallback[] = [];
  const flush = (t: number) => act(() => { const c = q; q = []; c.forEach(f => f(t)); });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => q.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const big = { a: { x: 0, y: 0, w: 10, h: 10, door: 5 } };
  const h = renderHook((a: { p: [number, number]; s: number }) => useWalk('a', a.p, big, 15, a.s), { initialProps: { p: [2, 2] as [number, number], s: 0 } });
  flush(0); flush(1e6);
  h.rerender({ p: [8, 8], s: 0 }); flush(2e6); flush(3e6);
  expect(h.result.current.pos).toEqual([2, 2]);
  h.rerender({ p: [8, 8], s: 1 }); flush(4e6); flush(4e6 + 500);
  expect(h.result.current.pos).not.toEqual([2, 2]);
});
