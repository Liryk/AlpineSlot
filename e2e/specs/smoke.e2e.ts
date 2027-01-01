import { expect, test } from '@playwright/test';

test('shows the game canvas after startup', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('#app canvas')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('status')).toBeHidden();
});
