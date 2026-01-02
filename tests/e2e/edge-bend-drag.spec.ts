import { test, expect } from '@playwright/test';

test.describe('Edge bend behavior', () => {
  test('bend moves with group, and adjusts with single-endpoint drag', async ({ page }) => {
    await page.goto('http://localhost:5173');
    await expect(page.getByText('Adventure Map')).toBeVisible();

    const svg = page.locator('svg');
    const box = await svg.boundingBox();
    if (!box) throw new Error('SVG not found');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.click(cx, cy);

    // Add two nodes (clear selection between)
    await page.keyboard.press('a');
    await page.keyboard.press('Escape');
    await page.keyboard.press('a');

    // Shift+click to link them: select first node, then Shift+click second
    const nodes = page.locator('svg g.cursor-pointer');
    const n1box = await nodes.nth(0).boundingBox();
    const n2box = await nodes.nth(1).boundingBox();
    if (!n1box || !n2box) throw new Error('Nodes not found');
    await page.mouse.click(n1box.x + n1box.width / 2, n1box.y + n1box.height / 2);
    await page.keyboard.down('Shift');
    await page.mouse.click(n2box.x + n2box.width / 2, n2box.y + n2box.height / 2);
    await page.keyboard.up('Shift');

    // Select the edge by clicking near its midpoint (direct click on thin path may be considered not visible)
    const edgePath = page.locator('svg path[marker-end]').first();
    const pbox = await edgePath.boundingBox();
    if (!pbox) throw new Error('Edge path not found');
    const midx = pbox.x + pbox.width / 2;
    const midy = pbox.y + pbox.height / 2;
    await page.mouse.click(midx, midy);
    // Nudge mouse to trigger hover
    await page.mouse.move(midx + 2, midy + 2);

    // Grab bend handle at midpoint to create a bend
    const handle = page.locator('svg circle.fill-fuchsia-400');
    await expect(handle).toBeVisible();
    const hbox1 = await handle.boundingBox();
    if (!hbox1) throw new Error('Handle not found');
    // drag the handle a bit upwards
    await page.mouse.move(hbox1.x + hbox1.width / 2, hbox1.y + hbox1.height / 2);
    await page.mouse.down();
    await page.mouse.move(hbox1.x + hbox1.width / 2, hbox1.y + hbox1.height / 2 - 60);
    await page.mouse.up();

    // Recompute handle position after creating bend
    const hboxAfterBend = await handle.boundingBox();
    if (!hboxAfterBend) throw new Error('Handle not found after bend');

    // Group-select both nodes: click first then Ctrl/Cmd-click second
    await page.mouse.click(n1box.x + n1box.width / 2, n1box.y + n1box.height / 2);
    await page.keyboard.down(process.platform === 'darwin' ? 'Meta' : 'Control');
    await page.mouse.click(n2box.x + n2box.width / 2, n2box.y + n2box.height / 2);
    await page.keyboard.up(process.platform === 'darwin' ? 'Meta' : 'Control');

    // Drag group by dx,dy
    const dx = 80, dy = 25;
    await page.mouse.move(n1box.x + n1box.width / 2, n1box.y + n1box.height / 2);
    await page.mouse.down();
    await page.mouse.move(n1box.x + n1box.width / 2 + dx, n1box.y + n1box.height / 2 + dy);
    await page.mouse.up();

    // Reselect edge to reveal handle and measure movement
    const pbox2 = await edgePath.boundingBox();
    if (!pbox2) throw new Error('Edge path not found after move');
    const midx2 = pbox2.x + pbox2.width / 2;
    const midy2 = pbox2.y + pbox2.height / 2;
    await page.mouse.click(midx2, midy2);
    await page.mouse.move(midx2 + 2, midy2 + 2);
    const hbox2 = await handle.boundingBox();
    if (!hbox2) throw new Error('Handle not found after group move');

    // Expect handle moved approx by dx, dy (allow small tolerance)
    const tol = 6;
    expect(Math.abs((hbox2.x + hbox2.width / 2) - (hboxAfterBend.x + hboxAfterBend.width / 2) - dx)).toBeLessThanOrEqual(tol);
    expect(Math.abs((hbox2.y + hbox2.height / 2) - (hboxAfterBend.y + hboxAfterBend.height / 2) - dy)).toBeLessThanOrEqual(tol);

    // Now drag only one node and ensure handle moves (not stationary)
    const beforeSingle = await handle.boundingBox();
    if (!beforeSingle) throw new Error('Handle not found before single move');
    await page.mouse.move(n1box.x + n1box.width / 2 + dx, n1box.y + n1box.height / 2 + dy);
    await page.mouse.down();
    await page.mouse.move(n1box.x + n1box.width / 2 + dx + 60, n1box.y + n1box.height / 2 + dy);
    await page.mouse.up();

    await edgePath.first().click();
    const afterSingle = await handle.boundingBox();
    if (!afterSingle) throw new Error('Handle not found after single move');
    const deltaHandle = Math.hypot((afterSingle.x - beforeSingle.x), (afterSingle.y - beforeSingle.y));
    expect(deltaHandle).toBeGreaterThan(10);
  });
});
