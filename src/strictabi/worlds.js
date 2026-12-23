// The two kernels as two worlds, built on three.js (MIT).
//
//   Uinxed    a rocky world whose night side is lit by its settlements: the
//             community that builds it.
//   SpaceOS-9 a ringed ice giant further out: the research frontier.
//   The link  craft on a transfer orbit from the frontier to the flagship:
//             proven work on its way into Uinxed.
//
// Each surface is baked once into a cube map (one face per frame, so the page
// stays responsive), then lit by a single sun with a ray-marched atmosphere.
// Compositions are key frames in worldFrames(); scrolling blends between them.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import * as GLSL from './worlds-glsl.js';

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
// Saturn's own proportions, in planet radii: C ring, B ring, Cassini
// division, A ring with the Encke gap.
const RING = [1.24, 2.27];

/* --------------------------------------------------------- composition */

// World units: the frame is 2 high and 2·aspect wide at z = 0.
//   p position, r radius, l direction to the sun, tilt [x, z] of the axis;
//   link = control points of the transfer orbit, linkA = its brightness.
export function worldFrames(mode, aspect) {
  const a = aspect;
  const tall = a < 0.95;
  const away = (x, y) => ({ p: [x, y, -1], r: 0.3, l: [0, 0.4, 0.6], tilt: [0.4, 0.3] });
  if (mode === 'uinxed') {
    return [{
      terra: tall
        ? { p: [0, 0.03, 0], r: Math.min(0.62, a * 0.98), l: [0.72, 0.42, -0.28], tilt: [0.25, -0.35] }
        : { p: [0, -0.2, 0], r: Math.min(0.94, a * 0.56), l: [0.78, 0.5, -0.3], tilt: [0.25, -0.35] },
      link: tall
        ? [[-a * 1.3, 0.96, -0.8], [-a * 0.9, 0.9, -0.4], [-a * 0.75, 0.62, 0], [-a * 0.42, 0.52, 0.1]]
        : [[-a * 1.12, 0.78, -0.8], [-a * 0.8, 0.52, -0.4], [-1.0, 0.5, 0], [-0.44, 0.755, 0.1]],
      linkA: 1,
    }];
  }
  if (mode === 'spaceos') {
    const r = tall ? a * 0.46 : Math.min(0.56, a * 0.31);
    return [{
      giant: { p: [0, tall ? 0.04 : -0.04, 0], r, l: [-0.7, 0.42, 0.34], tilt: [0.34, tall ? -0.5 : -0.3] },
      link: tall
        ? [[-r * 2.02, 0.04 + r * 1.1, 0], [-a * 1.1, 0.4, 0.1], [-a * 0.9, 0.7, 0.1], [-a * 0.2, 1.15, 0.2]]
        : [[-r * 2.2, r * 0.61, 0], [-r * 2.75, r * 0.98, 0.1], [-a * 0.92, 0.78, 0.1], [-a * 0.86, 1.2, 0.2]],
      linkA: 1,
    }];
  }
  if (mode === 'still-uinxed-kernel') return [{ terra: { p: [0, 0, 0], r: 0.68, l: [0.76, 0.5, 0.02], tilt: [0.25, -0.35] } }];
  if (mode === 'still-spaceos-9') return [{ giant: { p: [0, 0, 0], r: 0.4, l: [-0.7, 0.42, 0.34], tilt: [0.34, -0.42] } }];
  if (mode === 'still-linux-baseline') return [{ moon: { p: [0, 0, 0], r: 0.6, l: [0.7, 0.42, 0.3], tilt: [0.1, 0.1] } }];
  if (tall) {
    return [
      {
        terra: { p: [-a * 0.75, 0.22, 0], r: a * 0.98, l: [0.8, 0.44, -0.4], tilt: [0.25, -0.35] },
        giant: { p: [a * 0.58, 0.72, -0.6], r: a * 0.31, l: [-0.8, 0.2, 0.25], tilt: [0.34, -0.5] },
        link: [[-a * 0.05, 0.87, -0.6], [-a * 0.3, 0.95, -0.4], [-a * 0.4, 0.84, 0], [-a * 0.98, 0.71, 0.1]],
        linkA: 1,
      },
      {
        terra: { p: [a * 0.12, 0.34, 0], r: a * 1.02, l: [0.72, 0.46, -0.2], tilt: [0.25, -0.35] },
        giant: { ...away(a * 2.6, 1.2), l: [-0.8, 0.2, 0.25] },
        link: [[a * 2, 1.1, -1], [a * 1.2, 1.1, -0.5], [a * 0.3, 0.98, 0], [-a * 0.46, 0.8, 0.1]],
        linkA: 0.8,
      },
      {
        terra: { ...away(-a * 3, 0.2), r: a * 0.9, l: [0.72, 0.46, -0.2] },
        giant: { p: [0, 0.4, 0], r: a * 0.5, l: [-0.7, 0.42, 0.3], tilt: [0.34, -0.5] },
        link: [[-a * 1.01, 0.66, 0], [-a * 1.2, 0.76, 0.1], [-a * 1.6, 0.9, 0.1], [-a * 2.4, 1, 0.2]],
        linkA: 0.8,
      },
    ];
  }
  return [
    {
      terra: { p: [-a * 0.8, -0.42, 0], r: 0.92, l: [0.72, 0.56, -0.46], tilt: [0.25, -0.35] },
      giant: { p: [a * 0.7, 0.44, -0.8], r: 0.42, l: [-0.86, 0.06, -0.02], tilt: [0.32, -0.36] },
      link: [[a * 0.7 - 0.9, 0.78, -0.8], [a * 0.7 - 1.35, 0.93, -0.5], [-a * 0.8 + 0.5, 0.75, 0], [-a * 0.8 - 0.18, 0.6, 0.1]],
      linkA: 1,
    },
    {
      terra: { p: [a * 0.46, -0.08, 0], r: 0.98, l: [0.7, 0.46, -0.24], tilt: [0.25, -0.35] },
      giant: { ...away(a * 1.9, 1.5), l: [-0.8, 0.2, 0.25] },
      link: [[a * 1.7, 1.5, -1], [a * 1.2, 1.5, -0.5], [a * 0.46, 1.12, 0], [a * 0.46 - 0.55, 0.87, 0.1]],
      linkA: 0.9,
    },
    {
      terra: { p: [-a * 1.9, -0.7, 0], r: 0.92, l: [0.72, 0.5, -0.2], tilt: [0.25, -0.35] },
      giant: { p: [a * 0.46, 0, 0], r: 0.56, l: [-0.7, 0.42, 0.3], tilt: [0.32, -0.34] },
      link: [[a * 0.46 - 1.214, 0.43, 0], [a * 0.46 - 1.6, 0.72, 0.1], [-a * 0.88, 0.9, 0.1], [-a * 1.4, 1, 0.2]],
      linkA: 0.7,
    },
  ];
}

