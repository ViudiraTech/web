// The light field behind inner-page titles.
import { mountField } from './field.js';

export function mountFields(root) {
  const stops = [...root.querySelectorAll('canvas[data-field]')].map((canvas) => {
    const field = mountField(canvas, { seed: Number(canvas.dataset.field) || 0, band: true });
    if (!field) canvas.hidden = true;
    return field;
  });
  return () => stops.forEach((f) => f?.destroy());
}
