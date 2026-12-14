import { test, expect, vi, afterEach } from 'vitest';
import { render, screen, renderHook } from '@testing-library/react';
import { GuideStep, STEPS } from '../../src/ui/Guide';
import { InboxWindow } from '../../src/ui/InboxWindow';
import { useLeavers } from '../../src/ui/useLeavers';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { legacySetupDecision } from '../../src/domain/setup';

afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ''; });

test('방 자리가 없는 직원은 내보내도 나가는 목록에 남지 않는다', () => {
  const e = { id: 'a', role: 'worker', name: 'A', at: 'ghost', home: 'ghost' } as any;
  const { result, rerender } = renderHook(({ s }) => useLeavers(s, { lab: {} }), { initialProps: { s: [e] } });
  rerender({ s: [] });
  expect(result.current.leavers).toEqual([]);
});

test('예전 카드에는 직접 답하기 칸이 없다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'large' });
  const s = await api.getState();
  const state = { ...s, decisions: [legacySetupDecision('large')] };
  render(<InboxWindow state={state} api={api} onClose={() => {}} open={() => {}} />);
  expect(screen.queryByLabelText('직접 답하기')).toBeNull();
});

test('이동(pan)해도 스포트라이트를 다시 잰다', () => {
  document.body.innerHTML = '<div class="meter"></div>';
  const ZI = STEPS.findIndex(s => s.name === '재화');
  const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 10, height: 10 } as DOMRect);
  const el = <GuideStep i={ZI} tour onNext={() => {}} onDone={() => {}} zoom={1} pan={[0, 0]} />;
  const { container, rerender } = render(el);
  spy.mockReturnValue({ left: 50, top: 0, width: 10, height: 10 } as DOMRect);
  rerender(<GuideStep i={ZI} tour onNext={() => {}} onDone={() => {}} zoom={1} pan={[30, 0]} />);
  expect((container.querySelector('.guide-spot') as HTMLElement).style.left).toBe('46px');
});
