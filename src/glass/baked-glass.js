/*
 * Liquid Glass over a picture that does not move.
 *
 * A live backdrop filter re-reads and re-blurs what is behind it on every
 * frame, and Safari cannot bend it at all. When the backdrop is a wallpaper,
 * the pane can be worked out once instead: this renders each pane with a
 * WebGL2 shader into its own small canvas, and moving it afterwards costs
 * nothing. Optics: a convex squircle bezel, Snell refraction with a slight
 * spread between colours, and a rim lit from the upper left.
 */
const VERTEX = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = vec2(aPos.x, 1. - aPos.y); gl_Position = vec4(aPos * 2. - 1., 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 color;
uniform sampler2D uPicture;
uniform vec2 uScene, uOrigin, uSize;
uniform float uRadius, uBezel, uDepth, uBlur, uDensity, uTint, uLod, uVivid;
uniform vec3 uFill, uFoot;

float edge(vec2 p){
  vec2 q = abs(p) - uSize * .5 + uRadius;
  return uRadius - length(max(q, 0.)) - min(max(q.x, q.y), 0.);
}
float height(float t){ t = 1. - clamp(t, 0., 1.); return pow(1. - t * t * t * t, .25); }
vec3 at(vec2 p){
  vec2 uv = clamp(p / uScene, .002, .998);
  if (uBlur < .3) return texture(uPicture, uv).rgb;
  vec3 sum = vec3(0.);
  for (int i = 0; i < 20; i++) {
    float r = sqrt((float(i) + .5) / 20.) * uBlur * 1.7;
    float a = float(i) * 2.39996;
    sum += textureLod(uPicture, clamp((p + r * vec2(cos(a), sin(a))) / uScene, .002, .998), uLod).rgb;
  }
  return sum / 20.;
}
void main(){
  vec2 p = (vUv - .5) * uSize;
  float d = edge(p);
  float cover = clamp(d * uDensity + .5, 0., 1.);
  if (cover <= 0.) { color = vec4(0.); return; }
  vec2 e = vec2(.75, 0.);
  vec2 n = vec2(edge(p - e.xy) - edge(p + e.xy), edge(p - e.yx) - edge(p + e.yx));
  n /= max(length(n), 1e-4);

  float t = d / uBezel;
  float slope = (height(t + .02) - height(t - .02)) / .04 * uDepth / uBezel;
  vec3 normal = normalize(vec3(n * min(slope, 6.), 1.));
  float thick = uDepth * (.55 + height(t));
  vec2 bend[3];
  for (int i = 0; i < 3; i++) {
    vec3 ray = refract(vec3(0., 0., -1.), normal, 1. / (1.42 + .05 * float(i)));
    bend[i] = ray.xy / max(-ray.z, .2) * thick;
  }
  vec2 spot = uOrigin + vUv * uSize;
  vec3 c = vec3(at(spot + bend[0]).r, at(spot + bend[1]).g, at(spot + bend[2]).b);
  float grey = dot(c, vec3(.299, .587, .114));
  vec3 vivid = clamp(mix(vec3(grey), c, uVivid), 0., 1.);
  c = mix(vivid, mix(uFill, uFoot, smoothstep(0., 1., vUv.y)), uTint);

  /* Light: a key from the upper left, its echo on the far side, a thin line
     where the bezel turns over and a wider glow inside it. */
  float facing = dot(n, normalize(vec2(-.62, -.78)));
  float key = pow(max(facing, 0.), 2.6);
  float echo = pow(max(-facing, 0.), 3.) * .7;
  float line = exp(-pow((d - .7) / .62, 2.));
  float glow = exp(-d / 4.5);
  c = mix(c, min(vivid * 1.5 + .16, 1.), glow * (.16 + .5 * key + .4 * echo));
  c += line * (.07 + .9 * key + .75 * echo) * mix(vec3(1.), vivid + .35, .35);
  c *= 1. - .16 * exp(-d / 9.) * max(-facing, 0.) * (1. - line);
  color = vec4(clamp(c, 0., 1.) * cover, cover);
}`;

/* Letters cut from glass. uShape holds the letters (red) and the same letters
   softened twice (green, blue); the softened ones are read as a height field. */
const LETTERS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 color;
uniform sampler2D uPicture, uShape;
uniform vec2 uScene, uOrigin, uSize;
uniform float uDepth, uDensity, uTint;
uniform vec3 uFill;
float height(vec2 p){ vec3 s = texture(uShape, p / uSize).rgb; return s.g * .45 + s.b * .55; }
vec3 at(vec2 p){ return textureLod(uPicture, clamp(p / uScene, .002, .998), 1.2).rgb; }
void main(){
  vec2 p = vUv * uSize;
  float cover = texture(uShape, vUv).r;
  if (cover < .004) { color = vec4(0.); return; }
  vec2 e = vec2(1., 0.);
  vec2 slope = vec2(height(p + e.xy) - height(p - e.xy), height(p + e.yx) - height(p - e.yx)) * .5;
  float steep = length(slope);
  vec2 bend = slope * uDepth;
  vec2 spot = uOrigin + p;
  vec3 c = vec3(at(spot + bend * .9).r, at(spot + bend).g, at(spot + bend * 1.12).b);
  float grey = dot(c, vec3(.299, .587, .114));
  vec3 vivid = clamp(mix(vec3(grey), c, 1.5), 0., 1.);
  c = mix(vivid, uFill, uTint);
  vec2 n = steep > 1e-4 ? slope / steep : vec2(0.);
  float edge = smoothstep(.02, .1, steep);
  float facing = dot(n, normalize(vec2(.62, .78)));
  float key = pow(max(facing, 0.), 2.);
  float echo = pow(max(-facing, 0.), 3.);
  c += edge * (.1 + .75 * key + .34 * echo) * mix(vec3(1.), vivid + .3, .3);
  c *= 1. - .22 * edge * max(-facing, 0.) * (1. - echo);
  color = vec4(clamp(c, 0., 1.) * cover, cover);
}`;

const SCENE_DENSITY = 1.5;
/* An accelerated canvas would become a compositor layer of its own and push
   everything above it into further layers. This one is painted like an image. */
const PLAIN = { willReadFrequently: true };

export function createGlassBaker() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const shader = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const link = (source, names) => {
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, source));
    gl.bindAttribLocation(program, 0, 'aPos');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('Glass baker unavailable', gl.getProgramInfoLog(program));
      return null;
    }
    return { program, u: Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) };
  };
  const pane = link(FRAGMENT, ['uScene', 'uOrigin', 'uSize', 'uRadius', 'uBezel', 'uDepth', 'uBlur', 'uDensity', 'uTint', 'uLod', 'uVivid', 'uFill', 'uFoot']);
  if (!pane) return null;
  const { u } = pane;
  let letters = null;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const sheets = new Map();
  const use = (name) => {
    let sheet = sheets.get(name);
    if (sheet) { gl.bindTexture(gl.TEXTURE_2D, sheet); return; }
    sheet = gl.createTexture();
    sheets.set(name, sheet);
    gl.bindTexture(gl.TEXTURE_2D, sheet);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  };
  let scene = [1, 1];
  const print = (target) => target.getContext('2d', PLAIN).drawImage(canvas, 0, 0);
  let sceneDensity = 1;

  return {
    /** A backdrop, given as an <img> shown with object-fit: cover at width × height. */
    setScene(image, width, height, name = 'wall') {
      use(name);
      const sheet = coverSheet(image, width, height, SCENE_DENSITY);
      scene = [width, height];
      sceneDensity = SCENE_DENSITY;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    /** Draws the pane at x, y (scene pixels) into `target`. */
    draw(target, { from = 'wall', x, y, width, height, radius, bezel = 14, depth = 18, blur = 6, tint = 0.2, vivid = 1.55, fill = [1, 1, 1], foot = fill }) {
      if (gl.isContextLost() || width < 1 || height < 1) return false;
      const density = Math.min(window.devicePixelRatio || 1, 3);
      const w = Math.round(width * density);
      const h = Math.round(height * density);
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      use(sheets.has(from) ? from : 'wall');
      gl.useProgram(pane.program);
      const r = Math.min(radius, width / 2, height / 2);
      gl.uniform2f(u.uScene, ...scene);
      gl.uniform2f(u.uOrigin, x, y);
      gl.uniform2f(u.uSize, width, height);
      gl.uniform1f(u.uRadius, r);
      gl.uniform1f(u.uBezel, Math.min(bezel, Math.max(r, 4)));
      gl.uniform1f(u.uDepth, depth);
      gl.uniform1f(u.uBlur, blur);
      gl.uniform1f(u.uLod, Math.max(0, Math.log2(Math.max(1, blur * sceneDensity * 0.42))));
      gl.uniform1f(u.uDensity, density);
      gl.uniform1f(u.uTint, tint);
      gl.uniform1f(u.uVivid, vivid);
      gl.uniform3f(u.uFill, ...fill);
      gl.uniform3f(u.uFoot, ...foot);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      target.width = w;
      target.height = h;
      print(target);
      return true;
    },
    /** Draws `text` as glass letters, centred in a width × height box at x, y. */
    drawText(target, { x, y, width, height, text, font, spacing = '0px', depth = 150, tint = 0.3, fill = [1, 1, 1] }) {
      if (gl.isContextLost() || width < 1 || height < 1) return false;
      letters ||= link(LETTERS, ['uPicture', 'uShape', 'uScene', 'uOrigin', 'uSize', 'uDepth', 'uDensity', 'uTint', 'uFill']);
      if (!letters) return false;
      const density = Math.min(window.devicePixelRatio || 1, 3);
      const w = Math.round(width * density);
      const h = Math.round(height * density);
      const shape = letterShape(text, { w, h, density, font, spacing });
      letters.shape ||= gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, letters.shape);
      for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shape);
      gl.activeTexture(gl.TEXTURE0);
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      use('wall');
      gl.useProgram(letters.program);
      const v = letters.u;
      gl.uniform1i(v.uPicture, 0);
      gl.uniform1i(v.uShape, 1);
      gl.uniform2f(v.uScene, ...scene);
      gl.uniform2f(v.uOrigin, x, y);
      gl.uniform2f(v.uSize, width, height);
      gl.uniform1f(v.uDepth, depth);
      gl.uniform1f(v.uTint, tint);
      gl.uniform3f(v.uFill, ...fill);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      target.width = w;
      target.height = h;
      print(target);
      return true;
    },
    destroy() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

