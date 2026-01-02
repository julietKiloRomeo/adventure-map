import { test, expect } from '@playwright/test';

test('first-run tips overlay shows once', async ({ page }) => {
  await page.goto('http://localhost:5173');
  const overlay = page.getByTestId('first-run-tips');
  await expect(overlay).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(overlay).toBeHidden();

  // Reload; overlay should stay hidden
  await page.reload();
  await expect(page.getByTestId('first-run-tips')).toHaveCount(0);
});

