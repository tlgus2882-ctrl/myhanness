import { expect, test } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';

test('오른쪽 절반에서 가구를 누르면 창이 왼쪽에', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  fireEvent.click(await screen.findByRole('button', { name: /GitHub 가구/ }), { clientX: window.innerWidth - 10 });
  expect((await screen.findByRole('dialog')).style.left).toBe('12px');
});
test('왼쪽 절반에서 가구를 누르면 기본 위치', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  fireEvent.click(await screen.findByRole('button', { name: /GitHub 가구/ }), { clientX: 5 });
  expect((await screen.findByRole('dialog')).style.left).toBe('');
});
