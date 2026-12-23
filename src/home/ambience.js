// Decorative canvases outside the opening: the light field behind inner-page
// titles and the two kernel panels on the homepage.
import { mountField } from './field.js';

export function mountFields(root) {
  const stops = [...root.querySelectorAll('canvas[data-field]')].map((canvas) => {
    const field = mountField(canvas, { seed: Number(canvas.dataset.field) || 0, band: true });
    if (!field) canvas.hidden = true;
    return field;
  });
  return () => stops.forEach((f) => f?.destroy());
}

export function mountPanels(root) {
  const canvases = [...root.querySelectorAll('canvas[data-panel-art]')];
  if (!canvases.length) return () => {};
  let arts = [];
  let cancelled = false;
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    import('../strictabi/art.js').then(({ cardArt }) => {
      if (!cancelled) arts = canvases.map((c) => cardArt(c, c.dataset.panelArt));
    });
  }, { rootMargin: '600px 0px' });
  canvases.forEach((c) => io.observe(c));
  return () => {
    cancelled = true;
    io.disconnect();
    arts.forEach((a) => a.destroy());
  };
}
