// Stars that give way to a finger or a cursor.
//
// A coarse sheet of springs covers the picture. The pointer pushes and drags
// the sheet, neighbours pull on each other so the disturbance travels outward
// as a ripple, and every particle shader reads its own offset from the result.
// This is the touch-texture technique (one small texture, any number of
// particles) with a spring in place of a fading trail, so the stars swing back.

import * as THREE from 'three';

const COLS = 56;
const STIFF = 42; // pull back to rest, 1/s²
const DAMP = 6.2; // loss, 1/s; under-damped: one soft overshoot
const SPREAD = 105; // pull between neighbours, 1/s²
const REACH = 0.24; // radius of the push, in half heights of the picture
const PUSH = 0.15; // how far a resting finger holds the stars off
const LIMIT = 0.34;

// `seed` turns and scales the push a little per particle: a crowd scatters
// instead of moving like a printed sheet. Returns how strongly it was moved.
export const STIR_GLSL = /* glsl */ `
uniform sampler2D tStir;uniform float uStirAspect;
float stir(inout vec4 pos,float seed,float gain){
  vec2 q=pos.xy/max(pos.w,1e-3)*0.5+0.5;
  if(q.x<0.0||q.x>1.0||q.y<0.0||q.y>1.0)return 0.0;
  vec2 f=texture2D(tStir,q).xy;
  float a=(seed-0.5)*1.7;float c=cos(a);float s=sin(a);
  f=vec2(c*f.x-s*f.y,s*f.x+c*f.y)*(0.45+seed)*gain;
  pos.xy+=vec2(f.x/uStirAspect,f.y)*pos.w;
  return min(length(f)*7.0,1.0);
}`;

