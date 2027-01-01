import type { Locator } from '@playwright/test';
import { expect, test } from '../fixtures/game.fixture';

test('enters and exits fullscreen with the paytable open', async ({
  game,
  page,
  hasTouch,
}) => {
  const enter = page.getByRole('button', {
    name: 'Enter fullscreen',
    exact: true,
  });
  const exit = page.getByRole('button', {
    name: 'Exit fullscreen',
    exact: true,
  });
  const press = (button: Locator) => (hasTouch ? button.tap() : button.click());

  await game.openPaytable();
  const before = await game.getSnapshot();

  await press(enter);
  await expect(page.locator(':root:fullscreen')).toHaveCount(1);
  expect(await game.getSnapshot()).toEqual(before);

  await press(exit);
  await expect(page.locator(':fullscreen')).toHaveCount(0);
  await expect(enter).toBeVisible();
  expect(await game.getSnapshot()).toEqual(before);
  await game.closePaytable();
});
