import { expect, test } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RequestWindow } from '../../src/ui/ToolWindows';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const pending = (approvalId: string) => ({ approvalId, preview: ['npm i x'], confirm: false }) as any;

test('불러온 뒤에도 포커스는 창 자체에 있고 실행 버튼이 아니다', async () => {
  const opener = document.createElement('button'); document.body.append(opener); opener.focus();
  const api = new MockOfficeApi({ setupDone: true });
  let n = 0;
  const r = render(<RequestWindow api={api} title="t" label="실행" onClose={() => {}} request={async () => pending(`a${++n}`)} />);
  const d = screen.getByRole('dialog');
  await screen.findByRole('button', { name: '실행' });
  expect(document.activeElement).toBe(d);
  expect(document.activeElement).not.toBe(screen.getByRole('button', { name: '실행' }));
  r.unmount();
  expect(document.activeElement).toBe(opener);
});

test('다시 요청으로 내용이 바뀌어도 포커스가 창 안에 있다', async () => {
  const api = new MockOfficeApi({ setupDone: true });
  api.approve = async () => { throw new Error('실패'); };
  let n = 0;
  render(<RequestWindow api={api} title="t" label="실행" onClose={() => {}} request={async () => pending(`a${++n}`)} />);
  await userEvent.click(await screen.findByRole('button', { name: '실행' }));
  await userEvent.click(await screen.findByRole('button', { name: '다시 요청' }));
  await screen.findByRole('button', { name: '실행' });
  await act(async () => {});
  expect(document.activeElement).toBe(screen.getByRole('dialog'));
});
