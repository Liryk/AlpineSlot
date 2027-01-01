import { expect, test } from '../fixtures/game.fixture';

test('starts with the default stake and an interactive HUD', async ({
  game,
}) => {
  expect(await game.getSnapshot()).toMatchObject({
    controls: {
      balance: 1000,
      bet: 100,
      win: 0,
      mode: 'BASE',
      buttonState: 'ready',
    },
    popup: null,
  });
  expect(await game.isAvailable('spin')).toBe(true);
  expect(await game.isAvailable('paytable')).toBe(true);
});
