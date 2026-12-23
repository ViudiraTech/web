// Shared hero compositions (pixel space, y down) for the WebGL scene and the
// Canvas 2D fallback.
//   duo     — homepage 「双星」: Uinxed crystal + SpaceOS-9 planet; the ribbon leaves
//             the planet's ring, arcs over both and spirals into the crystal.
//   uinxed  — Uinxed-Kernel page: one crystal; a warm stream enters from the
//             top-left, wraps the crystal's right side and disperses below.
//   spaceos — SpaceOS-9 page: a vast planet horizon with a cool star arc
//             sweeping across it and a flare star at the crest.
// shape: 0 = bump (thin at both ends), 1 = taper (wide → thin), 2 = grow
// then disperse. warm: [start, end] share of warm particles along the path.

export const HERO_MODES = ['duo', 'uinxed', 'spaceos'];

export function heroLayout(mode, W, H) {
  const narrow = W < 1024;
  if (mode === 'uinxed') {
    const R = narrow ? Math.min(W * 0.13, H * 0.1) : Math.min(H * 0.16, W * 0.09);
    const C = [W * 0.5, H * (narrow ? 0.46 : 0.47)];
    return {
      mode,
      R,
      crystal: C,
      planet: null,
      shape: 2,
      warm: [0.62, 0.92],
      fade: [0.05, 0.78],
      spread: [0.16, 0.62],
      pts: [
        [-0.08 * W, 0.24 * H],
        [0.16 * W, 0.1 * H],
        [C[0] - 0.8 * R, C[1] - 2.5 * R],
        [C[0] + 1.3 * R, C[1] - 2.0 * R],
        [C[0] + 2.2 * R, C[1] - 0.5 * R],
        [C[0] + 2.0 * R, C[1] + 1.1 * R],
        [C[0] + 1.3 * R, C[1] + 2.5 * R],
        [C[0] + 1.0 * R, C[1] + 3.9 * R],
      ],
    };
  }
  if (mode === 'spaceos') {
    // A circle centred below the stage: its upper arc is the star band, a
    // slightly smaller concentric sphere is the planet's horizon.
    const arcR = Math.max(W * 0.62, H * 1.2);
    const cx = W * 0.5;
    const cy = H * 0.42 + arcR;
    const pts = [];
    for (let i = 0; i <= 24; i += 1) {
      const a = Math.PI * (1.08 + (0.86 * i) / 24);
      pts.push([cx + Math.cos(a) * arcR, cy + Math.sin(a) * arcR]);
    }
    return {
      mode,
      R: Math.min(H * 0.12, W * 0.07),
      crystal: null,
      planet: [cx, cy],
      planetRadius: arcR * 0.9,
      flare: [cx, cy - arcR],
      shape: 1,
      warm: [0.06, 0.14],
      fade: [0.02, 0.72],
      spread: [0.2, 0.75],
      pts,
    };
  }
  // Full-screen homepage stage: the bodies sit above the centred title.
  const R = narrow ? Math.min(W * 0.12, H * 0.085) : Math.min(H * 0.115, W * 0.075);
  const C = narrow ? [W * 0.29, H * 0.36] : [W * 0.385, H * 0.38];
  const P = narrow ? [W * 0.68, H * 0.36] : [W * 0.6, H * 0.38];
  const mid = [(C[0] + P[0]) / 2, (C[1] + P[1]) / 2];
  return {
    mode: 'duo',
    R,
    crystal: C,
    planet: P,
    planetRadius: R,
    shape: 0,
    warm: [0, 1],
    fade: [0.04, 0.86],
    spread: [0.12, 0.5],
    pts: [
      [P[0] + 1.9 * R, P[1] + 0.25 * R],
      [P[0] + 2.9 * R, P[1] - 1.0 * R],
      [P[0] + 1.8 * R, P[1] - 2.6 * R],
      [mid[0], mid[1] - 3.1 * R],
      [C[0] - 1.1 * R, C[1] - 2.7 * R],
      [C[0] - 2.7 * R, C[1] - 0.9 * R],
      [C[0] - 2.5 * R, C[1] + 1.4 * R],
      [C[0] - 0.7 * R, C[1] + 2.4 * R],
      [C[0] + 1.0 * R, C[1] + 1.5 * R],
      [C[0] + 0.35 * R, C[1] + 0.3 * R],
    ],
  };
}

// Same spread profile as the GLSL targetAt(), for CPU priming / 2D drawing.
export function spreadAt(layout, s) {
  const [a, b] = layout.spread;
  let k;
  if (layout.shape === 1) k = 1 - 0.85 * s;
  else if (layout.shape === 2) k = smooth(0, 0.55, s) * (1 + 0.6 * smooth(0.75, 1, s));
  else k = Math.max(0, Math.sin(Math.PI * Math.min(1, s * 1.1))) ** 0.9;
  return layout.R * (a + b * k);
}

function smooth(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
