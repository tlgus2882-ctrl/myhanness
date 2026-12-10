import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('다른 미설치 칩을 누르면 창이 그 도구 기준으로 다시 열린다', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  const s = await api.getState();
  const [a, b] = s.tools.filter(t => !s.installed.includes(t.id) && t.id !== 'context7');
  await userEvent.click(await screen.findByRole('button', { name: `⬇️ ${a.name}` }));
  await screen.findByRole('button', { name: '실행' });
  await userEvent.click(screen.getByRole('button', { name: `⬇️ ${b.name}` }));
  const d = screen.getByRole('dialog');
  expect(d).toHaveAccessibleName(`${b.name} 설치`);
  await userEvent.click(await within(d).findByRole('button', { name: '실행' }));
  const after = await api.getState();
  expect(after.installed).toContain(b.id);
  expect(after.installed).not.toContain(a.id);
});
test('명령을 고치면 직접 확인 체크가 풀린다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.click(await screen.findByRole('button', { name: '＋ 목록에 없는 도구' }));
  await userEvent.type(screen.getByLabelText('설치 명령'), 'brew install ripgrep');
  await userEvent.click(screen.getByRole('button', { name: '다음: 명령 확인' }));
  await userEvent.click(screen.getByRole('checkbox', { name: '명령을 직접 확인했어요' }));
  await userEvent.click(screen.getByRole('button', { name: '이전' }));
  await userEvent.type(screen.getByLabelText('설치 명령'), 'x');
  await userEvent.click(screen.getByRole('button', { name: '다음: 명령 확인' }));
  expect(screen.getByRole('checkbox', { name: '명령을 직접 확인했어요' })).not.toBeChecked();
  expect(screen.getByRole('button', { name: '다음' })).toBeDisabled();
});
