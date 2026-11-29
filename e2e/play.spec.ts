import { expect, test } from '@playwright/test';
import { drag, fen, fresh, watchErrors } from './helpers';

const myTurn = (page: import('@playwright/test').Page, ply: number) =>
  page.waitForFunction(n => document.querySelectorAll('.move-cell:not(.empty)').length >= n && (document.querySelector('.status-card')?.textContent ?? '').startsWith('תורך'), ply, { timeout: 30_000 });

test('the computer replies; the tutor stops a blunder and allows a retry', async ({ page }) => {
  const errors = watchErrors(page);
  await fresh(page, '#/play');
  await page.getByRole('radio', { name: /מתחילים/ }).first().click();
  await page.getByRole('button', { name: 'התחל לשחק' }).click();
  await page.waitForSelector('cg-board piece');
  await drag(page, 'e2', 'e4');
  await myTurn(page, 2);
  const f = (await fen(page))!;
  test.skip(f.split(' ')[0].split('/')[1][1] !== 'p', 'engine moved the b-pawn; blunder check needs b7');
  await drag(page, 'f1', 'a6');
  await expect(page.locator('.status-card')).toContainText('המורה עצר', { timeout: 20_000 });
  await expect(page.locator('.teacher-note').first()).toContainText('הרץ');
  await page.getByRole('button', { name: /נסה מהלך אחר/ }).click();
  expect((await fen(page))!.split(' ')[1]).toBe('w');
  errors.check();
});

test('the game survives a reload and works offline', async ({ page, context, browserName }, info) => {
  test.skip(info.project.name !== 'desktop', 'offline check once');
  await fresh(page, '#/play');
  await page.getByRole('button', { name: 'התחל לשחק' }).click();
  await page.waitForSelector('cg-board piece');
  await drag(page, 'd2', 'd4');
  await myTurn(page, 2);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.resume-card')).toBeVisible();
  await page.getByRole('button', { name: 'המשך את המשחק' }).click();
  await page.waitForSelector('cg-board piece');
  await drag(page, 'c2', 'c4');
  await myTurn(page, 4);
  await context.setOffline(false);
  expect(browserName).toBe('chromium');
});

test('game review explains the key moment of a PGN', async ({ page }) => {
  await fresh(page, '#/review');
  await page.locator('.pgn-box textarea').fill('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3#');
  await page.getByRole('button', { name: 'נתח', exact: true }).click();
  await expect(page.locator('.review-summary')).toBeVisible({ timeout: 60_000 });
  await page.locator('.key-moments .moment').first().click();
  await expect(page.locator('.side-panel .teacher-note').first()).toContainText('טעות');
});
