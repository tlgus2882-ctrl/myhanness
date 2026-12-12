import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InboxWindow } from '../../src/ui/InboxWindow';
import { TrustGeminiWindow } from '../../src/ui/ToolWindows';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('카드 → 승인 창 → 체크 뒤 실행하면 approve', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  (api as any).state.staff.push({ id: 'g1', role: 'worker', name: '제미', tool: 'Gemini', model: '프로그램 기본값', status: '대기 중', home: null, at: null, activity: null, tools: [] });
  const files = [{ path: '.gemini/settings.json', text: '{"mcpServers":{"a":{"command":"node","args":["x.js"]}}}' }];
  (api as any).effects.inspectGemini = () => ({ kind: 'found', fingerprint: 'F1', files });
  const approve = vi.spyOn(api, 'approve');
  (api as any).effects.startWork = () => ({ stop() {} });
  expect(api.assignWork('g1', 'a')).toMatch(/승인하지 않았어요/);
  const state = await api.getState();
  const open = vi.fn();
  const inbox = render(<InboxWindow api={api} state={state} onClose={() => {}} open={open} />);
  await userEvent.click(screen.getByRole('button', { name: /승인 창 열기/ }));
  expect(open).toHaveBeenCalledWith({ kind: 'trustGemini' });
  inbox.unmount();

  render(<TrustGeminiWindow api={api} state={state} onClose={() => {}} />);
  expect(await screen.findByText(/mcpServers\.a\.command: node x\.js/)).toBeTruthy();
  expect(screen.getByText(/이 저장소에 들어 있는 Gemini 설정이에요/)).toBeTruthy();
  expect(screen.getByRole('button', { name: '실행' })).toBeDisabled();
  await userEvent.click(screen.getByLabelText('명령을 직접 확인했어요'));
  await userEvent.click(screen.getByRole('button', { name: '실행' }));
  expect(approve).toHaveBeenCalled();
  expect((await api.getState()).trustedGemini).toBe('F1');
});
