import type { ViewportSize } from '@playwright/test';
import { expect, test } from '../fixtures/game.fixture';
import type { SlotPage } from '../pages/slot.page';

async function expectHudFits(game: SlotPage, { width, height }: ViewportSize) {
  let right = 0;
  for (const id of [
    'paytable',
    'decreaseBet',
    'increaseBet',
    'spin',
  ] as const) {
    const button = await game.boundsOf(id);
    expect(button.width, id).toBeGreaterThan(0);
    expect(button.height, id).toBeGreaterThan(0);
    expect(button.x, id).toBeGreaterThanOrEqual(right);
    expect(button.y, id).toBeGreaterThan(height / 2);
    expect(button.y + button.height, id).toBeLessThanOrEqual(height);
    right = button.x + button.width;
  }
  expect(right).toBeLessThanOrEqual(width);
}

test('keeps the HUD usable and the selected bet across resizes', async ({
  game,
  isMobile,
}) => {
  const original = game.viewportSize();
  const compact = isMobile
    ? { width: 320, height: 568 }
    : { width: 640, height: 480 };

  await game.resizeTo(compact);
  await expectHudFits(game, compact);
  await game.increaseBet();
  await game.expectBet(200);

  await game.resizeTo(original);
  await expectHudFits(game, original);
  await game.expectBet(200);
  await game.decreaseBet();
  await game.expectBet(100);
});

test('repositions the open paytable on orientation change', async ({
  game,
}) => {
  const { width, height } = game.viewportSize();
  const rotated = { width: height, height: width };
  await game.openPaytable();
  await game.resizeTo(rotated);

  const close = await game.boundsOf('closePaytable');
  expect(close.x).toBeGreaterThan(rotated.width / 2);
  expect(close.x + close.width).toBeLessThanOrEqual(rotated.width);
  expect(close.y).toBeGreaterThanOrEqual(0);
  expect(close.y + close.height).toBeLessThan(rotated.height / 2);
  await game.closePaytable();
  await expectHudFits(game, rotated);
});
