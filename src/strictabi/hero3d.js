// WebGL hero for #/kernels, built on three.js (MIT).
//
// Technique (the common GPGPU particle recipe, e.g. Codrops' three.js GPGPU
// particle tutorial and curl-noise GPUComputationRenderer sketches):
//   * GPUComputationRenderer keeps particle position/velocity in float
//     textures and integrates them on the GPU every frame.
//   * Each particle is pulled by a spring toward its slot on a ribbon path,
//     stirred by divergence-free curl noise, and pushed/dragged by the pointer.
//   * Points are drawn additively with depth-of-field bokeh and cross-shaped
//     sparkles, then UnrealBloomPass adds the glow.
// Story: the ribbon leaves SpaceOS-9's ring (frontier testbed), arcs over both
// bodies and spirals into the Uinxed crystal (community flagship) — proven
// work flowing back. Both bodies are the same size: peers, not ranked.

import * as THREE from 'three';
import { GPUComputationRenderer } from 'three/examples/jsm/misc/GPUComputationRenderer.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { heroLayout, spreadAt } from './hero-layout.js';

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2'));
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ GLSL */

// Simplex noise by Ashima Arts / Stefan Gustavson (MIT).
const SIMPLEX = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const CURL = /* glsl */ `
vec3 snoiseVec3(vec3 x){
  return vec3(snoise(x),snoise(vec3(x.y-19.1,x.z+33.4,x.x+47.2)),snoise(vec3(x.z+74.2,x.x-124.5,x.y+99.4)));
}
vec3 curlNoise(vec3 p){
  const float e=0.1;
  vec3 dx=vec3(e,0.0,0.0);vec3 dy=vec3(0.0,e,0.0);vec3 dz=vec3(0.0,0.0,e);
  vec3 px0=snoiseVec3(p-dx);vec3 px1=snoiseVec3(p+dx);
  vec3 py0=snoiseVec3(p-dy);vec3 py1=snoiseVec3(p+dy);
  vec3 pz0=snoiseVec3(p-dz);vec3 pz1=snoiseVec3(p+dz);
  float x=py1.z-py0.z-pz1.y+pz0.y;float y=pz1.x-pz0.x-px1.z+px0.z;float z=px1.y-px0.y-py1.x+py0.x;
  return normalize(vec3(x,y,z)+1e-6);
}`;

// Ribbon path: a float texture of (x, y, nx, ny) samples in world space.
const PATH = /* glsl */ `
uniform sampler2D tPath;
uniform float uPathN;
uniform float uR;
uniform float uTime;
uniform float uShape;
uniform vec2 uSpread;
float shapeAt(float s){
  if(uShape>1.5)return smoothstep(0.0,0.55,s)*(1.0+0.6*smoothstep(0.75,1.0,s));
  if(uShape>0.5)return 1.0-0.85*s;
  return pow(max(sin(3.14159265*min(1.0,s*1.1)),0.0),0.9);
}
vec4 pathAt(float s){
  float f=clamp(s,0.0,1.0)*(uPathN-1.0);float i=floor(f);
  vec4 a=texelFetch(tPath,ivec2(int(i),0),0);
  vec4 b=texelFetch(tPath,ivec2(int(min(i+1.0,uPathN-1.0)),0),0);
  return mix(a,b,f-i);
}
vec3 targetAt(float s,vec4 seed){
  vec4 p=pathAt(s);vec2 n=normalize(p.zw+1e-6);
  float spread=uR*(uSpread.x+uSpread.y*shapeAt(s));
  float wob=sin(uTime*(0.3+seed.a*0.6)+seed.a*40.0)*uR*0.07;
  return vec3(p.xy+n*(seed.r*spread+wob),seed.g*spread*0.9);
}`;

const VELOCITY_SHADER = /* glsl */ `
uniform sampler2D tSeed;
uniform float uDt;uniform float uSpring;uniform float uDamping;uniform float uCurl;
uniform vec2 uMouse;uniform vec2 uMouseVel;uniform float uMouseOn;uniform float uMouseR;uniform float uMouseForce;
${SIMPLEX}
${CURL}
${PATH}
void main(){
  vec2 uv=gl_FragCoord.xy/resolution.xy;
  vec4 p=texture2D(texturePosition,uv);vec4 v=texture2D(textureVelocity,uv);vec4 seed=texture2D(tSeed,uv);
  vec3 f=(targetAt(p.w,seed)-p.xyz)*uSpring;
  f+=curlNoise(p.xyz*1.4+vec3(0.0,0.0,uTime*0.07))*uCurl;
  vec2 d=p.xy-uMouse;float dist=length(d);
  float m=uMouseOn*(1.0-smoothstep(0.0,uMouseR,dist));
  vec2 dir=d/max(dist,1e-4);
  f.xy+=(dir*1.6+vec2(-dir.y,dir.x)*0.5)*m*m*uMouseForce+uMouseVel*m*0.7;
  f.z+=m*m*uMouseForce*0.12*(seed.g>0.0?1.0:-1.0);
  vec3 vel=v.xyz*exp(-uDamping*uDt)+f*uDt;
  gl_FragColor=vec4(vel,1.0);
}`;

const POSITION_SHADER = /* glsl */ `
uniform sampler2D tSeed;uniform float uDt;uniform float uFlow;
${PATH}
void main(){
  vec2 uv=gl_FragCoord.xy/resolution.xy;
  vec4 p=texture2D(texturePosition,uv);vec4 v=texture2D(textureVelocity,uv);vec4 seed=texture2D(tSeed,uv);
  float s=p.w+seed.b*uDt*uFlow;
  vec3 pos=p.xyz+v.xyz*uDt;
  if(s>=1.0){s-=1.0;pos=targetAt(s,seed);}
  gl_FragColor=vec4(pos,s);
}`;

