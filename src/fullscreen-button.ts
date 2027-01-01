export function bindFullscreenButton(
  host: HTMLElement,
  queueResize: () => void,
): void {
  const button = host.querySelector<HTMLButtonElement>('.fullscreen');
  const root = document.documentElement;
  if (
    !button ||
    !document.fullscreenEnabled ||
    !root.requestFullscreen ||
    !document.exitFullscreen
  ) {
    return;
  }

  const updateLabel = () => {
    const active = document.fullscreenElement === root;
    button.title = active ? 'Exit fullscreen' : 'Enter fullscreen';
    button.setAttribute('aria-label', button.title);
  };
  updateLabel();
  button.hidden = false;
  document.addEventListener('fullscreenchange', () => {
    updateLabel();
    queueResize();
  });

  const toggle = async () => {
    try {
      if (document.fullscreenElement === root) {
        await document.exitFullscreen();
      } else {
        await root.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch (error) {
      console.warn('Could not toggle fullscreen.', error);
    }
  };
  button.addEventListener('click', () => void toggle());
}
