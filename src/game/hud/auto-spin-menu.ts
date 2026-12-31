import { Container, FillGradient, Graphics, Rectangle } from 'pixi.js';
import { autoSpinCounts, type AutoSpinCount } from '../spin-controller';
import { uiText } from '../ui/controls';

const width = 116;
const rowHeight = 64;
const height = rowHeight * autoSpinCounts.length;
const radius = 24;

/** Anchored at the bottom center, with the shortest series closest to SPIN. */
export class AutoSpinMenu extends Container {
  onSelect?: (count: AutoSpinCount) => void;

  constructor() {
    super();
    this.visible = false;
    this.pivot.set(width / 2, height);

    const fill = new FillGradient({
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: 0x221e30 },
        { offset: 0.6, color: 0x322338 },
        { offset: 1, color: 0x601d45 },
      ],
    });
    this.once('destroyed', () => fill.destroy());
    const panel = new Graphics()
      .roundRect(-2, 3, width + 4, height + 2, radius + 2)
      .fill({ color: 0x090717, alpha: 0.45 })
      .roundRect(0, 0, width, height, radius)
      .fill(fill)
      .stroke({ color: 0xffd576, width: 2 });
    this.addChild(panel);

    for (const [index, count] of autoSpinCounts.entries()) {
      const y = height - (index + 1) * rowHeight;
      if (y > 0) {
        panel.rect(22, y, width - 44, 1).fill({ color: 0xffe6bc, alpha: 0.2 });
      }

      const option = new Container();
      option.y = y;
      option.hitArea = new Rectangle(0, 0, width, rowHeight);
      option.eventMode = 'static';
      option.interactiveChildren = false;
      option.cursor = 'pointer';
      option.accessible = true;
      option.accessibleType = 'button';
      option.accessibleTitle = `Start ${count} auto spins`;

      const label = uiText(String(count), 26, 0xffedb5, true);
      label.resolution = 2;
      label.position.set(width / 2, rowHeight / 2);
      option.addChild(label);
      option.on('pointerenter', () => label.scale.set(1.12));
      option.on('pointerleave', () => label.scale.set(1));
      option.on('pointertap', () => {
        this.visible = false;
        this.onSelect?.(count);
      });
      this.addChild(option);
    }
  }
}
