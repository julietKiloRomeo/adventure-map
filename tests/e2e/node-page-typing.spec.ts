import { test, expect } from '@playwright/test';

test('typing digits sets page on new node', async ({ page }) => {
  await page.goto('http://localhost:5173');
  await expect(page.getByText('Adventure Map')).toBeVisible();

  const svg = page.locator('svg');
  const box = await svg.boundingBox();
  if (!box) throw new Error('SVG not found');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  // Add a node and type digits
  await page.keyboard.press('a');
  await page.keyboard.press('4');
  await page.keyboard.press('2');

  // Locate the selected node (filled sky circle) and read its label text
  const selectedNode = page.locator('svg g.cursor-pointer:has(circle.fill-sky-600)');
  const label = selectedNode.locator('text').first();
  await expect(label).toHaveText('42');
});

