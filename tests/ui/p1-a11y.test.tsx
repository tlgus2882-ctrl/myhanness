import { test, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { App } from '../../src/ui/App';
import { MockOfficeApi } from '../../src/adapters/mock/MockOfficeApi';
import { contrastRatio } from '../../src/domain/meters';

beforeEach(() => { localStorage.clear(); localStorage.setItem('harness.guide.seen', '1'); });

test('값을 아는 계기판은 meter 역할과 값을 가진다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  const m = await screen.findByRole('meter', { name: '5시간 남은 양' });
  expect(m).toHaveAttribute('aria-valuenow', '62');
  expect(m).toHaveAttribute('aria-valuetext', '62% 남음');
});

test('값을 모르는 계기판에는 meter 역할이 없다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true, usageUnknown: true })} />);
  await screen.findByLabelText('확대 비율');
  expect(screen.queryByRole('meter')).toBeNull();
});

test('확대 비율은 status 역할이다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true })} />);
  expect(await screen.findByRole('status', { name: '확대 비율' })).toHaveTextContent('100%');
});

test('같은 역할 직원의 책상 이름이 서로 다르다', async () => {
  render(<App api={new MockOfficeApi({ setupDone: true, teamSize: 'small' })} />);
  await screen.findByRole('region', { name: '대표실' });
  expect(screen.getByRole('button', { name: '책상 (리뷰어 1)' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '책상 (리뷰어 2)' })).toBeInTheDocument();
  const names = screen.getAllByRole('button', { name: /^책상 \(/ }).map(d => d.getAttribute('aria-label'));
  expect(new Set(names).size).toBe(names.length);
});

test('입력 안내 문구 색은 흰 배경에서 4.5:1 이상이다', () => {
  const css = readFileSync('src/ui/app.css', 'utf8');
  const color = /::placeholder[^{]*\{[^}]*?color:\s*(#[0-9a-fA-F]{6})/.exec(css)?.[1];
  expect(color).toBeDefined();
  expect(contrastRatio(color!, '#ffffff')).toBeGreaterThanOrEqual(4.5);
});
