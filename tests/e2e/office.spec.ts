import { test, expect } from '@playwright/test';

test('프로토타입 스모크', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));

  await page.goto('/');
  // ① 큰 구성 → 오퍼레이터 2명
  await page.getByRole('button', { name: /큰 구성/ }).click();
  await expect(page.getByTestId('employee').filter({ hasText: '오퍼레이터' })).toHaveCount(2);

  // ② 워커 모델을 opus로
  await page.getByTestId('employee').filter({ hasText: '워커 1' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('모델').selectOption('opus');
  await dialog.getByRole('button', { name: '저장' }).click();
  await expect(page.getByTestId('employee').filter({ hasText: '워커 1' })).toContainText('Opus');

  // ③ GitHub 들이기 → 실행 → 칠판이 A팀 방에
  await page.getByRole('button', { name: 'GitHub 들이기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '실행' }).click();
  await expect(page.getByRole('region', { name: 'A팀' }).getByText(/github/i)).toBeVisible();

  // ④ 콘솔 에러 0건
  expect(errors).toEqual([]);
});
