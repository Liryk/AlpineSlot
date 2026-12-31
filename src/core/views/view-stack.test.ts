import { Container } from 'pixi.js';
import 'pixi.js/accessibility';
import 'pixi.js/events';
import { expect, it, vi } from 'vitest';
import { Popup } from './popup';
import { ViewStack } from './view-stack';

class TestPopup extends Popup<string> {
  dismiss(value = 'ok'): void {
    this.finish(value);
  }
}

async function openPopup(stack: ViewStack) {
  const popup = new TestPopup();
  const result = stack.show(popup);
  await vi.waitFor(() => expect(popup.state).toBe('Active'));
  return { popup, result };
}

it('returns input to the previous popup before unlocking the game', async () => {
  const game = new Container();
  const stack = new ViewStack(game);
  const lower = await openPopup(stack);
  const upper = await openPopup(stack);

  expect(stack.top).toBe(upper.popup);
  expect(lower.popup.parent?.eventMode).toBe('none');
  expect(upper.popup.parent?.eventMode).toBe('static');
  expect(game.interactiveChildren).toBe(false);
  expect(game.accessibleChildren).toBe(false);

  upper.popup.dismiss();
  await upper.result;
  expect(stack.top).toBe(lower.popup);
  expect(lower.popup.parent?.eventMode).toBe('static');
  expect(game.interactiveChildren).toBe(false);

  lower.popup.dismiss();
  await lower.result;
  expect(stack.isEmpty).toBe(true);
  expect(game.interactiveChildren).toBe(true);
  expect(game.accessibleChildren).toBe(true);
});

it('defers a covered popup close and accepts only the first result', async () => {
  const stack = new ViewStack(new Container());
  const lower = await openPopup(stack);
  const close = vi.spyOn(lower.popup, 'close');
  const upper = await openPopup(stack);

  lower.popup.dismiss('timeout');
  lower.popup.dismiss('click');
  await lower.popup.result;
  expect(close).not.toHaveBeenCalled();

  upper.popup.dismiss();
  await upper.result;
  await expect(lower.result).resolves.toBe('timeout');
  expect(close).toHaveBeenCalledTimes(1);
  expect(lower.popup.destroyed).toBe(true);
});

it('restores the original input settings when opening fails', async () => {
  const game = new Container();
  game.accessibleChildren = false;
  const stack = new ViewStack(game);
  const popup = new TestPopup();
  vi.spyOn(popup, 'open').mockRejectedValueOnce(new Error('Open failed'));

  await expect(stack.show(popup)).rejects.toThrow('Open failed');
  expect(popup.destroyed).toBe(true);
  expect(stack.isEmpty).toBe(true);
  expect(game.interactiveChildren).toBe(true);
  expect(game.accessibleChildren).toBe(false);
});
