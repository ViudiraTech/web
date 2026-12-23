// The two kernels as two worlds of light, built on three.js (MIT).
//
//   Uinxed     a warm sphere whose mosaic keeps shifting while ripples of new
//              work spread across it: the community flagship.
//   SpaceOS-9  a cool sphere of streaming bands with a ring: the frontier.
//   The stream leaves that ring, crosses over and winds into Uinxed: proven
//              work on its way to the flagship.
//
// Everything is points animated in vertex shaders, so a frame costs a few draw
// calls. Compositions are key frames in worldFrames(); scrolling blends them.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import * as GLSL from './worlds-glsl.js';
import { createStir } from '../home/stir.js';

export function webglAvailable() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    return Boolean(gl?.getExtension('EXT_color_buffer_float') || gl?.getExtension('EXT_color_buffer_half_float'));
  } catch {
    return false;
  }
}

const FOV = 30;
const CAM = 1 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));

/* --------------------------------------------------------- composition */

// World units: the frame is 2 high and 2·aspect wide at z = 0.
//   uinxed / spaceos: p position, r radius, l towards the light, tilt [x, z]
//   flow: four control points; wrap = radians wound around Uinxed;
//   wide = half width of the stream; flowA = brightness.
const orbitEntry = (body, angle, dir, lift = 1.2) => {
  const at = [body.p[0] + Math.cos(angle) * body.r * lift, body.p[1] + Math.sin(angle) * body.r * lift, body.p[2]];
  const reach = body.r * 0.95;
  return [at.map((v, i) => v - dir[i] * reach), at];
};

