import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InboxWindow } from '../../src/ui/InboxWindow';
import { TrustRuntimeWindow } from '../../src/ui/ToolWindows';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('카드 → 승인 창 → 체크 뒤 실행하면 approve', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  (api as any).state.runtimes.push({ name: 'MyCli', argv: ['mycli', '--run'], signal: 'text', models: [] });
  (api as any).state.staff.push({ id: 'w1', role: 'worker', name: '워커 1', tool: 'MyCli', model: '프로그램 기본값', status: '대기 중', home: null, at: null, activity: null, tools: [] });
  const approve = vi.spyOn(api, 'approve');
  (api as any).effects.startWork = () => ({ stop() {} });
  expect(api.assignWork('w1', 'a')).toMatch(/승인하지 않은/);
  const state = await api.getState();
  const open = vi.fn();
  const inbox = render(<InboxWindow api={api} state={state} onClose={() => {}} open={open} />);
  await userEvent.click(screen.getByRole('button', { name: /승인 창 열기/ }));
  expect(open).toHaveBeenCalledWith({ kind: 'trustRuntime', name: 'MyCli' });
  inbox.unmount();

  render(<TrustRuntimeWindow api={api} state={state} name="MyCli" onClose={() => {}} />);
  expect(await screen.findByText('mycli --run')).toBeTruthy();
  expect(screen.getByText(/팀 파일에 적힌 프로그램이에요/)).toBeTruthy();
  expect(screen.getByRole('button', { name: '실행' })).toBeDisabled();
  await userEvent.click(screen.getByLabelText('명령을 직접 확인했어요'));
  await userEvent.click(screen.getByRole('button', { name: '실행' }));
  expect(approve).toHaveBeenCalled();
  expect((await api.getState()).trustedRuntimes).toEqual([{ name: 'MyCli', argv: ['mycli', '--run'] }]);
});
