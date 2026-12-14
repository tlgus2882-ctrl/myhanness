import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('도구 제한을 지원하지 않는 직원에겐 기본 권한 설명을 숨긴다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' });
  render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /어드바이저, 어드바이저/ }));
  await userEvent.selectOptions(screen.getByLabelText('AI 프로그램'), 'Codex');
  expect(await screen.findByText(/직원별 도구 제한을 지원하지 않아요/)).toBeInTheDocument();
  expect(screen.getByRole('dialog')).not.toHaveTextContent('모든 직원은 기본으로');
});