export function worldFrames(mode, aspect) {
  const a = aspect;
  const tall = a < 0.95;
  const warmL = [0.42, 0.62, 0.66];
  const coolL = [-0.5, 0.55, 0.66];
  if (mode === 'uinxed') {
    const uinxed = { p: [0, tall ? 0.04 : -0.02, 0], r: tall ? Math.min(0.5, a * 0.74) : Math.min(0.56, a * 0.36), l: warmL, tilt: [0.3, -0.3] };
    const [p2, p3] = orbitEntry(uinxed, 2.2, [0.62, 0.2, 0.76]);
    return [{ uinxed, flow: [[-a * 1.25, 0.72, -0.9], [-a * 0.85, 0.98, -0.6], p2, p3], wrap: 4.4, wide: tall ? 0.07 : 0.1, flowA: 1 }];
  }
  if (mode === 'spaceos') {
    const r = tall ? a * 0.42 : Math.min(0.42, a * 0.25);
    const spaceos = { p: [0, tall ? 0.04 : 0, 0], r, l: coolL, tilt: [0.36, tall ? -0.5 : -0.32] };
    return [{
      spaceos,
      flow: tall
        ? [[r * 1.7, -r * 0.9, 0.3], [r * 2.6, r * 0.6, 0.2], [a * 0.9, 0.7, 0], [-a * 0.6, 1.25, -0.4]]
        : [[r * 2.0, -r * 0.55, 0.4], [r * 3.4, r * 0.2, 0.3], [a * 0.72, 0.95, 0], [a * 0.2, 1.3, -0.6]],
      wrap: 0,
      wide: tall ? 0.06 : 0.1,
      flowA: 0.9,
    }];
  }
  if (mode === 'still-uinxed-kernel') {
    const uinxed = { p: [0, 0, 0], r: 0.54, l: warmL, tilt: [0.3, -0.3] };
    const [p2, p3] = orbitEntry(uinxed, 2.2, [0.62, 0.2, 0.76]);
    return [{ uinxed, flow: [[-1.4, 0.5, -0.9], [-1, 1, -0.6], p2, p3], wrap: 4.4, wide: 0.09, flowA: 1 }];
  }
  if (mode === 'still-spaceos-9') return [{ spaceos: { p: [0, 0, 0], r: 0.41, l: coolL, tilt: [0.36, -0.42] } }];
  if (mode === 'still-linux-baseline') return [{ linux: { p: [0, 0, 0], r: 0.54, l: [0.1, 0.7, 0.7], tilt: [0.34, 0.2] } }];

  const wide = tall ? 0.05 : 0.095;
  const place = (uinxed, spaceos, angle, dir, from, flowA) => {
    const u = { l: warmL, tilt: [0.3, -0.3], ...uinxed };
    const s = { l: coolL, tilt: [0.36, -0.4], ...spaceos };
    const [p2, p3] = orbitEntry(u, angle, dir);
    // Leave the ring along its long axis.
    const c = Math.cos(s.tilt[1]);
    const n = Math.sin(s.tilt[1]);
    const start = [s.p[0] - 2.0 * s.r * c, s.p[1] - 2.0 * s.r * n, s.p[2]];
    return { uinxed: u, spaceos: s, flow: [start, [start[0] + from[0], start[1] + from[1], s.p[2] + 0.2], p2, p3], wrap: 4.6, wide, flowA };
  };
  const dir = [-0.62, 0.12, 0.78];
  if (tall) {
    return [
      place({ p: [-a * 0.5, 0.26, 0], r: a * 0.52 }, { p: [a * 0.46, 0.62, -0.3], r: a * 0.24 }, 0.9, dir, [-0.16, 0.14], 1),
      place({ p: [0, 0.34, 0], r: a * 0.72 }, { p: [a * 2.4, 1, -0.6], r: a * 0.24 }, 0.9, dir, [-0.3, 0.2], 1),
      place({ p: [-a * 2.6, 0.2, 0], r: a * 0.6 }, { p: [0, 0.38, 0], r: a * 0.42, tilt: [0.36, -0.5] }, 0.9, dir, [-0.3, 0.2], 0.8),
    ];
  }
  return [
    place({ p: [-a * 0.54, 0.24, 0], r: 0.36 }, { p: [a * 0.56, 0.26, 0], r: 0.27 }, 0.9, dir, [-0.4, 0.42], 1),
    place({ p: [a * 0.48, 0.02, 0], r: 0.66 }, { p: [a * 1.8, 0.8, -0.8], r: 0.3 }, 1.0, dir, [-0.6, 0.5], 1),
    place({ p: [-a * 1.7, 0.3, 0], r: 0.5 }, { p: [a * 0.44, 0.02, 0], r: 0.44, tilt: [0.36, -0.34] }, 0.9, dir, [-0.6, 0.5], 0.75),
  ];
}

const smoother = (x) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * k * (k * (k * 6 - 15) + 10);
};
const mix = (a, b, k) => a + (b - a) * k;
const mixAll = (a, b, k) => a.map((v, i) => mix(v, b[i], k));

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

/* --------------------------------------------------------------- scene */

const rgb = (hex) => new THREE.Color(hex);
const BODIES = {
  uinxed: { kind: 0, spin: 0.035, deep: '#2e1604', rim: '#ff9f43', low: '#8a4310', mid: '#ff9f3a', high: '#ffe9bd' },
  spaceos: { kind: 1, spin: 0.02, deep: '#0a2260', rim: '#6ea6ff', low: '#2a5fd0', mid: '#7fb2ff', high: '#eef5ff', ring: true },
  linux: { kind: 2, spin: 0.03, deep: '#34383f', rim: '#c9d2de', low: '#6d747f', mid: '#c3cad4', high: '#ffffff' },
};

