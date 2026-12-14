import { test, expect, vi, afterEach } from 'vitest';
import { render, screen, renderHook, act } from '@testing-library/react';
import { OfficeView } from '../../src/ui/OfficeView';
import { useLeavers } from '../../src/ui/useLeavers';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import type { Employee } from '../../src/domain/team';

afterEach(() => vi.unstubAllGlobals());
let q: FrameRequestCallback[] = [];
const flush = (t: number) => act(() => { const c = q; q = []; c.forEach(f => f(t)); });
const manual = () => { q = []; vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => q.push(cb)); vi.stubGlobal('cancelAnimationFrame', () => {}); };
const run = () => { let t = 1e6; flush(t); for (let i = 0; i < 200 && q.length; i++) flush(t += 250); };

const setup = async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' });
  const s = await api.getState();
  const view = (staff: Employee[], onOpen = vi.fn()) => <OfficeView state={{ ...s, staff }} api={api} zoom={1} setZoom={() => {}} speed={1} selectedRoom={null} setSelectedRoom={() => {}} open={onOpen} />;
  return { s, view };
};
const has = (name: string) => screen.queryAllByRole('button', { name: new RegExp(`^${name},`) }).length;

test('내보낸 직원은 문으로 걸어 나간 뒤 사라진다', async () => {
  manual();
  const { s, view } = await setup();
  const r = render(view(s.staff)); flush(0); run();
  const gone = s.staff.find(e => e.role === 'reviewer')!;
  r.rerender(view(s.staff.filter(e => e !== gone)));
  expect(has(gone.name)).toBe(1);
  run();
  expect(has(gone.name)).toBe(0);
});
test('여러 명을 내보내도 모두 나간 뒤 사라진다', async () => {
  manual();
  const { s, view } = await setup();
  const r = render(view(s.staff)); flush(0); run();
  const out = s.staff.filter(e => e.role === 'reviewer' || e.role === 'worker');
  expect(out.length).toBeGreaterThan(1);
  r.rerender(view(s.staff.filter(e => !out.includes(e))));
  out.forEach(e => expect(has(e.name)).toBe(1));
  run();
  out.forEach(e => expect(has(e.name)).toBe(0));
});
test('걸어 나가는 직원은 눌러도 창이 열리지 않는다', async () => {
  manual();
  const { s, view } = await setup();
  const open = vi.fn();
  const r = render(view(s.staff, open)); flush(0); run();
  const gone = s.staff.find(e => e.role === 'reviewer')!;
  r.rerender(view(s.staff.filter(e => e !== gone), open));
  const b = screen.getByRole('button', { name: new RegExp(`^${gone.name},`) });
  b.click();
  expect(open).not.toHaveBeenCalled();
  expect(b).toBeDisabled();
});
test('prefers-reduced-motion이면 바로 사라진다', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('prefers-reduced-motion'), addEventListener() {}, removeEventListener() {} }));
  const { s, view } = await setup();
  const r = render(view(s.staff));
  const gone = s.staff.find(e => e.role === 'reviewer')!;
  r.rerender(view(s.staff.filter(e => e !== gone)));
  expect(has(gone.name)).toBe(0);
});
test('useLeavers: 빠진 직원만 돌려주고 gone 뒤 빠진다. 이미 leaving이면 넣지 않는다', async () => {
  const { s } = await setup();
  const [a, b, c] = s.staff;
  const { result, rerender } = renderHook(({ st }) => useLeavers(st), { initialProps: { st: [a, b, { ...c, leaving: true }] } });
  rerender({ st: [a] });
  expect(result.current.leavers.map(e => e.id)).toEqual([b.id]);
  expect(result.current.leavers[0]).toMatchObject({ leaving: true, at: b.home ?? b.at, activity: null });
  act(() => result.current.gone(b.id));
  expect(result.current.leavers).toEqual([]);
});