// Red: the letters. Green and blue: the letters softened by two amounts, done by
// shrinking and enlarging so that it works without canvas filters.
function letterShape(text, { w, h, density, font, spacing }) {
  const sheet = (sw, sh) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw)); c.height = Math.max(1, Math.round(sh)); return c; };
  const sharp = sheet(w, h);
  const ctx = sharp.getContext('2d');
  ctx.scale(density, density);
  ctx.font = font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = spacing;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  const m = ctx.measureText(text);
  ctx.fillText(text, w / density / 2 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, h / density / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  const soften = (px) => {
    let from = sharp;
    for (const step of [px * 0.35, px, px * 0.6]) {
      const to = sheet(w / (step * density), h / (step * density));
      const c = to.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(from, 0, 0, to.width, to.height);
      from = to;
    }
    return from;
  };
  const out = sheet(w, h);
  const o = out.getContext('2d');
  o.fillStyle = '#000';
  o.fillRect(0, 0, w, h);
  o.imageSmoothingQuality = 'high';
  o.globalCompositeOperation = 'lighter';
  const tinted = sheet(w, h);
  const t = tinted.getContext('2d');
  t.imageSmoothingQuality = 'high';
  for (const [picture, colour] of [[sharp, '#f00'], [soften(3), '#0f0'], [soften(7), '#00f']]) {
    t.globalCompositeOperation = 'copy';
    t.drawImage(picture, 0, 0, w, h);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = colour;
    t.fillRect(0, 0, w, h);
    o.drawImage(tinted, 0, 0);
  }
  return out;
}

