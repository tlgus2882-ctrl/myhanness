import { test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OfficeView } from '../../src/ui/OfficeView';
import { useEscape } from '../../src/ui/escape';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('책상이 그려지지 않는 직원은 책상 번호에 세지 않는다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' });
  const s = await api.getState();
  const reviewers = s.staff.filter(e => e.role === 'reviewer');
  expect(reviewers.length).toBeGreaterThan(1);
  const staff = s.staff.map(e => (e === reviewers[0] || e.id === reviewers[0].id ? { ...e, home: null as never, at: null as never } : e));
  render(<OfficeView state={{ ...s, staff }} api={api} zoom={1} setZoom={() => {}} speed={1} selectedRoom={null} setSelectedRoom={() => {}} open={() => {}} />);
  expect(screen.getAllByRole('button', { name: /^책상 \(리뷰어/ }).map(b => b.getAttribute('aria-label'))).toEqual(['책상 (리뷰어)']);
});

test('한글 조합 중 Esc는 닫지 않는다', async () => {
  const close = vi.fn();
  const L = () => { useEscape(close, 2); return null; };
  render(<L />);
  await userEvent.keyboard('{Escape}');
  expect(close).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }));
  expect(close).toHaveBeenCalledTimes(1);
});
