import { test, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GuideStep, unionRect, STEPS } from '../../src/ui/Guide';
import { startPoint } from '../../src/ui/useWalk';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ''; });
const R = (left: number, top: number, width = 10, height = 10) => ({ left, top, width, height }) as DOMRect;

test('unionRect', () => {
  expect(unionRect([R(0, 0), R(20, 5)])).toMatchObject({ left: 0, top: 0, width: 30, height: 15 });
  expect(unionRect([])).toBeUndefined();
});
const meters = (tops: number[]) => {
  document.body.innerHTML = tops.map(() => '<div class="meter"></div>').join('');
  const els = [...document.querySelectorAll('.meter')];
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return R(els.indexOf(this) * 100, tops[els.indexOf(this)]); });
};
const ZI = STEPS.findIndex(s => s.name === '재화');
const noop = () => {};
test('재화 단계는 계기판 전부를 감싼다', () => {
  meters([0, 0, 0]);
  const { container } = render(<GuideStep i={ZI} tour onNext={noop} onDone={noop} />);
  expect((container.querySelector('.guide-spot') as HTMLElement).style.width).toBe('218px');
});
test('확대·축소하면 다시 잰다', () => {
  meters([0]);
  const { container, rerender } = render(<GuideStep i={ZI} tour onNext={noop} onDone={noop} zoom={1} />);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(R(50, 0));
  rerender(<GuideStep i={ZI} tour onNext={noop} onDone={noop} zoom={2} />);
  expect((container.querySelector('.guide-spot') as HTMLElement).style.left).toBe('46px');
});
test('대상이 아래쪽이면 상자를 위로', () => {
  meters([window.innerHeight * 0.6]);
  const a = render(<GuideStep i={ZI} tour onNext={noop} onDone={noop} />);
  expect(a.container.querySelector('.guide-box')).toHaveClass('top');
  a.unmount(); meters([0]);
  const b = render(<GuideStep i={ZI} tour onNext={noop} onDone={noop} />);
  expect(b.container.querySelector('.guide-box')).not.toHaveClass('top');
});
test('대상이 없으면 강조 없이 글만', () => {
  const { container } = render(<GuideStep i={ZI} tour onNext={noop} onDone={noop} />);
  expect(container.querySelector('.guide-spot')).toBeNull();
  expect(screen.getByText(/사용 한도/)).toBeInTheDocument();
});
test('시작 설정을 마쳤으면 1단계에서 시작 설정 안내를 뺀다', () => {
  const a = render(<GuideStep i={0} tour onNext={noop} onDone={noop} setupDone />);
  expect(a.container.textContent).not.toContain('시작 설정(질문 6개)');
  expect(a.container.textContent).toContain('결재');
  a.unmount();
  const b = render(<GuideStep i={0} tour onNext={noop} onDone={noop} setupDone={false} />);
  expect(b.container.textContent).toContain('시작 설정(질문 6개)');
});
test('startPoint', () => {
  const rects = { a: { x: 0, y: 0, w: 4, h: 4, door: 2 } } as never;
  expect(startPoint([9, 9], 'a', rects, true)).toEqual([4, 4]);
  expect(startPoint([9, 9], 'a', rects, false)).toEqual([9, 9]);
  expect(startPoint([9, 9], null, rects, true)).toEqual([9, 9]);
  expect(startPoint([1, 1], 'a', rects, true)).toEqual([1, 1]);
});
const room = (c: HTMLElement, id: string) => c.querySelector(`[data-room="${id}"]`) as HTMLElement;
test('빈 방 안내: 대표실·결재함에는 없고 작은 방에도 없다', async () => {
  const { container } = render(<App api={new MockOfficeApi({ setupDone: true, teamSize: 'small' })} />);
  await screen.findByRole('button', { name: /코디네이터, 코디네이터/ });
  expect(room(container, 'data').querySelector('.room-hint')).not.toBeNull();
  expect(room(container, 'inbox').querySelector('.room-hint')).toBeNull();
  const small = [...container.querySelectorAll<HTMLElement>('.room')].filter(e => parseFloat(e.style.width) < 4 * 32 || parseFloat(e.style.height) < 3 * 32);
  small.forEach(e => expect(e.querySelector('.room-hint')).toBeNull());
});
