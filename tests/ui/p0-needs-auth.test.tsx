import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { BuildMenu } from '../../src/ui/BuildMenu';
import { FurnitureWindow } from '../../src/ui/ToolWindows';

test('인증 필요 도구의 가구 창과 칩', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  const state = { ...(await api.getState()), needsAuth: ['notion'] };
  const spy = vi.spyOn(api, 'recheckTool').mockResolvedValue();
  const pl = state.placements.find(p => p.toolId === 'notion')!;
  render(<FurnitureWindow api={api} state={state} placementId={pl.id} open={() => {}} onClose={() => {}} />);
  expect(screen.getByText('지금: 인증 필요')).toBeTruthy();
  expect(screen.getByText('Claude Code에서 /mcp를 열어 로그인하세요')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: '다시 확인' }));
  expect(spy).toHaveBeenCalledWith('notion');
});

test('건설 메뉴 칩 이름에 인증 필요가 든다', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  const state = { ...(await api.getState()), needsAuth: ['notion'] };
  render(<BuildMenu api={api} state={state} selectedRoom={null} open={() => {}} tab="도구" setTab={() => {}} />);
  expect(screen.getByRole('button', { name: /Notion.*인증 필요/ })).toBeTruthy();
});
