import {
  Bounds,
  Rectangle,
  Sprite,
  type Application,
  type Container,
  type Texture,
} from 'pixi.js';
import type { ViewStack } from '../core/views/view-stack';
import { ErrorPopup } from '../game/error-popup';
import {
  FreeSpinsIntroPopup,
  FreeSpinsRetriggerPopup,
  FreeSpinsSummaryPopup,
} from '../game/free-spins-popups';
import { SlotHud } from '../game/hud/slot-hud';
import { SpinButton } from '../game/hud/spin-button';
import { PaytablePopup } from '../game/paytable-popup';
import type {
  AutoSpinCount,
  SpinController,
  SpinControls,
} from '../game/spin-controller';
import { BannerPopup } from '../game/ui/banner-popup';
import { Button } from '../game/ui/controls';
import { WinPopup } from '../game/win-popup';

const faultTitles = {
  dropOneReply: 'Drop one reply',
  dropAllReplies: 'Drop all three replies',
  delayReply: 'Delay one reply by 5 s',
  timeoutAfterSettlement: 'Timeout after settlement',
};

export type SpinFault = keyof typeof faultTitles;

const titles = {
  ...faultTitles,
  increaseBet: 'Increase bet',
  decreaseBet: 'Decrease bet',
  paytable: 'Paytable',
  closePaytable: 'Close paytable',
  retry: 'Spin interrupted. Retry to continue the same spin.',
};

export type ControlId =
  | { autoSpin: AutoSpinCount }
  | 'spin'
  | 'banner'
  | 'balance'
  | keyof typeof titles;
export type PopupType =
  | 'error'
  | 'paytable'
  | 'big-win'
  | 'mega-win'
  | 'free-spins-intro'
  | 'free-spins-retrigger'
  | 'free-spins-summary'
  | 'other';

interface ControlBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface GameSnapshot {
  readonly controls: SpinControls;
  readonly popup: {
    readonly type: PopupType;
    readonly title: string | null;
    readonly state: NonNullable<ViewStack['top']>['state'];
  } | null;
}

export interface E2EBridge {
  getSnapshot(): GameSnapshot;
  getBounds(id: ControlId): ControlBounds | null;
}

interface BridgeContext {
  app: Application;
  controller: Pick<SpinController<Texture>, 'controls'>;
  viewStack: ViewStack;
  winBanners: Record<'BIG_WIN' | 'MEGA_WIN', Texture>;
}

function popupType(
  popup: NonNullable<ViewStack['top']>,
  winBanners: BridgeContext['winBanners'],
): PopupType {
  if (popup instanceof ErrorPopup) return 'error';
  if (popup instanceof PaytablePopup) return 'paytable';
  if (popup instanceof FreeSpinsIntroPopup) return 'free-spins-intro';
  if (popup instanceof FreeSpinsRetriggerPopup) return 'free-spins-retrigger';
  if (popup instanceof FreeSpinsSummaryPopup) return 'free-spins-summary';
  if (popup instanceof WinPopup) {
    // Both win tiers use the same popup class. Check the artwork actually shown.
    const banner = popup.children.find((child) => child instanceof Sprite);
    if (banner?.texture === winBanners.BIG_WIN) return 'big-win';
    if (banner?.texture === winBanners.MEGA_WIN) return 'mega-win';
  }
  return 'other';
}

function findControl(node: Container, id: ControlId): Container | null {
  if (
    !node.visible ||
    !node.renderable ||
    node.alpha <= 0 ||
    node.eventMode === 'none'
  ) {
    return null;
  }

  if (
    id === 'banner' &&
    node instanceof BannerPopup &&
    node.state === 'Active' &&
    node.isInteractive()
  ) {
    return node;
  }

  if (id === 'balance' && node instanceof SlotHud) {
    return node.balanceField.isInteractive() ? node.balanceField : null;
  }

  if (typeof id === 'object') {
    if (
      node.isInteractive() &&
      node.accessibleTitle === `Start ${id.autoSpin} auto spins`
    ) {
      return node;
    }
  } else if (
    id !== 'banner' &&
    id !== 'balance' &&
    node instanceof Button &&
    node.isInteractive()
  ) {
    const matches =
      id === 'spin'
        ? node instanceof SpinButton
        : node.accessibleTitle === titles[id];
    if (matches) return node;
  }

  // ViewStack disables interaction on the scene beneath a modal.
  if (node.interactiveChildren) {
    for (const child of node.children) {
      const match = findControl(child, id);
      if (match) return match;
    }
  }
  return null;
}

export function installE2EBridge({
  app,
  controller,
  viewStack,
  winBanners,
}: BridgeContext): void {
  const bridge: E2EBridge = {
    getSnapshot() {
      const top = viewStack.top;
      return {
        controls: structuredClone(controller.controls),
        popup: top
          ? {
              type: popupType(top, winBanners),
              title: top.accessibleTitle ?? null,
              state: top.state,
            }
          : null,
      };
    },

    getBounds(id) {
      if (!app.canvas.isConnected) return null;
      const control = findControl(app.stage, id);
      if (!control || !(control.hitArea instanceof Rectangle)) return null;

      // Pixi screen units and browser CSS pixels can differ on high-DPI displays.
      const bounds = new Bounds();
      bounds.addRect(control.hitArea, control.getGlobalTransform());
      const rect = app.canvas.getBoundingClientRect();
      if (
        !rect.width ||
        !rect.height ||
        !app.screen.width ||
        !app.screen.height
      ) {
        return null;
      }
      const scaleX = rect.width / app.screen.width;
      const scaleY = rect.height / app.screen.height;
      return {
        x: rect.left + bounds.x * scaleX,
        y: rect.top + bounds.y * scaleY,
        width: bounds.width * scaleX,
        height: bounds.height * scaleY,
      };
    },
  };

  Object.defineProperty(window, '__E2E__', { value: Object.freeze(bridge) });
}
