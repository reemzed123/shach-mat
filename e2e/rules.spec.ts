import { expect, test } from '@playwright/test';
import { clickSquare, drag, fen, fresh, watchErrors } from './helpers';

test.describe('free board – rules', () => {
  test.beforeEach(async ({ page }) => { await fresh(page, '#/board'); await page.waitForSelector('cg-board piece'); });

  test('legal moves by drag and by clicks; illegal moves are rejected', async ({ page }) => {
    const errors = watchErrors(page);
    await drag(page, 'e2', 'e4');
    await clickSquare(page, 'e7'); await clickSquare(page, 'e5');
    await drag(page, 'e1', 'e3'); // illegal
    expect(await fen(page)).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2');
    await expect(page.locator('.move-cell:not(.empty)')).toHaveCount(2);
    errors.check();
  });

  test('castling, en passant, promotion with a piece choice', async ({ page }) => {
    await page.selectOption('#pos-select', 'castle');
    await page.waitForTimeout(300);
    await drag(page, 'e1', 'c1');
    expect(await fen(page)).toContain('2KR');
    await page.selectOption('#pos-select', 'ep');
    await page.waitForTimeout(300);
    await drag(page, 'e5', 'd6');
    expect((await fen(page))!.split(' ')[0]).toBe('rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR');
    await page.selectOption('#pos-select', 'promo');
    await page.waitForTimeout(300);
    await drag(page, 'a7', 'a8');
    await page.getByRole('button', { name: 'פרש' }).click();
    expect(await fen(page)).toMatch(/^N/);
  });

  test('stalemate and checkmate are detected', async ({ page }) => {
    await page.selectOption('#pos-select', 'stalemate');
    await page.waitForTimeout(300);
    await drag(page, 'f6', 'f7');
    await expect(page.locator('.status-card')).toContainText('פט');
    await page.getByRole('button', { name: 'מהלך קודם' }).click();
    await drag(page, 'f6', 'f8');
    await expect(page.locator('.status-card')).toContainText('שחמט');
  });

  test('navigation back/forward keeps the moves; keyboard arrows follow RTL', async ({ page }) => {
    for (const [a, b] of [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3']]) await drag(page, a, b);
    const end = await fen(page);
    await page.getByRole('button', { name: 'להתחלה' }).click();
    expect(await fen(page)).toMatch(/^rnbqkbnr\/pppppppp/);
    await page.keyboard.press('ArrowLeft'); // forward in RTL
    await expect(page.locator('.move-cell.active')).toHaveCount(1);
    await page.keyboard.press('End');
    expect(await fen(page)).toBe(end);
  });

  test('a move can be typed (keyboard / screen reader access), in Hebrew or Latin notation', async ({ page }) => {
    await page.getByLabel('הקלד מהלך').fill('ה4');
    await page.getByLabel('הקלד מהלך').press('Enter');
    await page.getByLabel('הקלד מהלך').fill('e5');
    await page.getByLabel('הקלד מהלך').press('Enter');
    await page.getByLabel('הקלד מהלך').fill('ז1ו3');
    await page.getByLabel('הקלד מהלך').press('Enter');
    expect(await fen(page)).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2');
  });
});
