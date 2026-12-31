import { gsap } from 'gsap';
import type { Text } from 'pixi.js';

export const creditsFormat = new Intl.NumberFormat('en');

export function createWinCounter(
  label: Text,
  amount: number,
  duration: number,
  zeroText = '0',
): gsap.core.Timeline {
  const counter = { value: 0 };
  label.text = zeroText;
  return gsap.timeline({ paused: true }).to(counter, {
    value: amount,
    duration,
    ease: 'sine.out',
    onUpdate: () => {
      const credits = Math.floor(counter.value);
      label.text = credits === 0 ? zeroText : creditsFormat.format(credits);
    },
  });
}
