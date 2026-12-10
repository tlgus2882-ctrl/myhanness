import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Office } from '../../src/ui/Office';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('직원을 눌러 도구를 Codex로 바꾼다', async () => {
  const api = new MockOfficeApi({ teamSize: 'small' });
  render(<Office api={api} />);
  await userEvent.click((await screen.findAllByRole('button', { name: /워커/ }))[0]);
  await userEvent.selectOptions(screen.getByLabelText('도구'), 'codex');
  await userEvent.click(screen.getByRole('button', { name: '저장' }));
  expect((await screen.findAllByText(/Codex/)).length).toBeGreaterThan(0);
});
test('리뷰어도 관점마다 모델을 고른다', async () => {
  const api = new MockOfficeApi({ teamSize: 'small' });
  render(<Office api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /보안 리뷰어/ }));
  await userEvent.selectOptions(screen.getByLabelText('모델'), 'haiku');
  await userEvent.click(screen.getByRole('button', { name: '저장' }));
  const reviewers = (await api.getState()).team!.employees.filter(e => e.role === 'reviewer');
  expect(reviewers.find(e => e.name.includes('보안'))!.model).toBe('haiku');
  expect(reviewers.find(e => e.name.includes('디자이너'))!.model).toBe('sonnet');
});
test('창고 가구를 들이면 정확한 명령을 보여 주고 승인 전엔 연결 안 됨', async () => {
  const api = new MockOfficeApi({ teamSize: 'small' });
  render(<Office api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /Notion 들이기/ }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByText(/claude mcp add --transport http --scope local notion/)).toBeInTheDocument();
  expect((await api.getState()).furniture.find(f => f.toolId === 'notion')!.connected).toBe(false);
  await userEvent.click(within(dialog).getByRole('button', { name: '실행' }));
  expect((await api.getState()).furniture.find(f => f.toolId === 'notion')!.connected).toBe(true);
});
test('모르는 승인 번호로는 설치 안 됨', async () => {
  await expect(new MockOfficeApi({ teamSize: 'small' }).approveInstall('forged')).rejects.toThrow();
});
test('CLI가 있는 도구는 CLI 설치가 권장으로 보인다', async () => {
  render(<Office api={new MockOfficeApi({ teamSize: 'small' })} />);
  await userEvent.click(await screen.findByRole('button', { name: /GitHub 들이기/ }));
  expect(within(screen.getByRole('dialog')).getByText(/권장: CLI/)).toBeInTheDocument();
});
