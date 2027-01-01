import { Container } from 'pixi.js';
import 'pixi.js/accessibility';
import 'pixi.js/events';
import { expect, it, vi } from 'vitest';
import { Popup } from '../../../src/core/views/popup';
import { ViewStack } from '../../../src/core/views/view-stack';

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

it('keeps the game paused and locked until the last popup closes', async () => {
  const game = new Container();
  const setPaused = vi.fn<(paused: boolean) => void>();
  const stack = new ViewStack(game, setPaused);
  const lower = await openPopup(stack);
  expect(setPaused.mock.calls).toEqual([[true]]);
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
  expect(setPaused.mock.calls).toEqual([[true]]);

  lower.popup.dismiss();
  await lower.result;
  expect(stack.isEmpty).toBe(true);
  expect(game.interactiveChildren).toBe(true);
  expect(game.accessibleChildren).toBe(true);
  expect(setPaused.mock.calls).toEqual([[true], [false]]);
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

it('resumes the game and restores input when opening fails', async () => {
  const game = new Container();
  game.accessibleChildren = false;
  const setPaused = vi.fn<(paused: boolean) => void>();
  const stack = new ViewStack(game, setPaused);
  const popup = new TestPopup();
  vi.spyOn(popup, 'open').mockRejectedValueOnce(new Error('Open failed'));

  await expect(stack.show(popup)).rejects.toThrow('Open failed');
  expect(popup.destroyed).toBe(true);
  expect(stack.isEmpty).toBe(true);
  expect(game.interactiveChildren).toBe(true);
  expect(game.accessibleChildren).toBe(false);
  expect(setPaused.mock.calls).toEqual([[true], [false]]);
});
