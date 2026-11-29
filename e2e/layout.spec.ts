import { expect, test } from '@playwright/test';
import { noHorizontalScroll, watchErrors } from './helpers';

const ROUTES = ['#/', '#/board', '#/play', '#/review', '#/progress', '#/settings', '#/about', '#/learn/basics', '#/learn/scenarios',
  '#/lesson/basics.board', '#/lesson/thinking.plan/1', '#/lesson/openings.italian/5', '#/daily', '#/placement',
  '#/learn/openings', '#/learn/tactics', '#/lesson/openings.sicilian/5', '#/lesson/tactics.discovered/1'];

/** WCAG contrast ratio between two CSS colours. */
const contrastScript = () => {
  const lum = (c: string) => {
    const [r, g, b] = (c.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0']).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const bgOf = (el: Element | null): string => {
    while (el) { const bg = getComputedStyle(el).backgroundColor; if (bg && !bg.endsWith(', 0)') && bg !== 'transparent') return bg; el = el.parentElement; }
    return 'rgb(255,255,255)';
  };
  const worst: { text: string; ratio: number }[] = [];
  for (const el of document.querySelectorAll('h1, h2, p, .muted, .btn, .move-cell, .lesson-text, .badge')) {
    if (!(el as HTMLElement).offsetParent || !el.textContent?.trim()) continue;
    const a = lum(getComputedStyle(el).color), b = lum(bgOf(el));
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5 && !(el as HTMLButtonElement).disabled) worst.push({ text: el.textContent.trim().slice(0, 40), ratio: Math.round(ratio * 100) / 100 });
  }
  return worst;
};

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });
    for (const route of ROUTES) {
      test(`${route} renders, fits the screen, readable`, async ({ page }) => {
        const errors = watchErrors(page);
        await page.goto('/' + route);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(150);
        await expect(page.locator('main')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.dir)).toBe('rtl');
        await noHorizontalScroll(page);
        const low = await page.evaluate(contrastScript);
        expect(low, 'text with contrast below 4.5:1').toEqual([]);
        errors.check();
      });
    }
  });
}

test('board coordinates are Hebrew letters outside the playing area', async ({ page }) => {
  await page.goto('/#/board');
  await page.waitForSelector('cg-board piece');
  const files = await page.locator('.coords-files.bottom span').allInnerTexts();
  expect(files).toEqual(['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח']);
  const board = (await page.locator('cg-board').boundingBox())!;
  const coord = (await page.locator('.coords-files.bottom').boundingBox())!;
  expect(coord.y).toBeGreaterThanOrEqual(board.y + board.height - 1);
});
