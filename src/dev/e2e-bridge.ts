import {
  Bounds,
  Rectangle,
  type Application,
  type Container,
  type Texture,
} from 'pixi.js';
import type { ViewStack } from '../core/views/view-stack';
import { SpinButton } from '../game/hud/spin-button';
import { PaytablePopup } from '../game/paytable-popup';
import type { SpinController, SpinControls } from '../game/spin-controller';
import { Button } from '../game/ui/controls';

const titles = {
  increaseBet: 'Increase bet',
  decreaseBet: 'Decrease bet',
  paytable: 'Paytable',
  closePaytable: 'Close paytable',
};

export type ControlId = 'spin' | keyof typeof titles;

interface ControlBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface GameSnapshot {
  readonly controls: SpinControls;
  readonly popup: {
    readonly type: 'paytable' | 'other';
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
}

function findButton(node: Container, id: ControlId): Button | null {
  if (
    !node.visible ||
    !node.renderable ||
    node.alpha <= 0 ||
    node.eventMode === 'none'
  ) {
    return null;
  }

  if (node instanceof Button && node.isInteractive()) {
    const matches =
      id === 'spin'
        ? node instanceof SpinButton
        : node.accessibleTitle === titles[id];
    if (matches) return node;
  }

  // ViewStack disables interaction on the scene beneath a modal.
  if (node.interactiveChildren) {
    for (const child of node.children) {
      const match = findButton(child, id);
      if (match) return match;
    }
  }
  return null;
}

export function installE2EBridge({
  app,
  controller,
  viewStack,
}: BridgeContext): void {
  const bridge: E2EBridge = {
    getSnapshot() {
      const top = viewStack.top;
      return {
        controls: structuredClone(controller.controls),
        popup: top
          ? {
              type: top instanceof PaytablePopup ? 'paytable' : 'other',
              state: top.state,
            }
          : null,
      };
    },

    getBounds(id) {
      if (!app.canvas.isConnected) return null;
      const button = findButton(app.stage, id);
      if (!button || !(button.hitArea instanceof Rectangle)) return null;

      // Pixi screen units and browser CSS pixels can differ on high-DPI displays.
      const bounds = new Bounds();
      bounds.addRect(button.hitArea, button.getGlobalTransform());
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