export function createStir(canvas, host, { enabled = true } = {}) {
  const uniforms = { tStir: { value: null }, uStirAspect: { value: 1 } };
  let cols = 1;
  let rows = 1;
  let data = new Uint16Array(4);
  let ox = null;
  let oy = null;
  let vx = null;
  let vy = null;
  let aspect = 1;
  let size = 1; // smaller on a tall phone, where the planets are smaller too
  let texture = null;
  const makeTexture = () => {
    texture?.dispose();
    texture = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.HalfFloatType);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    uniforms.tStir.value = texture;
  };
  const resize = (width, height) => {
    aspect = Math.max(0.2, width / Math.max(1, height));
    uniforms.uStirAspect.value = aspect;
    size = Math.min(1, 0.5 + aspect * 0.5);
    if (!enabled) {
      if (!texture) makeTexture();
      return;
    }
    // Square cells, whatever the shape of the picture.
    cols = aspect > 1 ? COLS : Math.max(16, Math.round(COLS * aspect));
    rows = aspect > 1 ? Math.max(16, Math.round(COLS / aspect)) : COLS;
    data = new Uint16Array(cols * rows * 4);
    [ox, oy, vx, vy] = [0, 1, 2, 3].map(() => new Float32Array(cols * rows));
    makeTexture();
  };

  // x runs from -aspect to aspect, y from -1 to 1, up.
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, on: 0, inside: false, burst: 0 };
  const place = (clientX, clientY, fresh) => {
    const r = canvas.getBoundingClientRect();
    const x = (clientX - r.left) / r.width;
    const y = (clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) {
      pointer.inside = false;
      return;
    }
    pointer.tx = (x * 2 - 1) * aspect;
    pointer.ty = 1 - y * 2;
    if (fresh || !pointer.inside) {
      pointer.x = pointer.tx;
      pointer.y = pointer.ty;
    }
    pointer.inside = true;
  };
  // Touch events keep arriving while the page scrolls under the finger;
  // pointer events stop there. So: touch for fingers, pointer for the rest.
  const onPointer = (e) => {
    if (e.pointerType === 'touch') return;
    place(e.clientX, e.clientY, false);
    if (e.type === 'pointerdown') pointer.burst = 1;
  };
  const onTouch = (e) => {
    const t = e.touches[0];
    if (!t) return;
    place(t.clientX, t.clientY, e.type === 'touchstart');
    if (e.type === 'touchstart') pointer.burst = 1;
  };
  const onLeave = () => {
    pointer.inside = false;
  };
  const passive = { passive: true };
  const events = [['pointermove', onPointer], ['pointerdown', onPointer], ['pointerleave', onLeave], ['touchstart', onTouch], ['touchmove', onTouch], ['touchend', onLeave], ['touchcancel', onLeave]];
  if (enabled) for (const [name, fn] of events) host.addEventListener(name, fn, passive);

  let awake = false;
  const simulate = (dt) => {
    const h = 2 / rows;
    const cell = (2 * aspect) / cols;
    const push = STIFF * PUSH * size * (pointer.on + pointer.burst * 2.6);
    const drag = 11 * size * pointer.on;
    const reach2 = (REACH * size) ** 2;
    let energy = 0;
    for (let j = 0, i = 0; j < rows; j += 1) {
      const y = -1 + (j + 0.5) * h;
      const up = j < rows - 1 ? cols : 0;
      const down = j > 0 ? -cols : 0;
      for (let k = 0; k < cols; k += 1, i += 1) {
        const left = k > 0 ? -1 : 0;
        const right = k < cols - 1 ? 1 : 0;
        let fx = -STIFF * ox[i] - DAMP * vx[i] + SPREAD * (ox[i + left] + ox[i + right] + ox[i + up] + ox[i + down] - 4 * ox[i]);
        let fy = -STIFF * oy[i] - DAMP * vy[i] + SPREAD * (oy[i + left] + oy[i + right] + oy[i + up] + oy[i + down] - 4 * oy[i]);
        const dx = -aspect + (k + 0.5) * cell - pointer.x;
        const dy = y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < reach2 * 4) {
          const m = Math.exp(-d2 / (reach2 * 0.55));
          const d = Math.sqrt(d2) + 0.03;
          fx += ((dx / d) * push * 2.2 - (dy / d) * push * 0.55 + pointer.vx * drag) * m;
          fy += ((dy / d) * push * 2.2 + (dx / d) * push * 0.55 + pointer.vy * drag) * m;
        }
        vx[i] += fx * dt;
        vy[i] += fy * dt;
        energy += Math.abs(vx[i]) + Math.abs(ox[i]);
      }
    }
    for (let i = 0; i < ox.length; i += 1) {
      ox[i] = Math.min(LIMIT, Math.max(-LIMIT, ox[i] + vx[i] * dt));
      oy[i] = Math.min(LIMIT, Math.max(-LIMIT, oy[i] + vy[i] * dt));
    }
    return energy / ox.length;
  };

  return {
    uniforms,
    resize,
    /** Call once per frame. Costs nothing while the stars are at rest. */
    update(dt) {
      if (!enabled || !ox || dt <= 0) return;
      const k = 1 - Math.exp(-dt * 16);
      const px = pointer.x;
      const py = pointer.y;
      pointer.x += (pointer.tx - pointer.x) * k;
      pointer.y += (pointer.ty - pointer.y) * k;
      pointer.on += ((pointer.inside ? 1 : 0) - pointer.on) * (1 - Math.exp(-dt * 9));
      if (!pointer.inside && pointer.on < 0.002) pointer.on = 0;
      pointer.vx = Math.max(-4, Math.min(4, (pointer.x - px) / Math.max(dt, 1e-3)));
      pointer.vy = Math.max(-4, Math.min(4, (pointer.y - py) / Math.max(dt, 1e-3)));
      if (!awake && !pointer.on && pointer.burst < 0.01) return;
      const steps = Math.max(1, Math.ceil(dt / 0.0125));
      let energy = 0;
      for (let i = 0; i < steps; i += 1) energy = simulate(dt / steps);
      pointer.burst *= Math.exp(-dt * 11);
      awake = energy > 2e-5 || pointer.on > 0;
      const half = THREE.DataUtils.toHalfFloat;
      for (let i = 0; i < ox.length; i += 1) {
        data[i * 4] = awake ? half(ox[i]) : 0;
        data[i * 4 + 1] = awake ? half(oy[i]) : 0;
      }
      if (!awake) for (const a of [ox, oy, vx, vy]) a.fill(0);
      texture.needsUpdate = true;
    },
    destroy() {
      if (enabled) for (const [name, fn] of events) host.removeEventListener(name, fn, passive);
      texture?.dispose();
    },
  };
}
