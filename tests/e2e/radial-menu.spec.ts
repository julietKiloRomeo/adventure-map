import { test, expect } from '@playwright/test';

test('long-press opens radial menu and delete works', async ({ page }) => {
  await page.goto('http://localhost:5173');
  await expect(page.getByText('Adventure Map')).toBeVisible();

  const svg = page.locator('svg');
  const box = await svg.boundingBox();
  if (!box) throw new Error('SVG not found');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.click(cx, cy);

  // Add a node
  await page.keyboard.press('a');

  // Count nodes
  const nodes = page.locator('svg g.cursor-pointer');
  const countBefore = await nodes.count();

  // Long press on first node
  const nbox = await nodes.first().boundingBox();
  if (!nbox) throw new Error('Node not found');
  await page.mouse.move(nbox.x + nbox.width / 2, nbox.y + nbox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();

  // Radial menu visible and persists after release
  const addChoice = page.getByTestId('radial-Add-choice');
  await expect(addChoice).toBeVisible();
  await page.waitForTimeout(500);
  await expect(addChoice).toBeVisible();

  // Delete via radial
  const delBtn = page.getByTestId('radial-Delete');
  await delBtn.click();

  const countAfter = await nodes.count();
  expect(countAfter).toBeLessThan(countBefore);
});
