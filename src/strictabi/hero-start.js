// Starts a hero scene: WebGL (three.js GPGPU + bloom) when available, the
// Canvas 2D version otherwise. Returns a cleanup function.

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

export function startHero(canvas, heroEl, pauseButton, mode, { onReady } = {}) {
  let driver = null;
  let dead = false;
  const fallback = async () => {
    if (dead) return;
    // A failed WebGL attempt may have claimed this canvas; use a fresh one.
    const fresh = canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    const { heroArt } = await import('./art.js');
    if (dead) return;
    driver = heroArt(fresh, null, mode);
    wirePause(pauseButton, driver);
    onReady?.(driver);
  };
  import('./hero3d.js')
    .then((mod) => {
      if (dead) return undefined;
      if (!mod.webglAvailable()) return fallback();
      driver = mod.heroWebGL(canvas, heroEl, { mode });
      wirePause(pauseButton, driver);
      onReady?.(driver);
      return undefined;
    })
    .catch((err) => {
      console.warn('WebGL hero unavailable, using Canvas 2D', err);
      return fallback();
    });
  return () => {
    dead = true;
    driver?.destroy();
    driver = null;
  };
}