// Evenly spaced points on a sphere (Fibonacci lattice), or a graticule.
function shellPoints(count, grid) {
  const out = [];
  if (grid) {
    const line = Math.round(Math.sqrt(count) * 1.7);
    for (let m = 0; m < 12; m += 1) {
      for (let i = 1; i < line; i += 1) {
        const lat = (i / line - 0.5) * Math.PI;
        const lon = (m / 12) * Math.PI * 2;
        out.push(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      }
    }
    for (let p = 1; p < 12; p += 1) {
      const lat = (p / 12 - 0.5) * Math.PI;
      const n = Math.round(line * 2 * Math.cos(lat));
      for (let i = 0; i < n; i += 1) {
        const lon = (i / n) * Math.PI * 2;
        out.push(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      }
    }
    return new Float32Array(out);
  }
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    out.push(Math.cos(golden * i) * r, y, Math.sin(golden * i) * r);
  }
  return new Float32Array(out);
}

// Three rings with a clean gap, denser towards the middle one.
function ringPoints(count) {
  const rand = rng(77);
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const u = rand();
    let r;
    let b;
    if (u < 0.12) {
      r = 1.34 + rand() * 0.16;
      b = 0.16;
    } else if (u < 0.7) {
      r = 1.52 + rand() * 0.34;
      b = 0.62 + 0.38 * Math.sin(r * 92) * Math.sin(r * 31);
    } else {
      r = 1.93 + rand() * 0.2;
      b = 0.4 + 0.2 * Math.sin(r * 120);
    }
    data.set([rand() * Math.PI * 2, r, rand(), Math.max(0.06, b * (0.5 + 0.5 * rand()))], i * 4);
  }
  return data;
}

