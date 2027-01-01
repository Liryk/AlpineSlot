import type { Page } from '@playwright/test';
import { isClientSession } from '../../src/game/client-session';
import { isMockSessionSnapshot } from '../../src/infrastructure/mock/mock-session-snapshot';

// Inspect both sides of the saved transaction without seeding or editing storage.
export async function readSession(page: Page) {
  const saved = await page.evaluate(() => ({
    client: sessionStorage.getItem('slot-demo:v1:client'),
    mock: sessionStorage.getItem('slot-demo:v1:mock'),
  }));
  const client: unknown = JSON.parse(saved.client ?? 'null');
  const mock: unknown = JSON.parse(saved.mock ?? 'null');
  if (!isClientSession(client) || !isMockSessionSnapshot(mock)) {
    throw new Error('Missing or invalid saved spin session');
  }
  return { client, mock };
}