const smoother = (x) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * k * (k * (k * 6 - 15) + 10);
};
const mix = (a, b, k) => a + (b - a) * k;
const mixAll = (a, b, k) => a.map((v, i) => mix(v, b[i], k));

/* ------------------------------------------------------------- helpers */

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

// Opacity and tint of the rings by radius.
function ringTexture() {
  const n = 2048;
  const rand = rng(41);
  const layer = (count) => {
    const v = Array.from({ length: count + 2 }, rand);
    return (u) => {
      const f = u * count;
      const i = Math.floor(f);
      const k = f - i;
      return mix(v[i], v[i + 1], k * k * (3 - 2 * k));
    };
  };
  const [a, b, c, d] = [layer(26), layer(90), layer(280), layer(820)];
  const ramp = (x0, x1, x) => Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  const data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i += 1) {
    const u = i / (n - 1);
    const r = mix(RING[0], RING[1], u);
    const wave = 0.26 * a(u) + 0.28 * b(u) + 0.26 * c(u) + 0.2 * d(u);
    let o;
    if (r < 1.53) o = (0.05 + 0.24 * ramp(1.24, 1.53, r)) * (0.35 + 1.1 * wave);
    else if (r < 1.95) o = 0.5 + 0.72 * wave - 0.3 * ramp(1.68, 1.53, r);
    else if (r < 2.025) o = 0.05 + 0.1 * wave;
    else o = 0.4 + 0.36 * wave;
    o *= ramp(1.24, 1.26, r) * ramp(2.27, 2.262, r);
    o *= mix(1, ramp(0, 0.006, Math.abs(r - 1.95)), 0.6) * mix(1, ramp(0, 0.006, Math.abs(r - 2.025)), 0.6);
    if (Math.abs(r - 2.214) < 0.0035) o = 0.02;
    const shade = 0.34 + 0.8 * ramp(0.22, 0.8, wave) * (0.7 + 0.3 * ramp(1.3, 1.8, r));
    const cool = 0.5 + 0.5 * a(1 - u);
    data.set([
      255 * Math.min(1, shade) * mix(0.98, 0.8, cool),
      255 * Math.min(1, shade) * mix(0.91, 0.87, cool),
      255 * Math.min(1, shade) * mix(0.82, 0.98, cool),
      255 * Math.min(0.99, Math.max(0, o)),
    ], i * 4);
  }
  const tex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/* --------------------------------------------------------------- scene */

