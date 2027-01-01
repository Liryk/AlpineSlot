import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures/game.fixture';
import { readSession } from '../fixtures/session';

// The in-memory API has no network events. The DEV menu logs each injected fault.
async function faultLog(page: Page) {
  return (await page.consoleMessages())
    .map((message) => message.text())
    .filter((text) => text.startsWith('[DEV] '));
}

for (const [fault, label] of [
  ['dropOneReply', 'Drop one reply'],
  ['timeoutAfterSettlement', 'Timeout after settlement'],
] as const) {
  test(`automatically retries without a second debit: ${label}`, async ({
    game,
    page,
  }) => {
    await game.setNextSpinFault(fault);
    await game.spin();
    await game.quickStop();
    await game.expectSettlement({ balance: 900, bet: 100, win: 0 });

    const { client, mock } = await readSession(page);
    expect(mock.results).toHaveLength(1);
    const { requestId } = mock.results[0].result;
    expect(await faultLog(page)).toEqual([`[DEV] ${label} ${requestId}`]);
    expect(client).toMatchObject({ phase: 'Idle', lastResult: { requestId } });
    expect(mock.balance).toBe(900);
  });
}

test('ignores the original reply after a successful retry', async ({
  game,
  page,
}) => {
  await game.setNextSpinFault('delayReply');
  await game.spin();
  await game.quickStop();

  // The retry must deliver the result while the first reply is still delayed.
  await expect
    .poll(async () => (await readSession(page)).client.phase, {
      intervals: [150, 200],
      timeout: 8_000,
    })
    .not.toBe('Pending');
  const { mock } = await readSession(page);
  expect(mock.results).toHaveLength(1);
  const { requestId } = mock.results[0].result;
  const delayed = `[DEV] Delay one reply by 5 s ${requestId}`;
  expect(await faultLog(page)).toEqual([delayed]);

  await expect
    .poll(() => faultLog(page))
    .toEqual([delayed, `[DEV] Late reply delivered ${requestId}`]);
  await game.expectSettlement({ balance: 900, win: 0 });
  expect((await readSession(page)).mock).toEqual(mock);
});

test('locks the HUD after three lost replies and retries the same winning spin', async ({
  game,
  page,
}) => {
  await game.spin();
  await game.quickStop();
  await game.expectSettlement({ balance: 900, win: 0 });

  await game.setNextSpinFault('dropAllReplies');
  await game.spin();
  await game.quickStop();
  expect(await game.waitForPopup('error')).toMatchObject({
    controls: {
      buttonState: 'retry',
      canPressSpin: false,
      canIncreaseBet: false,
      canDecreaseBet: false,
      canOpenPaytable: false,
    },
  });
  expect(await game.isAvailable('spin')).toBe(false);
  const before = await readSession(page);
  expect(before.mock.results).toHaveLength(2);
  const { requestId } = before.mock.results[1].result;
  expect(await faultLog(page)).toEqual(
    Array(3).fill(`[DEV] Drop all three replies ${requestId}`),
  );
  expect(before.client).toMatchObject({
    phase: 'Pending',
    request: { requestId, bet: 100 },
    quickStopRequested: true,
  });
  expect(before.mock.balance).toBe(1_100);

  await game.retry();
  await game.expectSettlement({ balance: 1_100, bet: 100, win: 300 });
  expect(await game.isAvailable('spin')).toBe(true);
  const after = await readSession(page);
  expect(after.client).toMatchObject({
    phase: 'Idle',
    lastResult: { requestId },
  });
  expect(after.mock).toEqual(before.mock);
});
