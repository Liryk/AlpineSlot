import { gsap } from 'gsap';
import type { Text } from 'pixi.js';

export const creditsFormat = new Intl.NumberFormat('en');

export function createWinCounter(
  label: Text,
  amount: number,
  duration: number,
): gsap.core.Timeline {
  const counter = { value: 0 };
  label.text = '0';
  return gsap.timeline({ paused: true }).to(counter, {
    value: amount,
    duration,
    ease: 'sine.out',
    onUpdate: () => {
      label.text = creditsFormat.format(Math.floor(counter.value));
    },
  });
}