const BODIES = {
  terra: { bake: GLSL.BAKE_TERRA, frag: GLSL.TERRA_FRAG, tau: [0.12, 0.2, 0.34], tint: [1.55, 0.62, 0.24], air: { h: 0.0115, top: 1.07, gain: 0.95 }, spin: 0.011, start: 2.75 },
  giant: { bake: GLSL.BAKE_GIANT, frag: GLSL.GIANT_FRAG, tau: [0.05, 0.09, 0.16], tint: [0.5, 0.78, 1], air: { h: 0.0085, top: 1.05, gain: 0.9 }, spin: 0.02, start: 0.35, ring: true },
  moon: { bake: GLSL.BAKE_MOON, frag: GLSL.MOON_FRAG, spin: 0, start: 0.6 },
};

export function worldsWebGL(canvas, hostEl, { mode = 'duo', still = false, at = 0, face = 0 } = {}) {
  const reduce = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: still });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 1);
  const small = canvas.clientWidth < 760 || window.matchMedia('(pointer: coarse)').matches;
  const FACE = face || (still ? 1536 : small ? 512 : 896);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 2, 0.1, 60);
  camera.position.set(0, 0, CAM);

  /* ----- bodies ----- */
  const frames0 = worldFrames(mode, 1.6);
  const kinds = Object.keys(frames0[0]).filter((k) => BODIES[k]);
  const ringTex = kinds.includes('giant') ? ringTexture() : null;
  const sphere = new THREE.SphereGeometry(1, 192, 128);
  const shell = new THREE.SphereGeometry(1, 96, 64);
  const bodies = {};
  for (const kind of kinds) {
    const def = BODIES[kind];
    const map = new THREE.WebGLCubeRenderTarget(FACE, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    const shared = {
      uSun: { value: new THREE.Vector3(1, 0, 0) },
      uPole: { value: new THREE.Vector3(0, 1, 0) },
      uCenter: { value: new THREE.Vector3() },
      uRadius: { value: 1 },
      uIntro: { value: 0 },
      uTau: { value: new THREE.Vector3(...(def.tau || [0, 0, 0])) },
      tRing: { value: ringTex },
      uRingSpan: { value: new THREE.Vector2(...RING) },
    };
    const group = new THREE.Group();
    const surface = new THREE.Mesh(sphere, new THREE.ShaderMaterial({
      vertexShader: GLSL.BODY_VERT,
      fragmentShader: def.frag,
      uniforms: {
        ...shared,
        tMap: { value: map.texture },
        uToBody: { value: new THREE.Matrix3() },
        uDrift: { value: 0 },
        uLights: { value: 3.4 },
        uTexel: { value: 2 / FACE },
      },
    }));
    group.add(surface);
    if (def.air) {
      const air = new THREE.Mesh(shell, new THREE.ShaderMaterial({
        vertexShader: GLSL.BODY_VERT,
        fragmentShader: GLSL.AIR_FRAG,
        uniforms: {
          ...shared,
          uTop: { value: def.air.top },
          uScaleH: { value: def.air.h },
          uTint: { value: new THREE.Vector3(...def.tint) },
          uGain: { value: def.air.gain },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      air.scale.setScalar(def.air.top * 1.002);
      air.renderOrder = 2;
      group.add(air);
    }
    if (def.ring) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(RING[0], RING[1], 256, 1), new THREE.ShaderMaterial({
        vertexShader: GLSL.BODY_VERT,
        fragmentShader: GLSL.RING_FRAG,
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }));
      ring.rotation.x = -Math.PI / 2;
      ring.renderOrder = 3;
      group.add(ring);
    }
    scene.add(group);
    bodies[kind] = { def, map, shared, group, surface, ready: false, shown: 0, spin: new THREE.Quaternion() };
  }

  /* ----- stars: power-law brightness, a real spread of colours ----- */
  const STARS = small ? 900 : 1700;
  const starPos = new Float32Array(STARS * 3);
  const starInfo = new Float32Array(STARS * 3);
  const sr = rng(1977);
  for (let i = 0; i < STARS; i += 1) {
    starPos.set([(sr() * 2 - 1) * 16, (sr() * 2 - 1) * 7, -16 - sr() * 6], i * 3);
    starInfo.set([sr() ** 7, sr(), sr()], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aStar', new THREE.BufferAttribute(starInfo, 3));
  const starMat = new THREE.ShaderMaterial({
    vertexShader: GLSL.STAR_VERT,
    fragmentShader: GLSL.STAR_FRAG,
    uniforms: { uPixel: { value: 1 }, uShift: { value: new THREE.Vector2() }, uIntro: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  /* ----- the link ----- */
  const linkU = { uTime: { value: 0 }, uPixel: { value: 1 }, uAlpha: { value: 0 }, uP: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } };
  const link = [];
  const craft = (vertexShader, lit, count, info, kind = 'Points') => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const data = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = i / (count - 1);
      data.set(info(i), i * 4);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCraft', new THREE.BufferAttribute(data, 4));
    const mesh = new THREE[kind](geo, new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: kind === 'Points' ? GLSL.CRAFT_FRAG : GLSL.LINE_FRAG,
      uniforms: { ...linkU, uCenter: lit.uCenter, uRadius: lit.uRadius, uSun: lit.uSun },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
    link.push(mesh);
  };
  if (frames0[0].link) {
    const lit = (bodies.terra || bodies.giant).shared;
    const TRAIN = 22;
    craft(GLSL.TRANSFER_LINE_VERT, lit, 160, () => [0, 0, 0, 0], 'Line');
    craft(GLSL.TRANSFER_VERT, lit, 7 * TRAIN, (i) => {
      const n = Math.floor(i / TRAIN);
      return [n / 7 + [0.02, 0.05, 0, 0.06, 0.01, 0.04, 0.03][n], i % TRAIN, 0, i % TRAIN ? 0.4 : 1];
    });
    if (bodies.terra) {
      craft(GLSL.ORBIT_VERT, lit, 12 * TRAIN, (i) => {
        const n = Math.floor(i / TRAIN);
        return [n * 0.618 % 1, i % TRAIN, n % 4, i % TRAIN ? 0.4 : 1];
      });
    }
  }

  /* ----- post ----- */
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.7, 0.9);
  composer.addPass(bloom);
  const grade = new ShaderPass(GLSL.GRADE);
  composer.addPass(grade);

  /* ----- baking, one cube face at a time ----- */
  const bakeScene = new THREE.Scene();
  const bakeCam = new THREE.Camera();
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const bakeQuad = new THREE.Mesh(tri);
  bakeQuad.frustumCulled = false;
  bakeScene.add(bakeQuad);
  const jobs = kinds.flatMap((kind) => {
    const mat = new THREE.ShaderMaterial({ vertexShader: GLSL.BAKE_VERT, fragmentShader: BODIES[kind].bake, uniforms: { uFace: { value: 0 } }, depthTest: false, depthWrite: false });
    return [0, 1, 2, 3, 4, 5].map((face) => ({ kind, face, mat }));
  });
  const bakeOne = () => {
    const job = jobs.shift();
    if (!job) return false;
    const body = bodies[job.kind];
    job.mat.uniforms.uFace.value = job.face;
    bakeQuad.material = job.mat;
    body.map.texture.generateMipmaps = job.face === 5;
    renderer.setRenderTarget(body.map, job.face);
    renderer.render(bakeScene, bakeCam);
    renderer.setRenderTarget(null);
    if (job.face === 5) {
      body.ready = true;
      job.mat.dispose();
    }
    return jobs.length > 0;
  };

  /* ----- layout ----- */
  let W = 1;
  let H = 1;
  let quality = 1;
  let frames = frames0;
  const layout = () => {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    const cap = still ? 2 : W > 1700 ? 1.25 : 1.6;
    const dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, cap) * quality);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(dpr);
    composer.setSize(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    starMat.uniforms.uPixel.value = Math.max(1, dpr);
    linkU.uPixel.value = Math.max(1, dpr);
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
  let t = 0;
  let travel = at;
  let travelTarget = at;
  let intro = reduce ? 1 : 0;
  const axisX = new THREE.Vector3(1, 0, 0);
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);
  const q1 = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();

  const place = (dt) => {
    const last = frames.length - 1;
    const at = Math.min(last, Math.max(0, travel));
    const i = Math.min(Math.floor(at), Math.max(0, last - 1));
    const k = last ? smoother(at - i) : 0;
    const from = frames[i];
    const to = frames[Math.min(i + 1, last)];
    for (const kind of kinds) {
      const b = bodies[kind];
      const f = from[kind];
      const g = to[kind];
      const r = mix(f.r, g.r, k);
      const [x, y, z] = mixAll(f.p, g.p, k);
      const tilt = mixAll(f.tilt, g.tilt, k);
      // Ease in: a slow approach rather than a pop.
      if (b.ready) b.shown = reduce ? 1 : Math.min(1, b.shown + dt / 1.8);
      const e = 1 - (1 - b.shown) ** 3;
      b.group.visible = b.ready;
      b.group.position.set(x, y, z);
      b.group.scale.setScalar(r * (0.965 + 0.035 * e));
      q1.setFromAxisAngle(axisZ, tilt[1]);
      q2.setFromAxisAngle(axisX, tilt[0]);
      b.group.quaternion.copy(q1).multiply(q2);
      b.spin.setFromAxisAngle(axisY, b.def.start + t * b.def.spin);
      b.surface.quaternion.copy(b.spin);
      b.group.updateMatrixWorld(true);
      const u = b.surface.material.uniforms;
      m4.extractRotation(b.surface.matrixWorld);
      u.uToBody.value.setFromMatrix4(m4).transpose();
      u.uDrift.value = t * 0.0042;
      b.shared.uCenter.value.copy(b.group.position);
      b.shared.uRadius.value = b.group.scale.x;
      b.shared.uSun.value.set(...mixAll(f.l, g.l, k)).normalize();
      b.shared.uPole.value.copy(axisY).applyQuaternion(b.group.quaternion);
      b.shared.uIntro.value = e;
    }
    if (from.link) {
      linkU.uTime.value = t;
      linkU.uAlpha.value = mix(from.linkA, to.linkA, k) * intro;
      linkU.uP.value.forEach((v, n) => v.set(...mixAll(from.link[n], to.link[n], k)));
    }
    camera.position.set(look.x * 0.07, look.y * 0.045, CAM);
    camera.lookAt(0, 0, 0);
    starMat.uniforms.uShift.value.set(-at * 0.05 - t * 0.0004, 0);
  };

  const step = (dt) => {
    t += dt;
    travel += (travelTarget - travel) * (1 - Math.exp(-dt * 5.5));
    look.x += (look.tx - look.x) * (1 - Math.exp(-dt * 2.6));
    look.y += (look.ty - look.y) * (1 - Math.exp(-dt * 2.6));
    if (!reduce) intro = Math.min(1, intro + dt / 1.6);
    starMat.uniforms.uIntro.value = intro;
    place(dt);
    grade.uniforms.uSeed.value = (t * 60) % 97;
    composer.render(dt);
  };

  /* ----- loop ----- */
  let raf = 0;
  let visible = true;
  let paused = false;
  let last = 0;
  let slow = 0;
  let skipped = false;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    if (jobs.length) {
      bakeOne();
      last = now;
      if (jobs.length % 2) return;
    }
    // A slowly turning planet does not need every refresh; the camera does.
    const moving = Math.abs(travelTarget - travel) > 0.0008 || Math.abs(look.tx - look.x) + Math.abs(look.ty - look.y) > 0.004 || intro < 1;
    if (!moving && !skipped) {
      skipped = true;
      return;
    }
    skipped = false;
    const gap = last ? now - last : 16.7;
    last = now;
    step(Math.min(0.05, gap / 1000));
    // Lower the resolution when the device cannot keep up.
    if (moving && !jobs.length) {
      slow = gap > 26 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 14 && quality > 0.55) {
        quality -= 0.15;
        slow = 0;
        layout();
      }
    }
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

  const settle = () => {
    while (bakeOne());
    step(0.0001);
  };

  layout();
  if (reduce) settle();

  let resizeRaf = 0;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      layout();
      if (!raf) settle();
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
      if (v && jobs.length) settle();
      sync();
    },
    setProgress(p) {
      travelTarget = p;
      if (!raf && !reduce && !jobs.length) {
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
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
      jobs.forEach((j) => j.mat.dispose());
      tri.dispose();
      Object.values(bodies).forEach((b) => b.map.dispose());
      ringTex?.dispose();
      composer.dispose();
      target.dispose();
      renderer.dispose();
    },
  };
}