const STREAM_VERT = /* glsl */ `
attribute vec2 ref;
uniform sampler2D tPos;uniform sampler2D tSeed;
uniform float uPixelRatio;uniform float uTime;uniform float uIntro;uniform float uCamDist;uniform float uScale;uniform float uDim;
uniform vec3 cWarm;uniform vec3 cGold;uniform vec3 cWhite;uniform vec3 cCool;uniform vec3 cIce;uniform vec2 uWarm;uniform vec2 uFade;
varying vec3 vColor;varying float vAlpha;varying float vKind;
float hash(float n){return fract(sin(n)*43758.5453123);}
void main(){
  vec4 p=texture2D(tPos,ref);vec4 seed=texture2D(tSeed,ref);
  float h=seed.a;float s=p.w;
  vec4 mv=modelViewMatrix*vec4(p.xyz,1.0);
  gl_Position=projectionMatrix*mv;
  float kind=0.0;float size=mix(1.5,3.1,hash(h*91.7));
  if(h>0.972){kind=2.0;size=mix(16.0,34.0,hash(h*17.3));}
  else if(hash(h*53.1)>0.9){kind=1.0;size=mix(9.0,17.0,hash(h*7.7));}
  float dof=abs(p.z)*2.6;
  size*=(1.0+dof)*uScale;
  float a=1.0/(1.0+dof*dof*1.4);
  if(kind>1.5)a*=0.1;else if(kind<0.5)a*=0.5;else a*=0.8;
  float warmth=mix(uWarm.x,uWarm.y,smoothstep(0.28,0.8,s));
  float t=hash(h*13.1);
  vec3 col=t<0.24?cWhite:(t<0.24+0.76*warmth?(t>0.85?cGold:cWarm):(t>0.8?cIce:cCool));
  float tw=0.62+0.38*sin(uTime*(1.0+3.0*hash(h*3.3))+h*40.0);
  float fade=smoothstep(0.0,uFade.x,s)*(1.0-smoothstep(uFade.y,1.0,s));
  float intro=smoothstep(s-0.06,s,uIntro*1.12);
  vAlpha=a*tw*fade*intro*uDim*mix(0.75,1.0,hash(h*5.1));
  vColor=col;vKind=kind;
  gl_PointSize=size*uPixelRatio*(uCamDist/max(-mv.z,0.1));
}`;

const STREAM_FRAG = /* glsl */ `
varying vec3 vColor;varying float vAlpha;varying float vKind;
void main(){
  vec2 c=gl_PointCoord*2.0-1.0;float r2=dot(c,c);
  if(r2>1.0)discard;
  float a;
  if(vKind>1.5){
    float r=sqrt(r2);a=smoothstep(1.0,0.7,r)*(0.7+0.3*smoothstep(0.4,0.9,r));
  }else if(vKind>0.5){
    float core=exp(-r2*22.0);
    float spikes=exp(-abs(c.x)*26.0)*exp(-abs(c.y)*2.6)+exp(-abs(c.y)*26.0)*exp(-abs(c.x)*2.6);
    a=core*1.6+spikes*0.85+exp(-r2*5.0)*0.25;
  }else{
    a=exp(-r2*5.5);
  }
  gl_FragColor=vec4(vColor,min(a,1.6)*vAlpha);
}`;

const STAR_VERT = /* glsl */ `
attribute float aSeed;uniform float uTime;uniform float uPixelRatio;
varying float vA;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;
  vA=(0.25+0.6*fract(aSeed*7.3))*(0.6+0.4*sin(uTime*(0.5+fract(aSeed*3.1)*1.5)+aSeed*20.0));
  gl_PointSize=(fract(aSeed*11.0)>0.93?2.4:1.3)*uPixelRatio;
}`;
const STAR_FRAG = /* glsl */ `
varying float vA;
void main(){vec2 c=gl_PointCoord*2.0-1.0;float r2=dot(c,c);if(r2>1.0)discard;gl_FragColor=vec4(vec3(0.85,0.9,1.0),exp(-r2*3.0)*vA);}`;

const PLANET_VERT = /* glsl */ `
varying vec3 vObj;varying vec3 vNw;varying vec3 vPw;
void main(){
  vObj=normalize(position);
  vNw=normalize(mat3(modelMatrix)*normal);
  vec4 wp=modelMatrix*vec4(position,1.0);vPw=wp.xyz;
  gl_Position=projectionMatrix*viewMatrix*wp;
}`;
// Low-contrast gas giant: domain-warped fbm bands, one storm, lit by the
// Uinxed crystal (warm key from the left) with a blue scattering limb.
const PLANET_FRAG = /* glsl */ `
uniform float uTime;uniform vec3 uLight;uniform vec3 cDeep;uniform vec3 cMid;uniform vec3 cLight;uniform vec3 cRim;uniform vec3 cWarm;uniform float uIntro;
varying vec3 vObj;varying vec3 vNw;varying vec3 vPw;
${SIMPLEX}
float fbm(vec3 p){float a=0.5;float s=0.0;for(int i=0;i<5;i++){s+=a*snoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}
void main(){
  float lat=vObj.y;
  vec3 q=vec3(vObj.x*1.4+uTime*0.012,lat*0.9,vObj.z*1.4);
  float w=fbm(q*1.6);
  float w2=fbm(q*4.0+w*0.8);
  float b=lat*5.2+w*0.45+w2*0.12;
  float bands=sin(b*3.14159)*0.5+0.5;
  float fine=sin(b*13.0+w2*2.0)*0.5+0.5;
  vec3 col=mix(cDeep,cMid,0.18+bands*0.62);
  col=mix(col,cLight,smoothstep(0.62,1.0,bands)*0.35+fine*0.08);
  vec2 sp=vec2(atan(vObj.z,vObj.x)-0.9,lat+0.28);
  float storm=smoothstep(0.16,0.0,length(sp*vec2(0.55,2.2))+w2*0.05);
  col=mix(col,cLight*1.05,storm*0.55);
  vec3 N=normalize(vNw);vec3 V=normalize(cameraPosition-vPw);vec3 L=normalize(uLight);
  float nl=dot(N,L);
  float diff=smoothstep(-0.08,0.85,nl);
  vec3 c=col*(0.012+1.05*diff);
  c+=cWarm*pow(max(nl,0.0),6.0)*0.12;
  float fres=pow(1.0-max(dot(N,V),0.0),3.5);
  c+=cRim*fres*(0.08+1.2*smoothstep(-0.35,0.6,nl));
  gl_FragColor=vec4(c*uIntro,1.0);
}`;

