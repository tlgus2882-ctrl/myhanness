import { test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

async function setup(working?: boolean) {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' });
  const st = (api as unknown as { state: { staff: { id: string }[] } }).state.staff.find(e => e.id === 'advisor')!;
  Object.assign(st, { tool: 'Codex', ...(working ? { working: true, status: '일하는 중' } : {}) });
  render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /어드바이저, 어드바이저/ }));
  return api;
}

test('일하는 다른 AI 직원 창에 일 멈추기 버튼', async () => {
  const api = await setup(true);
  const spy = vi.spyOn(api, 'stopWork');
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '일 멈추기' }));
  expect(spy).toHaveBeenCalledWith('advisor');
});
test('일하지 않으면 버튼이 없다', async () => {
  await setup();
  expect(screen.queryByRole('button', { name: '일 멈추기' })).toBeNull();
});
test('다른 AI 추가 창 경고에 권한 안내', async () => {
  await setup();
  await userEvent.selectOptions(screen.getByLabelText('AI 프로그램'), '＋ 다른 AI 추가…');
  expect(await screen.findByRole('dialog', { name: '다른 AI 추가' })).toHaveTextContent('로그인과 API 키는 그 프로그램에서 직접 설정해요 · 대화 없이 그 프로그램의 기본 권한으로 돌아요');
});