/** Turns the text of `el` into glass letters. The text itself stays for readers. */
export function bakeText(baker, el, root, options = {}) {
  let x = 0;
  let y = 0;
  for (let n = el; n && n !== root; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  const label = el.querySelector(':scope > span') || el;
  const style = getComputedStyle(el);
  let canvas = el.querySelector(':scope > canvas');
  if (!canvas) { canvas = document.createElement('canvas'); el.append(canvas); }
  const done = baker.drawText(canvas, {
    x, y, width: el.offsetWidth, height: el.offsetHeight, text: label.textContent.trim(),
    font: `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`, spacing: style.letterSpacing === 'normal' ? '0px' : style.letterSpacing, ...options,
  });
  el.classList.toggle('is-baked', done);
  if (done) settle(el, canvas);
}

// A canvas is a compositor layer, and dozens of them cost frames on a phone. Once
// a pane has stopped changing, its canvas is swapped for an ordinary picture.
const prints = new WeakMap();
function settle(el, canvas) {
  const entry = prints.get(el) || {};
  prints.set(el, entry);
  clearTimeout(entry.timer);
  const turn = entry.turn = (entry.turn || 0) + 1;
  canvas.hidden = false;
  entry.timer = setTimeout(() => {
    if (!el.isConnected || !canvas.width) return;
    canvas.toBlob(async (blob) => {
      if (!blob || entry.turn !== turn) return;
      const url = URL.createObjectURL(blob);
      const picture = new Image();
      picture.src = url;
      await picture.decode().catch(() => {});
      if (entry.turn !== turn || !el.isConnected) { URL.revokeObjectURL(url); return; }
      if (!entry.print) {
        entry.print = document.createElement('os-print');
        entry.print.setAttribute('aria-hidden', 'true');
      }
      if (entry.print.parentNode !== el) canvas.before(entry.print);
      entry.print.style.backgroundImage = `url("${url}")`;
      requestAnimationFrame(() => {
        if (entry.turn === turn) { canvas.hidden = true; canvas.width = 1; canvas.height = 1; }
        if (entry.url) URL.revokeObjectURL(entry.url);
        entry.url = url;
        entry.picture = picture;
      });
    });
  }, 260);
}

/** Renders the pane behind `el`, which must not be moving. `root` is the scene. */
export function bakePane(baker, el, root, { shiftX = 0, ...options }) {
  let x = -shiftX;
  let y = 0;
  for (let n = el; n && n !== root; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  let canvas = el.querySelector(':scope > canvas');
  if (!canvas) { canvas = document.createElement('canvas'); el.prepend(canvas); }
  const done = baker.draw(canvas, { x, y, width: el.offsetWidth, height: el.offsetHeight, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 20, ...options });
  el.classList.toggle('is-baked', done);
  if (done) settle(el, canvas);
}

function coverSheet(image, width, height, density) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.max(1, Math.round(width * density));
  sheet.height = Math.max(1, Math.round(height * density));
  const scale = Math.max(sheet.width / image.naturalWidth, sheet.height / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  const ctx = sheet.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, (sheet.width - w) / 2, (sheet.height - h) / 2, w, h);
  return sheet;
}

/** The same backdrop as a small, blurred picture, for full-screen fog. `light`
    keeps enough of the picture for glass on top of it to have something to bend. */
export function fogUrl(image, width, height, light = false) {
  let sheet = coverSheet(image, width, height, 1);
  for (const side of light ? [220, 90, 48, 100, 240] : [96, 36, 20, 60, 180]) {
    const next = document.createElement('canvas');
    const scale = side / Math.max(width, height);
    next.width = Math.max(4, Math.round(width * scale));
    next.height = Math.max(4, Math.round(height * scale));
    const ctx = next.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    if (side >= 60 && !light) ctx.filter = 'saturate(1.35)';
    ctx.drawImage(sheet, 0, 0, next.width, next.height);
    sheet = next;
  }
  return sheet.toDataURL('image/jpeg', 0.9);
}