const ATMO_VERT = /* glsl */ `
varying vec3 vNw;varying vec3 vPw;
void main(){vNw=normalize(mat3(modelMatrix)*normal);vec4 wp=modelMatrix*vec4(position,1.0);vPw=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}`;
const ATMO_FRAG = /* glsl */ `
uniform vec3 uLight;uniform vec3 cRim;uniform float uIntro;varying vec3 vNw;varying vec3 vPw;
void main(){
  vec3 N=normalize(vNw);vec3 V=normalize(cameraPosition-vPw);
  float rim=smoothstep(0.0,0.42,dot(-N,V));rim*=rim;
  float lit=smoothstep(-0.55,0.6,dot(N,normalize(uLight)));
  gl_FragColor=vec4(cRim,rim*(0.1+0.85*lit)*0.8*uIntro);
}`;

const RING_VERT = /* glsl */ `
varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
// Fine Saturn-like banding with a Cassini gap and the planet's shadow.
const RING_FRAG = /* glsl */ `
uniform vec3 cRing;uniform vec3 cWarm;uniform vec3 uLightLocal;uniform float uIntro;varying vec2 vP;
${SIMPLEX}
void main(){
  float r=length(vP);
  float n=snoise(vec3(r*38.0,0.0,0.0))*0.5+0.5;
  float n2=snoise(vec3(r*140.0,3.0,0.0))*0.5+0.5;
  float dens=0.35+0.4*n+0.25*n2;
  dens*=smoothstep(1.4,1.5,r)*(1.0-smoothstep(2.0,2.13,r));
  dens*=1.0-0.93*smoothstep(1.79,1.81,r)*(1.0-smoothstep(1.86,1.88,r));
  dens*=1.0-0.6*smoothstep(1.97,1.975,r)*(1.0-smoothstep(1.985,1.99,r));
  dens*=mix(0.55,1.0,smoothstep(1.5,1.75,r));
  vec3 p=vec3(vP,0.0);vec3 L=normalize(uLightLocal);
  float along=dot(p,L);float perp=length(p-along*L);
  float shadow=(along<0.0)?smoothstep(0.96,1.04,perp):1.0;
  float lit=0.35+0.65*abs(L.z);
  vec3 col=mix(cRing,cWarm,0.18)*lit;
  gl_FragColor=vec4(col,dens*0.55*shadow*uIntro);
}`;

const RINGDOTS_VERT = /* glsl */ `
attribute float aAngle;attribute float aRad;attribute float aSeed;
uniform float uTime;uniform float uR;uniform float uPixelRatio;uniform float uCamDist;uniform float uIntro;
varying float vA;varying float vWarm;
void main(){
  float ang=aAngle+uTime*0.16/aRad;
  vec3 p=vec3(cos(ang)*aRad*uR,sin(ang)*aRad*uR,0.0);
  vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;
  vA=(0.35+0.65*fract(aSeed*9.1))*(0.7+0.3*sin(uTime*2.0+aSeed*30.0))*uIntro;
  vWarm=step(0.9,fract(aSeed*5.3));
  gl_PointSize=mix(1.2,2.8,fract(aSeed*3.7))*uPixelRatio*(uCamDist/max(-mv.z,0.1));
}`;
const RINGDOTS_FRAG = /* glsl */ `
uniform vec3 cIce;uniform vec3 cGold;varying float vA;varying float vWarm;
void main(){vec2 c=gl_PointCoord*2.0-1.0;float r2=dot(c,c);if(r2>1.0)discard;gl_FragColor=vec4(mix(cIce,cGold,vWarm),exp(-r2*4.0)*vA*0.55);}`;

// Crest star with long diffraction spikes (SpaceOS-9 hero).
const FLARE_VERT = /* glsl */ `
uniform float uSize;uniform float uPixelRatio;
void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);gl_PointSize=uSize*uPixelRatio;}`;
const FLARE_FRAG = /* glsl */ `
uniform vec3 cColor;uniform float uI;
void main(){
  vec2 c=gl_PointCoord*2.0-1.0;float r2=dot(c,c);
  float core=exp(-r2*140.0)*3.0+exp(-r2*22.0)*0.6+exp(-r2*4.0)*0.12;
  float h=exp(-abs(c.y)*120.0)*pow(max(1.0-abs(c.x),0.0),3.0);
  float v=exp(-abs(c.x)*140.0)*pow(max(1.0-abs(c.y),0.0),4.0)*0.6;
  gl_FragColor=vec4(cColor,(core+h+v)*uI);
}`;

// Sparse warm motes drifting in front of the scene.
const DUST_VERT = /* glsl */ `
attribute float aSeed;uniform float uTime;uniform float uPixelRatio;uniform float uIntro;
varying float vA;
void main(){
  vec3 p=position;
  p.x+=sin(uTime*0.07+aSeed*6.0)*0.08;p.y+=mod(uTime*0.015+aSeed,1.0)*0.25-0.12;
  vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;
  vA=(0.25+0.45*fract(aSeed*7.7))*(0.6+0.4*sin(uTime*(0.6+fract(aSeed*3.3))+aSeed*9.0))*uIntro;
  gl_PointSize=mix(4.0,11.0,fract(aSeed*5.1))*uPixelRatio;
}`;
const DUST_FRAG = /* glsl */ `
uniform vec3 cColor;varying float vA;
void main(){vec2 c=gl_PointCoord*2.0-1.0;float r2=dot(c,c);if(r2>1.0)discard;gl_FragColor=vec4(cColor,(exp(-r2*9.0)+exp(-r2*2.0)*0.25)*vA);}`;

/* -------------------------------------------------------------- helpers */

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
const gauss = (r) => (r() + r() + r() + r() - 2) / 2;

function catmullLut(points, n) {
  const dense = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let j = 0; j < 32; j += 1) {
      const t = j / 32;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  dense.push(points[points.length - 1]);
  const len = [0];
  for (let i = 1; i < dense.length; i += 1) len.push(len[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = len[len.length - 1];
  const data = new Float32Array(n * 4);
  let k = 0;
  for (let i = 0; i < n; i += 1) {
    const target = (i / (n - 1)) * total;
    while (k < len.length - 2 && len[k + 1] < target) k += 1;
    const seg = len[k + 1] - len[k] || 1;
    const u = (target - len[k]) / seg;
    const dx = dense[k + 1][0] - dense[k][0];
    const dy = dense[k + 1][1] - dense[k][1];
    const dl = Math.hypot(dx, dy) || 1;
    data.set([dense[k][0] + dx * u, dense[k][1] + dy * u, -dy / dl, dx / dl], i * 4);
  }
  return data;
}

function glowTexture(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `rgba(${rgb},0.9)`);
  grad.addColorStop(0.25, `rgba(${rgb},0.35)`);
  grad.addColorStop(0.6, `rgba(${rgb},0.08)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function backgroundTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 118, 10, 256, 118, 300);
  grad.addColorStop(0, '#10222c');
  grad.addColorStop(0.45, '#071016');
  grad.addColorStop(1, '#000000');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Natural quartz point: an irregular hexagonal prism with pyramidal
