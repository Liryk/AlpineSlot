import {
  Container,
  EventBoundary,
  FederatedPointerEvent,
  Text,
  Texture,
} from 'pixi.js';
import 'pixi.js/accessibility';
import 'pixi.js/events';
import { expect, it, vi } from 'vitest';
import { ViewStack } from '../../src/core/views/view-stack';
import { WinPopup } from '../../src/game/win-popup';

async function openWin() {
  const stack = new ViewStack(new Container());
  const popup = new WinPopup(Texture.WHITE, 2500);
  const amount = popup.children.find((child) => child instanceof Text);
  const close = vi.spyOn(popup, 'close');
  const done = stack.show(popup);
  const boundary = new EventBoundary(stack);
  const tap = () => {
    const event = new FederatedPointerEvent(boundary);
    event.target = popup;
    boundary.dispatchEvent(event, 'pointertap');
  };

  expect(amount?.text).toBe('');
  await vi.waitFor(() => expect(amount?.text).toMatch(/^[1-9]/));
  // Drive the real GSAP timeline without waiting for the count and hold.
  const counter = popup['counter'];
  return { popup, amount, counter, tap, close, done };
}

it('skips to the final amount on the first tap and closes on the second', async () => {
  const { popup, amount, counter, tap, close, done } = await openWin();
  expect(amount?.text).not.toBe('2,500');

  tap();
  expect(amount?.text).toBe('2,500');
  expect(popup.state).toBe('Active');
  tap();
  expect(popup.state).toBe('Closing');
  counter.progress(1);
  await done;
  expect(close).toHaveBeenCalledTimes(1);
});

it('holds the final amount and closes once even if a tap coincides with auto-close', async () => {
  const { popup, amount, counter, tap, close, done } = await openWin();
  counter.time(2);
  expect(amount?.text).toBe('2,500');
  counter.time(3.49);
  expect(popup.state).toBe('Active');
  counter.time(3.5);
  expect(popup.state).toBe('Closing');
  tap();
  await done;
  expect(close).toHaveBeenCalledTimes(1);
});
