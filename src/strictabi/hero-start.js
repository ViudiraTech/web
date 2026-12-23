// Starts the WebGL worlds (worlds.js) on a canvas, or falls back to a rendered
// still of the same scene. Returns a cleanup function.

export const worldStill = (id, size = 1400) => `./assets/worlds/${id}-${size}.webp`;

export function wirePause(button, driver) {
  if (!button) return;
  if (driver.canPause === false) {
    button.hidden = true;
    return;
  }
  const sync = () => {
    button.setAttribute('aria-pressed', String(driver.paused));
    button.setAttribute('aria-label', driver.paused ? '播放动画' : '暂停动画');
    button.innerHTML = driver.paused
      ? '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5v9l7-4.5z" fill="currentColor"/></svg>'
      : '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="2.5" y="1.5" width="2.4" height="9" rx="0.6" fill="currentColor"/><rect x="7.1" y="1.5" width="2.4" height="9" rx="0.6" fill="currentColor"/></svg>';
  };
  button.onclick = () => {
    driver.setPaused(!driver.paused);
    sync();
  };
  sync();
}

export function startHero(canvas, heroEl, pauseButton, mode, { onReady, onFlat, still } = {}) {
  let driver = null;
  let dead = false;
  const fallback = () => {
    if (dead) return;
    if (pauseButton) pauseButton.hidden = true;
    heroEl.classList.add('is-flat');
    onFlat?.();
    if (!still) return;
    const img = new Image();
    img.className = canvas.className;
    img.alt = '';
    img.src = worldStill(still);
    canvas.replaceWith(img);
  };
  import('./worlds.js')
    .then((mod) => {
      if (dead) return;
      if (!mod.webglAvailable()) {
        fallback();
        return;
      }
      driver = mod.worldsWebGL(canvas, heroEl, { mode });
      wirePause(pauseButton, driver);
      onReady?.(driver);
    })
    .catch((err) => {
      console.warn('WebGL scene unavailable, showing a still', err);
      fallback();
    });
  return () => {
    dead = true;
    driver?.destroy();
    driver = null;
  };
}
