// Generative artwork: a warm faceted crystal (Uinxed-Kernel, "Monolith"),
// a cool ringed planet (SpaceOS-9, echoing its name), a neutral measuring
// ring (linux-baseline), and the hero scene where a particle stream leaves
// SpaceOS-9's ring and flows into the Uinxed crystal — frontier work being
// absorbed by the flagship. Pure Canvas 2D, no dependencies.

import { heroLayout, spreadAt } from './hero-layout.js';

const TAU = Math.PI * 2;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- shared helpers ---------------- */

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rand) {
  return (rand() + rand() + rand() + rand() - 2) / 2;
}

const spriteCache = new Map();
function sprite(rgb, size, hard = 0.18) {
  const key = `${rgb}|${size}|${hard}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(hard, `rgba(${rgb},0.85)`);
  grad.addColorStop(0.45, `rgba(${rgb},0.22)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  spriteCache.set(key, c);
  return c;
}

const PALETTE = {
  warm: '255,178,102',
  gold: '255,226,150',
  white: '246,248,255',
  cool: '140,182,255',
  ice: '200,222,255',
};

function makeStars(count, seed) {
  const rand = rng(seed);
  return Array.from({ length: count }, () => ({
    x: rand(),
    y: rand(),
    r: rand() < 0.08 ? 1.3 + rand() : 0.4 + rand() * 0.7,
    a: 0.25 + rand() * 0.6,
    p: rand() * TAU,
    w: 0.4 + rand() * 1.4,
  }));
}

