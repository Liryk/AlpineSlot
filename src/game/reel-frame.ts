import { Graphics } from 'pixi.js';

const rim = 9;

export function createReelFrame(width: number, height: number): Graphics {
  const outerWidth = width + rim * 2;
  const outerHeight = height + rim * 2;
  const frame = new Graphics()
    .roundRect(-rim, -rim + 5, outerWidth, outerHeight, 13)
    .fill({ color: 0x080e17, alpha: 0.55 })
    .roundRect(-rim, -rim, outerWidth, outerHeight, 13)
    .fill(0x252f3c)
    .stroke({ width: 1.5, color: 0x566576 })
    .roundRect(-2, -2, width + 4, height + 4, 5)
    .fill(0x111923)
    .stroke({ width: 1, color: 0x0b121c });
  frame.eventMode = 'none';
  return frame;
}
