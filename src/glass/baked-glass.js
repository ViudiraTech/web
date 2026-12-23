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
uniform float uRadius, uBezel, uDepth, uBlur, uDensity, uTint, uLod;
uniform vec3 uFill;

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
  vec3 vivid = clamp(mix(vec3(grey), c, 1.55), 0., 1.);
  c = mix(vivid, uFill, uTint);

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

const SCENE_DENSITY = 1.5;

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
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Glass baker unavailable', gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const slot = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(slot);
  gl.vertexAttribPointer(slot, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['uScene', 'uOrigin', 'uSize', 'uRadius', 'uBezel', 'uDepth', 'uBlur', 'uDensity', 'uTint', 'uLod', 'uFill'].map((name) => [name, gl.getUniformLocation(program, name)]));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  let scene = [1, 1];
  let sceneDensity = 1;

  return {
    /** The backdrop, given as an <img> shown with object-fit: cover at width × height. */
    setScene(image, width, height) {
      const sheet = coverSheet(image, width, height, SCENE_DENSITY);
      scene = [width, height];
      sceneDensity = SCENE_DENSITY;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    /** Draws the pane at x, y (scene pixels) into `target`. */
    draw(target, { x, y, width, height, radius, bezel = 14, depth = 18, blur = 6, tint = 0.2, fill = [1, 1, 1] }) {
      if (gl.isContextLost() || width < 1 || height < 1) return false;
      const density = Math.min(window.devicePixelRatio || 1, 3);
      const w = Math.round(width * density);
      const h = Math.round(height * density);
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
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
      gl.uniform3f(u.uFill, ...fill);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      target.width = w;
      target.height = h;
      target.getContext('2d').drawImage(canvas, 0, 0);
      return true;
    },
    destroy() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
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

/** The same backdrop as a small, heavily blurred picture, for full-screen fog. */
export function fogUrl(image, width, height) {
  let sheet = coverSheet(image, width, height, 1);
  for (const side of [96, 36, 20, 60, 180]) {
    const next = document.createElement('canvas');
    const scale = side / Math.max(width, height);
    next.width = Math.max(4, Math.round(width * scale));
    next.height = Math.max(4, Math.round(height * scale));
    const ctx = next.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    if (side >= 60) ctx.filter = 'saturate(1.35)';
    ctx.drawImage(sheet, 0, 0, next.width, next.height);
    sheet = next;
  }
  return sheet.toDataURL('image/jpeg', 0.9);
}
