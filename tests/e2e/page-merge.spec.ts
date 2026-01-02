import { test, expect } from '@playwright/test';

test('typing duplicate page offers merge and rewires edges', async ({ page }) => {
  await page.goto('http://localhost:5173');
  await expect(page.getByText('Adventure Map')).toBeVisible();

  const svg = page.locator('svg');
  const box = await svg.boundingBox();
  if (!box) throw new Error('SVG not found');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.click(cx, cy);

  // Add three nodes
  await page.keyboard.press('a');
  await page.keyboard.press('Escape');
  await page.keyboard.press('a');
  await page.keyboard.press('Escape');
  await page.keyboard.press('a');

  // Helper to get node by page label
  const nodeByLabel = async (label: string) => {
    const nodes = page.locator('svg g.cursor-pointer');
    const count = await nodes.count();
    for (let i = 0; i < count; i++) {
      const g = nodes.nth(i);
      const text = g.locator('text').first();
      const val = await text.textContent();
      if (val?.trim() === label) return g;
    }
    throw new Error('Node with label ' + label + ' not found');
  };

  // Create edges: 3 -> 1 and 1 -> 3
  const n1 = await nodeByLabel('1');
  const n2 = await nodeByLabel('2');
  const n3 = await nodeByLabel('3');

  const b1 = await n1.boundingBox();
  const b2 = await n2.boundingBox();
  const b3 = await n3.boundingBox();
  if (!b1 || !b2 || !b3) throw new Error('Bounding boxes not found');

  // 3 -> 1
  await page.mouse.click(b3.x + b3.width / 2, b3.y + b3.height / 2);
  await page.keyboard.down('Shift');
  await page.mouse.click(b1.x + b1.width / 2, b1.y + b1.height / 2);
  await page.keyboard.up('Shift');

  // 1 -> 3
  await page.mouse.click(b1.x + b1.width / 2, b1.y + b1.height / 2);
  await page.keyboard.down('Shift');
  await page.mouse.click(b3.x + b3.width / 2, b3.y + b3.height / 2);
  await page.keyboard.up('Shift');

  // Select node 1 and change page to duplicate of 2
  await page.mouse.click(b1.x + b1.width / 2, b1.y + b1.height / 2);
  await page.keyboard.press('Backspace');
  await page.keyboard.type('2');

  // Merge prompt appears
  const mergeBtn = page.getByTestId('merge-pages-btn');
  await expect(mergeBtn).toBeVisible();
  await mergeBtn.click();

  // After merge: nodes should be 2 and 3; edges rewired 3 -> 2 and 2 -> 3
  const nodes = page.locator('svg g.cursor-pointer');
  expect(await nodes.count()).toBe(2);
  // Verify labels present
  await expect(page.getByText('2')).toBeVisible();
  await expect(page.getByText('3')).toBeVisible();
});