function drawStars(ctx, stars, w, h, t) {
  ctx.fillStyle = '#fff';
  for (const s of stars) {
    ctx.globalAlpha = s.a * (0.65 + 0.35 * Math.sin(t * s.w + s.p));
    ctx.beginPath();
    ctx.arc(s.x * w, s.y * h, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---------------- Uinxed: faceted crystal ---------------- */

// Hexagonal gem: table ring, girdle ring and pavilion apex.
const GEM = (() => {
  const v = [];
  const ring = (y, r, off) => {
    const start = v.length;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU + off;
      v.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    return start;
  };
  const top = ring(-0.78, 0.46, 0);
  const gir = ring(-0.12, 0.92, Math.PI / 6);
  v.push([0, 1.28, 0]);
  const apex = v.length - 1;
  const faces = [];
  faces.push([0, 1, 2, 3, 4, 5].map((i) => top + i).reverse());
  for (let i = 0; i < 6; i += 1) {
    const n = (i + 1) % 6;
    faces.push([top + i, gir + i, top + n]);
    faces.push([top + n, gir + i, gir + n]);
    faces.push([gir + i, apex, gir + n]);
  }
  return { v, faces };
})();

const mix = (a, b, k) => a + (b - a) * k;

export function drawCrystal(ctx, cx, cy, r, t, { glow = 1 } = {}) {
  // Halo
  const halo = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 3.2);
  halo.addColorStop(0, `rgba(255,214,140,${0.32 * glow})`);
  halo.addColorStop(0.35, `rgba(255,170,90,${0.1 * glow})`);
  halo.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 3.2, 0, TAU);
  ctx.fill();

  const ay = t * 0.35;
  const ax = 0.42 + Math.sin(t * 0.25) * 0.06;
  const cyA = Math.cos(ay);
  const syA = Math.sin(ay);
  const cxA = Math.cos(ax);
  const sxA = Math.sin(ax);
  const P = GEM.v.map(([x, y, z]) => {
    const x1 = x * cyA + z * syA;
    const z1 = -x * syA + z * cyA;
    const y2 = y * cxA - z1 * sxA;
    const z2 = y * sxA + z1 * cxA;
    return [x1, y2, z2];
  });
  const light = [-0.45, -0.75, 0.5];
  const ln = Math.hypot(...light);
  const L = light.map((c) => c / ln);

  const faces = GEM.faces
    .map((f) => {
      const a = P[f[0]];
      const b = P[f[1]];
      const c = P[f[2]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const nl = Math.hypot(...n) || 1;
      const N = n.map((k) => k / nl);
      const z = f.reduce((s, i) => s + P[i][2], 0) / f.length;
      return { f, N, z };
    })
    .filter((x) => x.N[2] < 0)
    .sort((a, b) => b.z - a.z);

  ctx.lineJoin = 'round';
  for (const { f, N } of faces) {
    const lam = Math.max(0, -(N[0] * L[0] + N[1] * L[1] + N[2] * L[2]));
    const spec = Math.pow(lam, 18);
    const k = Math.pow(lam, 0.9);
    const R = Math.round(mix(92, 255, k) + spec * 40);
    const G = Math.round(mix(58, 236, k) + spec * 40);
    const B = Math.round(mix(18, 170, k) + spec * 60);
    ctx.beginPath();
    f.forEach((i, idx) => {
      const x = cx + P[i][0] * r;
      const y = cy + P[i][1] * r;
      if (idx) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = `rgb(${Math.min(255, R)},${Math.min(255, G)},${Math.min(255, B)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,245,215,${0.35 + spec * 0.5})`;
    ctx.lineWidth = Math.max(0.6, r * 0.012);
    ctx.stroke();
  }

  // Inner light
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const core = ctx.createRadialGradient(cx, cy - r * 0.15, 0, cx, cy - r * 0.15, r * 0.9);
  core.addColorStop(0, `rgba(255,236,190,${0.35 * glow})`);
  core.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.15, r * 0.9, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/* ---------------- SpaceOS-9: ringed planet ---------------- */

const RING_TILT = 0.3; // ellipse y/x ratio
const RING_ROT = -0.32; // radians

function makeRing(count, seed) {
  const rand = rng(seed);
  return Array.from({ length: count }, () => {
    const band = rand();
    // Two bands with a Cassini-like gap.
    const rr = band < 0.62 ? 1.42 + rand() * 0.38 : 1.86 + rand() * 0.32;
    return { a: rand() * TAU, rr, s: 0.4 + rand() * 1.1, al: 0.25 + rand() * 0.7, warm: rand() < 0.12 };
  });
}

function ringPoint(cx, cy, r, rr, a) {
  const x = Math.cos(a) * rr * r;
  const y = Math.sin(a) * rr * r * RING_TILT;
  const c = Math.cos(RING_ROT);
  const s = Math.sin(RING_ROT);
  return [cx + x * c - y * s, cy + x * s + y * c, Math.sin(a)];
}

function drawRingHalf(ctx, cx, cy, r, ring, t, front) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of ring) {
    const a = p.a + t * (0.12 / p.rr);
    const [x, y, depth] = ringPoint(cx, cy, r, p.rr, a);
    if (front !== depth > 0) continue;
    ctx.globalAlpha = p.al * (front ? 0.95 : 0.55);
    const size = p.s * Math.max(1, r / 55);
    ctx.drawImage(sprite(p.warm ? PALETTE.gold : PALETTE.ice, 16), x - size * 2, y - size * 2, size * 4, size * 4);
  }
  ctx.restore();
  // Faint continuous bands
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(RING_ROT);
  ctx.strokeStyle = `rgba(170,200,255,${front ? 0.22 : 0.12})`;
  for (const rr of [1.5, 1.72, 1.98]) {
    ctx.lineWidth = Math.max(0.6, r * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, 0, rr * r, rr * r * RING_TILT, 0, front ? 0 : Math.PI, front ? Math.PI : TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSphere(ctx, cx, cy, r, t) {
  const halo = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 2.6);
  halo.addColorStop(0, 'rgba(110,160,255,0.28)');
  halo.addColorStop(1, 'rgba(110,160,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 2.6, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  const body = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.05, cx, cy, r * 1.05);
  body.addColorStop(0, '#e6efff');
  body.addColorStop(0.28, '#93b6f6');
  body.addColorStop(0.62, '#3a5fae');
  body.addColorStop(1, '#0b1733');
  ctx.fillStyle = body;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  // Atmospheric bands drift slowly
  ctx.globalCompositeOperation = 'soft-light';
  for (let i = -4; i <= 4; i += 1) {
    const y = cy + i * r * 0.24 + Math.sin(t * 0.2 + i) * r * 0.02;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(10,30,80,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, y, r * 1.1, r * 0.07, RING_ROT * 0.6, 0, TAU);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  // Night side
  const night = ctx.createLinearGradient(cx - r * 0.6, cy - r * 0.6, cx + r, cy + r);
  night.addColorStop(0.45, 'rgba(0,0,0,0)');
  night.addColorStop(1, 'rgba(0,4,16,0.8)');
  ctx.fillStyle = night;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
  // Rim light
  ctx.strokeStyle = 'rgba(160,200,255,0.55)';
  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.beginPath();
  ctx.arc(cx, cy, r - ctx.lineWidth / 2, Math.PI * 0.75, Math.PI * 1.75);
  ctx.stroke();
}

export function drawPlanet(ctx, cx, cy, r, t, ring) {
  drawRingHalf(ctx, cx, cy, r, ring, t, false);
  drawSphere(ctx, cx, cy, r, t);
  drawRingHalf(ctx, cx, cy, r, ring, t, true);
}

/* ---------------- linux-baseline: measuring ring ---------------- */

function drawGauge(ctx, cx, cy, r, t) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(220,220,220,0.5)';
  ctx.lineWidth = 1;
  for (const [k, ticks, speed] of [
    [1, 60, 0.05],
    [0.72, 36, -0.08],
    [0.46, 12, 0.12],
  ]) {
    ctx.save();
    ctx.rotate(t * speed);
    ctx.beginPath();
    ctx.arc(0, 0, r * k, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < ticks; i += 1) {
      const a = (i / ticks) * TAU;
      const long = i % 5 === 0;
      const r1 = r * k;
      const r2 = r * k - (long ? r * 0.09 : r * 0.045);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();
  }
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.3);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/* ---------------- animation driver ---------------- */

function driver(canvas, draw, { maxDpr = 2 } = {}) {
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let raf = 0;
  let visible = true;
  let paused = reduceMotion();
  let t = 18; // start mid-flow so the first frame is already populated
  let last = 0;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw.resize?.(w, h);
    frame(0);
  };
  const frame = (dt) => {
    t += dt;
    ctx.clearRect(0, 0, w, h);
    draw(ctx, w, h, t);
  };
  const loop = (now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    frame(dt);
    raf = requestAnimationFrame(loop);
  };
  const sync = () => {
    const run = visible && !paused && !document.hidden;
    if (run && !raf) {
      last = 0;
      raf = requestAnimationFrame(loop);
    } else if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    sync();
  });
  io.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  resize();
  sync();
  return {
    destroy() {
      paused = true;
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    },
    get paused() {
      return paused;
    },
    setPaused(v) {
      paused = v;
      sync();
    },
  };
}

/* ---------------- hero scene ---------------- */

function catmull(points, samples) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    for (let j = 0; j < samples; j += 1) {
      const t = j / samples;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(points[n - 1]);
  // Arc-length parameterisation with normals.
  const len = [0];
  for (let i = 1; i < out.length; i += 1) len.push(len[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  const total = len[len.length - 1];
  const lut = [];
  const N = 900;
  let k = 0;
  for (let i = 0; i <= N; i += 1) {
    const target = (i / N) * total;
    while (k < len.length - 2 && len[k + 1] < target) k += 1;
    const seg = len[k + 1] - len[k] || 1;
    const u = (target - len[k]) / seg;
    const x = out[k][0] + (out[k + 1][0] - out[k][0]) * u;
    const y = out[k][1] + (out[k + 1][1] - out[k][1]) * u;
    const dx = out[k + 1][0] - out[k][0];
    const dy = out[k + 1][1] - out[k][1];
    const dl = Math.hypot(dx, dy) || 1;
    lut.push([x, y, -dy / dl, dx / dl]);
  }
  return lut;
}

export function heroArt(canvas, pauseButton, mode = 'duo') {
  const stars = makeStars(220, 7);
  const ring = makeRing(520, 11);
  let lut = [];
  let parts = [];
  let geo = null;

  const scene = (ctx, w, h, t) => {
    const g = geo;
    drawStars(ctx, stars, w, h, t);
    const [wa, wb] = g.warm;
    const [fa, fb] = g.fade;
    const stream = (front) => {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of parts) {
        if (p.front !== front) continue;
        let s = (p.s0 + t * p.v) % 1;
        if (s < 0) s += 1;
        const L = lut[Math.min(lut.length - 1, Math.floor(s * (lut.length - 1)))];
        const spread = spreadAt(g, s);
        const wob = Math.sin(t * p.wf + p.ph) * g.R * 0.08;
        const off = p.off * spread + wob;
        const x = L[0] + L[2] * off + Math.cos(t * 0.3 + p.ph) * p.drift;
        const y = L[1] + L[3] * off + Math.sin(t * 0.27 + p.ph) * p.drift;
        const fade = Math.min(1, s / fa) * (s > fb ? Math.max(0, (1 - s) / (1 - fb)) : 1);
        const warmth = wa + (wb - wa) * Math.min(1, Math.max(0, (s - 0.28) / 0.52));
        const rgb = p.tone < 0.22 ? PALETTE.white : p.tone < 0.22 + 0.78 * warmth ? (p.tone > 0.8 ? PALETTE.gold : PALETTE.warm) : PALETTE.cool;
        const tw = 0.7 + 0.3 * Math.sin(t * p.tf + p.ph);
        ctx.globalAlpha = p.a * fade * tw;
        const sz = p.size;
        ctx.drawImage(sprite(rgb, p.big ? 48 : 16, p.big ? 0.05 : 0.22), x - sz, y - sz, sz * 2, sz * 2);
      }
      ctx.restore();
    };
    if (g.mode === 'spaceos') {
      // Planet horizon below the star arc, lit from the crest star.
      const [cx, cy] = g.planet;
      const pr = g.planetRadius;
      const atmo = ctx.createRadialGradient(cx, cy, pr * 0.96, cx, cy, pr * 1.06);
      atmo.addColorStop(0, 'rgba(90,140,255,0.35)');
      atmo.addColorStop(1, 'rgba(90,140,255,0)');
      ctx.fillStyle = atmo;
      ctx.beginPath();
      ctx.arc(cx, cy, pr * 1.06, 0, TAU);
      ctx.fill();
      const body = ctx.createLinearGradient(cx, cy - pr, cx, cy - pr * 0.7);
      body.addColorStop(0, '#1d3566');
      body.addColorStop(1, '#03060d');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(cx, cy, pr, 0, TAU);
      ctx.fill();
      stream(false);
      stream(true);
      const [fx, fy] = g.flare;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(sprite(PALETTE.ice, 64, 0.04), fx - 40, fy - 40, 80, 80);
      ctx.fillStyle = 'rgba(200,222,255,0.5)';
      ctx.fillRect(fx - h * 0.3, fy - 0.6, h * 0.6, 1.2);
      ctx.fillRect(fx - 0.6, fy - h * 0.12, 1.2, h * 0.24);
      ctx.restore();
      return;
    }
    stream(false);
    if (g.planet) drawPlanet(ctx, g.planet[0], g.planet[1], g.R, t, ring);
    if (g.crystal) drawCrystal(ctx, g.crystal[0], g.crystal[1], g.R * 1.02, t);
    stream(true);
  };

  scene.resize = (w, h) => {
    const L = heroLayout(mode, w, h);
    lut = catmull(L.pts, 24);
    geo = L;
    const R = L.R;
    const count = Math.round(Math.min(3400, Math.max(900, (w * h) / 220)));
    const rand = rng(23);
    parts = Array.from({ length: count }, () => {
      const big = rand() < 0.025;
      const med = !big && rand() < 0.12;
      return {
        s0: rand(),
        v: (0.012 + rand() * 0.014) * (big ? 0.7 : 1),
        off: gauss(rand) * 1.35,
        ph: rand() * TAU,
        wf: 0.3 + rand() * 0.6,
        tf: 1 + rand() * 3,
        drift: rand() * R * 0.12,
        tone: rand(),
        big,
        size: big ? R * (0.08 + rand() * 0.12) : med ? 2.6 + rand() * 2.4 : 1.2 + rand() * 1.6,
        a: big ? 0.16 + rand() * 0.16 : 0.55 + rand() * 0.45,
        front: rand() < 0.3,
      };
    });
  };

  const d = driver(canvas, scene, { maxDpr: 1.75 });
  if (pauseButton) {
    const sync = () => {
      pauseButton.setAttribute('aria-pressed', String(d.paused));
      pauseButton.setAttribute('aria-label', d.paused ? '播放动画' : '暂停动画');
      pauseButton.innerHTML = d.paused
        ? '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5v9l7-4.5z" fill="currentColor"/></svg>'
        : '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="2.5" y="1.5" width="2.4" height="9" rx="0.6" fill="currentColor"/><rect x="7.1" y="1.5" width="2.4" height="9" rx="0.6" fill="currentColor"/></svg>';
    };
    pauseButton.addEventListener('click', () => {
      d.setPaused(!d.paused);
      sync();
    });
    sync();
  }
  return d;
}

/* ---------------- card art ---------------- */

export function cardArt(canvas, kind) {
  const stars = makeStars(90, kind.length * 31);
  const ring = makeRing(260, 5);
  const orbit = makeStars(70, 99);
  const scene = (ctx, w, h, t) => {
    drawStars(ctx, stars, w, h, t);
    const cx = w / 2;
    const cy = h * 0.52;
    const r = Math.min(w, h) * 0.17;
    if (kind === 'spaceos-9') {
      const neb = ctx.createRadialGradient(w * 0.75, h * 0.25, 0, w * 0.75, h * 0.25, w * 0.6);
      neb.addColorStop(0, 'rgba(90,120,220,0.18)');
      neb.addColorStop(1, 'rgba(90,120,220,0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, w, h);
      drawPlanet(ctx, cx, cy, r, t, ring);
    } else if (kind === 'uinxed-kernel') {
      // Tasks orbiting the monolith on an EEVDF-like timeline.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      orbit.forEach((s, i) => {
        const rr = r * (1.7 + (i % 3) * 0.32);
        const a = s.p + t * (0.5 / (1 + (i % 3)));
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr * 0.42;
        if (Math.sin(a) >= 0) return;
        ctx.globalAlpha = s.a * 0.6;
        ctx.drawImage(sprite(i % 4 ? PALETTE.warm : PALETTE.white, 16), x - 3, y - 3, 6, 6);
      });
      ctx.restore();
      drawCrystal(ctx, cx, cy, r * 1.05, t);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      orbit.forEach((s, i) => {
        const rr = r * (1.7 + (i % 3) * 0.32);
        const a = s.p + t * (0.5 / (1 + (i % 3)));
        if (Math.sin(a) < 0) return;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr * 0.42;
        ctx.globalAlpha = s.a;
        ctx.drawImage(sprite(i % 4 ? PALETTE.warm : PALETTE.white, 16), x - 4, y - 4, 8, 8);
      });
      ctx.restore();
    } else {
      drawGauge(ctx, cx, cy, r * 1.6, t);
    }
  };
  return driver(canvas, scene, { maxDpr: 2 });
}
