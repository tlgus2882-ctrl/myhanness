import { test, expect } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { STATUSLINE_PREVIEW } from '../../src/domain/statusLine';

const IDLE = '대표 세션이 지금 쉬고 있어요. 다음에 터미널에서 말을 걸면 이 말을 함께 전할게요.';

test('알 수 없는 계기판은 버튼, 값이 있으면 아니다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await screen.findByLabelText(/5시간 남은 양/);
  expect(screen.queryByRole('button', { name: '상태줄 걸기 창 열기' })).toBeNull();
});
test('상태줄 창: 안내, 걸기 미리보기, 승인하면 기록', async () => {
  const api = new MockOfficeApi({ usageUnknown: true, setupDone: true }); render(<App api={api} />);
  await userEvent.click((await screen.findAllByRole('button', { name: '상태줄 걸기 창 열기' }))[0]);
  const w = screen.getByRole('dialog', { name: '상태줄' });
  expect(w).toHaveTextContent('Claude Code의 상태줄로 사용 한도를 받아요. 쓰던 상태줄은 그대로 보여요.');
  expect(within(w).getByRole('button', { name: '상태줄 끄기' })).toBeInTheDocument();
  await userEvent.click(within(w).getByRole('button', { name: '상태줄 걸기' }));
  for (const l of STATUSLINE_PREVIEW(true)) expect(await screen.findByText(new RegExp(l.slice(0, 20)))).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '상태줄 걸기' }));
  await userEvent.click(await screen.findByRole('button', { name: '기록 크게 보기' }));
  expect(await screen.findByRole('dialog')).toHaveTextContent('상태줄 걸기');
});
test('채팅으로 넘어간 결재에 안내', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  const id = api.askDecision({ question: '진행할까요?', cards: [{ id: 'a', label: '예' }, { id: 'b', label: '아니요' }], risky: false });
  await act(async () => { await api.waitDecision(id, 0); });
  await userEvent.click(await screen.findByRole('button', { name: /결재함/ }));
  expect(screen.getByRole('dialog')).toHaveTextContent('채팅에서 답하는 중이에요. 여기서 답하면 받은 편지함으로 보내요.');
});
test('보낸 말: 대기 중 → 전달됨, 기록 창에도', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  await userEvent.type(await screen.findByLabelText('코디네이터에게 말하기'), '안녕{Enter}');
  expect(await screen.findByText('대기 중', { selector: '.recent *' })).toBeInTheDocument();
  await act(async () => { api.signal({ kind: 'delivered', count: 1 }); });
  expect(await screen.findByText('전달됨', { selector: '.recent *' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '기록 크게 보기' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('전달됨');
});
test('코디네이터가 쉬면 안내, 일하는 중이면 숨김', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  const box = await screen.findByLabelText('코디네이터에게 말하기');
  await userEvent.type(box, '하나{Enter}');
  expect(await screen.findByText(IDLE)).toBeInTheDocument();
  await act(async () => { api.signal({ kind: 'hook', event: 'UserPromptSubmit', session: 's' }); });
  await userEvent.type(box, '둘{Enter}');
  await screen.findAllByText('대기 중', { selector: '.recent *' });
  expect(screen.queryByText(IDLE)).toBeNull();
});
