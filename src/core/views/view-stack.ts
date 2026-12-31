import { Container, Graphics, type DestroyOptions } from 'pixi.js';
import type { Popup } from './popup';

interface StackEntry {
  readonly popup: Popup<unknown>;
  readonly layer: Container;
}

export class ViewStack extends Container {
  private readonly entries: StackEntry[] = [];
  private restoreInput?: () => void;
  private readonly overlay = new Graphics()
    .rect(-0.5, -0.5, 1, 1)
    .fill({ color: 0x070c18, alpha: 0.7 });

  constructor(private readonly content: Container) {
    super();
    this.overlay.eventMode = 'static';
    this.overlay.on('pointertap', (event) => event.stopPropagation());
    this.overlay.visible = false;
    this.addChild(this.overlay);
  }

  get isEmpty(): boolean {
    return this.entries.length === 0;
  }

  get top(): Popup<unknown> | undefined {
    return this.entries.at(-1)?.popup;
  }

  override destroy(options?: DestroyOptions): void {
    this.restoreInput?.();
    this.restoreInput = undefined;
    super.destroy({
      ...(typeof options === 'object' ? options : {}),
      children: true,
    });
  }

  resize(width: number, height: number, scale: number): void {
    this.position.set(width / 2, height / 2);
    this.scale.set(scale);
    if (scale > 0) {
      this.overlay.scale.set(width / scale, height / scale);
    }
  }

  private syncLayers(): void {
    if (this.destroyed) {
      return;
    }

    this.overlay.visible = !this.isEmpty;
    if (this.isEmpty) {
      this.restoreInput?.();
      this.restoreInput = undefined;
      return;
    }

    if (!this.restoreInput) {
      const { interactiveChildren, accessibleChildren } = this.content;
      this.restoreInput = () => {
        this.content.interactiveChildren = interactiveChildren;
        this.content.accessibleChildren = accessibleChildren;
      };
      this.content.interactiveChildren = false;
      this.content.accessibleChildren = false;
    }

    // Keep a single dimmer immediately below the top popup.
    this.setChildIndex(this.overlay, this.entries.length - 1);
    const top = this.entries.at(-1);
    for (const entry of this.entries) {
      const active = entry === top && entry.popup.state === 'Active';
      entry.layer.eventMode = active ? 'static' : 'none';
      entry.layer.accessibleChildren = active;
    }
  }

  async show<TResult>(popup: Popup<TResult>): Promise<TResult> {
    if (this.destroyed || popup.destroyed || popup.parent) {
      throw new Error('ViewStack requires a live stack and a new popup.');
    }

    const entry: StackEntry = { popup, layer: new Container() };
    entry.layer.on('pointertap', (event) => event.stopPropagation());
    this.entries.push(entry);
    try {
      this.addChild(entry.layer);
      this.syncLayers();
      entry.layer.addChild(popup);
      await popup.open();
      this.syncLayers();
      const result = await popup.result;
      this.syncLayers();

      // An automatic close can be requested while another popup is on top.
      while (!this.destroyed && this.top && this.top !== popup) {
        const covering = this.top;
        await new Promise<void>((resolve) => {
          covering.once('destroyed', () => resolve());
        });
      }

      if (popup.destroyed) {
        throw new Error('Popup destroyed before closing.');
      }

      await popup.close();
      return result;
    } finally {
      this.entries.splice(this.entries.indexOf(entry), 1);
      try {
        entry.layer.destroy({ children: true });
      } finally {
        this.syncLayers();
      }
    }
  }
}
