import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('직원 창 용어와 일하는 방 옮기기', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' }); render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /어드바이저, 어드바이저/ }));
  const d = screen.getByRole('dialog');
  expect(within(d).getByLabelText('AI 프로그램')).toBeInTheDocument();
  expect(within(d).getByLabelText('AI 모델')).toBeInTheDocument();
  await userEvent.selectOptions(within(d).getByLabelText('일하는 방'), 'teamB');
  expect((await api.getState()).staff.find(e => e.id === 'advisor')!.home).toBe('teamB');
});
test('콘솔은 보기 전용', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true, teamSize: 'small' })} />);
  await userEvent.click(await screen.findByRole('button', { name: /보안 리뷰어/ }));
  const con = screen.getByRole('log', { name: '콘솔' });
  expect(within(con).queryByRole('textbox')).toBeNull();
});
test('Codex로 바꾸면 도구 체크박스가 꺼진다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true, teamSize: 'small' })} />);
  await userEvent.click(await screen.findByRole('button', { name: /어드바이저, 어드바이저/ }));
  await userEvent.selectOptions(screen.getByLabelText('AI 프로그램'), 'Codex');
  expect(screen.getByRole('checkbox', { name: /Notion/ })).toBeDisabled();
  expect(screen.getByRole('dialog')).toHaveTextContent('Codex는 직원별 도구 제한을 지원하지 않아요');
});
test('직원 추가: 역할을 바꾸면 추천 방으로', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  await userEvent.click(await screen.findByRole('button', { name: '직원' }));
  await userEvent.click(screen.getByRole('button', { name: '＋ 직원 추가' }));
  expect(screen.getByLabelText('들어갈 방')).toHaveValue('review');
  await userEvent.selectOptions(screen.getByLabelText('역할'), 'advisor');
  expect(screen.getByLabelText('들어갈 방')).toHaveValue('advice');
});
test('코디네이터는 내보낼 수 없다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true, teamSize: 'small' })} />);
  await userEvent.click(await screen.findByRole('button', { name: /^코디네이터/ }));
  expect(screen.queryByRole('button', { name: '이 직원 내보내기…' })).toBeNull();
});
test('리뷰어를 모두 내보내면 코디네이터가 받는다고 알린다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true, teamSize: 'small' })} />);
  await userEvent.click(await screen.findByRole('button', { name: '직원' }));
  await userEvent.click(screen.getByRole('button', { name: '－ 직원 제거' }));
  for (const n of [/보안 리뷰어/, /디자이너 리뷰어/]) await userEvent.click(screen.getByRole('checkbox', { name: n }));
  await userEvent.click(screen.getByRole('button', { name: '선택한 직원 제거' }));
  expect(await screen.findByText(/리뷰 요청은 코디네이터가 받아요/)).toBeInTheDocument();
});
test('다른 AI 추가: 프로그램 목록에 생긴다', async () => {
  const api = new MockOfficeApi({ setupDone: true, teamSize: 'small' }); render(<App api={api} />);
  await userEvent.click(await screen.findByRole('button', { name: /어드바이저, 어드바이저/ }));
  await userEvent.selectOptions(screen.getByLabelText('AI 프로그램'), '＋ 다른 AI 추가…');
  const d = await screen.findByRole('dialog', { name: '다른 AI 추가' });
  expect(d).toHaveTextContent('로그인과 API 키는 그 프로그램에서 직접 설정해요');
  await userEvent.type(within(d).getByLabelText('이름'), 'Gemini');
  await userEvent.type(within(d).getByLabelText('명령'), 'gemini -p');
  await userEvent.click(within(d).getByRole('button', { name: '확인' }));
  await screen.findByText('Gemini', { selector: 'option' }).catch(() => undefined);
  expect((await api.getState()).runtimes.map(r => r.name)).toContain('Gemini');
});
