/*
 * Renders the pictures used by the OS 27 easter eggs: a suspension bridge above
 * a sea of fog, at several times of day and framings.
 *
 *   NODE_PATH=/opt/node-tools/node_modules node scripts/render-wallpapers.mjs [name …]
 *
 * Output: public/assets/os27/<name>.webp. Needs Playwright with Chromium.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(import.meta.dirname, '..');
const outDir = process.env.OUT_DIR || path.join(root, 'public/assets/os27');
const quality = Number(process.env.QUALITY || 0.82);
const zoom = Number(process.env.ZOOM || 1);

const moods = {
  dawn: {
    sun: [0.42, 0.13, 1], sunCol: [1.0, 0.74, 0.46], glow: 0.9, night: 0,
    top: [0.13, 0.38, 0.8], mid: [0.56, 0.75, 0.97], low: [1.12, 0.84, 0.62],
    lit: [1.16, 0.97, 0.82], shade: [0.42, 0.55, 0.84], haze: [0.96, 0.84, 0.8], paint: [0.86, 0.21, 0.09],
  },
  dusk: {
    sun: [-0.5, 0.07, 1], sunCol: [1.0, 0.5, 0.22], glow: 1.15, night: 0,
    top: [0.13, 0.15, 0.36], mid: [0.55, 0.3, 0.46], low: [1.0, 0.55, 0.3],
    lit: [1.0, 0.6, 0.44], shade: [0.26, 0.2, 0.42], haze: [0.85, 0.45, 0.4], paint: [0.6, 0.12, 0.07],
  },
  night: {
    sun: [-0.36, 0.42, 1], sunCol: [0.62, 0.74, 1.0], glow: 0.3, night: 1,
    top: [0.008, 0.014, 0.04], mid: [0.026, 0.05, 0.12], low: [0.075, 0.115, 0.22],
    lit: [0.24, 0.32, 0.5], shade: [0.022, 0.036, 0.085], haze: [0.06, 0.095, 0.18], paint: [0.34, 0.075, 0.04],
  },
  noon: {
    sun: [0.8, 0.75, 0.35], sunCol: [1.0, 0.96, 0.88], glow: 0.35, night: 0,
    top: [0.12, 0.36, 0.72], mid: [0.36, 0.6, 0.86], low: [0.76, 0.87, 0.95],
    lit: [1.0, 0.99, 0.97], shade: [0.55, 0.67, 0.83], haze: [0.78, 0.86, 0.93], paint: [0.78, 0.2, 0.1],
  },
};

const views = {
  'mac-light': { mood: 'dawn', size: [2560, 1600], eye: [15, 17, -34], at: [-1, 11.5, 40], fov: 0.62 },
  'mac-dark': { mood: 'night', size: [2560, 1600], eye: [15, 17, -34], at: [-1, 11.5, 40], fov: 0.62 },
  'ios-light': { mood: 'dawn', size: [1080, 2340], eye: [12, 15.5, -46], at: [-0.6, 18.5, 20], fov: 0.72 },
  'ios-dark': { mood: 'night', sun: [-0.082, 0.15, 1], size: [1080, 2340], eye: [12, 15.5, -46], at: [-0.6, 18.5, 20], fov: 0.72 },
  'photo-1': { mood: 'dusk', size: [1200, 900], eye: [-22, 13, -20], at: [2, 11, 30], fov: 0.5 },
  'photo-2': { mood: 'noon', size: [900, 1200], eye: [0.02, 15.5, -40], at: [0, 15.5, 20], fov: 0.62 },
  'photo-3': { mood: 'dawn', size: [1200, 900], eye: [40, 26, 30], at: [0, 9, 60], fov: 0.56 },
  'photo-4': { mood: 'night', size: [1200, 900], eye: [-14, 12, 96], at: [0, 14, 128], fov: 0.5 },
  'photo-5': { mood: 'dusk', size: [900, 1200], eye: [5, 11, -14], at: [-0.4, 16, 6], fov: 0.66 },
  'photo-6': { mood: 'noon', size: [1200, 900], eye: [-60, 34, -30], at: [0, 6, 70], fov: 0.5 },
};

const shader = /* glsl */ `#version 300 es
precision highp float;
out vec4 frag;
uniform vec2 uRes, uShift;
uniform vec3 uEye, uAt, uSun, uSunCol, uTop, uMid, uLow, uLit, uShade, uHaze, uPaint;
uniform float uFov, uGlow, uNight;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
mat2 R = mat2(.8,.6,-.6,.8);
float fbm(vec2 p, int n){ float a=.5, s=0.; for(int i=0;i<9;i++){ if(i>=n) break; s+=a*noise(p); p=R*p*2.03+7.1; a*=.5; } return s; }

/* Billowing top of the fog. */
float fogTop(vec2 p, int n){
  vec2 q = p*.045 + vec2(3.7, 1.2);
  vec2 w = vec2(fbm(q*1.3 + 2.1, 4), fbm(q*1.3 + 9.4, 4)) - .5;
  float base = fbm(q + w*1.6, n);
  float puff = 1. - abs(2.*fbm(q*3.1 + w*2.4, n) - 1.);
  float h = 1.1 + 7.2*smoothstep(.18, .86, base) + 2.1*puff*puff*base*1.6;
  /* a clearing keeps the near half of the deck in view */
  h -= 2.6*exp(-pow((p.y-34.)/30., 2.) - pow(p.x/16., 2.));
  return h;
}
float box(vec3 p, vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.)) + min(max(q.x,max(q.y,q.z)),0.); }
float cableY(float z){
  if (z < 0.) { float u = (z+36.)/36.; return mix(7.2, 22.3, u*u*.55 + u*.45); }
  if (z > 128.) { float u = (164.-z)/36.; return mix(7.2, 22.3, u*u*.55 + u*.45); }
  float u = (z-64.)/64.; return 7.5 + 14.8*u*u;
}
float tower(vec3 p){
  vec3 q = vec3(abs(p.x)-1.42, p.y, p.z);
  float step1 = step(9.4,p.y)+step(13.6,p.y)+step(17.6,p.y);
  float w = .5 - .055*step1;
  float d = box(q-vec3(0,11.4,0), vec3(w*.72, 11.4, w));
  d = min(d, box(q-vec3(0,11.4,0), vec3(w*.9, 11.2, w*.5)));
  d = min(d, box(p-vec3(0,21.7,0), vec3(1.4,.72,.3)));
  d = min(d, box(p-vec3(0,17.6,0), vec3(1.4,.62,.32)));
  d = min(d, box(p-vec3(0,13.5,0), vec3(1.4,.62,.34)));
  d = min(d, box(p-vec3(0,9.5,0), vec3(1.4,.56,.36)));
  d = min(d, box(q-vec3(0,22.9,0), vec3(w*.95,.16,w*1.1)));
  return d;
}
float bridge(vec3 p, float px){
  float d = min(tower(p), tower(p-vec3(0,0,128.)));
  vec3 q = p-vec3(0,6.7,64.);
  d = min(d, box(q, vec3(1.36,.1,140.)));
  /* stiffening truss */
  float side = abs(abs(p.x)-1.36);
  float chord = min(abs(p.y-6.68), abs(p.y-5.98));
  d = min(d, max(length(vec2(side, chord))-.075, abs(q.z)-140.));
  float tz = mod(p.z, 1.)-.5;
  float diag = abs((p.y-6.33) - (abs(tz)*1.4-.35))*.58;
  d = min(d, max(max(length(vec2(side, diag))-.045, abs(p.y-6.33)-.38), abs(q.z)-140.));
  d = min(d, max(length(vec2(side, p.y-7.12))-.03, abs(q.z)-140.));
  float cy = cableY(p.z);
  d = min(d, max(length(vec2(abs(p.x)-1.42, (p.y-cy)*.94))-max(.11, px*.55), abs(q.z)-100.));
  float hz = mod(p.z, 1.52)-.76;
  d = min(d, max(max(length(vec2(abs(p.x)-1.42, hz))-max(.022, px*.36), p.y-cy), max(6.9-p.y, abs(q.z)-98.)));
  /* lamp posts */
  float lz = mod(p.z, 4.56)-2.28;
  d = min(d, max(length(vec2(abs(p.x)-1.2, lz))-max(.02, px*.3), max(abs(p.y-7.3)-.6, abs(q.z)-140.)));
  return d;
}
vec3 sky(vec3 rd, vec3 sun){
  float y = max(rd.y, 0.);
  vec3 c = mix(uLow, uMid, smoothstep(0., .22, y));
  c = mix(c, uTop, smoothstep(.12, .75, y));
  float s = max(dot(rd, sun), 0.);
  c += uSunCol*uGlow*(.32*pow(s, 6.) + .42*pow(s, 34.) + .6*pow(s, 260.)*(1.-uNight));
  vec2 cp = rd.xz/(rd.y+.16);
  float cir = fbm(cp*vec2(.8,2.4)+vec2(1.3,4.), 7);
  cir = smoothstep(.5, .86, cir)*smoothstep(.02, .3, rd.y);
  c = mix(c, mix(uMid, uLit, .55+.45*pow(s,3.)), cir*mix(.5,.09,uNight));
  if (uNight > .5) {
    vec2 g = vec2(atan(rd.x, rd.z), rd.y)*150.; vec2 id = floor(g);
    float h = hash(id); vec2 o = vec2(hash(id+3.1), hash(id+8.7))*.7+.15;
    float st = smoothstep(.985, 1., h)*exp(-60.*dot(fract(g)-o, fract(g)-o));
    c += vec3(.8,.88,1.)*st*1.3*smoothstep(.04,.3,rd.y);
    float m = dot(rd, sun); float disc = smoothstep(.99935,.99945,m);
    vec2 mq = (rd.xy-sun.xy)*42.;
    c = mix(c, vec3(.93,.95,1.)*(.8+.28*fbm(mq*1.8+4.,5)), disc);
    c += vec3(.3,.42,.7)*.35*pow(max(m,0.), 900.);
  }
  /* headlands */
  float az = atan(rd.x, rd.z);
  for (int i=0;i<4;i++){
    float k = float(i);
    float r = .098-.021*k + (.062-.008*k)*(fbm(vec2(az*(2.2+k*1.5)+k*13.7+4.2, k), 7)-.42)*1.5;
    r *= smoothstep(-1.5, .1, az + .25*k)*.35+.75;
    float aa = 1.2/uRes.y;
    vec3 hc = mix(uHaze, uShade*.72, .24+.19*k);
    hc = mix(hc, uHaze, .55*smoothstep(r, r-.09, rd.y));
    c = mix(c, hc + uSunCol*.05*pow(s,4.), smoothstep(r+aa, r-aa, rd.y));
  }
  return c;
}
float fogMarch(vec3 ro, vec3 rd, float tmax){
  if (rd.y > .04) return tmax;
  float t = max((13.-ro.y)/min(rd.y,-1e-4), 0.); if (ro.y < 13.) t = 0.;
  float dt = .5;
  for (int i=0;i<230;i++){
    vec3 p = ro+rd*t; float h = p.y-fogTop(p.xz, 6);
    if (h < .015*t*.05+.01) break;
    t += max(h*.42, .05+t*.0012); if (t > tmax) return tmax;
  }
  return t;
}
vec3 shadeFog(vec3 p, vec3 rd, vec3 sun, float t){
  float e = .10+t*.0035;
  float h = fogTop(p.xz, 9);
  vec3 n = normalize(vec3(h-fogTop(p.xz+vec2(e,0),9), e*1.25, h-fogTop(p.xz+vec2(0,e),9)));
  float occ = 0.; vec2 sd = normalize(sun.xz);
  for (int i=1;i<9;i++){ float k=float(i)*1.1; occ += clamp((fogTop(p.xz+sd*k,5)-(h+k*max(sun.y,.12)*1.1))*.22, 0., .34); }
  float dif = clamp(dot(n, normalize(sun+vec3(0,.28,0)))*.62+.36, 0., 1.)*(1.-clamp(occ,0.,.78));
  float s = max(dot(rd, sun), 0.);
  vec3 c = mix(uShade, uLit, dif);
  c *= .72+.4*smoothstep(1.,9.5,h);
  c += uSunCol*uGlow*.36*pow(s, 5.)*(1.-.5*dif)*(.35+.65*(1.-clamp(occ,0.,1.)));
  return c;
}
void main(){
  vec2 uv = (gl_FragCoord.xy+uShift-.5*uRes)/uRes.y;
  vec3 f = normalize(uAt-uEye), r = normalize(cross(vec3(0,1,0), f)), u = cross(f, r);
  vec3 rd = normalize(f + (uv.x*r+uv.y*u)*2.*tan(uFov*.5));
  vec3 ro = uEye, sun = normalize(uSun);
  vec3 col = sky(rd, sun);
  float FAR = 620., px = 2.*tan(uFov*.5)/uRes.y;
  /* bridge */
  float t = 0., hit = 0.;
  for (int i=0;i<210;i++){
    vec3 p = ro+rd*t; float d = bridge(p, px*t);
    if (d < px*t*.32+.0006) { hit = 1.; break; }
    t += d*.86; if (t > 330.) break;
  }
  float tb = hit > .5 ? t : FAR;
  float tf = fogMarch(ro, rd, FAR);
  if (hit > .5) {
    vec3 p = ro+rd*tb; vec2 e = vec2(.012+px*tb*.4, 0.);
    float d0 = bridge(p, px*tb);
    vec3 n = normalize(vec3(bridge(p+e.xyy,px*tb)-d0, bridge(p+e.yxy,px*tb)-d0, bridge(p+e.yyx,px*tb)-d0));
    float dif = max(dot(n, sun), 0.);
    vec3 amb = mix(uShade, uTop+.12*uLit, .5+.5*n.y);
    vec3 c = uPaint*(dif*uSunCol*1.55 + amb*1.15);
    c += uPaint*uSunCol*.7*pow(1.-max(dot(n,-rd),0.), 3.)*uGlow;
    if (uNight > .5) {
      /* floodlights on the towers, sodium lamps on the deck */
      float tw = min(length(p.xz), length(p.xz-vec2(0,128.)));
      float up = exp(-max(p.y-7.,0.)*.12);
      c += uPaint*vec3(1.,.62,.36)*(2.7*up)*smoothstep(3.,1.,tw)*step(6.6,p.y);
      float lz = mod(p.z,4.56)-2.28;
      c += vec3(1.,.66,.3)*.55*exp(-1.8*(lz*lz+pow(p.y-6.8,2.)));
    }
    float hz = 1.-exp(-tb*.0052);
    vec3 hc = mix(uHaze, uLow, .5) + uSunCol*uGlow*.25*pow(max(dot(rd,sun),0.),6.);
    col = mix(c, hc, hz);
    /* fade into the fog instead of cutting through it */
    float depth = fogTop(p.xz,7) - p.y;
    vec3 fc = shadeFog(vec3(p.x, p.y, p.z), rd, sun, tb);
    col = mix(col, mix(fc, uHaze, hz*.8), smoothstep(-1.5, .9, depth));
  }
  if (tf < tb && tf < FAR) {
    vec3 p = ro+rd*tf; vec3 c = shadeFog(p, rd, sun, tf);
    float hz = 1.-exp(-tf*.0062);
    vec3 hc = mix(uHaze, uLow, .55) + uSunCol*uGlow*.28*pow(max(dot(rd,sun),0.),6.);
    c = mix(c, hc, hz);
    if (uNight > .5) {
      float near = exp(-abs(p.x)*.16)*smoothstep(-60.,0.,p.z)*smoothstep(200.,120.,p.z);
      c += vec3(1.,.55,.26)*.15*near;
      float tw = min(length(p.xz), length(p.xz-vec2(0,128.)));
      c += vec3(1.,.45,.24)*.3*exp(-tw*.18);
    }
    float a = hit > .5 ? smoothstep(0., 5., tb-tf) : 1.;
    col = mix(col, c, a);
  }
  if (uNight > .5) {
    /* glow of the lamps, added on top so the row reads from afar */
    for (int i=-14;i<40;i++) for (int s=0;s<2;s++) {
      vec3 L = vec3(s==0?-1.2:1.2, 7.92, float(i)*4.56+2.28);
      vec3 v = L-ro; float z = dot(v, f); if (z < 1.) continue;
      vec2 q = vec2(dot(v,r), dot(v,u))/z/(2.*tan(uFov*.5));
      float dd = length(uv-q), hid = smoothstep(-.4,.9,fogTop(L.xz,5)-L.y);
      float vis = (tf < length(v)-1.) ? .1 : 1.;
      col += vec3(1.,.68,.34)*vis*(1.-.85*hid)*(.0000085/(dd*dd+.0000045)*min(1., 34./z)+.0018/(dd+.012)*min(1.,16./z)*.16);
    }
    for (int s=0;s<2;s++) for (int k=0;k<2;k++) {
      vec3 L = vec3(k==0?-1.42:1.42, 23.4, float(s)*128.); vec3 v=L-ro; float z=dot(v,f); if (z<1.) continue;
      vec2 q = vec2(dot(v,r), dot(v,u))/z/(2.*tan(uFov*.5)); float dd=length(uv-q);
      col += vec3(1.,.16,.1)*(.000012/(dd*dd+.000006)*min(1.,40./z)+.0009/(dd+.01)*.3);
    }
  }
  col = max(col, 0.);
  col = col*(1.+col*.12)/(1.+col*.34);
  col = pow(col, vec3(1.02));
  float grey = dot(col, vec3(.2126,.7152,.0722)); col = max(mix(vec3(grey), col, 1.12), 0.);
  vec2 v = gl_FragCoord.xy/uRes-.5; col *= 1.-.28*dot(v,v);
  col += (hash(gl_FragCoord.xy+uShift*91.)-.5)/255.*1.6;
  frag = vec4(col, 1.);
}`;

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(views);
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto('about:blank');
for (const name of names) {
  const view = views[name];
  const started = Date.now();
  const url = await page.evaluate(async ({ shader, view, mood, samples, quality, zoom }) => {
    const [W, H] = view.size.map((n) => Math.round(n * zoom));
    const gl = document.createElement('canvas').getContext('webgl2', { preserveDrawingBuffer: true });
    gl.canvas.width = W; gl.canvas.height = H;
    const make = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const program = gl.createProgram();
    gl.attachShader(program, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'));
    gl.attachShader(program, make(gl.FRAGMENT_SHADER, shader));
    gl.linkProgram(program); gl.useProgram(program); gl.viewport(0, 0, W, H);
    const set = (key, value) => {
      const at = gl.getUniformLocation(program, key);
      if (typeof value === 'number') gl.uniform1f(at, value);
      else gl[`uniform${value.length}fv`](at, value);
    };
    set('uRes', [W, H]); set('uEye', view.eye); set('uAt', view.at); set('uFov', view.fov);
    set('uSun', view.sun || mood.sun); set('uSunCol', mood.sunCol); set('uGlow', mood.glow); set('uNight', mood.night);
    set('uTop', mood.top); set('uMid', mood.mid); set('uLow', mood.low); set('uLit', mood.lit);
    set('uShade', mood.shade); set('uHaze', mood.haze); set('uPaint', mood.paint);
    const out = new OffscreenCanvas(W, H); const ctx = out.getContext('2d');
    const shifts = samples === 1 ? [[0, 0]] : [[-0.125, -0.375], [0.375, -0.125], [0.125, 0.375], [-0.375, 0.125]];
    gl.enable(gl.SCISSOR_TEST);
    for (let i = 0; i < shifts.length; i += 1) {
      set('uShift', shifts[i]);
      for (let y = 0; y < H; y += 160) { gl.scissor(0, y, W, 160); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); await new Promise((r) => setTimeout(r)); }
      ctx.globalAlpha = 1 / (i + 1); ctx.drawImage(gl.canvas, 0, 0);
    }
    const blob = await out.convertToBlob({ type: 'image/webp', quality });
    return new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
  }, { shader, view, mood: moods[view.mood], samples: Number(process.env.SAMPLES || 4), quality, zoom });
  const file = path.join(outDir, `${name}.webp`);
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log(name, `${Math.round(fs.statSync(file).size / 1024)} KB`, `${((Date.now() - started) / 1000).toFixed(1)} s`);
}
await browser.close();
