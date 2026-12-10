import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('시작 설정 n/6과 열린 질문은 입력칸만', async () => {
  const api = new MockOfficeApi(); render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /결재함/ }));
  expect(screen.getByRole('dialog')).toHaveTextContent('시작 설정 1/6');
  for (let i = 0; i < 5; i++) { const d = (await api.getState()).decisions[0]; d.open ? await api.answerText(d.id, 'x') : await api.answer(d.id, d.cards[0].id); }
  await userEvent.click(await screen.findByRole('button', { name: /결재함/ }));
  expect(screen.getByRole('dialog')).toHaveTextContent('시작 설정 6/6');
  expect(within(screen.getByRole('dialog')).queryAllByRole('button', { name: /추천/ })).toHaveLength(0);
  expect(screen.getByLabelText('직접 답하기')).toBeInTheDocument();
});
test('보내기 실패는 알리고 글을 남긴다', async () => {
  render(<App api={new MockOfficeApi({ failSend: true })} />);
  const box = await screen.findByPlaceholderText(/코디네이터에게/);
  await userEvent.type(box, '진행 어때?{Enter}');
  expect(await screen.findByText('코디네이터에게 전하지 못했어요')).toBeInTheDocument();
  expect(box).toHaveValue('진행 어때?');
});
test('기록 크게 보기: 걸러 보기와 검색', async () => {
  const api = new MockOfficeApi({ setupDone: true }); render(<App api={api} />);
  await api.sendToCoordinator('배포 언제?');
  await userEvent.click(await screen.findByRole('button', { name: '기록 크게 보기' }));
  await userEvent.click(screen.getByRole('button', { name: '대화' }));
  await userEvent.type(screen.getByLabelText('기록 검색'), '배포');
  expect(screen.getByRole('dialog')).toHaveTextContent('배포 언제?');
});
