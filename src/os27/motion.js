/*
 * Spring motion for the OS 27 easter eggs.
 *
 * Fixed transitions run as Web Animations with a sampled spring curve, so the
 * compositor plays them without a frame of script. Finger-driven motion uses
 * SpringValue (../animation/catalog-motion.js), which keeps velocity.
 */
const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
let forced = false;
export const setReducedMotion = (on) => { forced = Boolean(on); };
export const reducedMotion = () => forced || Boolean(systemReduced?.matches);

const curves = new Map();
/** response: seconds for one undamped swing. damping: 1 settles without overshoot. */
export function springCurve(response = 0.42, damping = 0.84) {
  const key = `${response}/${damping}`;
  if (curves.has(key)) return curves.get(key);
  const w = (2 * Math.PI) / response;
  const at = (t) => {
    if (damping >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
    const wd = w * Math.sqrt(1 - damping * damping);
    return 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w) / wd) * Math.sin(wd * t));
  };
  let end = response;
  while (end < 3 && (Math.abs(1 - at(end)) > 0.0012 || Math.abs(1 - at(end + 0.05)) > 0.0012)) end += 0.02;
  const points = Array.from({ length: 41 }, (_, i) => at((i / 40) * end).toFixed(4));
  points[40] = '1';
  const curve = { duration: end * 1000, easing: `linear(${points.join(',')})` };
  curves.set(key, curve);
  return curve;
}

const supportsLinear = window.CSS?.supports?.('transition-timing-function', 'linear(0,1)') ?? false;

export function animate(element, frames, { response, damping, duration, easing, ...rest } = {}) {
  const curve = springCurve(response, damping);
  return element.animate(frames, {
    duration: reducedMotion() ? 1 : duration ?? curve.duration,
    easing: easing ?? (supportsLinear ? curve.easing : 'cubic-bezier(.2,.9,.25,1)'),
    ...rest,
  });
}

export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** Runs `task` at most once per frame with the latest arguments. */
export function perFrame(task) {
  let id = 0;
  let last;
  return (...args) => {
    last = args;
    if (!id) id = requestAnimationFrame(() => { id = 0; task(...last); });
  };
}
