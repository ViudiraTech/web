import { detectGlassProfile } from './performance.js';
import { markGlassFallback } from './fallback.js';
import { getSiteGlassPreferences } from './site-preferences.js';
import { lightRim } from './rim.js';

// Backdrop Catalog-inspired SVG/backdrop renderer.
//
// Performance architecture:
// - one shared hidden SVG <defs> root for every filter;
// - cached displacement PNGs keyed by geometry/preset;
// - static Catalog buttons/panels filter a local background sample instead of
//   forcing a live backdrop capture;
// - dynamic thumbs enable the SVG filter only while the glass is actually
//   transparent/interactive;
// - blur is an SVG primitive while the lens is active, so animation does not
//   rewrite the whole backdrop-filter string every frame;
// - off-screen Catalog controls are initialized lazily;
// - controls over the ambient backdrop, a smooth gradient with nothing to
//   refract, are drawn as a plain CSS material and never allocate a filter;
// - dispersion uses one shared map and three taps. Only the Catalog reference
//   demos run the full seven-tap spectrum;
// - if scrolling cannot keep up, live lenses fall back to a native blur.

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const controllers = [];
const controllerMap = new WeakMap();
const pendingStateMap = new WeakMap();
const mapCache = new Map();
let preloadPromise = null;
let sharedSvg = null;
let sharedDefs = null;
let lazyObserver = null;
let activityObserver = null;
let currentProfile = null;
let localSampleSyncRaf = 0;
let localSampleSyncBound = false;
let localSampleLayoutObserver = null;
let rootScrollTimelineSupport = null;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function supportsRootScrollTimeline() {
  if (rootScrollTimelineSupport != null) return rootScrollTimelineSupport;
  rootScrollTimelineSupport = Boolean(
    window.CSS?.supports?.('animation-timeline', 'scroll(root block)')
    || window.CSS?.supports?.('animation-timeline: scroll(root block)')
  );
  return rootScrollTimelineSupport;
}

function refreshScrollTimelineSceneGeometry() {
  for (const controller of controllers) {
    if (!controller?.scrollTimelineSample || controller.suspended || !controller.element?.isConnected) continue;
    controller.updateLocalLayers();
  }
}

function ensureScrollTimelineLayoutSync() {
  if (localSampleLayoutObserver || !('ResizeObserver' in window)) return;
  localSampleLayoutObserver = new ResizeObserver(() => {
    requestAnimationFrame(refreshScrollTimelineSceneGeometry);
  });
  localSampleLayoutObserver.observe(document.body);
  window.addEventListener('resize', refreshScrollTimelineSceneGeometry, { passive: true });
  window.visualViewport?.addEventListener('resize', refreshScrollTimelineSceneGeometry, { passive: true });
}

// Local-sampled glass is a foreground copy of another element's background.
// Any viewport movement (page scroll, nested scrolling container, browser UI
// resize/zoom) changes which scene pixels sit behind a fixed button even when
// that button's own transform/springs are idle. Coalesce those events into one
// rAF and only touch visible local-sample controllers.
function refreshVisibleLocalBackdropSamples() {
  localSampleSyncRaf = 0;
  const vw = window.innerWidth || document.documentElement.clientWidth || 0;
  const vh = window.innerHeight || document.documentElement.clientHeight || 0;
  const margin = 120;
  for (const controller of controllers) {
    if (!controller?.localSample || controller.suspended || !controller.element?.isConnected) continue;
    // CSS-fixed samples are already viewport-locked by the browser; they do not
    // need the historical JS scroll/resize background-position synchronizer.
    if (controller.element.dataset.glassSampleMode === 'fixed-css' || controller.scrollTimelineSample) continue;
    const rect = controller.element.getBoundingClientRect();
    if (rect.bottom < -margin || rect.top > vh + margin || rect.right < -margin || rect.left > vw + margin) continue;
    controller.updateLocalLayers();
  }
}

function scheduleLocalBackdropSampleSync() {
  if (localSampleSyncRaf) return;
  localSampleSyncRaf = requestAnimationFrame(refreshVisibleLocalBackdropSamples);
}

function ensureLocalBackdropSampleSync() {
  if (localSampleSyncBound) return;
  localSampleSyncBound = true;
  // Capture scroll so nested scrolling surfaces (drawers/panels) are covered too.
  document.addEventListener('scroll', scheduleLocalBackdropSampleSync, { passive: true, capture: true });
  window.addEventListener('scroll', scheduleLocalBackdropSampleSync, { passive: true });
  window.addEventListener('resize', scheduleLocalBackdropSampleSync, { passive: true });
  window.visualViewport?.addEventListener('scroll', scheduleLocalBackdropSampleSync, { passive: true });
  window.visualViewport?.addEventListener('resize', scheduleLocalBackdropSampleSync, { passive: true });
}

function ensureSharedDefs() {
  if (sharedDefs?.isConnected) return sharedDefs;
  sharedSvg = document.createElementNS(SVG_NS, 'svg');
  sharedSvg.setAttribute('aria-hidden', 'true');
  sharedSvg.setAttribute('width', '0');
  sharedSvg.setAttribute('height', '0');
  sharedSvg.classList.add('liquid-filter-defs');
  sharedSvg.style.cssText = 'position:fixed;inline-size:0;block-size:0;overflow:hidden;pointer-events:none;';
  sharedDefs = document.createElementNS(SVG_NS, 'defs');
  sharedSvg.append(sharedDefs);
  document.body.append(sharedSvg);
  return sharedDefs;
}

function sdRoundedRect(x, y, halfW, halfH, radius) {
  const qx = Math.abs(x) - (halfW - radius);
  const qy = Math.abs(y) - (halfH - radius);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - radius;
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside;
}

function gradSdRoundedRect(x, y, halfW, halfH, radius) {
  const qx = Math.abs(x) - (halfW - radius);
  const qy = Math.abs(y) - (halfH - radius);
  let gx;
  let gy;
  if (qx >= 0 || qy >= 0) {
    gx = Math.max(qx, 0);
    gy = Math.max(qy, 0);
    const len = Math.hypot(gx, gy) || 1;
    gx /= len;
    gy /= len;
  } else if (qx >= qy) {
    gx = 1;
    gy = 0;
  } else {
    gx = 0;
    gy = 1;
  }
  return {
    x: (x < 0 ? -1 : 1) * gx,
    y: (y < 0 ? -1 : 1) * gy,
  };
}

function circleMap(x) {
  const t = clamp(x, 0, 1);
  return 1 - Math.sqrt(Math.max(0, 1 - t * t));
}

// How far a ray entering the bezel at depth t (0 = rim, 1 = flat top) is moved,
// relative to the rim: Snell's law through a convex squircle of index 1.5.
const BEZEL_SAMPLES = 128;
let bezelTable = null;
function bezelBend(t) {
  if (!bezelTable) {
    const height = (x) => (1 - (1 - clamp(x, 0, 1)) ** 4) ** 0.25;
    const eta = 1 / 1.5;
    const raw = Array.from({ length: BEZEL_SAMPLES + 1 }, (_, i) => {
      const x = Math.max(i / BEZEL_SAMPLES, 0.004);
      const slope = (height(x + 0.002) - height(x - 0.002)) / 0.004;
      const cos = 1 / Math.hypot(slope, 1);
      const k = 1 - eta * eta * (1 - cos * cos);
      const lean = eta * cos - Math.sqrt(k);
      const side = Math.abs(lean) * slope * cos;
      const down = eta - lean * cos;
      return (side / Math.max(down, 0.1)) * (0.4 + height(x));
    });
    const top = Math.max(...raw);
    bezelTable = raw.map((v) => v / top);
  }
  const at = clamp(t, 0, 1) * BEZEL_SAMPLES;
  const i = Math.min(BEZEL_SAMPLES - 1, Math.floor(at));
  return bezelTable[i] + (bezelTable[i + 1] - bezelTable[i]) * (at - i);
}

function supportsSvgBackdropFilter() {
  if (!window.CSS?.supports) return false;
  return CSS.supports('backdrop-filter', 'url("#lg-test")')
    || CSS.supports('-webkit-backdrop-filter', 'url("#lg-test")');
}

