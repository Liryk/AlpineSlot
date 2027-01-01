import { expect, type Page, type ViewportSize } from '@playwright/test';
import type {
  ControlId,
  E2EBridge,
  GameSnapshot,
  PopupType,
  SpinFault,
} from '../../src/dev/e2e-bridge';
import type { AutoSpinCount } from '../../src/game/spin-controller';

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

  viewportSize(): ViewportSize {
    const size = this.page.viewportSize();
    if (!size) throw new Error('A fixed Playwright viewport is required');
    return size;
  }

  async resizeTo(size: ViewportSize): Promise<void> {
    await this.page.setViewportSize(size);
    // Pixi resizes the canvas on the next animation frame.
    const canvas = this.page.locator('#app canvas');
    await expect
      .poll(() => canvas.boundingBox())
      .toEqual({ x: 0, y: 0, ...size });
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

  async boundsOf(id: ControlId) {
    const bounds = await this.getBounds(id);
    if (!bounds)
      throw new Error(`Control ${JSON.stringify(id)} is unavailable`);
    return bounds;
  }

  async centerOf(id: ControlId) {
    const bounds = await this.boundsOf(id);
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

  async openAutoSpinMenu(): Promise<void> {
    const { x, y } = await this.centerOf('spin');
    const waitForMenu = () =>
      expect
        .poll(() => this.isAvailable({ autoSpin: 10 }), { intervals: [100] })
        .toBe(true);

    if (!this.hasTouch) {
      await this.page.mouse.move(x, y);
      await this.page.mouse.down();
      try {
        await waitForMenu();
      } finally {
        await this.page.mouse.up();
      }
      return;
    }

    // Playwright's touchscreen only supports taps. Chromium can hold a touch.
    const session = await this.page.context().newCDPSession(this.page);
    try {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      });
      try {
        await waitForMenu();
      } finally {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        });
      }
    } finally {
      await session.detach();
    }
  }

  async startAutoSpin(count: AutoSpinCount): Promise<void> {
    await this.openAutoSpinMenu();
    await this.press({ autoSpin: count });
    await this.expectAutoSpinsRemaining(count);
  }

  async expectAutoSpinsRemaining(count: number): Promise<void> {
    await expect
      .poll(async () => (await this.getSnapshot()).controls, {
        intervals: [100, 200],
        timeout: 10_000,
      })
      .toMatchObject({ buttonState: 'auto-spin', autoSpinsRemaining: count });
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

  async setNextSpinFault(fault: SpinFault): Promise<void> {
    await this.press('balance');
    await expect
      .poll(() => this.isAvailable(fault), {
        message: `Waiting for the DEV fault menu option "${fault}" after pressing balance`,
      })
      .toBe(true);
    await this.press(fault);
    await this.waitForPopupToClose();
  }

  async retry(): Promise<void> {
    await this.press('retry');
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
