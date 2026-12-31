import { Application } from 'pixi.js';
import './style.css';

async function start(): Promise<void> {
  const host = document.querySelector<HTMLElement>('#app');

  if (!host) {
    throw new Error('PixiJS mount point is missing.');
  }

  const app = new Application();
  await app.init({
    background: '#151923',
    resizeTo: host,
  });

  host.append(app.canvas);
}

void start().catch((error: unknown) => {
  console.error('Failed to start Slot Demo.', error);
  const host = document.querySelector('#app');

  if (host) {
    host.textContent = 'The demo could not start.';
  }
});
