// Mounts the homepage opening: starts the chosen scene and turns scroll
// position into a 0..N progress value (0 = title, 1..N = the copy steps).

import { wirePause, startHero } from '../strictabi/hero-start.js';
import { STAGES } from './options.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

function startScene(kind, canvas, host, pause, onReady) {
  if (kind === 'duo') return startHero(canvas, host, pause, 'duo', { onReady });
  let driver = null;
  let dead = false;
  const ready = (d) => {
    if (dead) {
      d?.destroy();
      return;
    }
    if (!d) {
      host.classList.add('is-flat');
      pause.hidden = true;
      return;
    }
    driver = d;
    wirePause(pause, d);
    onReady(d);
  };
  const load = kind === 'field'
    ? import('./field.js').then((m) => m.mountField(canvas, { seed: 2.4 }))
    : import('./strata3d.js').then((m) => (dead ? null : m.strataWebGL(canvas, host)));
  load.then(ready).catch((err) => {
    console.warn('Homepage scene unavailable, showing the plain title', err);
    ready(null);
  });
  return () => {
    dead = true;
    driver?.destroy();
    driver = null;
  };
}

export function mountStage(root) {
  const stage = root.querySelector('[data-home-stage]');
  const canvas = stage?.querySelector('[data-home-art]');
  if (!stage || !canvas) return () => {};
  const html = document.documentElement;
  const kind = stage.dataset.stage;
  const title = stage.querySelector('[data-stage-title]');
  const steps = [...stage.querySelectorAll('[data-stage-step]')];
  const jumps = [...stage.querySelectorAll('[data-stage-jump]')];
  const rail = stage.querySelector('[data-stage-rail]');
  const N = steps.length;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Without motion the steps are ordinary text below a still picture.
  if (reduce) stage.classList.add('is-static');

  const pause = document.createElement('button');
  pause.type = 'button';
  pause.className = 'sa-hero__pause';
  stage.querySelector('.stage__pin').append(pause);

  let driver = null;
  let progress = 0;
  let active = -1;

  const update = () => {
    const rect = stage.getBoundingClientRect();
    const header = document.querySelector('.site-header, .site-nav')?.offsetHeight || 64;
    const over = rect.bottom > header;
    html.dataset.overStage = over ? (STAGES[kind]?.dark ? 'dark' : 'soft') : 'off';
    if (!N || reduce) return;
    const travel = Math.max(1, rect.height - window.innerHeight);
    // The last step holds for a moment before the page moves on.
    progress = Math.min(N, clamp01(-rect.top / travel) * (N + 0.3));
    driver?.setProgress?.(progress);
    const lead = 1 - clamp01((progress - 0.12) / 0.34);
    title.style.opacity = lead.toFixed(3);
    title.style.transform = `translate3d(0,${((1 - lead) * -36).toFixed(1)}px,0)`;
    title.inert = lead < 0.2;
    title.style.visibility = lead < 0.01 ? 'hidden' : '';
    const next = progress < 0.52 ? 0 : Math.min(N, Math.round(progress));
    if (next !== active) {
      active = next;
      steps.forEach((el, i) => {
        const on = i + 1 === active;
        el.classList.toggle('is-active', on);
        el.classList.toggle('is-past', i + 1 < active);
        el.inert = !on;
      });
      jumps.forEach((el, i) => {
        if (i + 1 === active) el.setAttribute('aria-current', 'step');
        else el.removeAttribute('aria-current');
      });
    }
    rail?.style.setProperty('--fill', clamp01((progress - 0.5) / (N - 0.5)).toFixed(4));
  };

  let raf = 0;
  const schedule = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      update();
    });
  };
  const onJump = (event) => {
    const b = event.target.closest('[data-stage-jump]');
    if (!b) return;
    const i = Number(b.dataset.stageJump);
    const travel = stage.offsetHeight - window.innerHeight;
    const top = stage.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (travel * i) / (N + 0.3), behavior: 'smooth' });
  };

  const stop = startScene(kind, canvas, stage, pause, (d) => {
    driver = d;
    update();
  });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  stage.addEventListener('click', onJump);
  update();

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    stage.removeEventListener('click', onJump);
    delete html.dataset.overStage;
    stop?.();
  };
}
