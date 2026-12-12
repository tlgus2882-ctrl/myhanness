import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { mcpStatusOf } from '../../src/domain/tools';
import { FurnitureWindow } from '../../src/ui/ToolWindows';

test('Disconnected는 연결됨이 아니다', () => {
  expect(mcpStatusOf('Status: ✗ Disconnected')).toBe('unknown');
  expect(mcpStatusOf('Status: ✓ Connected')).toBe('connected');
});

test('다시 확인: 도는 동안 꺼지고, 실패하면 알린다', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  const state = { ...(await api.getState()), needsAuth: ['notion'] };
  let fail!: (e: Error) => void;
  vi.spyOn(api, 'recheckTool').mockReturnValue(new Promise<void>((_, rej) => { fail = rej; }));
  const pl = state.placements.find(p => p.toolId === 'notion')!;
  render(<FurnitureWindow api={api} state={state} placementId={pl.id} open={() => {}} onClose={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: '다시 확인' }));
  expect((screen.getByRole('button', { name: '다시 확인' }) as HTMLButtonElement).disabled).toBe(true);
  fail(new Error('x'));
  await waitFor(() => expect(screen.getByText('상태를 확인하지 못했어요')).toBeTruthy());
  expect((screen.getByRole('button', { name: '다시 확인' }) as HTMLButtonElement).disabled).toBe(false);
});
