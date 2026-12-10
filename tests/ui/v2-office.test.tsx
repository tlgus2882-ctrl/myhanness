import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { ACTIVITY_ICON } from '../../src/domain/team';

test('창고 방이 없고 기본 방 8개', async () => {
  const { container } = render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await screen.findByRole('region', { name: '대표실' });
  expect(container.querySelectorAll('section[data-room]')).toHaveLength(8);
  expect(screen.queryByRole('region', { name: /창고/ })).toBeNull();
});
test('한 번 누르면 선택, 다시 누르면 해제, 두 번 누르면 방 창', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  const a = await screen.findByRole('region', { name: 'A팀' });
  await userEvent.click(a); expect(a).toHaveClass('sel'); expect(screen.queryByRole('dialog')).toBeNull();
  await userEvent.click(a); expect(a).not.toHaveClass('sel');
  await userEvent.dblClick(a); expect(screen.getByRole('dialog', { name: /A팀/ })).toBeInTheDocument();
});
test('스페이스바는 50%, 입력칸 안에서는 아니다', async () => {
  render(<><App api={new MockOfficeApi({ setupDone: true })} /><input aria-label="딴 입력칸" /></>);
  await screen.findByRole('region', { name: '대표실' });
  await userEvent.keyboard(' '); expect(screen.getByLabelText('확대 비율')).toHaveTextContent('50%');
  await userEvent.click(screen.getByLabelText('확대')); expect(screen.getByLabelText('확대 비율')).toHaveTextContent('75%');
  await userEvent.type(screen.getByLabelText('딴 입력칸'), 'a b');
  expect(screen.getByLabelText('확대 비율')).toHaveTextContent('75%');
});
test('직원은 머리 위 아이콘으로 활동을 보인다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small', rng: () => 0 }); api.tick(60);
  render(<App api={api} />);
  const icons = Object.values(ACTIVITY_ICON);
  expect((await screen.findAllByTestId('employee')).some(e => icons.some(i => e.textContent!.includes(i)))).toBe(true);
});
