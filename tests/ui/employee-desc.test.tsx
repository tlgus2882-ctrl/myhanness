import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

async function openStaff(btn: RegExp) {
  render(<App api={new MockOfficeApi({ setupDone: true, teamSize: 'small' })} />);
  await userEvent.click(await screen.findByRole('button', { name: btn }));
}
test('이름이 역할과 같으면 제목은 이름만, 설명이 보인다', async () => {
  await openStaff(/코디네이터, 코디네이터/);
  const d = screen.getByRole('dialog', { name: '코디네이터' });
  expect(d).toHaveTextContent('내 말을 받아 직원들에게 일을 나눠 줘요');
});
test('이름이 다르면 이름 · 역할', async () => {
  await openStaff(/보안 리뷰어, 리뷰어/);
  expect(screen.getByRole('dialog', { name: '보안 리뷰어 · 리뷰어' })).toHaveTextContent('결과물을 보고 문제를 찾아요');
});
