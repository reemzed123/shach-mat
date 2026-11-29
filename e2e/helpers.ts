import { expect, type Page } from '@playwright/test';

/** Screen coordinates of a square, taking board orientation into account. */
export async function squarePoint(page: Page, sq: string) {
  const box = (await page.locator('cg-board').boundingBox())!;
  const flipped = ((await page.locator('.cg-wrap').getAttribute('class')) ?? '').includes('orientation-black');
  let f = sq.charCodeAt(0) - 97, r = Number(sq[1]) - 1;
  if (flipped) { f = 7 - f; r = 7 - r; }
  const w = box.width / 8;
  return { x: box.x + f * w + w / 2, y: box.y + (7 - r) * w + w / 2 };
}

/** Drags a piece; waits until the position changes (or briefly, if the move was illegal). */
export async function drag(page: Page, from: string, to: string) {
  await page.waitForSelector('cg-board piece');
  const before = await fen(page);
  const a = await squarePoint(page, from), b = await squarePoint(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(f => document.querySelector('.board-wrap')?.getAttribute('data-fen') !== f, before, { timeout: 1500 }).catch(() => undefined);
}

export async function clickSquare(page: Page, sq: string) {
  await page.waitForSelector('cg-board');
  const p = await squarePoint(page, sq);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(120);
}

export const fen = (page: Page) => page.locator('.board-wrap').first().getAttribute('data-fen');

/** Fresh state: no stored progress or settings. */
export async function fresh(page: Page, path = '#/') {
  await page.goto('/' + path);
  await page.evaluate(() => localStorage.clear());
  await page.goto('/' + path);
}

export async function noHorizontalScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, 'page must not scroll sideways').toBeLessThanOrEqual(1);
}

/** Collects page errors; call `check()` at the end of a test. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return { check: () => expect(errors).toEqual([]) };
}
