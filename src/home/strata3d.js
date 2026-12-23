// Homepage stage 「系统栈」: four glass strata — firmware, kernel, language,
// tools — pierced by one beam of light, the first instruction on its way up.
// Scroll progress (0..1) drives the camera from a wide view into each layer.
//
// Everything is procedural: etched CanvasTextures for the plates, instanced
// boxes with shader-drawn edges for the relief, additive points for the signal.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { STIR_GLSL, createStir } from './stir.js';

const GAP = 1.5;
const HALF = 1.7;
const PLATE_COLORS = ['#ff9d4d', '#ffd98a', '#bcd6ff', '#7fb0ff'];

/* ------------------------------------------------------------------ GLSL */

const PLATE_VERT = /* glsl */ `
varying vec2 vUv;varying vec3 vP;varying vec3 vW;
void main(){vUv=uv;vP=position;vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

// Smoked glass plate: a faint body, the etched drawing, a bright rim and a
// ring of light spreading from the beam each time the signal arrives.
const PLATE_FRAG = /* glsl */ `
uniform sampler2D tEtch;uniform vec3 cTint;uniform float uTime;uniform float uFocus;uniform float uPhase;uniform float uIntro;
varying vec2 vUv;varying vec3 vP;varying vec3 vW;
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;}
void main(){
  vec2 p=(vUv*2.0-1.0)*${HALF.toFixed(2)};
  float d=box(p,vec2(${HALF.toFixed(2)}),0.16);
  if(d>0.0)discard;
  float aa=fwidth(d)+0.002;
  float rim=1.0-smoothstep(0.008,0.008+aa*1.5,-d);
  float glow=exp(d*9.0);
  vec4 e=texture2D(tEtch,vUv);
  float r=length(p);
  float t=fract(uTime*0.16-uPhase);
  float front=t*3.4;
  float k=(r-front)*3.2;
  float ring=exp(-k*k)*(1.0-t);
  float near=exp(-r*1.5);
  float etch=e.r*(0.12+0.55*ring+0.8*near)*(0.35+0.75*uFocus);
  vec3 body=vec3(0.006,0.007,0.010)+cTint*(0.006+0.13*near*near+0.018*glow);
  float side=0.55+0.45*sin(atan(p.y,p.x)*2.0+0.9);
  vec3 c=body+cTint*etch*0.95+mix(cTint,vec3(1.0),0.3)*rim*(0.14+0.4*uFocus)*side+cTint*ring*0.035;
  float a=clamp(0.5+0.2*glow+rim+etch,0.0,1.0);
  gl_FragColor=vec4(min(c,vec3(4.0))*uIntro,a*mix(0.55,1.0,uFocus)*uIntro);
}`;

const BLOCK_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;uniform float uWave;
varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vL;varying vec3 vScale;varying float vH;varying float vR;varying float vSeed;
void main(){
  vUv=uv;vSeed=aSeed.x;
  vec3 s=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  vec3 origin=instanceMatrix[3].xyz;
  float r=length(origin.xz);
  float lift=1.0;
  if(uWave>0.5){float s1=0.5+0.5*sin(r*3.4-uTime*1.05+aSeed.x*1.6);lift=0.28+0.72*s1*s1*(0.5+aSeed.y);}
  vec3 p=position;p.y=(p.y+0.5)*lift;
  s.y*=lift;vScale=s;vH=p.y;vR=r;
  vec4 w=modelMatrix*instanceMatrix*vec4(p,1.0);
  vN=normalize(mat3(modelMatrix)*normal);
  vV=normalize(cameraPosition-w.xyz);
  vL=vec3(0.0,modelMatrix[3].y+0.42,0.0)-w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

// Dark glass boxes; every edge is drawn in the shader so it stays hairline
// thin at any distance.
const BLOCK_FRAG = /* glsl */ `
uniform vec3 cTint;uniform float uFocus;uniform float uIntro;uniform float uTime;uniform float uPhase;uniform float uLines;
varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vL;varying vec3 vScale;varying float vH;varying float vR;varying float vSeed;
void main(){
  vec3 an=abs(vN);
  vec2 dim=an.y>0.5?vScale.xz:(an.x>0.5?vScale.zy:vScale.xy);
  // On a face seen edge-on, multisampling evaluates vUv outside 0..1. Unclamped,
  // exp() below then returns an enormous number and bloom floods the screen.
  vec2 uv=clamp(vUv,0.0,1.0);
  vec2 q=min(uv,1.0-uv)*dim;
  float d=min(q.x,q.y);
  float w=fwidth(d);
  float edge=1.0-smoothstep(w*0.4,w*1.5+0.002,d);
  float soft=exp(-d*26.0);
  float top=step(0.5,vN.y);
  float fres=pow(max(1.0-abs(dot(normalize(vN),normalize(vV))),0.0),3.0);
  float t=fract(uTime*0.16-uPhase);
  float k=(vR-t*3.4)*2.6;
  float ring=exp(-k*k)*(1.0-t);
  // The beam is the light source: faces turned to it glow, the rest is smoke.
  vec3 N=normalize(vN);vec3 V=normalize(vV);vec3 L=normalize(vL);
  float fall=1.0/(0.35+dot(vL,vL)*1.5);
  float diff=max(dot(N,L),0.0)*fall;
  float gloss=pow(max(dot(reflect(-L,N),V),0.0),28.0)*fall;
  float sky=0.5+0.5*dot(N,normalize(vec3(-0.35,0.8,0.5)));
  vec3 base=vec3(0.010,0.012,0.016)+cTint*(0.012+0.035*sky*sky+0.34*diff)+mix(cTint,vec3(1.0),0.5)*gloss*0.7;
  float text=0.0;
  if(uLines>0.5&&an.z>0.5){
    vec2 g=vec2(uv.x,1.0-uv.y);
    float row=floor(g.y*15.0);
    float len=0.24+0.62*fract(sin(row*91.7+vSeed*37.0)*4375.5);
    float ind=0.08+0.07*floor(3.0*fract(sin(row*17.3+vSeed*11.0)*913.3));
    float on=step(0.35,fract(g.y*15.0))*step(fract(g.y*15.0),0.62);
    float typed=step(row,mod(uTime*2.4+vSeed*9.0,22.0));
    text=on*step(ind,g.x)*step(g.x,min(ind+len,0.92))*step(1.5,row)*step(row,13.0)*typed;
    text+=step(abs(g.y-0.085),0.004);
  }
  vec3 c=base+cTint*(edge*(0.10+0.16*uFocus+0.55*fall)+soft*0.02+fres*0.07+ring*(0.16*top+0.30*edge)+text*0.5);
  gl_FragColor=vec4(min(c,vec3(4.0))*uIntro*(0.3+0.7*uFocus),0.94*uIntro);
}`;

const BEAM_VERT = /* glsl */ `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const BEAM_FRAG = /* glsl */ `
uniform float uTime;uniform float uIntro;uniform vec3 cLow;uniform vec3 cHigh;varying vec2 vUv;
void main(){
  float x=abs(vUv.x*2.0-1.0);
  float reach=smoothstep(vUv.y-0.04,vUv.y+0.04,uIntro*1.1);
  float pulse=0.8+0.2*sin(vUv.y*34.0-uTime*3.2);
  float core=exp(-x*x*9000.0)*1.7;
  float halo=exp(-x*x*260.0)*0.16+exp(-x*9.0)*0.05;
  float fade=smoothstep(0.0,0.16,vUv.y)*(1.0-smoothstep(0.66,1.0,vUv.y));
  vec3 c=mix(cLow,cHigh,smoothstep(0.15,0.8,vUv.y));
  gl_FragColor=vec4(mix(c,vec3(1.0),clamp(core*0.5,0.0,0.85)),(core*pulse+halo)*fade*reach);
}`;

