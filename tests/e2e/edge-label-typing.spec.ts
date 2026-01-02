import { test, expect } from '@playwright/test';

test('typing letters sets edge label', async ({ page }) => {
  await page.goto('http://localhost:5173');
  await expect(page.getByText('Adventure Map')).toBeVisible();

  const svg = page.locator('svg');
  const box = await svg.boundingBox();
  if (!box) throw new Error('SVG not found');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.click(cx, cy);

  // Add two nodes and link them
  await page.keyboard.press('a');
  await page.keyboard.press('Escape');
  await page.keyboard.press('a');

  const nodes = page.locator('svg g.cursor-pointer');
  const n1 = await nodes.nth(0).boundingBox();
  const n2 = await nodes.nth(1).boundingBox();
  if (!n1 || !n2) throw new Error('Nodes not found');

  await page.mouse.click(n1.x + n1.width / 2, n1.y + n1.height / 2);
  await page.keyboard.down('Shift');
  await page.mouse.click(n2.x + n2.width / 2, n2.y + n2.height / 2);
  await page.keyboard.up('Shift');

  // Select the edge by clicking near its midpoint
  const edgePath = page.locator('svg path[marker-end]').first();
  const pbox = await edgePath.boundingBox();
  if (!pbox) throw new Error('Edge path not found');
  const midx = pbox.x + pbox.width / 2;
  const midy = pbox.y + pbox.height / 2;
  await page.mouse.click(midx, midy);

  // Type an edge label
  await page.keyboard.type('go north');

  // Expect label text node to contain full text
  await expect(page.getByText('go north')).toBeVisible();
});
