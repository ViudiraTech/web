/*
 * The lit edge of a glass pane, as a small picture stretched by border-image.
 *
 * Along a straight side the surface normal never changes, so neither does the
 * light: only the corners have to be worked out. One (2r + 1) px tile therefore
 * serves every pane with that radius, whatever its size, and costs nothing
 * while the page scrolls.
 *
 * Light comes from the upper left. The facing edge catches it, the far edge
 * echoes it, and the sides in between fall into a faint shade that keeps the
 * pane readable on white.
 */
const LIGHT = [-0.62, -0.78];
const cache = new Map();

const gauss = (x, width) => Math.exp(-((x / width) ** 2));

export function rimTile(radius) {
  const r = Math.max(6, Math.min(60, Math.round(radius)));
  const density = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
  const key = `${r}@${density}`;
  if (cache.has(key)) return cache.get(key);

  const size = (2 * r + 1) * density;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      // Offset from the corner centre; the middle pixel belongs to the sides.
      const x = (px + 0.5) / density;
      const y = (py + 0.5) / density;
      const dx = x < r ? x - r : x > r + 1 ? x - r - 1 : 0;
      const dy = y < r ? y - r : y > r + 1 ? y - r - 1 : 0;
      const length = Math.hypot(dx, dy);
      const d = r - length;
      if (d < -0.6) continue;
      const cover = Math.min(1, Math.max(0, d * density + 0.5));
      const facing = length ? (dx * LIGHT[0] + dy * LIGHT[1]) / length : 0;
      const key1 = Math.max(facing, 0) ** 2.4;
      const echo = Math.max(-facing, 0) ** 3 * 0.72;
      const lit = key1 + echo;
      const line = gauss(d - 0.6, 0.55);
      const white = Math.min(1, line * (0.1 + 0.88 * lit) + Math.exp(-d / 3.6) * 0.3 * lit);
      const shade = (gauss(d - 1.5, 1.1) * 0.11 * (1 - lit) + Math.exp(-d / 6) * 0.05) * (1 - white);
      const alpha = white + shade;
      const i = (py * size + px) * 4;
      const tone = alpha > 0 ? Math.round((white / alpha) * 255) : 0;
      image.data[i] = tone;
      image.data[i + 1] = tone;
      image.data[i + 2] = tone;
      image.data[i + 3] = Math.round(alpha * cover * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  const tile = { url: `url(${canvas.toDataURL('image/png')})`, slice: r * density, width: `${r}px` };
  cache.set(key, tile);
  return tile;
}

/** Hands the tile for this pane to CSS (see material.css). */
export function lightRim(element, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  if (r < 3) return;
  const tile = rimTile(r);
  if (element.__rim === tile) return;
  element.__rim = tile;
  element.dataset.rim = '';
  element.style.setProperty('--rim-image', tile.url);
  element.style.setProperty('--rim-slice', tile.slice);
  element.style.setProperty('--rim-width', `${Math.min(r, 60)}px`);
}
