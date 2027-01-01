import { gsap } from 'gsap';
import { BlurFilter, Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { ReelAnticipation } from './reel-anticipation';
import {
  brakingSeconds,
  quickStopTimeScale,
  reboundSeconds,
} from './reel-timing';

export const symbolSize = 144;
export const symbolGap = 6;
const symbolStep = symbolSize + symbolGap;
const rollSpeed = 1_800;
const motionBlurStrength = 14;
const landingOffset = 20;

export class Reel extends Container {
  private readonly strip = new Container();
  private readonly motionBlur = new BlurFilter({
    strengthX: 0,
    strengthY: 0,
    quality: 2,
  });
  private readonly symbols: Sprite[];
  private readonly anticipation: ReelAnticipation;
  private settledTextures: readonly Texture[];
  private stopTimeline: gsap.core.Timeline | null = null;
  private rollingIndex = 0;

  constructor(
    visibleTextures: readonly Texture[],
    private readonly rollingTextures: readonly Texture[],
  ) {
    super();

    this.settledTextures = visibleTextures;
    this.symbols = [rollingTextures[0], ...visibleTextures].map((texture) => {
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.x = symbolSize / 2;
      return sprite;
    });

    const viewport = new Container();
    const height = visibleTextures.length * symbolStep - symbolGap;
    this.anticipation = new ReelAnticipation(symbolSize, height);
    const mask = new Graphics().rect(0, 0, symbolSize, height).fill(0xffffff);

    this.strip.addChild(...this.symbols);
    viewport.addChild(this.strip);
    viewport.mask = mask;
    this.addChild(viewport, mask, this.anticipation);
    this.positionSymbols();
    this.once('destroyed', () => {
      this.stopMotion();
      this.motionBlur.destroy();
    });
  }

  get visibleSymbols(): readonly Sprite[] {
    return this.symbols.slice(1);
  }

  private setTextures(textures: readonly Texture[], offset = 0): void {
    this.settledTextures = textures;
    this.strip.y = offset;

    for (const [row, texture] of textures.entries()) {
      this.symbols[row + 1].texture = texture;
    }
  }

  start(rollingIndex: number): void {
    this.rollingIndex = rollingIndex;
    this.symbols[0].texture = this.nextRollingTexture();
    this.motionBlur.strengthY = motionBlurStrength;
    this.strip.filters = [this.motionBlur];
    gsap.ticker.add(this.roll);
  }

  showAnticipation(): void {
    if (this.stopTimeline) {
      this.anticipation.show();
    }
  }

  stop(textures: readonly Texture[], delay: number): Promise<void> {
    if (this.stopTimeline) {
      throw new Error('Reel is already stopping.');
    }

    const motion = { progress: 0 };
    let distance = 0;
    let advanced = 0;
    let nextRow = textures.length - 1;

    const nextTexture = (): Texture =>
      nextRow >= 0 ? textures[nextRow--] : this.nextRollingTexture();

    return new Promise<void>((resolve, reject) => {
      this.stopTimeline = gsap.timeline({
        delay,
        onComplete: () => {
          this.anticipation.reset();
          this.stopTimeline = null;
          resolve();
        },
        onInterrupt: () => {
          this.stopTimeline = null;
          reject(new Error('Reel stop cancelled.'));
        },
      });

      this.stopTimeline
        .to(motion, {
          progress: 1,
          duration: brakingSeconds,
          ease: 'power1.out',
          onStart: () => {
            gsap.ticker.remove(this.roll);
            // Keep the incoming symbol intact, then feed the result from bottom to top.
            distance =
              (textures.length + 1) * symbolStep - this.strip.y + landingOffset;
          },
          onUpdate: () => {
            const travelled = motion.progress * distance;
            this.advance(travelled - advanced, nextTexture);
            this.motionBlur.strengthY =
              motionBlurStrength * (1 - motion.progress);
            advanced = travelled;
          },
          onComplete: () => {
            this.setTextures(textures, landingOffset);
            this.strip.filters = null;
            this.anticipation.fadeOut(reboundSeconds);
          },
        })
        .to(this.strip, {
          y: 0,
          duration: reboundSeconds,
          ease: 'power2.out',
        });
    });
  }

  accelerateStop(): void {
    const timeline = this.stopTimeline;
    if (!timeline) {
      return;
    }

    this.anticipation.reset();
    // Skip the initial delay without rewinding a reel already braking.
    if (timeline.time() === 0) {
      timeline.restart(false);
    }
    timeline.timeScale(quickStopTimeScale);
  }

  cancelRolling(textures: readonly Texture[] = this.settledTextures): void {
    this.stopMotion();
    this.setTextures(textures);
  }

  private stopMotion(): void {
    this.anticipation.reset();
    this.stopTimeline?.kill();
    gsap.ticker.remove(this.roll);
    this.strip.filters = null;
  }

  private readonly roll = (_time: number, deltaMilliseconds: number): void => {
    this.advance((rollSpeed * deltaMilliseconds) / 1_000, () =>
      this.nextRollingTexture(),
    );
  };

  private advance(distance: number, nextTexture: () => Texture): void {
    this.strip.y += distance;

    while (this.strip.y >= symbolStep) {
      this.strip.y -= symbolStep;
      const recycled = this.symbols[this.symbols.length - 1];
      this.symbols.unshift(recycled);
      this.symbols.pop();
      recycled.texture = nextTexture();
      this.positionSymbols();
    }
  }

  private positionSymbols(): void {
    for (const [index, symbol] of this.symbols.entries()) {
      symbol.y = (index - 1) * symbolStep + symbolSize / 2;
    }
  }

  private nextRollingTexture(): Texture {
    const texture = this.rollingTextures[this.rollingIndex];
    this.rollingIndex = (this.rollingIndex + 1) % this.rollingTextures.length;
    return texture;
  }
}
