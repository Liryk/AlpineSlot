import { expect, type Page } from '@playwright/test';
import type {
  ControlId,
  E2EBridge,
  GameSnapshot,
  PopupType,
} from '../../src/dev/e2e-bridge';

declare global {
  interface Window {
    readonly __E2E__: E2EBridge;
  }
}

export class SlotPage {
  constructor(
    private readonly page: Page,
    private readonly hasTouch: boolean,
  ) {}

  async open(): Promise<void> {
    await this.page.goto('/');
    await this.waitForCanvas();
  }

  async reload(): Promise<void> {
    await this.page.reload();
    await this.waitForCanvas();
  }

  private async waitForCanvas(): Promise<void> {
    await expect(this.page.locator('#app canvas')).toBeVisible({
      timeout: 15_000,
    });
    await expect(this.page.getByRole('status')).toBeHidden();
  }

  getSnapshot(): Promise<GameSnapshot> {
    return this.page.evaluate(() => window.__E2E__.getSnapshot());
  }

  private getBounds(id: ControlId) {
    return this.page.evaluate(
      (control) => window.__E2E__.getBounds(control),
      id,
    );
  }

  async isAvailable(id: ControlId): Promise<boolean> {
    return (await this.getBounds(id)) !== null;
  }

  async centerOf(id: ControlId) {
    const bounds = await this.getBounds(id);
    if (!bounds) throw new Error(`Control "${id}" is unavailable`);
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  }

  async pressAt({ x, y }: { x: number; y: number }): Promise<void> {
    if (this.hasTouch) await this.page.touchscreen.tap(x, y);
    else await this.page.mouse.click(x, y);
  }

  private async press(id: ControlId): Promise<void> {
    await this.pressAt(await this.centerOf(id));
  }

  increaseBet() {
    return this.press('increaseBet');
  }

  decreaseBet() {
    return this.press('decreaseBet');
  }

  spin() {
    return this.press('spin');
  }

  async expectBet(bet: number): Promise<void> {
    await expect
      .poll(async () => (await this.getSnapshot()).controls.bet)
      .toBe(bet);
  }

  async expectSettlement(expected: {
    balance: number;
    win: number;
    bet?: number;
  }): Promise<void> {
    await expect
      .poll(() => this.getSnapshot(), { timeout: 10_000 })
      .toMatchObject({
        controls: { buttonState: 'ready', ...expected },
        popup: null,
      });
  }

  async quickStop(): Promise<void> {
    await expect
      .poll(async () => (await this.getSnapshot()).controls.buttonState)
      .toBe('quick-stop');
    await this.press('spin');
  }

  async waitForPopup(type: PopupType, timeout = 15_000) {
    // Capture the active state in one read, even for banners that dismiss themselves.
    const handle = await this.page.waitForFunction(
      (expected) => {
        const snapshot = window.__E2E__.getSnapshot();
        const popup = snapshot.popup;
        return popup?.type === expected && popup.state === 'Active'
          ? snapshot
          : null;
      },
      type,
      { polling: 150, timeout },
    );
    try {
      return await handle.jsonValue();
    } finally {
      await handle.dispose();
    }
  }

  async timeoutNextSpinAfterSettlement(): Promise<void> {
    // Use the existing DEV menu to keep the reply pending after the debit.
    const balance = await this.centerOf('balance');
    for (let i = 0; i < 3; i++) await this.pressAt(balance);
    await expect
      .poll(() => this.isAvailable('timeoutAfterSettlement'))
      .toBe(true);
    await this.press('timeoutAfterSettlement');
    await this.waitForPopupToClose();
  }

  async waitForPopupToClose(): Promise<void> {
    await expect
      .poll(async () => (await this.getSnapshot()).popup, {
        intervals: [100],
        timeout: 10_000,
      })
      .toBeNull();
  }

  async confirmBanner(): Promise<void> {
    await this.press('banner');
    await this.waitForPopupToClose();
  }

  async openPaytable(): Promise<void> {
    await this.press('paytable');
    await this.waitForPopup('paytable');
  }

  async closePaytable(): Promise<void> {
    await this.press('closePaytable');
    await this.waitForPopupToClose();
  }
}