// Signal particles: up the beam, out along a layer, then gone.
const SPARK_VERT = /* glsl */ `
attribute vec4 aSeed;uniform float uTime;uniform float uPixelRatio;uniform float uIntro;uniform vec3 uC[4];
varying float vA;varying vec3 vC;
${STIR_GLSL}
void main(){
  float layer=floor(aSeed.x*4.0);
  float t=fract(uTime*(0.05+aSeed.y*0.05)+aSeed.z);
  float rise=smoothstep(0.0,0.45,t);
  float out_=smoothstep(0.42,1.0,t);
  float y=mix(-1.6,layer*${GAP.toFixed(2)}+0.05,rise);
  float ang=aSeed.w*6.28318;
  float quad=floor(aSeed.w*8.0)*0.785398;
  float a=mix(ang,quad,0.85);
  float rad=out_*(0.8+aSeed.y*1.5);
  vec3 p=vec3(cos(a)*rad,y+0.02*sin(uTime*2.0+aSeed.z*30.0),sin(a)*rad);
  p.xz+=(1.0-out_)*0.035*vec2(sin(aSeed.z*90.0+uTime*3.0),cos(aSeed.z*70.0+uTime*3.0));
  vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;
  float moved=stir(gl_Position,aSeed.z,1.2);
  vA=smoothstep(0.0,0.08,t)*(1.0-smoothstep(0.82,1.0,t))*uIntro*(1.0+moved*0.8);
  int i=int(layer);vC=i==0?uC[0]:i==1?uC[1]:i==2?uC[2]:uC[3];
  vC=mix(vC,vec3(1.0),0.35*(1.0-out_));
  gl_PointSize=mix(1.6,4.2,aSeed.y)*uPixelRatio*(7.0/max(-mv.z,0.5))*(1.0+moved*0.4);
}`;
const SPARK_FRAG = /* glsl */ `
varying float vA;varying vec3 vC;
void main(){vec2 c=gl_PointCoord*2.0-1.0;float r2=dot(c,c);if(r2>1.0)discard;gl_FragColor=vec4(vC*1.3,(exp(-r2*9.0)+exp(-r2*2.5)*0.22)*vA);}`;

