import { gsap } from 'gsap';
import { Container, type DestroyOptions } from 'pixi.js';

type PopupState = 'Closed' | 'Opening' | 'Active' | 'Closing';

export abstract class Popup<TResult = void> extends Container {
  private phase: PopupState = 'Closed';
  private transition: gsap.core.Timeline | null = null;
  private closing?: Promise<void>;
  private completion?: {
    resolve(value: TResult): void;
    reject(error: Error): void;
  };

  /** Signals a close request. ViewStack.show() waits for the actual close. */
  readonly result = new Promise<TResult>((resolve, reject) => {
    this.completion = { resolve, reject };
  });

  get state(): PopupState {
    return this.phase;
  }

  fit(width: number, height: number, scale: number): number {
    return scale;
  }

  async open(): Promise<void> {
    if (this.destroyed || this.phase !== 'Closed' || !this.completion) {
      throw new Error('A popup can only be opened once.');
    }

    this.phase = 'Opening';
    await this.animateTransition('Opening');
    if (this.destroyed) {
      throw new Error('Popup destroyed while opening.');
    }
    this.phase = 'Active';
  }

  protected finish(result: TResult): void {
    if (this.phase !== 'Active') {
      return;
    }

    this.phase = 'Closing';
    this.completion?.resolve(result);
    this.completion = undefined;
  }

  close(): Promise<void> {
    if (this.phase !== 'Closing') {
      return Promise.resolve();
    }

    this.closing ??= this.animateTransition('Closing').then(() => {
      this.phase = 'Closed';
    });
    return this.closing;
  }

  private async animateTransition(phase: 'Opening' | 'Closing'): Promise<void> {
    const opening = phase === 'Opening';
    const timeline = gsap.timeline({
      paused: true,
      defaults: { duration: opening ? 0.25 : 0.16 },
    });
    this.transition = timeline;

    try {
      const { x, y } = this.scale;
      if (opening) {
        timeline
          .from(this, { alpha: 0, ease: 'power2.out' })
          .from(
            this.scale,
            { x: x * 0.85, y: y * 0.85, ease: 'back.out(1.4)' },
            0,
          );
      } else {
        timeline
          .to(this, { alpha: 0, ease: 'power1.in' })
          .to(this.scale, { x: x * 0.92, y: y * 0.92, ease: 'power1.in' }, 0);
      }

      await new Promise<void>((resolve, reject) => {
        timeline.eventCallback('onComplete', resolve);
        timeline.eventCallback('onInterrupt', () => {
          reject(new Error('Popup transition interrupted.'));
        });
        timeline.play();
      });
    } finally {
      this.transition = null;
    }
  }

  override destroy(options?: DestroyOptions): void {
    this.transition?.kill();
    if (this.phase === 'Active') {
      this.completion?.reject(new Error('Popup destroyed before completion.'));
    }
    this.completion = undefined;
    this.phase = 'Closed';
    super.destroy(options);
  }
}
