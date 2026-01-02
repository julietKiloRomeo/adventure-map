import { test, expect } from '@playwright/test';

test.describe('Selection interactions', () => {
  test('box select and ctrl-click toggle', async ({ page }) => {
    // Assumes frontend dev server is running at 5173
    await page.goto('http://localhost:5173');
    await expect(page.getByText('Adventure Map')).toBeVisible();

    const svg = page.locator('svg');
    await svg.waitFor();

    // Activate canvas
    const box = await svg.boundingBox();
    if (!box) throw new Error('SVG not found');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.click(cx, cy);

    // Add 3 nodes via keyboard (A) clearing selection between adds
    await page.keyboard.press('a');
    await page.keyboard.press('Escape');
    await page.keyboard.press('a');
    await page.keyboard.press('Escape');
    await page.keyboard.press('a');

    // Box select around the center area
    await page.mouse.move(cx - 150, cy - 150);
    await page.mouse.down();
    await page.mouse.move(cx + 150, cy + 150);
    await page.mouse.up();

    // Expect 3 selected nodes (selected nodes use fill-sky-600)
    const selectedCount = await page.locator('svg .fill-sky-600').count();
    expect(selectedCount).toBeGreaterThanOrEqual(3);

    // Ctrl-click a node to toggle it out of selection
    const firstNode = page.locator('svg g.cursor-pointer').first();
    const nbox = await firstNode.boundingBox();
    if (!nbox) throw new Error('Node not found');
    await page.keyboard.down(process.platform === 'darwin' ? 'Meta' : 'Control');
    await page.mouse.click(nbox.x + nbox.width / 2, nbox.y + nbox.height / 2);
    await page.keyboard.up(process.platform === 'darwin' ? 'Meta' : 'Control');

    const selectedAfterToggle = await page.locator('svg .fill-sky-600').count();
    expect(selectedAfterToggle).toBeLessThan(selectedCount);
  });
});
