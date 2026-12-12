import { test, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { useEscape } from '../../src/ui/escape';

beforeEach(() => localStorage.clear());

test('창이 열린 채 방이 선택돼 있으면 Esc는 창만 닫고, 한 번 더 누르면 방 선택이 풀린다', async () => {
  localStorage.setItem('harness.guide.seen', '1');
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  const a = await screen.findByRole('region', { name: 'A팀' });
  await userEvent.dblClick(a);
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(a).toHaveClass('sel');
  await userEvent.keyboard('{Escape}');
  expect(a).not.toHaveClass('sel');
});

test('가이드 단계가 떠 있으면 Esc는 가이드만 닫고 방 선택은 남는다', async () => {
  render(<App api={new MockOfficeApi()} />);
  const room = await screen.findByRole('region', { name: '대표실' });
  expect(await screen.findByRole('dialog', { name: /가이드/ })).toBeInTheDocument();
  await userEvent.click(room);
  expect(room).toHaveClass('sel');
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: /가이드/ })).toBeNull();
  expect(room).toHaveClass('sel');
});

test('같은 높이의 층이 둘이면 나중에 그린 쪽만 닫는다', async () => {
  const calls: string[] = [];
  const L = ({ n }: { n: string }) => { useEscape(() => calls.push(n), 2); return null; };
  render(<><L n="먼저" /><L n="나중" /></>);
  await userEvent.keyboard('{Escape}');
  expect(calls).toEqual(['나중']);
});