const LOCAL_STATIC_PRESETS = new Set([
  // Catalog demo controls sample their photographic canvas into a foreground
  // layer and apply the SVG SDF lens with `filter:url(...)`. This is more
  // deterministic in Chromium than `backdrop-filter:url(...)` and preserves
  // the exact 12/24 LiquidButton lens without increasing its strength.
  'catalog-button',
  'catalog-button-surface',
  'catalog-button-blue',
  'catalog-button-orange',
  'catalog-button-clay',
  'catalog-tabs-panel',
  // Full readability/Dialog surfaces use the same deterministic foreground SVG
  // pipeline as LiquidButton. Their wallpaper sample is viewport-fixed in CSS.
  'readability-full',
  'catalog-dialog',
]);

function makeLayer(className) {
  const layer = document.createElement('span');
  layer.className = className;
  layer.setAttribute('aria-hidden', 'true');
  return layer;
}

// Chrome of the simulated systems. The material is written in CSS (os27.css):
// how thick the bezel is, how far it bends, how much it diffuses.
function systemMaterial(element, profile) {
  const style = getComputedStyle(element);
  const read = (name, fallback) => {
    const value = parseFloat(style.getPropertyValue(name));
    return Number.isFinite(value) ? value : fallback;
  };
  const prism = read('--os-prism', 0);
  return {
    mapResolution: Math.max(profile.mapResolution, 0.82),
    lensHeight: read('--os-bezel', 24),
    lensAmount: read('--os-bend', 64),
    zoom: read('--os-zoom', 0),
    blur: read('--os-glass-blur', 12),
    vibrancy: read('--os-vivid', 1.7),
    brightness: 1,
    chromaticAberration: prism > 0,
    prism,
    aberrationStrength: 1,
    depthEffect: 0,
    surfaceRgb: '255 255 255',
    surfaceAlpha: 0,
    tintRgb: '255 255 255',
    tintAlpha: 0,
    highlightAlpha: 1,
    innerShadowAlpha: 0,
    outerShadowAlpha: 0,
    intensity: 1,
  };
}

function presetFor(element, profile) {
  if (element.classList.contains('os-glass')) return systemMaterial(element, profile);
  const preset = element.dataset.glassPreset || 'default';
  const base = {
    mapResolution: profile.mapResolution,
    lensHeight: 12,
    lensAmount: 24,
    blur: 2,
    vibrancy: 1.06,
    brightness: 1.01,
    chromaticAberration: false,
    // Fraction of Backdrop's chromaticAberration = 1. Only read when
    // chromaticAberration is on.
    aberrationStrength: 1,
    depthEffect: 0,
    surfaceRgb: '255 255 255',
    surfaceAlpha: 0,
    tintRgb: '255 255 255',
    tintAlpha: 0,
    highlightAlpha: 1,
    innerShadowAlpha: 0.08,
    outerShadowAlpha: 0.07,
    intensity: 1,
  };

  const presets = {
    'header-backplate': { lensHeight: 24, lensAmount: 58, blur: 9, vibrancy: 1.7, surfaceRgb: '250 250 250', surfaceAlpha: 0.5, highlightAlpha: 1, innerShadowAlpha: 0.03, outerShadowAlpha: 0.10 },
    'mobile-menu': { lensHeight: 26, lensAmount: 52, blur: 12, vibrancy: 1.6, surfaceRgb: '250 250 250', surfaceAlpha: 0.8, highlightAlpha: 1 },

    // macOS 27 simulator materials. These stay on the control/navigation layer:
    // window content uses standard material while toolbars, menus, Dock and
    // transient controls use higher-contrast live backdrop refraction.
    'macos-menubar': { lensHeight: 10, lensAmount: 26, blur: 2.6, vibrancy: 1.23, brightness: 1.055, depthEffect: 0.16, surfaceRgb: '248 250 252', surfaceAlpha: 0.105, highlightAlpha: 1, innerShadowAlpha: 0.045, outerShadowAlpha: 0.06, mapResolution: Math.min(profile.mapResolution, 0.66) },
    'macos-toolbar': { lensHeight: 13, lensAmount: 31, blur: 3.4, vibrancy: 1.27, brightness: 1.065, depthEffect: 0.19, surfaceRgb: '248 250 252', surfaceAlpha: 0.14, highlightAlpha: 1, innerShadowAlpha: 0.052, outerShadowAlpha: 0.078, mapResolution: Math.min(profile.mapResolution, 0.68) },
    'macos-control': { lensHeight: 12, lensAmount: 34, blur: 1.8, vibrancy: 1.24, brightness: 1.06, depthEffect: 0.23, surfaceRgb: '250 251 252', surfaceAlpha: 0.105, highlightAlpha: 1, innerShadowAlpha: 0.058, outerShadowAlpha: 0.092, mapResolution: Math.min(profile.mapResolution, 0.66) },
    'macos-clear-control': { lensHeight: 13, lensAmount: 39, blur: 0.55, vibrancy: 1.22, brightness: 1.065, depthEffect: 0.27, chromaticAberration: true, aberrationStrength: 0.6, surfaceRgb: '250 251 252', surfaceAlpha: 0.035, highlightAlpha: 1, innerShadowAlpha: 0.06, outerShadowAlpha: 0.105, mapResolution: Math.min(profile.mapResolution, 0.66) },
    'macos-dock': { lensHeight: 26, lensAmount: 84, blur: 3.2, vibrancy: 1.31, brightness: 1.075, depthEffect: 0.26, surfaceRgb: '247 250 252', surfaceAlpha: 0.145, highlightAlpha: 1, innerShadowAlpha: 0.052, outerShadowAlpha: 0.15, mapResolution: Math.min(profile.mapResolution, 0.70) },
    'macos-popover': { lensHeight: 24, lensAmount: 54, blur: 6.2, vibrancy: 1.36, brightness: 1.085, depthEffect: 0.31, surfaceRgb: '247 249 251', surfaceAlpha: 0.255, highlightAlpha: 1, innerShadowAlpha: 0.065, outerShadowAlpha: 0.19, mapResolution: Math.min(profile.mapResolution, 0.72) },

    // iOS 27 touch-first materials. The 27 refresh diffuses complex content more
    // evenly, adds a darker edge and brighter specular highlight, and lets direct
    // touch produce a more pronounced fluid response than pointer interaction.
    'ios-island': { lensHeight: 8, lensAmount: 18, blur: 2, vibrancy: 1.16, brightness: 1.02, depthEffect: 0.10, surfaceRgb: '8 10 12', surfaceAlpha: 0.90, highlightAlpha: 0.42, innerShadowAlpha: 0.12, outerShadowAlpha: 0.14, mapResolution: profile.mapResolution },
    'ios-control': { lensHeight: 15, lensAmount: 44, blur: 1.35, vibrancy: 1.34, brightness: 1.085, depthEffect: 0.30, surfaceRgb: '246 249 251', surfaceAlpha: 0.075, highlightAlpha: 1, innerShadowAlpha: 0.085, outerShadowAlpha: 0.145, mapResolution: Math.min(profile.mapResolution, 0.56) },
    'ios-clear-control': { lensHeight: 17, lensAmount: 52, blur: 0.35, vibrancy: 1.32, brightness: 1.08, depthEffect: 0.35, chromaticAberration: true, aberrationStrength: 0.6, surfaceRgb: '249 251 252', surfaceAlpha: 0.022, highlightAlpha: 1, innerShadowAlpha: 0.09, outerShadowAlpha: 0.16, mapResolution: Math.min(profile.mapResolution, 0.56) },
    'ios-dock': { lensHeight: 23, lensAmount: 58, blur: 2.8, vibrancy: 1.39, brightness: 1.095, depthEffect: 0.36, surfaceRgb: '246 249 251', surfaceAlpha: 0.085, highlightAlpha: 1, innerShadowAlpha: 0.08, outerShadowAlpha: 0.19, mapResolution: Math.min(profile.mapResolution, 0.62) },
    'ios-popover': { lensHeight: 24, lensAmount: 62, blur: 4.2, vibrancy: 1.43, brightness: 1.105, depthEffect: 0.39, surfaceRgb: '244 248 251', surfaceAlpha: 0.135, highlightAlpha: 1, innerShadowAlpha: 0.09, outerShadowAlpha: 0.22, mapResolution: Math.min(profile.mapResolution, 0.64) },

    'catalog-button': { lensHeight: 12, lensAmount: 24, blur: 2, vibrancy: 1.08, surfaceAlpha: 0, highlightAlpha: 1, outerShadowAlpha: 0.08, mapResolution: Math.max(profile.mapResolution, 0.82) },
    'catalog-button-surface': { lensHeight: 12, lensAmount: 24, blur: 2, vibrancy: 1.08, surfaceAlpha: 0.3, highlightAlpha: 1, mapResolution: Math.max(profile.mapResolution, 0.82) },
    'catalog-button-blue': { lensHeight: 12, lensAmount: 24, blur: 2, vibrancy: 1.04, tintRgb: '0 136 255', tintAlpha: 0.75, highlightAlpha: 1, innerShadowAlpha: 0.06, mapResolution: Math.max(profile.mapResolution, 0.82) },
    'catalog-button-orange': { lensHeight: 12, lensAmount: 24, blur: 2, vibrancy: 1.04, tintRgb: '255 141 40', tintAlpha: 0.75, highlightAlpha: 1, innerShadowAlpha: 0.06, mapResolution: Math.max(profile.mapResolution, 0.82) },
    // Public-site primary action: the same Catalog tinted button in the site's clay accent.
    'catalog-button-clay': { lensHeight: 12, lensAmount: 24, blur: 2, vibrancy: 1.04, tintRgb: '201 100 66', tintAlpha: 0.82, highlightAlpha: 1, innerShadowAlpha: 0.06, mapResolution: Math.max(profile.mapResolution, 0.82) },

    // Idle thumb is opaque white, so running a backdrop blur behind it is wasted.
    // The blur/lens chain is enabled as press progresses and the surface fades.
    'catalog-toggle-thumb': { lensHeight: 5, lensAmount: 10, blur: 8, chromaticAberration: true, surfaceAlpha: 1, highlightAlpha: 0, innerShadowAlpha: 0, outerShadowAlpha: 0.05, intensity: 0, mapResolution: Math.max(profile.mapResolution, 0.82) },
    'catalog-slider-thumb': { lensHeight: 10, lensAmount: 14, blur: 8, chromaticAberration: true, surfaceAlpha: 1, highlightAlpha: 0, innerShadowAlpha: 0, outerShadowAlpha: 0.05, intensity: 0, mapResolution: Math.max(profile.mapResolution, 0.82) },

    'catalog-tabs-panel': { lensHeight: 24, lensAmount: 24, blur: 8, vibrancy: 1.08, surfaceRgb: '250 250 250', surfaceAlpha: 0.4, highlightAlpha: 1, innerShadowAlpha: 0.05, outerShadowAlpha: 0.09, mapResolution: Math.max(profile.mapResolution, 0.82) },
    'catalog-tab-indicator': { lensHeight: 10, lensAmount: 14, blur: 0, chromaticAberration: true, surfaceRgb: '0 0 0', surfaceAlpha: 0.10, highlightAlpha: 0, innerShadowAlpha: 0, outerShadowAlpha: 0, intensity: 0, mapResolution: Math.max(profile.mapResolution, 0.82) },

    // The site's own tab bars. The bar bends the page passing under it; the
    // selection is a tint at rest and becomes a magnifier while it moves.
    'site-tabs-panel': { lensHeight: 22, lensAmount: 60, blur: 3.6, vibrancy: 1.6, surfaceRgb: '250 250 250', surfaceAlpha: 0.4, highlightAlpha: 1, innerShadowAlpha: 0.03, outerShadowAlpha: 0.1 },
    'site-tabs-lens': { lensHeight: 18, lensAmount: 15, zoom: 0.16, prism: 0.6, blur: 0, vibrancy: 1.12, chromaticAberration: true, surfaceRgb: '0 0 0', surfaceAlpha: 0.10, highlightAlpha: 0, innerShadowAlpha: 0, outerShadowAlpha: 0, intensity: 0, mapResolution: 1 },
    // The project sheet: large, so only its edge bends.
    'site-sheet': { lensHeight: 34, lensAmount: 84, blur: 14, vibrancy: 1.5, surfaceRgb: '250 250 250', surfaceAlpha: 0.76, highlightAlpha: 1, innerShadowAlpha: 0.02, outerShadowAlpha: 0 },
    // Buttons over a moving scene.
    'site-stage-button': { lensHeight: 15, lensAmount: 46, blur: 2, vibrancy: 1.35, brightness: 1.05, depthEffect: 0.2, chromaticAberration: true, surfaceAlpha: 0.08, highlightAlpha: 1 },

    // Backdrop Catalog DialogContent.kt (light theme): RoundedRectangle(48dp),
    // colorControls(brightness=.2, saturation=1.5), blur(16), lens(24,48, depth).
    'catalog-dialog': { lensHeight: 24, lensAmount: 48, blur: 16, vibrancy: 1.5, brightness: 1.2, depthEffect: 0.18, surfaceRgb: '250 250 250', surfaceAlpha: 0.60, highlightAlpha: 1, innerShadowAlpha: 0.05, outerShadowAlpha: 0.12, mapResolution: 1 },

    // Optional full-fidelity reading material. Unlike the default readability
    // plates this uses the complete local-sampled SVG lens pipeline.
    'readability-full': { lensHeight: 16, lensAmount: 32, blur: 10, vibrancy: 1.12, brightness: 1.03, depthEffect: 0.14, surfaceRgb: '248 251 250', surfaceAlpha: 0.44, highlightAlpha: 1, innerShadowAlpha: 0.055, outerShadowAlpha: 0.08, mapResolution: 1 },

    test: { lensHeight: 24, lensAmount: 32, blur: 2, chromaticAberration: true, surfaceAlpha: 0.06, mapResolution: Math.max(profile.mapResolution, 0.86) },
  };
  const resolved = { ...base, ...(presets[preset] || {}) };
  // Public-site CTA lenses need to remain readable against cards while still
  // making the ambient scene visibly bend. The Catalog reference presets stay
  // untouched; only site actions get a slightly deeper optical profile.
  if (element.classList.contains('site-liquid-action')) {
    resolved.lensHeight = Math.max(resolved.lensHeight, 14);
    resolved.lensAmount = Math.max(resolved.lensAmount, 31);
    resolved.depthEffect = Math.max(resolved.depthEffect, 0.12);
    resolved.vibrancy = Math.max(resolved.vibrancy, 1.10);
    resolved.mapResolution = Math.max(resolved.mapResolution, 0.84);
  }
  return resolved;
}