export function worldsWebGL(canvas, hostEl, { mode = 'duo', still = false, at = 0 } = {}) {
  const reduce = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: still });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 1);
  const small = !still && (canvas.clientWidth < 760 || window.matchMedia('(pointer: coarse)').matches);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 2, 0.1, 60);
  camera.position.set(0, 0, CAM);
  const stir = createStir(canvas, hostEl, { enabled: !reduce });
  const common = { uTime: { value: 0 }, uPixel: { value: 1 }, uIntro: { value: reduce ? 1 : 0 }, ...stir.uniforms };
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const points = (attrs, vertexShader, fragmentShader, uniforms, options = {}) => {
    const geo = new THREE.BufferGeometry();
    const count = attrs.position ? attrs.position.length / 3 : Object.values(attrs)[0].length / 4;
    if (!attrs.position) geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    for (const [name, data] of Object.entries(attrs)) geo.setAttribute(name, new THREE.BufferAttribute(data, data.length / count));
    const mesh = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...common, ...uniforms }, ...additive, ...options }));
    mesh.frustumCulled = false;
    return mesh;
  };

  /* ----- bodies ----- */
  let frames = worldFrames(mode, 1.6);
  const kinds = Object.keys(frames[0]).filter((k) => BODIES[k]);
  const sphere = new THREE.SphereGeometry(0.992, 96, 64);
  const bodies = {};
  for (const name of kinds) {
    const def = BODIES[name];
    const shared = {
      uSun: { value: new THREE.Vector3(0, 0, 1) },
      uCenter: { value: new THREE.Vector3() },
      uRadius: { value: 1 },
      uScale: { value: 1 },
      uKind: { value: def.kind },
      cDeep: { value: rgb(def.deep) },
      cRim: { value: rgb(def.rim) },
      cLow: { value: rgb(def.low) },
      cMid: { value: rgb(def.mid) },
      cHigh: { value: rgb(def.high) },
    };
    const group = new THREE.Group();
    const orb = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ vertexShader: GLSL.ORB_VERT, fragmentShader: GLSL.ORB_FRAG, uniforms: { ...common, ...shared } }));
    const position = shellPoints(small ? 15000 : 30000, def.kind === 2);
    const rand = rng(11 + def.kind);
    const shell = points({ position, aSeed: Float32Array.from({ length: position.length / 3 }, rand) }, GLSL.SHELL_VERT, GLSL.DOT_FRAG, shared, { depthTest: false });
    shell.renderOrder = 2;
    group.add(orb, shell);
    let ring = null;
    if (def.ring) {
      ring = points({ aRing: ringPoints(small ? 11000 : 24000) }, GLSL.RING_VERT, GLSL.DOT_FRAG, shared);
      ring.renderOrder = 3;
      group.add(ring);
    }
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), new THREE.ShaderMaterial({ vertexShader: GLSL.HALO_VERT, fragmentShader: GLSL.HALO_FRAG, uniforms: { ...common, ...shared }, ...additive }));
    scene.add(halo, group);
    bodies[name] = { def, shared, group, shell, halo, count: position.length / 3 };
  }

  /* ----- stream ----- */
  const flowU = {
    uP: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    uCenter: (bodies.uinxed || bodies[kinds[0]]).shared.uCenter,
    uWrap: { value: 0 },
    uWide: { value: 0.1 },
    uAlpha: { value: 1 },
    cIce: { value: rgb('#8fb8ff') },
    cWhite: { value: rgb('#f7f9ff') },
    cGold: { value: rgb('#ffd98a') },
    cAmber: { value: rgb('#ff9f45') },
  };
  if (frames[0].flow) {
    const n = small ? 5200 : 11000;
    const rand = rng(29);
    const data = new Float32Array(n * 4);
    for (let i = 0; i < n; i += 1) data.set([rand(), Math.floor(rand() * 7), rand() < 0.26 ? 1 : 0, rand()], i * 4);
    const flow = points({ aFlow: data }, GLSL.FLOW_VERT, GLSL.FLOW_FRAG, flowU);
    flow.renderOrder = 4;
    scene.add(flow);
  }

  /* ----- stars ----- */
  const STARS = small ? 420 : 760;
  const starPos = new Float32Array(STARS * 3);
  const starInfo = new Float32Array(STARS * 3);
  const sr = rng(1977);
  for (let i = 0; i < STARS; i += 1) {
    starPos.set([(sr() * 2 - 1) * 16, (sr() * 2 - 1) * 7, -16 - sr() * 6], i * 3);
    starInfo.set([sr() ** 6, sr(), sr()], i * 3);
  }
  const starU = { uShift: { value: new THREE.Vector2() } };
  const stars = points({ position: starPos, aStar: starInfo }, GLSL.STAR_VERT, GLSL.STAR_FRAG, starU);
  stars.renderOrder = 0;
  scene.add(stars);

  /* ----- post ----- */
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.55, 0.42);
  composer.addPass(bloom);
  const grade = new ShaderPass(GLSL.GRADE);
  composer.addPass(grade);

  /* ----- layout ----- */
  let W = 1;
  let H = 1;
  let quality = 1;
  let stirAspect = 0;
  let dpr = 1;
  const layout = () => {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    const cap = still ? 2 : W > 1700 ? 1.5 : 2;
    dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, cap) * quality);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(dpr);
    composer.setSize(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    common.uPixel.value = Math.max(1, dpr);
    if (!stir.uniforms.tStir.value || W / H !== stirAspect) stir.resize(W, H);
    stirAspect = W / H;
    frames = worldFrames(mode, W / H);
  };

  /* ----- pointer: a few degrees of parallax ----- */
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => {
    if (e.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    look.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    look.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const onLeave = () => {
    look.tx = 0;
    look.ty = 0;
  };
  if (!reduce) {
    hostEl.addEventListener('pointermove', onMove, { passive: true });
    hostEl.addEventListener('pointerleave', onLeave);
  }

  /* ----- frame ----- */
  let t = 18;
  let travel = at;
  let travelTarget = at;
  let intro = reduce ? 1 : 0;
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();

  const place = () => {
    const last = frames.length - 1;
    const now = Math.min(last, Math.max(0, travel));
    const i = Math.min(Math.floor(now), Math.max(0, last - 1));
    const k = last ? smoother(now - i) : 0;
    const from = frames[i];
    const to = frames[Math.min(i + 1, last)];
    const e = 1 - (1 - intro) ** 3;
    common.uTime.value = t;
    common.uIntro.value = e;
    for (const name of kinds) {
      const b = bodies[name];
      const f = from[name];
      const g = to[name];
      const r = mix(f.r, g.r, k) * (0.94 + 0.06 * e);
      const tilt = mixAll(f.tilt, g.tilt, k);
      b.group.position.set(...mixAll(f.p, g.p, k));
      b.group.scale.setScalar(r);
      b.group.quaternion.setFromAxisAngle(Z, tilt[1] - look.x * 0.05).multiply(q.setFromAxisAngle(X, tilt[0] - look.y * 0.06));
      b.shell.quaternion.setFromAxisAngle(Y, t * b.def.spin + look.x * 0.16);
      b.halo.position.copy(b.group.position);
      b.halo.scale.setScalar(r);
      b.halo.renderOrder = 1;
      b.shared.uCenter.value.copy(b.group.position);
      b.shared.uRadius.value = r;
      b.shared.uSun.value.set(...mixAll(f.l, g.l, k)).normalize();
      // Dot pitch follows the size on screen, so the mosaic stays even.
      const px = (r * H) / 2;
      b.shared.uScale.value = b.def.kind === 2 ? Math.max(1.1, px * 0.0065) : (px * Math.sqrt((4 * Math.PI) / b.count)) * 0.78;
    }
    if (from.flow) {
      flowU.uP.value.forEach((v, n) => v.set(...mixAll(from.flow[n], to.flow[n], k)));
      flowU.uWrap.value = mix(from.wrap, to.wrap, k);
      flowU.uWide.value = mix(from.wide, to.wide, k);
      flowU.uAlpha.value = mix(from.flowA, to.flowA, k);
    }
    camera.position.set(look.x * 0.06, look.y * 0.04, CAM);
    camera.lookAt(0, 0, 0);
    starU.uShift.value.set(-now * 0.05, 0);
  };

  const step = (dt) => {
    t += dt;
    travel += (travelTarget - travel) * (1 - Math.exp(-dt * 5.5));
    look.x += (look.tx - look.x) * (1 - Math.exp(-dt * 2.6));
    look.y += (look.ty - look.y) * (1 - Math.exp(-dt * 2.6));
    if (!reduce) intro = Math.min(1, intro + dt / 2.4);
    stir.update(dt);
    place();
    grade.uniforms.uSeed.value = (t * 60) % 97;
    composer.render(dt);
  };

  /* ----- loop ----- */
  let raf = 0;
  let visible = true;
  let paused = false;
  let last = 0;
  let slow = 0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const gap = last ? now - last : 16.7;
    last = now;
    // Lower the resolution when the device cannot keep up. Resizing clears the
    // canvas, so it comes before the frame is drawn, never after.
    slow = gap > 25 && gap < 250 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 16 && quality > 0.5) {
      quality -= 0.17;
      slow = 0;
      layout();
    }
    step(Math.min(0.05, gap / 1000));
  };
  const sync = () => {
    const run = visible && !paused && !document.hidden && !reduce;
    if (run && !raf) {
      last = 0;
      raf = requestAnimationFrame(loop);
    } else if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  layout();
  if (reduce) step(0.0001);

  let resizeRaf = 0;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      const rect = canvas.getBoundingClientRect();
      if (Math.round(rect.width) === W && Math.round(rect.height) === H) return;
      layout();
      step(0.0001);
    });
  });
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    sync();
  });
  io.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  const onLost = (e) => {
    e.preventDefault();
    paused = true;
    sync();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  sync();

  return {
    get paused() {
      return paused || reduce;
    },
    canPause: !reduce,
    setPaused(v) {
      paused = v;
      sync();
    },
    setProgress(p) {
      travelTarget = p;
      if (!raf && !reduce) {
        travel = p;
        step(0.0001);
      }
    },
    destroy() {
      paused = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(resizeRaf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      canvas.removeEventListener('webglcontextlost', onLost);
      hostEl.removeEventListener('pointermove', onMove);
      hostEl.removeEventListener('pointerleave', onLeave);
      stir.destroy();
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
      composer.dispose();
      target.dispose();
      renderer.dispose();
    },
  };
}