// terminations — the Uinxed "Monolith".
function quartzGeometry() {
  const r = rng(404);
  const ring = (y, rad) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const k = rad * (0.9 + r() * 0.2);
      return new THREE.Vector3(Math.cos(a) * k, y + (r() - 0.5) * 0.06, Math.sin(a) * k);
    });
  const lo = ring(-0.5, 0.6);
  const hi = ring(0.48, 0.6);
  const top = new THREE.Vector3(0.05, 1.22, -0.03);
  const bot = new THREE.Vector3(-0.03, -1.02, 0.04);
  const tris = [];
  for (let i = 0; i < 6; i += 1) {
    const n = (i + 1) % 6;
    tris.push([lo[i], hi[i], hi[n]], [lo[i], hi[n], lo[n]]);
    tris.push([hi[i], top, hi[n]]);
    tris.push([lo[i], lo[n], bot]);
  }
  const pos = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  for (const t of tris) {
    ab.subVectors(t[1], t[0]);
    ac.subVectors(t[2], t[0]);
    nrm.crossVectors(ab, ac);
    const mid = new THREE.Vector3().add(t[0]).add(t[1]).add(t[2]).multiplyScalar(1 / 3);
    const ordered = nrm.dot(mid) < 0 ? [t[0], t[2], t[1]] : t;
    for (const p of ordered) pos.push(p.x, p.y, p.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

const linear = (hex) => new THREE.Color(hex);

/* ---------------------------------------------------------------- scene */

export function heroWebGL(canvas, hostEl, { mode = 'duo' } = {}) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const bgTex = backgroundTexture();
  scene.background = bgTex;
  const FOV = 30;
  const camDist = 1 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const camera = new THREE.PerspectiveCamera(FOV, 2, 0.1, 40);
  camera.position.set(0, 0, camDist);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const narrowQuery = () => canvas.clientWidth < 640;
  const lowPower = (navigator.hardwareConcurrency || 8) <= 4;
  const SIZE = narrowQuery() || lowPower ? 80 : 112;
  const COUNT = SIZE * SIZE;
  const PATH_N = 512;

  /* ----- colors (sRGB hex -> linear working space) ----- */
  const C = {
    warm: linear('#ffb066'),
    gold: linear('#ffe29a'),
    white: linear('#f6f8ff'),
    cool: linear('#86b4ff'),
    ice: linear('#c8deff'),
  };

  /* ----- GPGPU ----- */
  const gpu = new GPUComputationRenderer(SIZE, SIZE, renderer);
  if (renderer.capabilities.isWebGL2 === false) throw new Error('WebGL2 unavailable');
  const pos0 = gpu.createTexture();
  const vel0 = gpu.createTexture();
  const seedData = new Float32Array(COUNT * 4);
  const rand = rng(29);
  for (let i = 0; i < COUNT; i += 1) {
    seedData[i * 4] = gauss(rand) * 1.35;
    seedData[i * 4 + 1] = gauss(rand) * 1.1;
    seedData[i * 4 + 2] = 0.012 + rand() * 0.015;
    seedData[i * 4 + 3] = rand();
    pos0.image.data[i * 4 + 3] = rand();
  }
  const seedTex = new THREE.DataTexture(seedData, SIZE, SIZE, THREE.RGBAFormat, THREE.FloatType);
  seedTex.needsUpdate = true;
  const pathTex = new THREE.DataTexture(new Float32Array(PATH_N * 4), PATH_N, 1, THREE.RGBAFormat, THREE.FloatType);
  pathTex.needsUpdate = true;

  const velVar = gpu.addVariable('textureVelocity', VELOCITY_SHADER, vel0);
  const posVar = gpu.addVariable('texturePosition', POSITION_SHADER, pos0);
  gpu.setVariableDependencies(velVar, [velVar, posVar]);
  gpu.setVariableDependencies(posVar, [velVar, posVar]);
  const shared = {
    tPath: { value: pathTex },
    uPathN: { value: PATH_N },
    uR: { value: 0.2 },
    uTime: { value: 0 },
    tSeed: { value: seedTex },
    uDt: { value: 0.016 },
    uShape: { value: 0 },
    uSpread: { value: new THREE.Vector2(0.12, 0.5) },
  };
  Object.assign(velVar.material.uniforms, shared, {
    uSpring: { value: 7.0 },
    uDamping: { value: 3.2 },
    uCurl: { value: 0.32 },
    uMouse: { value: new THREE.Vector2(99, 99) },
    uMouseVel: { value: new THREE.Vector2() },
    uMouseOn: { value: 0 },
    uMouseR: { value: 0.3 },
    uMouseForce: { value: 6.0 },
  });
  Object.assign(posVar.material.uniforms, shared, { uFlow: { value: 1 } });
  const err = gpu.init();
  if (err) throw new Error(err);

  /* ----- stream points ----- */
  const streamGeo = new THREE.BufferGeometry();
  const refs = new Float32Array(COUNT * 2);
  for (let i = 0; i < COUNT; i += 1) {
    refs[i * 2] = ((i % SIZE) + 0.5) / SIZE;
    refs[i * 2 + 1] = (Math.floor(i / SIZE) + 0.5) / SIZE;
  }
  streamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
  streamGeo.setAttribute('ref', new THREE.BufferAttribute(refs, 2));
  const streamMat = new THREE.ShaderMaterial({
    vertexShader: STREAM_VERT,
    fragmentShader: STREAM_FRAG,
    uniforms: {
      tPos: { value: null },
      tSeed: { value: seedTex },
      uPixelRatio: { value: 1 },
      uTime: { value: 0 },
      uIntro: { value: reduce ? 1 : 0 },
      uCamDist: { value: camDist },
      uDim: { value: 1 },
      uScale: { value: 1 },
      cWarm: { value: C.warm },
      cGold: { value: C.gold },
      cWhite: { value: C.white },
      cCool: { value: C.cool },
      cIce: { value: C.ice },
      uWarm: { value: new THREE.Vector2(0, 1) },
      uFade: { value: new THREE.Vector2(0.04, 0.86) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const stream = new THREE.Points(streamGeo, streamMat);
  stream.frustumCulled = false;
  stream.renderOrder = 3;
  scene.add(stream);

  /* ----- background stars ----- */
  const STARS = 700;
  const starPos = new Float32Array(STARS * 3);
  const starSeed = new Float32Array(STARS);
  const sr = rng(5);
  for (let i = 0; i < STARS; i += 1) {
    starPos.set([(sr() * 2 - 1) * 6, (sr() * 2 - 1) * 2, -3 - sr() * 2], i * 3);
    starSeed[i] = sr() * 100;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(starSeed, 1));
  const starMat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  const flareGeo = new THREE.BufferGeometry();
  flareGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const flareMat = new THREE.ShaderMaterial({
    vertexShader: FLARE_VERT,
    fragmentShader: FLARE_FRAG,
    uniforms: { uSize: { value: 300 }, uPixelRatio: { value: 1 }, cColor: { value: linear('#cfe0ff') }, uI: { value: 0 } },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const flare = new THREE.Points(flareGeo, flareMat);
  flare.frustumCulled = false;
  flare.renderOrder = 5;
  scene.add(flare);

  const DUST = 70;
  const dustPos = new Float32Array(DUST * 3);
  const dustSeed = new Float32Array(DUST);
  const dr = rng(808);
  for (let i = 0; i < DUST; i += 1) {
    dustPos.set([(dr() * 2 - 1) * 3, dr() * 2 - 0.8, (dr() * 2 - 1) * 0.6], i * 3);
    dustSeed[i] = dr() * 10;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 1));
  const dustMat = new THREE.ShaderMaterial({
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uIntro: { value: reduce ? 1 : 0 }, cColor: { value: C.warm } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  /* ----- lights ----- */
  scene.add(new THREE.AmbientLight(0xffffff, 0.05));
  const key = new THREE.DirectionalLight(0xdfe8ff, 0.7);
  key.position.set(2, 2.4, 3);
  scene.add(key);
  // The crystal's inner fire is the scene's key light: it lights the planet.
  const coreLight = new THREE.PointLight(0xffb468, 3.2, 0, 2);
  scene.add(coreLight);
  const lightW = new THREE.Vector3(-1, 0.25, 0.35).normalize();
  const lightLocal = new THREE.Vector3();
  const invQ = new THREE.Quaternion();

  /* ----- SpaceOS-9: ringed gas giant ----- */
  const planetGroup = new THREE.Group();
  planetGroup.rotation.set(1.22, 0.18, -0.34);
  scene.add(planetGroup);
  const planetMat = new THREE.ShaderMaterial({
    vertexShader: PLANET_VERT,
    fragmentShader: PLANET_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uIntro: { value: reduce ? 1 : 0 },
      uLight: { value: lightW },
      cDeep: { value: linear('#071530') },
      cMid: { value: linear('#2f5aa6') },
      cLight: { value: linear('#b4c9ee') },
      cRim: { value: linear('#6fa6ff') },
      cWarm: { value: linear('#ffbe7a') },
    },
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), planetMat);
  planet.rotation.x = Math.PI / 2;
  planetGroup.add(planet);
  const atmoMat = new THREE.ShaderMaterial({
    vertexShader: ATMO_VERT,
    fragmentShader: ATMO_FRAG,
    uniforms: { uLight: { value: lightW }, cRim: { value: linear('#5c98ff') }, uIntro: { value: reduce ? 1 : 0 } },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.08, 96, 64), atmoMat);
  planetGroup.add(atmo);
  const ringMat = new THREE.ShaderMaterial({
    vertexShader: RING_VERT,
    fragmentShader: RING_FRAG,
    uniforms: {
      cRing: { value: linear('#c4d4f0') },
      cWarm: { value: linear('#ffd9a8') },
      uLightLocal: { value: lightLocal },
      uIntro: { value: reduce ? 1 : 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(1.38, 2.14, 256, 1), ringMat);
  planetGroup.add(ringMesh);
  const RD = 2400;
  const rdAngle = new Float32Array(RD);
  const rdRad = new Float32Array(RD);
  const rdSeed = new Float32Array(RD);
  const rr = rng(77);
  for (let i = 0; i < RD; i += 1) {
    rdAngle[i] = rr() * Math.PI * 2;
    rdRad[i] = rr() < 0.62 ? 1.46 + rr() * 0.32 : 1.88 + rr() * 0.2;
    rdSeed[i] = rr() * 100;
  }
  const rdGeo = new THREE.BufferGeometry();
  rdGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RD * 3), 3));
  rdGeo.setAttribute('aAngle', new THREE.BufferAttribute(rdAngle, 1));
  rdGeo.setAttribute('aRad', new THREE.BufferAttribute(rdRad, 1));
  rdGeo.setAttribute('aSeed', new THREE.BufferAttribute(rdSeed, 1));
  const rdMat = new THREE.ShaderMaterial({
    vertexShader: RINGDOTS_VERT,
    fragmentShader: RINGDOTS_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uR: { value: 1 },
      uPixelRatio: { value: 1 },
      uCamDist: { value: camDist },
      uIntro: { value: reduce ? 1 : 0 },
      cIce: { value: C.ice },
      cGold: { value: C.gold },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ringDots = new THREE.Points(rdGeo, rdMat);
  ringDots.frustumCulled = false;
  planetGroup.add(ringDots);
  const planetHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('90,140,255'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.16 }));
  scene.add(planetHalo);

  /* ----- Uinxed: refractive quartz crystal with an inner core ----- */
  const gemGeo = quartzGeometry();
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff1dc,
    metalness: 0,
    roughness: 0.03,
    transmission: 1,
    thickness: 0.9,
    ior: 1.85,
    dispersion: 7,
    attenuationColor: new THREE.Color(0xffb366),
    attenuationDistance: 3.2,
    emissive: 0xff9a40,
    emissiveIntensity: 0.07,
    specularIntensity: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.6,
    flatShading: true,
    transparent: true,
    opacity: reduce ? 1 : 0,
  });
  const gem = new THREE.Mesh(gemGeo, gemMat);
  // White-hot center fading to an amber limb, bright enough to drive bloom.
  const coreMat = new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vN;varying vec3 vV;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.0);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform float uGain;uniform vec3 cHot;uniform vec3 cEdge;varying vec3 vN;varying vec3 vV;void main(){float f=pow(max(dot(normalize(vN),normalize(vV)),0.0),1.6);gl_FragColor=vec4(mix(cEdge,cHot,f)*uGain,1.0);}`,
    uniforms: { uGain: { value: reduce ? 4 : 0 }, cHot: { value: linear('#fff3dc') }, cEdge: { value: linear('#ff8a2a') } },
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 5), coreMat);
  const gemGroup = new THREE.Group();
  gemGroup.add(core, gem);
  scene.add(gemGroup);
  const gemHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('255,180,100'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.22 }));
  scene.add(gemHalo);

  /* ----- post-processing ----- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 256), 0.62, 0.42, 0.5);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ----- layout ----- */
  let W = 1;
  let H = 1;
  let R = 0.2;
  let current = null;
  const toWorld = (x, y) => [(x / W * 2 - 1) * (W / H), -(y / H * 2 - 1)];
  const layout = () => {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, W > 1600 ? 1.25 : 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(dpr);
    composer.setSize(W, H);
    bloom.resolution.set(W * dpr * 0.5, H * dpr * 0.5);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    for (const m of [streamMat, starMat, rdMat]) m.uniforms.uPixelRatio.value = dpr;
    streamMat.uniforms.uScale.value = Math.min(1.25, Math.max(0.8, H / 560));

    const L = heroLayout(mode, W, H);
    current = L;
    pathTex.image.data.set(catmullLut(L.pts.map(([x, y]) => toWorld(x, y)), PATH_N));
    pathTex.needsUpdate = true;
    R = (L.R / H) * 2;
    shared.uR.value = R;
    shared.uShape.value = L.shape;
    shared.uSpread.value.set(...L.spread);
    streamMat.uniforms.uWarm.value.set(...L.warm);
    streamMat.uniforms.uFade.value.set(...L.fade);
    velVar.material.uniforms.uMouseR.value = Math.max(0.16, R * 1.1);
    flareMat.uniforms.uPixelRatio.value = dpr;
    dustMat.uniforms.uPixelRatio.value = dpr;

    const hasGem = Boolean(L.crystal);
    gemGroup.visible = hasGem;
    gemHalo.visible = hasGem;
    if (hasGem) {
      const [cx, cy] = toWorld(...L.crystal);
      gemGroup.position.set(cx, cy, 0);
      gemGroup.userData.baseX = cx;
      gemGroup.userData.baseY = cy;
      gemGroup.userData.scale = R * (mode === 'uinxed' ? 1.0 : 1.08);
      coreLight.position.set(cx, cy, 0.05);
      gemHalo.position.set(cx, cy, -0.05);
      gemHalo.scale.setScalar(R * 5);
    }
    flare.visible = mode === 'spaceos';
    planetGroup.visible = Boolean(L.planet);
    if (mode === 'spaceos') {
      // Vast planet seen from orbit: only its lit upper limb shows.
      const Rw = (L.planetRadius / H) * 2;
      const cz = -Rw * 0.7;
      const [fx, fy] = toWorld(...L.flare);
      const targetTop = fy - 0.1;
      const cyW = (targetTop * (camDist - cz)) / camDist - Rw;
      planetGroup.position.set(fx, cyW, cz);
      planetGroup.scale.setScalar(Rw);
      planetGroup.userData.baseRot = [0.32, 0, 0.04];
      ringMesh.visible = false;
      ringDots.visible = false;
      planetHalo.visible = false;
      lightW.set(0.04, 0.72, -0.7).normalize();
      flare.position.set(fx, fy + 0.02, 0.1);
      flareMat.uniforms.uSize.value = Math.min(520, H * 0.7);
    } else if (L.planet) {
      const [px, py] = toWorld(...L.planet);
      planetGroup.position.set(px, py, 0);
      planetGroup.scale.setScalar(R);
      planetGroup.userData.baseRot = [1.22, 0.18, -0.34];
      ringMesh.visible = true;
      ringDots.visible = true;
      planetHalo.visible = true;
      planetHalo.position.set(px, py, -0.05);
      planetHalo.scale.setScalar(R * 5.5);
      const [cx, cy] = toWorld(...L.crystal);
      lightW.set(cx - px, cy - py + R * 0.6, R * 2.2).normalize();
    }
  };

  /* ----- seed particle positions on the ribbon ----- */
  const primePositions = () => {
    // One compute pass at zero dt places nothing; instead write targets on the
    // CPU from the LUT so the first frame is already a ribbon.
    const lut = pathTex.image.data;
    const tex = gpu.getCurrentRenderTarget(posVar).texture;
    void tex;
    const data = pos0.image.data;
    for (let i = 0; i < COUNT; i += 1) {
      const s = data[i * 4 + 3];
      const j = Math.min(PATH_N - 1, Math.floor(s * (PATH_N - 1)));
      const spread = (spreadAt(current, s) / current.R) * R;
      data[i * 4] = lut[j * 4] + lut[j * 4 + 2] * seedData[i * 4] * spread;
      data[i * 4 + 1] = lut[j * 4 + 1] + lut[j * 4 + 3] * seedData[i * 4] * spread;
      data[i * 4 + 2] = seedData[i * 4 + 1] * spread * 0.9;
    }
    pos0.needsUpdate = true;
    gpu.renderTexture(pos0, gpu.getCurrentRenderTarget(posVar));
    gpu.renderTexture(pos0, gpu.getAlternateRenderTarget(posVar));
  };

  /* ----- pointer ----- */
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const mouse = { target: new THREE.Vector2(99, 99), pos: new THREE.Vector2(99, 99), prev: new THREE.Vector2(99, 99), on: 0, inside: false, nx: 0, ny: 0, px: 0, py: 0 };
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    mouse.nx = x * 2 - 1;
    mouse.ny = -(y * 2 - 1);
    ndc.set(mouse.nx, mouse.ny);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) {
      if (!mouse.inside) mouse.pos.set(hit.x, hit.y);
      mouse.target.set(hit.x, hit.y);
      mouse.inside = true;
    }
  };
  const onLeave = () => {
    mouse.inside = false;
    mouse.nx = 0;
    mouse.ny = 0;
  };
  hostEl.addEventListener('pointermove', onMove, { passive: true });
  hostEl.addEventListener('pointerdown', onMove, { passive: true });
  hostEl.addEventListener('pointerleave', onLeave);

  /* ----- loop ----- */
  let raf = 0;
  let visible = true;
  let paused = false;
  let t = 0;
  let last = 0;
  let intro = reduce ? 1 : 0;
  const ease = (x) => 1 - (1 - x) ** 3;

  // Homepage stage: scroll progress 0 = both bodies, 1 = close on the Uinxed
  // crystal, 2 = close on SpaceOS-9. Other heroes leave it at 0.
  let travelTarget = 0;
  let travel = 0;
  const shot = { x: 0, y: 0, z: camDist, ox: 0, oy: 0, near: 0, gemX: 0 };
  const frameShot = () => {
    if (mode !== 'duo' || !current) return;
    const s01 = (x) => {
      const k = Math.min(1, Math.max(0, x));
      return k * k * (3 - 2 * k);
    };
    const near = s01(travel);
    const across = s01(travel - 1);
    const [cx, cy] = toWorld(...current.crystal);
    const [px, py] = toWorld(...current.planet);
    const tall = W / H < 0.95;
    const bx = cx + (px - cx) * across;
    const by = cy + (py - cy) * across;
    shot.x = bx * near;
    shot.y = by * near;
    // Pull back a little halfway across so the move reads as one arc.
    const close = (tall ? 0.66 : 0.46) + 0.2 * Math.sin(Math.PI * across);
    shot.z = camDist * (1 + (close - 1) * near);
    shot.ox = (tall ? 0 : -W * 0.2) * near;
    shot.oy = (tall ? H * 0.18 : 0) * near;
    // Clear the copy side: the stream thins out, the crystal drifts off frame
    // once the camera has moved on, and the core dims as we get close to it.
    shot.near = near;
    shot.gemX = -across * 1.5 * (tall ? 0.6 : 1);
    if (near > 0.0005) camera.setViewOffset(W, H, shot.ox, shot.oy, W, H);
    else camera.clearViewOffset();
  };

  const step = (dt) => {
    t += dt;
    travel += (travelTarget - travel) * (1 - Math.exp(-dt * 5));
    if (!reduce) intro = Math.min(1, intro + dt / 2.6);
    const bodies = ease(Math.min(1, t / 1.4));

    const k = 1 - Math.exp(-dt * 10);
    mouse.prev.copy(mouse.pos);
    mouse.pos.lerp(mouse.target, k);
    const vel = mouse.pos.clone().sub(mouse.prev).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 4);
    mouse.on += ((mouse.inside ? 1 : 0) - mouse.on) * (1 - Math.exp(-dt * 6));
    mouse.px += (mouse.nx - mouse.px) * (1 - Math.exp(-dt * 3));
    mouse.py += (mouse.ny - mouse.py) * (1 - Math.exp(-dt * 3));

    shared.uTime.value = t;
    shared.uDt.value = dt;
    const vu = velVar.material.uniforms;
    vu.uMouse.value.copy(mouse.pos);
    vu.uMouseVel.value.copy(vel);
    vu.uMouseOn.value = mouse.on;
    gpu.compute();

    streamMat.uniforms.tPos.value = gpu.getCurrentRenderTarget(posVar).texture;
    streamMat.uniforms.uTime.value = t;
    streamMat.uniforms.uIntro.value = ease(intro);
    streamMat.uniforms.uDim.value = 1 - 0.86 * shot.near;
    starMat.uniforms.uTime.value = t;
    rdMat.uniforms.uTime.value = t;
    planetMat.uniforms.uTime.value = t;
    for (const m of [planetMat, ringMat, rdMat, atmoMat]) m.uniforms.uIntro.value = bodies;
    gemMat.opacity = bodies;
    coreMat.uniforms.uGain.value = (4 - 2.6 * shot.near) * bodies * (0.93 + 0.07 * Math.sin(t * 2.1));
    coreLight.intensity = gemGroup.visible ? 3.2 * bodies : 0;
    flareMat.uniforms.uI.value = bodies * (0.85 + 0.15 * Math.sin(t * 1.3));
    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uIntro.value = bodies;
    planetHalo.material.opacity = 0.16 * bodies;
    gemHalo.material.opacity = 0.22 * bodies;

    planet.rotation.y = t * 0.06;
    const s = gemGroup.userData.scale * (0.82 + 0.18 * bodies);
    gemGroup.scale.setScalar(s);
    gemGroup.rotation.set(0.18 + mouse.py * 0.12, t * 0.28 + mouse.px * 0.35, -0.12 + Math.sin(t * 0.4) * 0.05);
    if (gemGroup.visible) {
      gemGroup.position.x = gemGroup.userData.baseX + shot.gemX;
      gemHalo.position.x = gemGroup.position.x;
    }
    gemGroup.position.y = gemGroup.userData.baseY + Math.sin(t * 0.8) * R * 0.05;
    const br = planetGroup.userData.baseRot || [1.22, 0.18, -0.34];
    planetGroup.rotation.set(br[0], br[1] + mouse.px * (mode === 'spaceos' ? 0.03 : 0.1), br[2]);
    planetGroup.updateMatrixWorld();
    planetGroup.getWorldQuaternion(invQ).invert();
    lightLocal.copy(lightW).applyQuaternion(invQ);

    frameShot();
    camera.position.set(shot.x + mouse.px * 0.06, shot.y + mouse.py * 0.04, shot.z);
    camera.lookAt(shot.x, shot.y, 0);
    composer.render(dt);
  };

  const loop = (now) => {
    const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 1 / 60;
    last = now;
    step(dt);
    raf = requestAnimationFrame(loop);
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
  primePositions();
  if (reduce) {
    // Still frame: settle the simulation briefly, then draw once.
    for (let i = 0; i < 90; i += 1) step(1 / 60);
  } else {
    step(1 / 60);
  }

  let resizeRaf = 0;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      layout();
      if (!raf) step(0.0001);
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
    setPaused(v) {
      paused = v;
      sync();
    },
    canPause: !reduce,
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
      hostEl.removeEventListener('pointerdown', onMove);
      hostEl.removeEventListener('pointerleave', onLeave);
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        mats.forEach((m) => {
          m.map?.dispose?.();
          m.dispose?.();
        });
      });
      [bgTex, envTex, seedTex, pathTex].forEach((x) => x.dispose());
      pmrem.dispose();
      gpu.dispose?.();
      composer.dispose?.();
      renderer.dispose();
    },
  };
}
