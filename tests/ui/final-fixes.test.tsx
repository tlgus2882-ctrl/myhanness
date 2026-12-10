import { test, expect, vi } from 'vitest';
declare const process: { on(e: string, f: () => void): void; off(e: string, f: () => void): void };
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Office } from '../../src/ui/Office';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import type { OfficeApi, OfficeState } from '../../src/app/OfficeApi';
import { createDecision } from '../../src/domain/decision';
import { createTeam } from '../../src/domain/team';
import { roomsFor } from '../../src/domain/office';

const base = (decisions: OfficeState['decisions'], levels: OfficeState['availableLevels'] = [1]): OfficeState => ({
  team: createTeam('small'), rooms: roomsFor('small'), furniture: [], decisions,
  stage: 'ADR', stages: ['ADR'], displayLevel: 1, availableLevels: levels,
});
const stub = (s: OfficeState, over: Partial<OfficeApi> = {}): OfficeApi => ({
  getState: async () => s, subscribe: () => () => {},
  answer: async () => ({ accepted: true }), assignRole: async () => {},
  requestInstall: async () => ({ approvalId: 'a', argv: [] }), approveInstall: async () => {},
  requestRemove: async () => ({ approvalId: 'a', argv: [] }), setDisplayLevel: async () => {}, ...over,
});
const dec = (cards: { id: string; label: string; recommended?: boolean }[], risky = false) =>
  ({ id: 'd', question: '질문', cards, risky, source: 'claude' as const, status: 'open' as const, movedToChat: false });

test('위험한 결재에는 추천 배지가 없다', async () => {
  const d = dec([{ id: 'a', label: 'A', recommended: true }, { id: 'b', label: 'B' }], true);
  render(<Office api={stub(base([d]))} />);
  await screen.findByText('A');
  expect(screen.queryByText('추천')).toBeNull();
});
test('카드 라벨의 HTML은 글자 그대로', async () => {
  const d = createDecision({ id: 'd', question: '질문', risky: false, source: 'claude', cards: [{ id: 'a', label: '<b>x</b>' }, { id: 'b', label: 'B' }] });
  render(<Office api={stub(base([d]))} />);
  expect(await screen.findByText('<b>x</b>')).toBeInTheDocument();
  expect(document.querySelector('main b')).toBeNull();
});
test('이미 답한 결재면 안내', async () => {
  const d = createDecision({ id: 'd', question: '질문', risky: false, source: 'claude', cards: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] });
  render(<Office api={stub(base([d]), { answer: async () => ({ accepted: false }) })} />);
  await userEvent.click(await screen.findByRole('button', { name: /A/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('이미 답한 결재예요');
});
test('answer가 reject되면 안내하고 unhandled rejection이 없다', async () => {
  const un = vi.fn(); process.on('unhandledRejection', un);
  const d = createDecision({ id: 'd', question: '질문', risky: false, source: 'claude', cards: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] });
  render(<Office api={stub(base([d]), { answer: () => Promise.reject(new Error('x')) })} />);
  await userEvent.click(await screen.findByRole('button', { name: /A/ }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  await new Promise(r => setTimeout(r, 20));
  expect(un).not.toHaveBeenCalled();
  process.off('unhandledRejection', un);
});
test('setDisplayLevel이 reject되면 안내한다', async () => {
  const un = vi.fn(); process.on('unhandledRejection', un);
  render(<Office api={stub(base([], [1, 2]), { setDisplayLevel: () => Promise.reject(new Error('x')) })} />);
  await userEvent.click(await screen.findByRole('radio', { name: /행동별/ }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  await new Promise(r => setTimeout(r, 20));
  expect(un).not.toHaveBeenCalled();
  process.off('unhandledRejection', un);
});
test('push 뒤에 늦게 도착한 getState는 무시한다', async () => {
  let push: (s: OfficeState) => void = () => {};
  let late: (s: OfficeState) => void = () => {};
  const api = stub(base([]), {
    getState: () => new Promise(r => { late = r; }), subscribe: fn => { push = fn; return () => {}; },
  });
  render(<Office api={api} />);
  push({ ...base([]), stage: '새단계', stages: ['새단계'] });
  await screen.findAllByText('새단계');
  late({ ...base([]), stage: '옛단계', stages: ['옛단계'] });
  await new Promise(r => setTimeout(r, 20));
  expect(screen.queryByText('옛단계')).toBeNull();
});
test('큰 구성 카드는 직원 9명', async () => {
  render(<Office api={new MockOfficeApi()} />);
  expect(await screen.findByText(/직원 9명/)).toBeInTheDocument();
});
test('도구 표시 이름: 들이기 버튼 이름과 가구 표시 이름', async () => {
  render(<Office api={new MockOfficeApi({ teamSize: 'small' })} />);
  const btn = await screen.findByRole('button', { name: 'GitHub 들이기' });
  await userEvent.click(btn);
  await userEvent.click(await screen.findByRole('button', { name: '실행' }));
  expect(await screen.findByRole('button', { name: 'github 빼기' })).toBeInTheDocument();
  expect(screen.getByText(/GitHub/, { selector: '.furniture' })).toBeInTheDocument();
});
test('열린 결재 안내 / 빈 결재함 / 곧 지원', async () => {
  const d = createDecision({ id: 'd', question: '질문', risky: false, source: 'claude', cards: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] });
  const { unmount } = render(<Office api={stub(base([d]))} />);
  expect(await screen.findByText('결재함에 답할 일이 1건 있어요')).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: /실시간/ }).closest('label')).toHaveTextContent('(곧 지원)');
  unmount();
  render(<Office api={stub(base([]))} />);
  expect(await screen.findByText('결재할 일이 없어요')).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText(/답할 일이/)).toBeNull());
});
