import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Office } from '../../src/ui/Office';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('처음엔 빈 사무실에 시작 설정 결재 하나', async () => {
  render(<Office api={new MockOfficeApi()} />);
  expect(await screen.findByRole('heading', { name: /결재함/ })).toBeInTheDocument();
  expect(screen.getAllByRole('article', { name: /결재/ })).toHaveLength(1);
  expect(screen.queryAllByTestId('employee')).toHaveLength(0);
});
test('작은 구성을 고르면 직원 6명이 들어온다', async () => {
  render(<Office api={new MockOfficeApi()} />);
  await userEvent.click(await screen.findByRole('button', { name: /작은 구성/ }));
  expect(await screen.findAllByTestId('employee')).toHaveLength(6); // 코디네이터 1 + 워커 2 + 어드바이저 1 + 리뷰어 2
});
test('외부 텍스트는 글자 그대로', async () => {
  const api = new MockOfficeApi({ extraDecision: { question: '<img src=x onerror=alert(1)>' } });
  render(<Office api={api} />);
  expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  expect(document.querySelector('img[src="x"]')).toBeNull();
});
test('표시 단계는 1만 고를 수 있다', async () => {
  render(<Office api={new MockOfficeApi()} />);
  expect(await screen.findByRole('radio', { name: /실시간/ })).toBeDisabled();
});
