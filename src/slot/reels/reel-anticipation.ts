import { gsap } from 'gsap';
import { Graphics } from 'pixi.js';

export class ReelAnticipation extends Graphics {
  private animation: gsap.core.Animation | null = null;

  constructor(width: number, height: number) {
    super();
    this.visible = false;
    this.eventMode = 'none';

    const outline = (strokeWidth: number, color: number, alpha: number) => {
      this.roundRect(1, 1, width - 2, height - 2, 9).stroke({
        width: strokeWidth,
        color,
        alpha,
      });
    };

    outline(24, 0xff9200, 0.08);
    outline(16, 0xffa400, 0.16);
    outline(10, 0xffb400, 0.32);
    outline(6, 0xffa000, 0.9);
    outline(3, 0xffdf63, 1);
    outline(1, 0xfffce1, 1);
  }

  show(): void {
    this.reset();
    this.visible = true;
    this.animation = gsap
      .timeline()
      .to(this, { alpha: 1, duration: 0.14, ease: 'power2.out' })
      .to(this, {
        alpha: 0.56,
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