// Backdrop's RoundedRectRefractionWithDispersion shader samples the refracted
// content seven times along the dispersion vector (red → purple) and mixes the
// taps into one spectrum. `k` is the position along the dispersion vector and
// `weights` are the per-tap r/g/b contributions; each channel sums to 1.
const SPECTRAL_TAPS = [
  { name: 'red', k: 1, weights: [1 / 3.5, 0, 0] },
  { name: 'orange', k: 2 / 3, weights: [1 / 3.5, 1 / 7, 0] },
  { name: 'yellow', k: 1 / 3, weights: [1 / 3.5, 1 / 3.5, 0] },
  { name: 'green', k: 0, weights: [0, 1 / 3.5, 0] },
  { name: 'cyan', k: -1 / 3, weights: [0, 1 / 3.5, 1 / 3] },
  { name: 'blue', k: -2 / 3, weights: [0, 0, 1 / 3] },
  { name: 'purple', k: -1, weights: [1 / 7, 0, 1 / 3] },
];

function spectralMatrix([r, g, b]) {
  // Alpha is kept so the weighted taps can be summed as premultiplied colour.
  return `${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0`;
}

// Cheap dispersion for everything outside the Catalog demos: the same map is
// read three times at slightly different strengths, one channel each.
const PRISM_TAPS = [
  { name: 'r', gain: 0.14, weights: [1, 0, 0] },
  { name: 'g', gain: 0, weights: [0, 1, 0] },
  { name: 'b', gain: -0.14, weights: [0, 0, 1] },
];

