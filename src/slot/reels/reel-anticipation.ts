import { gsap } from 'gsap';
import { Graphics } from 'pixi.js';

export class ReelAnticipation extends Graphics {
  private animation: gsap.core.Animation | null = null;

  constructor(width: number, height: number) {
    super();
    this.visible = false;
    this.eventMode = 'none';

    this.roundRect(0, 0, width, height, 10).fill({
      color: 0xffb52c,
      alpha: 0.16,
    });

    const outline = (strokeWidth: number, color: number, alpha: number) => {
      this.roundRect(4, 4, width - 8, height - 8, 9).stroke({
        width: strokeWidth,
        color,
        alpha,
      });
    };

    outline(28, 0xff9200, 0.14);
    outline(18, 0xffa400, 0.3);
    outline(10, 0xff9200, 1);
    outline(6, 0xffd439, 1);
    outline(3, 0xfffce1, 1);
  }

  show(): void {
    this.reset();
    this.alpha = 1;
    this.visible = true;
    this.animation = gsap.to(this, {
      alpha: 0.5,
      duration: 0.23,
      ease: 'sine.inOut',
      repeat: -1,
      yoyo: true,
    });
  }

  fadeOut(duration: number): void {
    if (!this.visible) {
      return;
    }

    this.animation?.kill();
    this.animation = gsap.to(this, { alpha: 0, duration, ease: 'sine.in' });
  }

  reset(): void {
    this.animation?.kill();
    this.animation = null;
    this.alpha = 0;
    this.visible = false;
  }
}
