import { test, expect } from '@playwright/test';

test('프로토타입 2차 스모크', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/');
  // ① 가이드 1/8 → 건너뛰기
  await page.getByRole('button', { name: '건너뛰기' }).click();
  // ② 시작 설정 6개 (팀 규모는 큰 구성, 마지막은 직접 답하기)
  for (let i = 1; i <= 6; i++) {
    if (i === 1) await page.locator('.mailbox').click(); // 창은 답한 뒤에도 열려 있어 다음 결재를 바로 보여 준다
    await expect(page.getByRole('dialog')).toContainText(`시작 설정 ${i}/6`);
    const d = page.getByRole('dialog');
    if (i === 6) { await page.getByLabel('직접 답하기').fill('진행 상황을 한눈에'); await d.getByRole('button', { name: '답 적기' }).click(); }
    else if (i === 4) await d.getByRole('button', { name: /큰 구성/ }).click();
    else await d.locator('.card').first().click();
  }
  await expect(page.locator('[data-testid="employee"][aria-label*="오퍼레이터"]')).toHaveCount(2);
  // ③ 방 고르고 도구 놓기
  await page.getByRole('region', { name: '데이터실' }).click();
  await page.getByRole('navigation', { name: '건설 메뉴' }).getByRole('button', { name: /GitHub/ }).click();
  await expect(page.getByRole('button', { name: /GitHub 가구/ })).toHaveCount(2);
  // ④ 스페이스바 50%
  await page.keyboard.press('Space');
  await expect(page.getByLabel('확대 비율')).toHaveText('50%');
  // ⑤ 작은 화면에서 직원 창이 화면 안
  await page.setViewportSize({ width: 375, height: 600 });
  await page.getByTestId('employee').first().click();
  const box = await page.getByRole('dialog').boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(600);
  expect(errors).toEqual([]);
});