function createFilter(id, chromatic, spectral, prism = 1) {
  const defs = ensureSharedDefs();
  const filter = document.createElementNS(SVG_NS, 'filter');
  filter.setAttribute('id', id);
  filter.setAttribute('filterUnits', 'userSpaceOnUse');
  filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
  filter.setAttribute('x', '0');
  filter.setAttribute('y', '0');
  filter.setAttribute('width', '1');
  filter.setAttribute('height', '1');
  filter.setAttribute('color-interpolation-filters', 'sRGB');

  const makeImage = (name) => {
    const image = document.createElementNS(SVG_NS, 'feImage');
    image.setAttribute('x', '0');
    image.setAttribute('y', '0');
    image.setAttribute('width', '1');
    image.setAttribute('height', '1');
    image.setAttribute('preserveAspectRatio', 'none');
    image.setAttribute('result', `${name}Map`);
    filter.append(image);
    return image;
  };

  const makeDisp = (name, mapName) => {
    const node = document.createElementNS(SVG_NS, 'feDisplacementMap');
    node.setAttribute('in', 'blurredSource');
    node.setAttribute('in2', `${mapName}Map`);
    node.setAttribute('xChannelSelector', 'R');
    node.setAttribute('yChannelSelector', 'G');
    node.setAttribute('scale', '0');
    node.setAttribute('result', name);
    filter.append(node);
    return node;
  };

  // All map images come first so every displacement input already exists.
  const nodes = { images: {}, displacements: [] };
  for (const name of chromatic && spectral ? SPECTRAL_TAPS.map((tap) => tap.name) : ['base']) {
    nodes.images[name] = makeImage(name);
  }

  const gaussian = document.createElementNS(SVG_NS, 'feGaussianBlur');
  gaussian.setAttribute('in', 'SourceGraphic');
  gaussian.setAttribute('stdDeviation', '0');
  gaussian.setAttribute('edgeMode', 'duplicate');
  gaussian.setAttribute('result', 'blurredSource');
  filter.append(gaussian);
  nodes.gaussian = gaussian;

  if (!chromatic) {
    nodes.displacements.push(makeDisp('refracted', 'base'));
  } else {
    let sum = '';
    for (const tap of spectral ? SPECTRAL_TAPS : PRISM_TAPS) {
      const disp = makeDisp(`${tap.name}Disp`, spectral ? tap.name : 'base');
      disp.glassGain = 1 + (tap.gain || 0) * prism;
      nodes.displacements.push(disp);
      const matrix = document.createElementNS(SVG_NS, 'feColorMatrix');
      matrix.setAttribute('in', `${tap.name}Disp`);
      matrix.setAttribute('type', 'matrix');
      matrix.setAttribute('values', spectralMatrix(tap.weights));
      matrix.setAttribute('result', `${tap.name}Tap`);
      filter.append(matrix);
      if (!sum) {
        sum = `${tap.name}Tap`;
        continue;
      }
      // Premultiplied add. Opaque taps saturate alpha at 1 while the weighted
      // colour channels add up to exactly one sample per channel.
      const add = document.createElementNS(SVG_NS, 'feComposite');
      add.setAttribute('in', sum);
      add.setAttribute('in2', `${tap.name}Tap`);
      add.setAttribute('operator', 'arithmetic');
      add.setAttribute('k1', '0');
      add.setAttribute('k2', '1');
      add.setAttribute('k3', '1');
      add.setAttribute('k4', '0');
      sum = `${tap.name}Sum`;
      add.setAttribute('result', sum);
      filter.append(add);
    }
  }

  // Edge light. The blue channel of the map says how strongly each point of the
  // bezel is lit; there the bent backdrop is laid over itself, brighter and more
  // saturated, so the rim takes its colour from whatever passes behind it.
  if (!spectral) {
    const node = (name, attributes) => {
      const el = document.createElementNS(SVG_NS, name);
      for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
      filter.append(el);
      return el;
    };
    const bent = chromatic ? `${PRISM_TAPS[PRISM_TAPS.length - 1].name}Sum` : 'refracted';
    node('feColorMatrix', { in: 'baseMap', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0', result: 'edgeMask' });
    node('feColorMatrix', { in: bent, type: 'matrix', values: '2 -.35 -.1 0 .07  -.2 1.85 -.1 0 .07  -.2 -.35 2.1 0 .07  0 0 0 1 0', result: 'edgeLight' });
    node('feComposite', { in: 'edgeLight', in2: 'edgeMask', operator: 'in', result: 'edge' });
    node('feComposite', { in: 'edge', in2: bent, operator: 'over' });
  }

  defs.append(filter);
  return { filter, ...nodes };
}

// Interaction can push the lens up to this multiple of its authored strength
// (see applyVisualState). Maps are built so samples stay in bounds even then.
const MAX_OPTICAL_INTENSITY = 1.62;

// The displacement field is smooth, so a map far below 1:1 looks the same once
// the browser scales it up. The budget keeps generation under a few
// milliseconds even for wide bars and dialogs.
const MAP_PIXELS = 42000;

function mapsFor(width, height, radius, config, spectral) {
  const res = Math.min(clamp(config.mapResolution, 0.42, 1), Math.max(0.3, Math.sqrt(MAP_PIXELS / Math.max(width * height, 1))));
  const key = [width, height, Math.round(radius * 10), config.lensHeight, config.lensAmount, Math.round((config.depthEffect || 0) * 1000), Math.round((config.zoom || 0) * 1000), spectral ? (config.chromaticAberration ? 1 : 2) : 0, Math.round((config.aberrationStrength || 0) * 1000), Math.round(res * 100)].join(':');
  if (mapCache.has(key)) return mapCache.get(key);

  const w = clamp(Math.round(width * res), 40, 1400);
  const h = clamp(Math.round(height * res), 28, 1000);
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const r = clamp(radius, 0, Math.min(halfW, halfH));
  const gradRadius = Math.min(r * 1.5, Math.min(halfW, halfH));
  const lensHeight = Math.max(0.5, config.lensHeight);
  const amount = config.lensAmount;
  const sx = width / w;
  const sy = height / h;
  const chromatic = Boolean(config.chromaticAberration && spectral);
  // Spectral taps reach base ± dispersion, which is at most twice the bevel
  // vector; give the 8-bit maps that much headroom so the red/purple ends are
  // not clipped.
  const zoom = clamp(config.zoom || 0, 0, 0.4);
  const vectorScale = Math.max(Math.abs(amount) + zoom * Math.max(halfW, halfH), 1) * (chromatic ? 2 : 1);
  const aberration = chromatic ? clamp(config.aberrationStrength ?? 1, 0, 1) : 0;

  const names = chromatic ? SPECTRAL_TAPS.map((tap) => tap.name) : ['base'];
  const stores = Object.fromEntries(names.map((name) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    return [name, { canvas, ctx, image: ctx.createImageData(w, h) }];
  }));

  // A backdrop-filter / foreground filter only has the element's own pixels:
  // anything sampled outside the border box is transparent black and shows up
  // as a grey, darkened patch on small controls. Backdrop's shader can read the
  // whole layer, so clamp each sample to stay inside instead of dropping it.
  const limitX = Math.max(halfW - 1, 0);
  const limitY = Math.max(halfH - 1, 0);
  const keepInside = (pos, delta, limit) => {
    if (delta > 0) return Math.min(delta, Math.max(limit - pos, 0) / MAX_OPTICAL_INTENSITY);
    if (delta < 0) return Math.max(delta, Math.min(-limit - pos, 0) / MAX_OPTICAL_INTENSITY);
    return 0;
  };

  const write = (store, index, dx, dy, x, y, light = 0) => {
    dx = keepInside(x, dx, limitX);
    dy = keepInside(y, dy, limitY);
    const data = store.image.data;
    data[index] = clamp(Math.round((dx / vectorScale + 0.5) * 255), 0, 255);
    data[index + 1] = clamp(Math.round((dy / vectorScale + 0.5) * 255), 0, 255);
    data[index + 2] = Math.round(clamp(light, 0, 1) * 255);
    data[index + 3] = 255;
  };

  let index = 0;
  for (let py = 0; py < h; py += 1) {
    const y = (py + 0.5) * sy - halfH;
    for (let px = 0; px < w; px += 1) {
      const x = (px + 0.5) * sx - halfW;
      const sd = sdRoundedRect(x, y, halfW, halfH, r);
      let dx = 0;
      let dy = 0;
      let bevelX = 0;
      let bevelY = 0;
      let dispersion = 0;
      let light = 0;
      const inside = -Math.min(sd, 0);
      if (sd <= 0) {
        // The previous map only displaced the bevel. Large surfaces therefore
        // looked like ordinary transparency in their centre. Give the whole pane
        // a subtle magnifying/barrel lens, then add the stronger SDF edge bevel.
        const nx = x / Math.max(halfW, 1);
        const ny = y / Math.max(halfH, 1);
        const radial = clamp(Math.hypot(nx, ny), 0, 1);
        const body = amount * clamp(config.depthEffect || 0, 0, .5) * (0.10 + radial * 0.16);
        dx = -body * nx - zoom * x;
        dy = -body * ny - zoom * y;

        if (inside < lensHeight) {
          // The Catalog demos keep Backdrop's own circle profile.
          const d = (spectral ? circleMap(1 - inside / lensHeight) : bezelBend(inside / lensHeight)) * amount;
          const grad = gradSdRoundedRect(x, y, halfW, halfH, gradRadius);
          let gx = grad.x + config.depthEffect * nx;
          let gy = grad.y + config.depthEffect * ny;
          const len = Math.hypot(gx, gy) || 1;
          gx /= len;
          gy /= len;
          bevelX = -d * gx;
          bevelY = -d * gy;
          dx += bevelX;
          dy += bevelY;
          const facing = grad.x * -0.62 + grad.y * -0.78;
          light = Math.exp(-inside / 5) * (0.12 + 0.8 * Math.max(facing, 0) ** 2 + 0.55 * Math.max(-facing, 0) ** 2);
        }
        // Backdrop: dispersionIntensity = chromaticAberration * (x * y) / (halfW * halfH),
        // applied to the bevel refraction only (d * grad), never to the body lens.
        dispersion = aberration * clamp((x * y) / Math.max(halfW * halfH, 1), -1, 1);
      }

      if (!chromatic) {
        write(stores.base, index, dx, dy, x, y, spectral ? 0 : light);
      } else {
        for (const tap of SPECTRAL_TAPS) {
          const spread = tap.k * dispersion;
          write(stores[tap.name], index, dx + bevelX * spread, dy + bevelY * spread, x, y);
        }
      }
      index += 4;
    }
  }

  const urls = {};
  for (const [name, store] of Object.entries(stores)) {
    store.ctx.putImageData(store.image, 0, 0);
    urls[name] = store.canvas.toDataURL('image/png');
  }
  const result = { urls, vectorScale };
  mapCache.set(key, result);
  if (mapCache.size > 96) mapCache.delete(mapCache.keys().next().value);
  return result;
}

function setHref(image, url) {
  image.setAttribute('href', url);
  image.setAttributeNS(XLINK_NS, 'href', url);
}

// Editorial theme: the Catalog presets were authored for light surfaces.
// Public-site glass follows html[data-theme]; the macOS / iOS simulators and
// the Liquid UI Lab keep their authored materials.
function themeSiteGlass(config, element) {
  const preset = element.dataset.glassPreset || '';
  if (/^(macos|ios)-/.test(preset)) return;
  const site = element.classList.contains('site-liquid-action')
    || element.classList.contains('readability-surface')
    || Boolean(element.closest('[data-glass-settings-scope="site"]'));
  if (!site) return;
  const dark = document.documentElement.dataset.theme !== 'light';
  const lum = String(config.surfaceRgb).split(/\s+/).map(Number).reduce((a, b) => a + b, 0) / 3;
  if (dark && lum > 200) config.surfaceRgb = '16 17 19';
  else if (dark && lum < 8) config.surfaceRgb = '255 255 255';
  if (config.tintRgb === '201 100 66') config.tintRgb = dark ? '245 246 250' : '13 13 13';
}

class LiquidBackdrop {
  constructor(element, profile) {
    this.element = element;
    this.profile = profile;
    this.config = presetFor(element, profile);
    if (element.dataset.glassSurfaceRgb) this.config.surfaceRgb = element.dataset.glassSurfaceRgb;
    if (element.dataset.glassSurfaceAlpha != null && element.dataset.glassSurfaceAlpha !== '') {
      const alpha = Number(element.dataset.glassSurfaceAlpha);
      if (Number.isFinite(alpha)) this.config.surfaceAlpha = alpha;
    }
    themeSiteGlass(this.config, element);
    // The ambient scene is a soft gradient: bending it is invisible, but a
    // filter per button would still be paid for on every scrolled frame.
    if (element.dataset.glassBackdrop === 'ambient') element.dataset.glassSurfaceOnly = 'true';
    this.surfaceOnly = element.dataset.glassSurfaceOnly === 'true';
    this.reference = Boolean(element.closest('.catalog-canvas'));
    this.surfaceFloorRatio = clamp(Number(element.dataset.glassSurfaceFloorRatio || 0), 0, 1);
    this.siteSettingsScoped = element.dataset.glassSettingsScope === 'site' || Boolean(element.closest('[data-glass-settings-scope="site"]'));
    this.suspended = false;
    this.preset = element.dataset.glassPreset || 'default';
    this.system = element.classList.contains('os-glass');
    const localSampleEligible = LOCAL_STATIC_PRESETS.has(this.preset) && element.dataset.glassLive !== 'true';
    const requestedBackdrop = element.dataset.glassBackdrop || '';
    const explicitBackdrop = requestedBackdrop === 'ambient' ? document.querySelector('#ambient') : null;
    this.localBackdrop = localSampleEligible ? (element.closest('.catalog-canvas') || explicitBackdrop) : null;
    this.localSample = Boolean(this.localBackdrop);
    this.scrollTimelineSample = this.localSample
      && element.dataset.glassSampleMode === 'scroll-timeline'
      && supportsRootScrollTimeline();
    this.id = `viudira-liquid-${Math.random().toString(36).slice(2, 10)}`;
    this.filter = this.surfaceOnly ? null : createFilter(this.id, this.config.chromaticAberration, this.reference, this.config.prism);
    this.state = {
      intensity: Number(element.dataset.glassIntensity ?? this.config.intensity),
      blur: this.config.blur,
      surfaceAlpha: this.config.surfaceAlpha,
      tintAlpha: this.config.tintAlpha,
      highlightAlpha: this.config.highlightAlpha,
      innerShadowAlpha: this.config.innerShadowAlpha,
      outerShadowAlpha: this.config.outerShadowAlpha,
      press: 0,
      hover: 0,
      pointerX: 50,
      pointerY: 50,
    };
    const pendingState = pendingStateMap.get(element);
    if (pendingState) {
      Object.assign(this.state, pendingState);
      pendingStateMap.delete(element);
    }

    this.vectorScale = this.config.lensAmount;
    this.resizeTimer = 0;
    this.lastKey = '';
    this.lastFilterMode = '';
    this.lastDisplacementScale = NaN;
    this.lastBlur = NaN;
    this.lastCssVars = new Map();
    this.opticLayer = null;
    this.opticSceneLayer = null;
    this.interactiveLayer = null;
    this.hueLayer = null;
    this.tintLayer = null;
    this.surfaceLayer = null;

    if (this.localSample && !this.surfaceOnly) {
      element.classList.add('liquid-local-sample');
      this.opticLayer = makeLayer('liquid-optic-layer');
      if (this.scrollTimelineSample) {
        this.opticSceneLayer = makeLayer('liquid-optic-scene');
        this.opticLayer.append(this.opticSceneLayer);
      }
      this.interactiveLayer = makeLayer('liquid-interactive-layer');
      this.hueLayer = makeLayer('liquid-hue-layer');
      this.tintLayer = makeLayer('liquid-tint-layer');
      this.surfaceLayer = makeLayer('liquid-surface-layer');
      element.prepend(this.surfaceLayer);
      element.prepend(this.tintLayer);
      element.prepend(this.hueLayer);
      element.prepend(this.interactiveLayer);
      element.prepend(this.opticLayer);
    }

    element.classList.add('liquid-live');
    this.promotedStaticPosition = getComputedStyle(element).position === 'static';
    if (this.promotedStaticPosition) element.style.position = 'relative';
    element.style.setProperty('--lg-surface-rgb', this.config.surfaceRgb);
    element.style.setProperty('--lg-tint-rgb', this.config.tintRgb);
    if (this.localSample) this.updateLocalLayers();
    this.applyVisualState();

    this.observer = new ResizeObserver(() => this.scheduleUpdate());
    this.observer.observe(element);
    this.update();
  }

  sitePreferenceValues() {
    return this.siteSettingsScoped ? getSiteGlassPreferences() : null;
  }

  effectiveSurfaceAlpha(value = this.state.surfaceAlpha) {
    const prefs = this.sitePreferenceValues();
    if (!prefs) return clamp(value, 0, 1);
    // 50% preserves the authored material. Moving toward 100% removes the
    // surface coat while keeping refraction/highlight intact; moving toward 0%
    // increases opacity without flattening every preset to the same alpha.
    const factor = 2 - (prefs.transparency / 50);
    // Interactive selection indicators may request a small authored-alpha floor
    // so the selected capsule never disappears completely at 100% transparency.
    // The floor is proportional to the *current* authored alpha, so Catalog's
    // 0.10 -> 0.03 press fade is preserved instead of being flattened.
    const authored = clamp(value, 0, 1);
    const floor = authored * this.surfaceFloorRatio;
    return clamp(Math.max(authored * factor, floor), 0, 0.96);
  }

  effectiveBlur(value = this.state.blur) {
    const prefs = this.sitePreferenceValues();
    if (!prefs) return Math.max(0, value);
    // Relative scaling keeps Header / drawer / menu material relationships.
    // 50% is the exact authored blur, 0% is no blur, 100% is 2x.
    return Math.max(0, value * (prefs.blur / 50));
  }

  setCssVar(name, value) {
    if (this.lastCssVars.get(name) === value) return;
    this.lastCssVars.set(name, value);
    this.element.style.setProperty(name, value);
  }

  updateLocalLayers() {
    if (!this.localSample || !this.localBackdrop || !this.opticLayer) return;
    const canvas = this.localBackdrop;
    const canvasStyle = getComputedStyle(canvas);
    const canvasRect = canvas.getBoundingClientRect();
    const elementRect = this.element.getBoundingClientRect();
    const mode = canvas.dataset.glassBackdropMode || '';
    const sourceWidth = Math.max(Number(canvas.dataset.glassBackdropWidth || 0), 1);
    const sourceHeight = Math.max(Number(canvas.dataset.glassBackdropHeight || 0), 1);
    const sampleTarget = this.scrollTimelineSample && this.opticSceneLayer
      ? this.opticSceneLayer
      : this.opticLayer;

    sampleTarget.style.backgroundImage = canvasStyle.backgroundImage;
    sampleTarget.style.backgroundColor = canvasStyle.backgroundColor;
    sampleTarget.style.backgroundRepeat = 'no-repeat';

    if (this.scrollTimelineSample && this.opticSceneLayer) {
      const viewportWidth = Math.max(window.innerWidth || document.documentElement.clientWidth, 1);
      const viewportHeight = Math.max(window.innerHeight || document.documentElement.clientHeight, 1);
      const scrollX = window.scrollX || window.pageXOffset || 0;
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const scrollingElement = document.scrollingElement || document.documentElement;
      const scrollRange = Math.max((scrollingElement?.scrollHeight || 0) - viewportHeight, 0);
      const documentLeft = elementRect.left + scrollX;
      const documentTop = elementRect.top + scrollY;

      this.opticLayer.style.backgroundImage = 'none';
      this.opticLayer.style.backgroundColor = 'transparent';
      this.opticSceneLayer.style.width = `${viewportWidth}px`;
      this.opticSceneLayer.style.height = `${viewportHeight}px`;
      this.opticSceneLayer.style.backgroundSize = canvasStyle.backgroundSize || 'cover';
      this.opticSceneLayer.style.backgroundPosition = canvasStyle.backgroundPosition || 'center center';
      this.opticSceneLayer.style.backgroundAttachment = 'scroll';
      this.opticSceneLayer.style.setProperty('--lg-scene-x', `${(-documentLeft).toFixed(3)}px`);
      this.opticSceneLayer.style.setProperty('--lg-scene-y-start', `${(-documentTop).toFixed(3)}px`);
      this.opticSceneLayer.style.setProperty('--lg-scene-y-end', `${(scrollRange - documentTop).toFixed(3)}px`);
    } else if (this.element.dataset.glassSampleMode === 'fixed-css') {
      this.opticLayer.style.backgroundSize = canvasStyle.backgroundSize || 'cover';
      this.opticLayer.style.backgroundPosition = canvasStyle.backgroundPosition || 'center center';
      this.opticLayer.style.backgroundAttachment = 'fixed';
      this.opticLayer.style.backgroundOrigin = 'border-box';
      this.opticLayer.style.backgroundClip = 'border-box';
    } else if ((mode === 'fixed-cover' || mode === 'element-cover') && sourceWidth > 1 && sourceHeight > 1) {
      const fixed = mode === 'fixed-cover';
      const frameWidth = Math.max(fixed ? (window.innerWidth || document.documentElement.clientWidth) : canvasRect.width, 1);
      const frameHeight = Math.max(fixed ? (window.innerHeight || document.documentElement.clientHeight) : canvasRect.height, 1);
      const frameLeft = fixed ? 0 : canvasRect.left;
      const frameTop = fixed ? 0 : canvasRect.top;
      const scale = Math.max(frameWidth / sourceWidth, frameHeight / sourceHeight);
      const photoWidth = sourceWidth * scale;
      const photoHeight = sourceHeight * scale;
      const photoLeft = (frameWidth - photoWidth) / 2;
      const photoTop = (frameHeight - photoHeight) / 2;
      const localLeft = elementRect.left - frameLeft;
      const localTop = elementRect.top - frameTop;

      this.opticLayer.style.backgroundAttachment = 'scroll';
      this.opticLayer.style.backgroundSize = `${frameWidth.toFixed(2)}px ${frameHeight.toFixed(2)}px, ${photoWidth.toFixed(2)}px ${photoHeight.toFixed(2)}px`;
      this.opticLayer.style.backgroundPosition = `${(-localLeft).toFixed(2)}px ${(-localTop).toFixed(2)}px, ${(photoLeft - localLeft).toFixed(2)}px ${(photoTop - localTop).toFixed(2)}px`;
    } else {
      const width = Math.max(canvas.clientWidth, 1);
      const height = Math.max(canvas.clientHeight, 1);
      const x = elementRect.left - canvasRect.left;
      const y = elementRect.top - canvasRect.top;
      this.opticLayer.style.backgroundAttachment = 'scroll';
      this.opticLayer.style.backgroundSize = `${width}px ${height}px`;
      this.opticLayer.style.backgroundPosition = `${(-x).toFixed(2)}px ${(-y).toFixed(2)}px`;
    }

    const tintVisible = this.config.tintAlpha > 0.001;
    this.hueLayer.style.display = tintVisible ? 'block' : 'none';
    this.tintLayer.style.display = tintVisible ? 'block' : 'none';
    this.hueLayer.style.background = `rgb(${this.config.tintRgb})`;
    this.tintLayer.style.background = `rgb(${this.config.tintRgb} / ${clamp(this.state.tintAlpha, 0, 1)})`;
    this.surfaceLayer.style.background = `rgb(${this.config.surfaceRgb} / ${this.effectiveSurfaceAlpha()})`;
  }

  applyFilterMode() {
    if (this.surfaceOnly || this.suspended) {
      if (this.localSample && this.opticLayer) this.opticLayer.style.filter = 'none';
      this.element.style.removeProperty('backdrop-filter');
      this.element.style.removeProperty('-webkit-backdrop-filter');
      this.lastFilterMode = this.surfaceOnly ? 'surface-only' : 'suspended';
      return;
    }
    const lensActive = this.state.intensity > 0.002;
    const effectiveSurfaceAlpha = this.effectiveSurfaceAlpha();
    const effectiveBlur = this.effectiveBlur();
    const opaqueIdle = effectiveSurfaceAlpha > 0.955 && !lensActive;
    const blurOnly = !lensActive && !opaqueIdle && effectiveBlur > 0.01;
    const lite = glassLite && !this.reference;
    const mode = lensActive && !lite ? 'lens' : (lensActive && effectiveBlur > 0.4) || blurOnly ? 'blur' : 'none';
    if (mode === this.lastFilterMode) return;
    this.lastFilterMode = mode;

    let value = 'none';
    if (mode === 'lens') value = `saturate(${this.config.vibrancy}) brightness(${this.config.brightness}) url("#${this.id}")`;
    else if (mode === 'blur') value = `saturate(${this.config.vibrancy}) brightness(${this.config.brightness}) blur(${effectiveBlur.toFixed(2)}px)`;

    if (this.localSample && this.opticLayer) {
      this.opticLayer.style.filter = value;
      this.element.style.removeProperty('backdrop-filter');
      this.element.style.removeProperty('-webkit-backdrop-filter');
    } else {
      this.element.style.backdropFilter = value;
      this.element.style.webkitBackdropFilter = value;
    }
  }

  applyVisualState() {
    const s = this.state;
    const effectiveSurfaceAlpha = this.effectiveSurfaceAlpha(s.surfaceAlpha);
    const effectiveBlur = this.effectiveBlur(s.blur);
    this.setCssVar('--lg-surface-alpha', effectiveSurfaceAlpha.toFixed(3));
    this.setCssVar('--lg-tint-alpha', clamp(s.tintAlpha, 0, 1).toFixed(3));
    const press = clamp(s.press, 0, 1);
    const hover = clamp(s.hover || 0, 0, 1);
    const interactionEnergy = clamp(press * 0.82 + hover * 0.28, 0, 1);
    this.setCssVar('--lg-highlight-alpha', clamp(s.highlightAlpha, 0, 1).toFixed(3));
    this.setCssVar('--lg-inner-shadow-alpha', clamp(s.innerShadowAlpha * (1 + interactionEnergy * 0.24), 0, 1).toFixed(3));
    this.setCssVar('--lg-outer-shadow-alpha', clamp(s.outerShadowAlpha * (1 + hover * 0.32 + press * 0.58), 0, 1).toFixed(3));
    this.setCssVar('--lg-specular-alpha', (0.075 + hover * 0.13 + press * 0.19).toFixed(3));
    this.setCssVar('--lg-specular-bloom', (0.04 + hover * 0.07 + press * 0.10).toFixed(3));
    this.setCssVar('--lg-edge-energy', (0.72 + hover * 0.18 + press * 0.26).toFixed(3));
    if (this.localSample) {
      if (this.tintLayer) this.tintLayer.style.background = `rgb(${this.config.tintRgb} / ${clamp(s.tintAlpha, 0, 1)})`;
      if (this.surfaceLayer) this.surfaceLayer.style.background = `rgb(${this.config.surfaceRgb} / ${effectiveSurfaceAlpha})`;
    }

    this.setCssVar('--lg-press', press.toFixed(3));
    this.setCssVar('--lg-press-alpha', (0.15 * press).toFixed(3));
    this.setCssVar('--lg-press-soft-alpha', (0.08 * press).toFixed(3));
    if (press > 0.002) {
      this.setCssVar('--lg-pointer-x', `${clamp(s.pointerX, 0, 100).toFixed(1)}%`);
      this.setCssVar('--lg-pointer-y', `${clamp(s.pointerY, 0, 100).toFixed(1)}%`);
    }
    // Promote to its own layer only while it moves.
    const moving = press > 0.004;
    if (moving !== this.promoted) {
      this.promoted = moving;
      this.element.style.willChange = moving ? 'transform' : '';
    }

    if (!this.surfaceOnly && this.filter) {
      // Interaction energizes the lens itself, not just an overlay. This is the
      // key difference between a glass-looking button and a living glass control.
      const opticalIntensity = clamp(s.intensity * (1 + hover * 0.08 + press * 0.24), 0, MAX_OPTICAL_INTENSITY);
      const scale = this.vectorScale * opticalIntensity;
      if (!Number.isFinite(this.lastDisplacementScale) || Math.abs(scale - this.lastDisplacementScale) > 0.04) {
        this.lastDisplacementScale = scale;
        for (const node of this.filter.displacements) node.setAttribute('scale', (scale * (node.glassGain || 1)).toFixed(2));
      }

      // Blur lives inside the SVG pipeline while the lens is active. Updating a
      // primitive attribute is materially cheaper than replacing backdrop-filter
      // strings every spring frame.
      const blur = effectiveBlur * (1 - hover * 0.045 - press * 0.16);
      if (!Number.isFinite(this.lastBlur) || Math.abs(blur - this.lastBlur) > 0.05) {
        this.lastBlur = blur;
        this.filter.gaussian.setAttribute('stdDeviation', (blur * 0.5).toFixed(3));
        if (this.lastFilterMode === 'blur') this.lastFilterMode = '';
      }
    }
    this.applyFilterMode();
  }

  setState(patch = {}) {
    let changed = false;
    for (const [key, value] of Object.entries(patch)) {
      if (this.state[key] === value) continue;
      this.state[key] = value;
      changed = true;
    }
    if (changed) this.applyVisualState();
  }

  suspend() {
    if (this.surfaceOnly || this.suspended) return;
    this.suspended = true;
    this.applyFilterMode();
  }

  resume() {
    if (this.surfaceOnly || !this.suspended) return;
    this.suspended = false;
    this.lastFilterMode = '';
    if (this.localSample) this.updateLocalLayers();
    this.applyFilterMode();
  }

  scheduleUpdate() {
    clearTimeout(this.resizeTimer);
    // System panels change size in one step: a list grows, a pane snaps.
    if (this.system) { this.update(); return; }
    this.resizeTimer = window.setTimeout(() => this.update(), 100);
  }

  update() {
    const width = Math.max(1, Math.round(this.element.offsetWidth || this.element.clientWidth));
    const height = Math.max(1, Math.round(this.element.offsetHeight || this.element.clientHeight));
    const computed = getComputedStyle(this.element);
    const radius = parseFloat(computed.borderTopLeftRadius) || Math.min(width, height) * 0.5;
    if (!this.reference) lightRim(this.element, width, height, radius);
    if (this.surfaceOnly || !this.filter) {
      this.element.dataset.liquidReady = 'true';
      return;
    }
    // InteractiveHighlight.kt uses radius = size.minDimension * 1.5. Cache it
    // from untransformed layout size so press scaling cannot feed back into glow size.
    this.setCssVar('--lg-interactive-radius', `${(Math.min(width, height) * 1.5).toFixed(2)}px`);
    if (this.localSample) this.updateLocalLayers();
    const key = `${width}x${height}@${Math.round(radius * 10)}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const { urls, vectorScale } = mapsFor(width, height, radius, this.config, this.reference);
    this.vectorScale = vectorScale;
    this.filter.filter.setAttribute('width', String(width));
    this.filter.filter.setAttribute('height', String(height));
    for (const image of Object.values(this.filter.images)) {
      image.setAttribute('width', String(width));
      image.setAttribute('height', String(height));
    }
    for (const [name, image] of Object.entries(this.filter.images)) setHref(image, urls[name]);
    this.applyVisualState();
    this.element.dataset.liquidReady = 'true';
  }

  destroy() {
    clearTimeout(this.resizeTimer);
    this.observer?.disconnect();
    activityObserver?.unobserve(this.element);
    this.filter?.filter?.remove();
    this.opticLayer?.remove();
    this.opticSceneLayer = null;
    this.interactiveLayer?.remove();
    this.hueLayer?.remove();
    this.tintLayer?.remove();
    this.surfaceLayer?.remove();
    this.element.style.removeProperty('backdrop-filter');
    this.element.style.removeProperty('-webkit-backdrop-filter');
    this.element.style.removeProperty('will-change');
    this.element.classList.remove('liquid-live', 'liquid-local-sample');
    if (this.promotedStaticPosition) this.element.style.removeProperty('position');
    controllerMap.delete(this.element);
    delete this.element.dataset.liquidReady;
  }
}

// Frame governor. While the page scrolls, watch the real frame time; a device
// that cannot hold about 40 fps with live lenses gets a native blur instead.
let glassLite = false;
let governorRaf = 0;
let governorLast = 0;
let governorFrames = [];

function governorTick(now) {
  governorRaf = 0;
  if (governorLast) governorFrames.push(now - governorLast);
  governorLast = now;
  if (governorFrames.length < 40) {
    governorRaf = requestAnimationFrame(governorTick);
    return;
  }
  const sorted = governorFrames.sort((a, b) => a - b);
  if (sorted[20] > 25) setGlassLite(true);
  governorFrames = [];
  governorLast = 0;
}

function setGlassLite(value) {
  if (glassLite === value) return;
  glassLite = value;
  document.documentElement.dataset.glassTier = value ? 'lite' : 'full';
  window.removeEventListener('scroll', watchFrames, true);
  for (const controller of controllers) {
    controller.lastFilterMode = '';
    controller.applyFilterMode();
  }
}

function watchFrames() {
  if (governorRaf || glassLite || !controllers.some((c) => !c.surfaceOnly && !c.suspended)) return;
  governorLast = 0;
  governorFrames = [];
  governorRaf = requestAnimationFrame(governorTick);
}
// Capturing, so that lists scrolling inside a panel or a simulated app count too.
window.addEventListener('scroll', watchFrames, { passive: true, capture: true });

function ensureActivityObserver() {
  if (activityObserver || !('IntersectionObserver' in window)) return activityObserver;
  activityObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const controller = controllerMap.get(entry.target);
      if (!controller) continue;
      if (entry.isIntersecting) controller.resume();
      else controller.suspend();
    }
  }, { rootMargin: '80px 0px' });
  return activityObserver;
}

function createController(element, profile) {
  if (!element?.isConnected || controllerMap.has(element)) return controllerMap.get(element) || null;
  const controller = new LiquidBackdrop(element, profile);
  controllers.push(controller);
  controllerMap.set(element, controller);
  if (element.dataset.glassKeepActive !== 'true' && !controller.surfaceOnly) {
    ensureActivityObserver()?.observe(element);
  }
  if (controller.localSample) ensureLocalBackdropSampleSync();
  if (controller.scrollTimelineSample) ensureScrollTimelineLayoutSync();
  return controller;
}

export function setLiquidGlassState(element, patch) {
  const controller = controllerMap.get(element);
  if (controller) {
    controller.setState(patch);
    return;
  }
  pendingStateMap.set(element, { ...(pendingStateMap.get(element) || {}), ...patch });
}

export function getLiquidGlassController(element) {
  return controllerMap.get(element) || null;
}

// Re-sample a cached/local backdrop after an interactive control has moved.
// LiquidButton uses transform-based drag motion, so ResizeObserver does not fire;
// without this explicit sync the glass shell moves while the sampled scene stays
// pinned to the button's original location.
export function refreshLiquidGlassBackdropSample(element) {
  const controller = controllerMap.get(element);
  if (!controller?.localSample || controller.suspended) return;
  controller.updateLocalLayers();
}

export function refreshSiteGlassPreferences() {
  for (const controller of controllers) {
    if (!controller?.siteSettingsScoped) continue;
    controller.lastFilterMode = '';
    controller.lastBlur = NaN;
    controller.applyVisualState();
  }
}

/** The simulated systems let people set how clear the glass is. */
export function refreshSystemGlass(root) {
  for (const controller of controllers) {
    if (!controller.system || !root.contains(controller.element)) continue;
    const blur = parseFloat(getComputedStyle(controller.element).getPropertyValue('--os-glass-blur'));
    if (Number.isFinite(blur)) controller.setState({ blur });
  }
}

export function preloadLiquidGlass() {
  if (!preloadPromise) preloadPromise = Promise.resolve(true);
  return preloadPromise;
}

export function destroyLiquidGlass() {
  lazyObserver?.disconnect();
  lazyObserver = null;
  activityObserver?.disconnect();
  activityObserver = null;
  if (localSampleSyncRaf) cancelAnimationFrame(localSampleSyncRaf);
  localSampleSyncRaf = 0;
  if (localSampleSyncBound) {
    document.removeEventListener('scroll', scheduleLocalBackdropSampleSync, true);
    window.removeEventListener('scroll', scheduleLocalBackdropSampleSync);
    window.removeEventListener('resize', scheduleLocalBackdropSampleSync);
    window.visualViewport?.removeEventListener('scroll', scheduleLocalBackdropSampleSync);
    window.visualViewport?.removeEventListener('resize', scheduleLocalBackdropSampleSync);
    localSampleSyncBound = false;
  }
  while (controllers.length) controllers.pop().destroy();
}

export function activateLiquidGlassElement(element) {
  if (!element?.isConnected) return null;
  const existing = controllerMap.get(element);
  if (existing) {
    existing.resume();
    return existing;
  }
  if (!supportsSvgBackdropFilter()) return null;
  const profile = currentProfile || detectGlassProfile();
  currentProfile = profile;
  const controller = createController(element, profile);
  if (controller) {
    controller.resume();
    document.documentElement.dataset.glass = 'svg';
    document.documentElement.dataset.glassEngine = 'svg-catalog-optimized';
  }
  return controller;
}

export function suspendLiquidGlassElement(element) {
  controllerMap.get(element)?.suspend();
}

export function deactivateLiquidGlassElement(element) {
  if (!element) return;
  lazyObserver?.unobserve(element);
  const controller = controllerMap.get(element);
  if (!controller) return;
  controller.destroy();
  const index = controllers.indexOf(controller);
  if (index >= 0) controllers.splice(index, 1);
}

function glassTargetsWithin(root = document) {
  const targets = [];
  if (root instanceof Element && root.matches('.liquid-glass, .os-glass')) targets.push(root);
  if (root?.querySelectorAll) targets.push(...root.querySelectorAll('.liquid-glass, .os-glass'));
  return targets;
}

// Safari and Firefox cannot run an SVG filter on the backdrop. They get the
// native blur from CSS and the same lit rim.
let plainObserver = null;
function lightPlainGlass(root, targets = glassTargetsWithin(root)) {
  plainObserver ||= new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (!target.isConnected) { plainObserver.unobserve(target); continue; }
      const width = target.offsetWidth;
      const height = target.offsetHeight;
      if (width && height) lightRim(target, width, height, parseFloat(getComputedStyle(target).borderTopLeftRadius) || height / 2);
    }
  });
  for (const element of targets) if (!element.closest('.catalog-canvas')) plainObserver.observe(element);
}

function ensureLazyObserver() {
  if (lazyObserver || !('IntersectionObserver' in window)) return lazyObserver;
  lazyObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      if (entry.target.isConnected) createController(entry.target, currentProfile || detectGlassProfile());
      lazyObserver.unobserve(entry.target);
    }
  }, { rootMargin: '180px 0px' });
  return lazyObserver;
}

export function destroyLiquidGlassWithin(root) {
  if (!root) return;
  for (const element of glassTargetsWithin(root)) {
    lazyObserver?.unobserve(element);
    const controller = controllerMap.get(element);
    if (!controller) continue;
    controller.destroy();
    const index = controllers.indexOf(controller);
    if (index >= 0) controllers.splice(index, 1);
  }
}

export async function hydrateLiquidGlass(root = document) {
  const profile = currentProfile || detectGlassProfile();
  currentProfile = profile;
  document.documentElement.dataset.glassProfile = profile.name;
  lightPlainGlass(root, root.querySelectorAll('.os-rim'));

  if (new URLSearchParams(location.search).has('layout-test')) {
    markGlassFallback('test');
    return [];
  }
  if (!supportsSvgBackdropFilter()) {
    markGlassFallback('svg-backdrop');
    lightPlainGlass(root);
    return [];
  }

  const targets = glassTargetsWithin(root);
  try {
    const lazyTargets = [];
    for (const element of targets) {
      if (controllerMap.has(element) || element.dataset.glassDefer === 'true') continue;
      if (element.dataset.glassKeepActive === 'true') {
        createController(element, profile);
        continue;
      }
      // Do not eagerly allocate an SVG filter + optical scene for every glass
      // surface in the SPA. Build only elements near the viewport and let the
      // observer hydrate the rest just before they are needed.
      const rect = element.getBoundingClientRect();
      // display:none / collapsed controls (notably inactive iOS apps) report a
      // zero-sized rect. Defer them until IntersectionObserver sees real layout
      // instead of allocating SVG filters that can never contribute a pixel.
      if (rect.width <= 0.5 || rect.height <= 0.5) {
        lazyTargets.push(element);
        continue;
      }
      const nearViewport = rect.bottom > -160
        && rect.top < innerHeight + 220
        && rect.right > -120
        && rect.left < innerWidth + 120;
      if (nearViewport) createController(element, profile);
      else lazyTargets.push(element);
    }

    const observer = ensureLazyObserver();
    if (observer) lazyTargets.forEach((element) => observer.observe(element));
    else lazyTargets.forEach((element) => createController(element, profile));

    if (targets.length || controllers.length) {
      document.documentElement.dataset.glass = 'svg';
      document.documentElement.dataset.glassEngine = 'svg-catalog-optimized';
      delete document.documentElement.dataset.glassReason;
    } else {
      markGlassFallback('no-targets');
    }
    return controllers;
  } catch (error) {
    console.warn('[ViudiraTech] optimized SVG Liquid Glass hydrate fallback:', error);
    markGlassFallback('hydrate');
    return [];
  }
}

export async function initLiquidGlass() {
  destroyLiquidGlass();
  currentProfile = detectGlassProfile();
  return hydrateLiquidGlass(document);
}
