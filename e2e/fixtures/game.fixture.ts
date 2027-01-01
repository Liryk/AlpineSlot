import { test as base } from '@playwright/test';
import { SlotPage } from '../pages/slot.page';

export const test = base.extend<{ game: SlotPage }>({
  game: async ({ page, hasTouch }, use) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    const game = new SlotPage(page, hasTouch);
    await game.open();
    await use(game);
    if (errors.length)
      throw new AggregateError(errors, 'Uncaught browser errors');
  },
});

export { expect } from '@playwright/test';
