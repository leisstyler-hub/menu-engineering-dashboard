import { expect, test } from '@playwright/test';
import { openTool } from './smoke-helpers.js';

for (const width of [1440, 390, 4447]) test(`Pairwise navigation works with hidden native scrollbars at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await openTool(page, /open menu intelligence/i, /^Menu Intelligence$/);
  await page.getByRole('combobox', { name: 'Comparison source' }).selectOption('history');
  await page.getByRole('button', { name: /open pairwise matrix/i }).click();
  await page.addStyleTag({ content: '.pairwise-matrix-scroll { scrollbar-width: none !important; } .pairwise-matrix-scroll::-webkit-scrollbar { display: none !important; }' });
  const grid = page.getByTestId('pairwise-matrix-grid');
  const columns = page.getByRole('slider', { name: 'Scroll matrix columns' });
  const rows = page.getByRole('slider', { name: 'Scroll matrix rows' });
  await expect(rows).toBeVisible();
  await expect(columns).toBeVisible();
  const bounds = await grid.boundingBox();
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(901);
  if (width===390) {
    const navigation=await page.getByRole('navigation',{name:'Mobile tool navigation',exact:true}).boundingBox();
    expect(bounds.y+bounds.height).toBeLessThan(navigation.y);
  }
  await page.screenshot({ path: `../../.scratch/PAIRWISE_NAV_${width}.png` });
  await rows.focus();
  await rows.press('End');
  await expect.poll(() => grid.evaluate(n => n.scrollHeight - n.clientHeight - n.scrollTop)).toBeLessThan(2);
  if (await columns.isEnabled()) { await columns.focus(); await columns.press('End'); }
  await expect(grid.locator('tbody tr:last-child td:last-child')).toBeInViewport();
  await grid.locator('tbody tr:last-child td:last-child').click({ trial: true });
  await rows.press('Home');
  await expect.poll(() => grid.evaluate(n => n.scrollTop)).toBe(0);
  const rail = await rows.boundingBox();
  await page.mouse.click(rail.x + rail.width * 0.65, rail.y + rail.height / 2);
  await expect.poll(() => grid.evaluate(n => n.scrollTop)).toBeGreaterThan(0);
  const beforeWheel = await grid.evaluate(n => n.scrollTop);
  await grid.hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(() => grid.evaluate(n => n.scrollTop)).toBeGreaterThan(beforeWheel);
  await expect.poll(async () => Math.abs(Number(await rows.inputValue()) - await grid.evaluate(n => n.scrollTop))).toBeLessThan(2);
  await page.getByRole('button', { name: 'Back to first cell' }).click();
  await expect.poll(() => grid.evaluate(n => n.scrollTop + n.scrollLeft)).toBe(0);
  await page.getByRole('button', { name: 'Expand', exact: true }).click();
  await expect(rows).toBeInViewport();
  await page.setViewportSize({ width: 800, height: 600 });
  await rows.focus(); await rows.press('End');
  await columns.focus(); await columns.press('End');
  await expect(grid.locator('tbody tr:last-child td:last-child')).toBeInViewport();
});
