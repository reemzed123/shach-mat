import { expect, test } from '@playwright/test';
import { clickSquare, drag, fresh, watchErrors } from './helpers';

test('first lesson end to end: squares, choice, completion, stars, achievement', async ({ page }) => {
  const errors = watchErrors(page);
  await fresh(page, '#/lesson/basics.board');
  const next = () => page.locator('.lesson-footer .btn-primary').click();
  for (let i = 0; i < 4; i++) await next();
  await expect(page.locator('.lesson-text')).toContainText('ד5');
  await clickSquare(page, 'd5'); await next();
  await expect(page.locator('.lesson-text')).toContainText('א1');
  await expect(page.locator('.lesson-text')).not.toContainText('{');
  await clickSquare(page, 'a1'); await clickSquare(page, 'h8'); await next();
  await next();
  await page.locator('.choice').filter({ hasText: 'שורה 2' }).click(); await next();
  await clickSquare(page, 'e1'); await next();
  await clickSquare(page, 'd1'); await next();
  await expect(page.locator('.completion-card')).toContainText('סיימת את השיעור');
  await expect(page.locator('.stars .on')).toHaveCount(3);
  await expect(page.locator('.toast')).toContainText('הצעד הראשון');
  errors.check();
});

test('collect mini-game counts moves against par', async ({ page }) => {
  await fresh(page, '#/lesson/basics.rook/1');
  await page.waitForSelector('cg-board piece');
  for (const [a, b] of [['a1', 'a5'], ['a5', 'e5'], ['e5', 'e8'], ['e8', 'h8']]) await drag(page, a, b);
  await expect(page.locator('.feedback')).toContainText('4 מהלכים');
});

test('placement test recommends a level and saves it', async ({ page }) => {
  await fresh(page, '#/placement');
  await page.getByRole('button', { name: 'מתחילים' }).click();
  await page.waitForSelector('cg-board');
  await clickSquare(page, 'd5');
  await page.waitForTimeout(1400);
  for (let i = 0; i < 11; i++) { await page.getByRole('button', { name: 'דלג' }).click(); await page.waitForTimeout(1900); }
  await expect(page.locator('.completion-card')).toContainText('הרמה המומלצת: 1');
  await page.getByRole('button', { name: 'קבע את הרמה הזו' }).click();
  await page.goto('/#/progress');
  await expect(page.locator('.rank-card')).toContainText('לפי מבחן הכניסה');
});

test('lesson progress resumes from the home screen', async ({ page }) => {
  await fresh(page, '#/lesson/basics.rook');
  await page.locator('.lesson-footer .btn-primary').click();
  await page.goto('/#/');
  await page.locator('.continue-card').click();
  await expect(page.locator('.step-title')).toContainText('אסוף את הכוכבים');
});

test('a scenario hands its position to a full game', async ({ page }) => {
  await fresh(page, '#/lesson/scenarios.hold-draw/1');
  await page.getByRole('button', { name: /משחק מלא/ }).click();
  await expect(page.getByLabel('FEN')).toHaveValue('8/4k3/8/8/4K3/4P3/8/8 b - - 0 1');
  await expect(page.locator('[aria-label="צבע"] [aria-checked="true"]')).toHaveText('שחור');
});

test('promotion inside a lesson uses the piece picker', async ({ page }) => {
  await fresh(page, '#/lesson/basics.promotion/1');
  await page.waitForSelector('cg-board piece');
  await drag(page, 'a7', 'a8');
  await page.getByRole('button', { name: 'מלכה' }).click();
  await expect(page.locator('.feedback')).toContainText('מלכה חדשה');
});

test('an opening played as Black: the board is flipped and the practice line works', async ({ page }) => {
  await fresh(page, '#/lesson/openings.sicilian/6');
  await page.waitForSelector('cg-board piece');
  expect(await page.locator('.cg-wrap').getAttribute('class')).toContain('orientation-black');
  await drag(page, 'c7', 'c5');
  await expect(page.locator('.board-wrap')).toHaveAttribute('data-fen', /^rnbqkbnr\/pp1ppppp\/8\/2p5\/4P3\/5N2/, { timeout: 5000 });
});

test('discovered attack lesson: the bishop move with check wins the queen', async ({ page }) => {
  await fresh(page, '#/lesson/tactics.discovered/1');
  await page.waitForSelector('cg-board piece');
  await drag(page, 'e4', 'd5');
  await page.waitForTimeout(1600);
  await drag(page, 'e1', 'e7');
  await expect(page.locator('.feedback')).toContainText('זכית במלכה');
});

test('pressing the speaker never fails silently', async ({ page }) => {
  await fresh(page, '#/lesson/basics.board');
  await page.getByRole('button', { name: 'הקרא' }).first().click();
  // the test browser has no Hebrew voice (or blocks speech): a notice must explain it
  await expect(page.locator('.toast-info')).toBeVisible({ timeout: 6000 });
  await expect(page.locator('.toast-info')).toContainText(/קול בעברית|חוסם|לא התחילה|אינו תומך/);
});
