import { Container, EventBoundary, FederatedPointerEvent } from 'pixi.js';
import 'pixi.js/accessibility';
import 'pixi.js/events';
import { expect, it, vi } from 'vitest';
import { ViewStack } from '../../src/core/views/view-stack';
import { ErrorPopup } from '../../src/game/error-popup';
import { Button } from '../../src/game/ui/controls';

it('accepts a double tap on Retry once and confirms before the close animation', async () => {
  const scene = new Container();
  const stack = new ViewStack(scene);
  const popup = new ErrorPopup('request');
  const close = vi.spyOn(popup, 'close');
  const confirm = vi.fn();
  const done = stack.show(popup, confirm);
  await vi.waitFor(() => expect(popup.state).toBe('Active'));
  expect(scene.interactiveChildren).toBe(false);

  const retry = popup.children.find((child) => child instanceof Button);
  if (!retry) throw new Error('Missing Retry button');
  const boundary = new EventBoundary(stack);
  for (let i = 0; i < 2; i++) {
    const tap = new FederatedPointerEvent(boundary);
    tap.target = retry;
    boundary.dispatchEvent(tap, 'pointertap');
  }

  await done;
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(confirm).toHaveBeenCalledBefore(close);
  expect(close).toHaveBeenCalledTimes(1);
  expect(scene.interactiveChildren).toBe(true);
});