const DUST_VERT = /* glsl */ `
attribute float aSeed;uniform float uTime;uniform float uPixelRatio;varying float vA;
${STIR_GLSL}
void main(){vec3 p=position;p.y+=mod(uTime*0.03*(0.5+aSeed)+aSeed*9.0,9.0)-4.5;
  vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;
  float moved=stir(gl_Position,fract(aSeed*3.3),1.2);
  vA=(0.1+0.3*fract(aSeed*7.7)+moved*0.5)*smoothstep(0.4,2.5,-mv.z);
  gl_PointSize=mix(1.2,3.0,fract(aSeed*5.1))*uPixelRatio*(6.0/max(-mv.z,0.8));}`;
const DUST_FRAG = /* glsl */ `varying float vA;void main(){vec2 c=gl_PointCoord*2.0-1.0;float r2=dot(c,c);if(r2>1.0)discard;gl_FragColor=vec4(0.82,0.88,1.0,exp(-r2*4.0)*vA);}`;

/* ---------------------------------------------------------- etched plates */

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function etch(draw) {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  draw(g, S);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}
const mono = (g, px, weight = 500) => {
  g.font = `${weight} ${px}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
};

// Firmware: traces fan out from the socket in 90°/45° runs; the reset vector
// (F000:FFF0, a far jump) is printed along one edge.
function etchFirmware(g, S) {
  const r = rng(7);
  const m = S / 2;
  g.lineWidth = 2.4;
  for (let side = 0; side < 4; side += 1) {
    g.save();
    g.translate(m, m);
    g.rotate((side * Math.PI) / 2);
    for (let i = -9; i <= 9; i += 1) {
      const x = i * 13;
      const reach = 170 + r() * 250;
      const jog = i * (9 + r() * 12);
      g.globalAlpha = 0.45 + r() * 0.55;
      g.beginPath();
      g.moveTo(x, 128);
      g.lineTo(x, 150 + Math.abs(i) * 5);
      g.lineTo(x + jog, 150 + Math.abs(i) * 5 + Math.abs(jog));
      const end = Math.min(m - 46, 150 + Math.abs(i) * 5 + Math.abs(jog) + reach * 0.6);
      g.lineTo(x + jog, end);
      g.stroke();
      g.beginPath();
      g.arc(x + jog, end + 7, 6, 0, 7);
      g.stroke();
    }
    g.restore();
  }
  g.globalAlpha = 1;
  g.strokeRect(m - 122, m - 122, 244, 244);
  mono(g, 19);
  g.globalAlpha = 0.85;
  ['F000:FFF0  EA 5B E0 00 F0', 'F000:FFF5  30 31 2F 30 31', 'F000:FFFE  FC 00'].forEach((t, i) => g.fillText(t, 58, S - 104 + i * 25));
  mono(g, 15);
  ['CS=F000', 'EIP=0000FFF0', 'CR0.PE=0→1'].forEach((t, i) => g.fillText(t, S - 210, 74 + i * 22));
}

// Kernel: a page-frame grid with the four translation levels marked on it.
function etchKernel(g, S) {
  const n = 32;
  const u = S / n;
  g.lineWidth = 1;
  g.globalAlpha = 0.34;
  for (let i = 1; i < n; i += 1) {
    g.beginPath();
    g.moveTo(i * u, 20);
    g.lineTo(i * u, S - 20);
    g.moveTo(20, i * u);
    g.lineTo(S - 20, i * u);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.lineWidth = 2.4;
  [2, 5, 9, 13].forEach((k) => g.strokeRect(k * u, k * u, S - 2 * k * u, S - 2 * k * u));
  mono(g, 18, 600);
  ['PML4  47:39', 'PDPT  38:30', 'PD    29:21', 'PT    20:12'].forEach((t, i) => {
    const k = [2, 5, 9, 13][i];
    g.fillText(t, k * u + 10, S - k * u - 11);
  });
}

// Language: a control-flow graph, basic blocks and branches.
function etchLanguage(g, S) {
  g.lineWidth = 1;
  g.globalAlpha = 0.25;
  for (let y = 40; y < S; y += 32) {
    for (let x = 40; x < S; x += 32) {
      g.beginPath();
      g.arc(x, y, 1.4, 0, 7);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  g.lineWidth = 2.4;
  const link = (pts) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    const [ax, ay] = pts[pts.length - 1];
    g.beginPath();
    g.moveTo(ax - 7, ay - 12);
    g.lineTo(ax, ay);
    g.lineTo(ax + 7, ay - 12);
    g.stroke();
  };
  link([[512, 180], [512, 330]]);
  link([[440, 430], [440, 490], [240, 490], [240, 580]]);
  link([[584, 430], [584, 490], [784, 490], [784, 580]]);
  link([[240, 700], [240, 780], [440, 780], [440, 850]]);
  link([[784, 700], [784, 780], [584, 780], [584, 850]]);
  link([[860, 640], [950, 640], [950, 250], [600, 250], [600, 330]]);
  mono(g, 19, 600);
  [['entry', 450, 122], ['check', 380, 318], ['borrow', 150, 572], ['loop', 700, 572], ['ret', 380, 965]].forEach(([t, x, y]) => g.fillText(t, x, y));
}

// Tools: desktop grid under the floating windows.
function etchTools(g, S) {
  g.lineWidth = 1.2;
  g.globalAlpha = 0.3;
  for (let i = 1; i < 16; i += 1) {
    g.beginPath();
    g.moveTo((i * S) / 16, 24);
    g.lineTo((i * S) / 16, S - 24);
    g.stroke();
  }
  g.globalAlpha = 0.9;
  g.lineWidth = 2.2;
  [[110, 640, 430, 270], [600, 520, 310, 330], [180, 170, 360, 250]].forEach(([x, y, w, h]) => {
    g.beginPath();
    g.roundRect(x, y, w, h, 18);
    g.stroke();
  });
  mono(g, 20);
  g.fillText('$ _', 134, 946);
}

/* ----------------------------------------------------------- relief boxes */

function reliefFirmware() {
  const out = [[0, 0, 0.72, 0.1, 0.72], [0, 0, 0.44, 0.2, 0.44]];
  const r = rng(31);
  for (let i = 0; i < 26; i += 1) {
    const a = r() * Math.PI * 2;
    const d = 0.85 + r() * 0.62;
    const x = Math.round((Math.cos(a) * d) / 0.12) * 0.12;
    const z = Math.round((Math.sin(a) * d) / 0.12) * 0.12;
    if (Math.max(Math.abs(x), Math.abs(z)) > 1.45) continue;
    const long = r() > 0.55;
    out.push([x, z, long ? 0.3 : 0.13, 0.05 + r() * 0.09, long ? 0.13 : 0.13]);
  }
  // Memory modules standing at one side.
  for (let i = 0; i < 4; i += 1) out.push([1.05 + i * 0.13, -0.55, 0.05, 0.3, 0.95]);
  return out;
}
function reliefKernel() {
  const out = [];
  const n = 17;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const x = (i - (n - 1) / 2) * 0.186;
      const z = (j - (n - 1) / 2) * 0.186;
      if (Math.hypot(x, z) < 0.16) continue;
      out.push([x, z, 0.118, 0.44, 0.118]);
    }
  }
  return out;
}
function reliefLanguage() {
  // Basic blocks of the etched graph, as slabs of different length.
  const at = (px, py) => [((px / 1024) * 2 - 1) * HALF, ((py / 1024) * 2 - 1) * HALF];
  return [
    [...at(512, 150), 0.62, 0.16, 0.2],
    [...at(512, 380), 0.72, 0.22, 0.28],
    [...at(240, 640), 0.56, 0.3, 0.36],
    [...at(784, 640), 0.56, 0.42, 0.36],
    [...at(512, 900), 0.72, 0.18, 0.28],
  ];
}
function reliefTools() {
  // Upright windows: x, z, width, height, depth.
  return [
    [-0.72, 0.5, 1.12, 0.74, 0.03],
    [0.78, 0.28, 0.8, 0.92, 0.03],
    [-0.42, -0.72, 0.94, 0.62, 0.03],
    [0.62, -0.95, 0.66, 0.46, 0.03],
  ];
}

const LAYERS = [
  { etch: etchFirmware, relief: reliefFirmware, wave: 0, lines: 0 },
  { etch: etchKernel, relief: reliefKernel, wave: 1, lines: 0 },
  { etch: etchLanguage, relief: reliefLanguage, wave: 0, lines: 0 },
  { etch: etchTools, relief: reliefTools, wave: 0, lines: 1 },
];

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------------------------------------------------------------- scene */

export function strataWebGL(canvas, hostEl) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const time = { value: 0 };
  const intro = { value: reduce ? 1 : 0 };
  const px = { value: 1 };
  const stir = createStir(canvas, hostEl, { enabled: !reduce });
  const disposables = [];

  const plateGeo = new THREE.PlaneGeometry(HALF * 2, HALF * 2);
  plateGeo.rotateX(-Math.PI / 2);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const colors = PLATE_COLORS.map((c) => new THREE.Color(c));

  const layers = LAYERS.map((def, i) => {
    const group = new THREE.Group();
    group.position.y = i * GAP;
    scene.add(group);
    const focus = { value: 1 };
    const phase = { value: i * 0.14 };
    const tEtch = etch(def.etch);
    const plate = new THREE.Mesh(
      plateGeo,
      new THREE.ShaderMaterial({
        vertexShader: PLATE_VERT,
        fragmentShader: PLATE_FRAG,
        uniforms: { tEtch: { value: tEtch }, cTint: { value: colors[i] }, uTime: time, uFocus: focus, uPhase: phase, uIntro: intro },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    // A second, dimmer plate just below gives the slab its thickness.
    const under = plate.clone();
    under.position.y = -0.055;
    plate.renderOrder = i * 3 + 1;
    under.renderOrder = i * 3;
    group.add(under, plate);

    const relief = def.relief();
    const r = rng(100 + i);
    const seeds = new Float32Array(relief.length * 4).map(() => r());
    const geo = boxGeo.clone();
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    const mesh = new THREE.InstancedMesh(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: BLOCK_VERT,
        fragmentShader: BLOCK_FRAG,
        uniforms: {
          cTint: { value: colors[i] },
          uTime: time,
          uFocus: focus,
          uPhase: phase,
          uIntro: intro,
          uWave: { value: def.wave },
          uLines: { value: def.lines },
        },
        transparent: true,
      }),
      relief.length,
    );
    const m = new THREE.Matrix4();
    relief.forEach(([x, z, w, h, d], k) => {
      m.makeScale(w, h, d);
      m.setPosition(x, def.lines ? 0.12 : 0.004, z);
      mesh.setMatrixAt(k, m);
    });
    mesh.frustumCulled = false;
    mesh.renderOrder = i * 3 + 2;
    group.add(mesh);
    disposables.push(tEtch, geo);
    return { group, focus, mesh };
  });

  // Camera-facing beam.
  const beamH = GAP * 3 + 6.4;
  const beam = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, beamH),
    new THREE.ShaderMaterial({
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      uniforms: { uTime: time, uIntro: intro, cLow: { value: colors[0] }, cHigh: { value: colors[3] } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  beam.position.y = beamH / 2 - 3.1;
  beam.renderOrder = 20;
  scene.add(beam);

  const small = canvas.clientWidth < 700 || (navigator.hardwareConcurrency || 8) <= 4;
  const pointCloud = (count, seedSize, make, vertexShader, fragmentShader, uniforms, order) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * seedSize);
    make(pos, seed);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, seedSize));
    const pts = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    pts.frustumCulled = false;
    pts.renderOrder = order;
    scene.add(pts);
  };
  const sr = rng(9);
  pointCloud(small ? 900 : 2200, 4, (p, s) => s.forEach((_, i) => { s[i] = sr(); }), SPARK_VERT, SPARK_FRAG, { uTime: time, uPixelRatio: px, uIntro: intro, uC: { value: colors }, ...stir.uniforms }, 21);
  pointCloud(
    small ? 160 : 320,
    1,
    (p, s) => s.forEach((_, i) => {
      s[i] = sr();
      p.set([(sr() * 2 - 1) * 8, sr() * GAP * 3, (sr() * 2 - 1) * 7], i * 3);
    }),
    DUST_VERT,
    DUST_FRAG,
    { uTime: time, uPixelRatio: px, ...stir.uniforms },
    22,
  );

  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }),
  );
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.5, 0.42);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ----- layout & camera ----- */
  let W = 1;
  let H = 1;
  let narrow = false;
  let quality = 1;
  const layout = () => {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    narrow = W / H < 0.95;
    const dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, W > 1700 ? 1.25 : 1.6) * quality);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(dpr);
    composer.setSize(W, H);
    bloom.resolution.set((W * dpr) / 2, (H * dpr) / 2);
    px.value = dpr;
    if (!stir.uniforms.tStir.value || camera.aspect !== W / H) stir.resize(W, H);
    camera.aspect = W / H;
  };

  // progress: 0 = whole stack behind the title; 1..4 = parked on a layer.
  let target = 0;
  let pos = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const look = new THREE.Vector3();
  const place = () => {
    const wide = 1 - smooth(0, 1, pos);
    const layer = Math.min(3, Math.max(0, pos - 1));
    // Ease between layers so each one gets a moment of rest.
    const base = Math.floor(layer);
    const y = (base + smooth(0.12, 0.88, layer - base)) * GAP;
    const angle = 0.62 + pos * 0.34 + pointer.sx * 0.12;
    const dist = THREE.MathUtils.lerp(narrow ? 10.2 : 8.1, narrow ? 19 : 14.4, wide);
    const lift = THREE.MathUtils.lerp(narrow ? 4.3 : 3.1, narrow ? 5.4 : 3.7, wide) - pointer.sy * 0.35;
    const cy = THREE.MathUtils.lerp(y + 0.12, GAP * 1.5, wide);
    camera.position.set(Math.sin(angle) * dist, cy + lift, Math.cos(angle) * dist);
    look.set(0, cy, 0);
    camera.lookAt(look);
    // Shift the picture: right of the copy on wide screens, above it on phones.
    const ox = narrow ? 0 : -W * THREE.MathUtils.lerp(0.2, 0.225, wide);
    const oy = narrow ? H * 0.2 : THREE.MathUtils.lerp(H * 0.01, H * 0.005, wide);
    camera.setViewOffset(W, H, ox, oy, W, H);
    camera.updateProjectionMatrix();
    beam.rotation.y = angle;
    layers.forEach((l, i) => {
      const f = 1 - smooth(0.25, 1.05, Math.abs(y / GAP - i));
      const lit = THREE.MathUtils.lerp(0.05 + 0.95 * f, 0.8, wide);
      l.focus.value = lit;
      l.group.position.y = i * GAP + (1 - wide) * (i - y / GAP) * 0.55;
    });
  };

  /* ----- loop ----- */
  let raf = 0;
  let last = 0;
  let visible = true;
  let paused = false;
  let clock = 0;
  const step = (dt) => {
    clock += dt;
    time.value = clock;
    if (!reduce) intro.value = smooth(0, 1, clock / 2.2);
    pos += (target - pos) * (1 - Math.exp(-dt * 5.5));
    pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 3));
    pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 3));
    stir.update(dt);
    place();
    composer.render(dt);
  };
  let slow = 0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const gap = last ? now - last : 1000 / 60;
    last = now;
    // Lower the resolution when the device cannot keep up. Resizing clears the
    // canvas, so it comes before the frame is drawn, never after.
    slow = gap > 25 && gap < 250 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 16 && quality > 0.5) {
      quality -= 0.17;
      slow = 0;
      layout();
    }
    step(Math.min(1 / 20, gap / 1000));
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
  const onMove = (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (!reduce) hostEl.addEventListener('pointermove', onMove, { passive: true });
  const ro = new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect();
    if (Math.round(rect.width) === W && Math.round(rect.height) === H) return;
    layout();
    step(0.0001);
  });
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    sync();
  });
  const onLost = (e) => {
    e.preventDefault();
    paused = true;
    sync();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  document.addEventListener('visibilitychange', sync);
  layout();
  if (reduce) clock = 6;
  step(1 / 60);
  ro.observe(canvas);
  io.observe(canvas);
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
    // p in 0..steps, one unit per layer.
    setProgress(p) {
      target = p;
      if (!raf && !reduce) {
        pos = p;
        step(0.0001);
      }
    },
    destroy() {
      paused = true;
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      canvas.removeEventListener('webglcontextlost', onLost);
      hostEl.removeEventListener('pointermove', onMove);
      stir.destroy();
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
      disposables.forEach((d) => d.dispose());
      composer.dispose?.();
      renderer.dispose();
    },
  };
}
