import { expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RequestWindow } from '../../src/ui/ToolWindows';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import type { Pending } from '../../src/app/OfficeApi';

const show = (p: Pending) => render(<RequestWindow api={new MockOfficeApi({ setupDone: true })} title="t" label="실행" onClose={() => {}} request={async () => p} />);

test('confirm Pending은 체크 전에 실행이 잠긴다', async () => {
  show({ approvalId: 'a', title: 't', preview: ['x'], confirm: true });
  const box = await screen.findByLabelText('명령을 직접 확인했어요');
  expect(screen.getByRole('button', { name: '실행' })).toBeDisabled();
  await userEvent.click(box);
  expect(screen.getByRole('button', { name: '실행' })).toBeEnabled();
});

test('confirm 없는 Pending에는 체크박스가 없다', async () => {
  show({ approvalId: 'a', title: 't', preview: ['x'] });
  await screen.findByRole('button', { name: '실행' });
  expect(screen.queryByLabelText('명령을 직접 확인했어요')).toBeNull();
});
