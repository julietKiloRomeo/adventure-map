import { test, expect } from '@playwright/test';

test('typing prefix of existing page allows longer numbers', async ({ page }) => {
  await page.goto('http://localhost:5173');
  await expect(page.getByText('Adventure Map')).toBeVisible();

  const svg = page.locator('svg');
  const box = await svg.boundingBox();
  if (!box) throw new Error('SVG not found');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.click(cx, cy);

  // Add two nodes (labels will be 1 and 2)
  await page.keyboard.press('a');
  await page.keyboard.press('Escape');
  await page.keyboard.press('a');

  // Select the second node and type '11'
  const nodes = page.locator('svg g.cursor-pointer');
  const n2 = nodes.nth(1);
  const n2box = await n2.boundingBox();
  if (!n2box) throw new Error('Node 2 not found');
  await page.mouse.click(n2box.x + n2box.width / 2, n2box.y + n2box.height / 2);
  await page.keyboard.type('11');

  // Ensure label shows '11' and no merge prompt appeared
  await expect(n2.locator('text').first()).toHaveText('11');
  await expect(page.getByTestId('merge-pages-btn')).toHaveCount(0);
});

