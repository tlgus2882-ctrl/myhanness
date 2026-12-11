import { test, expect } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

const IDLE = '대표 세션이 지금 쉬고 있어요. 다음에 터미널에서 말을 걸면 이 말을 함께 전할게요.';

test('안내는 대표 세션이 일을 시작하면 사라진다', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  await userEvent.type(await screen.findByLabelText('코디네이터에게 말하기'), '하나{Enter}');
  expect(await screen.findByText(IDLE)).toBeInTheDocument();
  await act(async () => { api.signal({ kind: 'hook', event: 'UserPromptSubmit', session: 's1' }); });
  expect(screen.queryByText(IDLE)).toBeNull();
});
test('알 수 없는 계기판 버튼은 하나만', async () => {
  render(<App api={new MockOfficeApi({ usageUnknown: true, setupDone: true })} />);
  expect(await screen.findAllByRole('button', { name: '상태줄 걸기 창 열기' })).toHaveLength(1);
});
