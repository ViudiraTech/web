// Shaders for the kernel worlds (see worlds.js). Everything on stage is made of
// the same thing, points of light: two spheres, a ring and the stream that
// links them. All motion is computed in the vertex shaders.

import { STIR_GLSL } from '../home/stir.js';

// Gradient noise on a sine-free hash (after Dave Hoskins, MIT).
const NOISE = /* glsl */ `
vec3 hash33(vec3 p){
  p=fract(p*vec3(0.1031,0.1030,0.0973));p+=dot(p,p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
float noise(vec3 x){
  vec3 i=floor(x);vec3 f=x-i;vec3 u=f*f*(3.0-2.0*f);
  #define G(o) dot(hash33(i+o)*2.0-1.0,f-o)
  return mix(mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),
             mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z);
}`;

/* ---------------------------------------------------------- spheres */

// The body behind the points: a dark, softly lit orb that gives them volume.
export const ORB_VERT = /* glsl */ `
varying vec3 vN;varying vec3 vP;
void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.0);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
export const ORB_FRAG = /* glsl */ `
uniform vec3 uSun;uniform vec3 cDeep;uniform vec3 cRim;uniform float uIntro;varying vec3 vN;varying vec3 vP;
void main(){
  vec3 N=normalize(vN);vec3 V=normalize(cameraPosition-vP);
  float lit=0.5+0.5*dot(N,uSun);float edge=clamp(1.0-dot(N,V),0.0,1.0);
  vec3 c=cDeep*(0.10+1.15*lit*lit*lit);
  c+=cRim*(pow(edge,3.2)*0.62+pow(edge,9.0)*0.9)*(0.06+1.0*lit*lit);
  gl_FragColor=vec4(c*uIntro,1.0);
}`;
export const HALO_VERT = 'varying vec2 vQ;void main(){vQ=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
export const HALO_FRAG = /* glsl */ `
uniform vec3 cRim;uniform vec3 uSun;uniform float uIntro;varying vec2 vQ;
void main(){
  float r=length(vQ);float out_=max(r-1.0,0.0);
  float g=exp(-out_*9.0)*0.30+exp(-out_*2.6)*0.085;
  g*=smoothstep(2.6,1.5,r)*(0.35+0.65*smoothstep(-0.9,0.9,dot(normalize(vQ+1e-5),normalize(uSun.xy+1e-5))));
  gl_FragColor=vec4(cRim*g*uIntro,1.0);
}`;

// Points on the sphere. uKind 0 = Uinxed (living mosaic with ripples of new
// work), 1 = SpaceOS-9 (streaming latitude bands), 2 = Linux (a plain grid).
export const SHELL_VERT = /* glsl */ `
attribute float aSeed;
uniform float uKind;uniform float uTime;uniform float uPixel;uniform float uScale;uniform float uIntro;uniform vec3 uSun;
uniform vec3 cLow;uniform vec3 cMid;uniform vec3 cHigh;
varying vec3 vC;
${NOISE}
${STIR_GLSL}
vec3 yaw(vec3 d,float a){float c=cos(a);float s=sin(a);return vec3(c*d.x+s*d.z,d.y,c*d.z-s*d.x);}
void main(){
  vec3 d=position;float f;float spark=0.0;
  if(uKind>1.5){
    f=0.42;
  }else if(uKind>0.5){
    // Neighbouring bands drift at different speeds.
    d=yaw(d,uTime*(0.030+0.030*sin(d.y*9.0)));
    float w=noise(vec3(d.x*2.2,d.y*3.4,d.z*2.2)+3.0)*0.10+noise(vec3(d.x*6.0,d.y*9.0,d.z*6.0))*0.035;
    float y=d.y+w;
    f=0.5+0.30*sin(y*15.0+0.4)+0.20*sin(y*31.0+1.7)+0.18*sin(y*6.0+2.2);
    f=smoothstep(0.12,1.02,f);
    vec3 e=(d-normalize(vec3(0.38,-0.30,0.87)))*vec3(1.0,2.0,1.0);
    f=mix(f,1.05,exp(-dot(e,e)*34.0));
  }else{
    // Silk: long folds that lean, bend and drift, never quite repeating.
    vec3 q=d*vec3(0.95,0.8,0.95)+vec3(0.0,uTime*0.016,4.0);
    float n=noise(q)*2.6+noise(q*2.1+7.0)*0.8;
    float y=dot(d,normalize(vec3(0.42,0.86,0.28)));
    float a1=y*7.5+n*2.4-uTime*0.05;
    f=0.50+0.34*sin(a1)+0.17*sin(a1*2.7+1.3)+0.12*sin(a1*6.1+0.7);
    f=0.10+0.90*smoothstep(0.05,1.08,f);
    // Ripples spread from a few places in turn, like commits landing.
    for(int i=0;i<4;i++){
      float k=float(i);float ph=fract(uTime*0.055+k*0.27);
      vec3 c=normalize(hash33(vec3(k*3.1+floor(uTime*0.055+k*0.27),k+2.0,5.0))*2.0-1.0);
      float a=acos(clamp(dot(d,c),-1.0,1.0));
      float front=(a-ph*1.5)*17.0;
      spark+=exp(-front*front)*(1.0-ph)*smoothstep(0.0,0.08,ph);
    }
  }
  vec4 w=modelMatrix*vec4(d,1.0);vec3 N=normalize(mat3(modelMatrix)*d);
  gl_Position=projectionMatrix*viewMatrix*w;
  float moved=stir(gl_Position,aSeed,0.42);
  float facing=dot(N,normalize(cameraPosition-w.xyz));
  float lit=0.5+0.5*dot(N,uSun);lit=mix(0.05,1.0,lit*lit*(1.4-0.4*lit));
  float front=smoothstep(-0.05,0.12,facing);
  float tw=0.86+0.14*sin(uTime*(0.6+aSeed*1.5)+aSeed*40.0);
  vec3 c=f<0.5?mix(cLow,cMid,f*2.0):mix(cMid,cHigh,f*2.0-1.0);
  c=mix(c,cHigh*1.35,clamp(spark,0.0,1.0)*0.75);
  float a=(0.16+0.95*f*f+spark*0.8+moved*0.5)*lit*tw*front;
  if(uKind>1.5)a=1.5*(0.25+0.75*lit)*front;
  float size=(0.42+0.72*f+spark*0.35)*uScale;
  // Emerges from the centre of the disc outwards.
  float in_=smoothstep(0.0,0.5,uIntro*1.5-(1.0-max(facing,0.0)));
  gl_PointSize=max(size*uPixel,0.9);
  a*=min(size*uPixel/0.9,1.0);
  vC=c*a*in_;
}`;

export const DOT_FRAG = /* glsl */ `
varying vec3 vC;
void main(){float r=length(gl_PointCoord*2.0-1.0);float a=1.0-smoothstep(0.62,1.0,r);if(a<=0.0)discard;gl_FragColor=vec4(vC*a,1.0);}`;

/* ------------------------------------------------------------- ring */

// aRing: x angle, y radius in planet radii, z seed, w brightness.
export const RING_VERT = /* glsl */ `
attribute vec4 aRing;
uniform float uTime;uniform float uPixel;uniform float uScale;uniform float uIntro;uniform vec3 uSun;uniform vec3 uCenter;uniform float uRadius;
uniform vec3 cLow;uniform vec3 cMid;uniform vec3 cHigh;
varying vec3 vC;
${STIR_GLSL}
void main(){
  float a=aRing.x+uTime*0.10/pow(aRing.y,1.5);
  vec4 w=modelMatrix*vec4(cos(a)*aRing.y,(fract(aRing.z*17.0)-0.5)*0.012,sin(a)*aRing.y,1.0);
  gl_Position=projectionMatrix*viewMatrix*w;
  float moved=stir(gl_Position,fract(aRing.z*53.0),1.0);
  vec3 p=(w.xyz-uCenter)/uRadius;float al=dot(p,uSun);
  float shade=al<0.0?smoothstep(0.90,1.12,length(p-uSun*al)):1.0;
  float side=0.45+0.55*(0.5+0.5*dot(normalize(p),normalize(vec3(uSun.xy,uSun.z*0.4))));
  float tw=0.75+0.25*sin(uTime*(0.8+aRing.z*2.0)+aRing.z*60.0);
  float glint=step(0.988,aRing.z);
  vec3 c=mix(mix(cMid,cHigh,aRing.w),vec3(1.0,0.86,0.62),step(0.95,fract(aRing.z*7.0))*0.7);
  float size=(0.55+0.45*fract(aRing.z*31.0)+glint*0.9)*uScale*(1.0+moved*0.5);
  gl_PointSize=max(size*uPixel,0.9);
  float in_=smoothstep(0.0,0.35,uIntro*1.35-(aRing.y-1.2)*0.9);
  vC=c*(0.10+0.95*aRing.w+glint*0.9+moved*0.7)*tw*side*(0.05+0.95*shade)*in_*min(size*uPixel/0.9,1.0);
}`;

/* ----------------------------------------------------------- stream */

// aFlow: x phase, y strand, z spread, w seed. The stream leaves the ring of
// SpaceOS-9 on a curve, then winds around Uinxed and sinks into it.
export const FLOW_VERT = /* glsl */ `
attribute vec4 aFlow;
uniform vec3 uP[4];uniform vec3 uCenter;uniform float uWrap;uniform float uWide;
uniform float uTime;uniform float uPixel;uniform float uAlpha;uniform float uIntro;
uniform vec3 cIce;uniform vec3 cWhite;uniform vec3 cGold;uniform vec3 cAmber;
varying vec3 vC;varying float vKind;
${NOISE}
${STIR_GLSL}
vec3 along(float s){
  float cut=uWrap>0.0?0.60:1.0;
  if(s<cut){float t=s/cut;float k=1.0-t;return uP[0]*k*k*k+uP[1]*3.0*k*k*t+uP[2]*3.0*k*t*t+uP[3]*t*t*t;}
  vec3 r=uP[3]-uCenter;float R=length(r);vec3 e1=r/R;
  vec3 v=uP[3]-uP[2];vec3 e2=normalize(v-e1*dot(v,e1));
  float a=(s-cut)/(1.0-cut);float th=a*uWrap;
  return uCenter+(e1*cos(th)+e2*sin(th))*R*(1.0-0.10*a*a);
}
void main(){
  float h=aFlow.w;
  float s=fract(aFlow.x+uTime*(0.012+0.007*h));
  vec3 p=along(s);vec3 T=normalize(along(min(s+0.004,1.0))-along(max(s-0.004,0.0))+1e-6);
  vec3 A=normalize(cross(T,vec3(0.0,0.25,1.0)));vec3 B=cross(T,A);
  // Seven strands braided around the path; the rest is loose scatter.
  float wide=uWide*(0.10+0.90*pow(max(sin(3.14159*pow(max(s,1e-4),0.8)),0.0),1.4))*mix(1.0,0.55,smoothstep(0.55,0.8,s));
  float ang=aFlow.y*0.8976+s*7.0-uTime*0.10+sin(s*9.0+aFlow.y*2.1)*0.7;
  float rad=wide*(0.35+0.65*fract(aFlow.y*0.37+0.2));
  vec2 off=vec2(cos(ang),sin(ang)*0.55)*rad;
  vec2 loose=(hash33(vec3(h*91.0,h*37.0,h*11.0)).xy+hash33(vec3(h*13.0,h*71.0,h*53.0)).xy-1.0);
  off=mix(off+loose*wide*0.10,loose*wide*1.35,aFlow.z);
  float wob=noise(vec3(s*5.0,aFlow.y,uTime*0.10))*wide*0.6;
  p+=A*(off.x+wob)+B*off.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);
  float moved=stir(gl_Position,fract(h*41.3),1.15);
  float k1=fract(h*7.13);float k2=fract(h*23.7);
  vKind=0.0;float size=mix(0.75,1.75,k1*k1);float a=mix(0.35,1.0,k2);
  if(h>0.992){vKind=2.0;size=mix(7.0,14.0,k1);a=0.045;}
  else if(h>0.966){vKind=1.0;size=mix(5.5,11.0,k1);a=0.85;}
  float tw=0.6+0.4*sin(uTime*(0.8+2.6*k2)+h*90.0);
  float end_=smoothstep(0.0,0.06,s)*(1.0-smoothstep(0.80,1.0,s));
  float in_=smoothstep(s-0.08,s,uIntro*1.1);
  float hot=smoothstep(0.18,0.72,s);
  vec3 cool=mix(cIce,cWhite,step(0.72,k1));vec3 warm=mix(mix(cAmber,cGold,step(0.35,k2)),cWhite,step(0.90,k1));
  vC=mix(cool,warm,step(k2,hot))*a*tw*end_*in_*uAlpha*(1.0+moved*1.1);
  gl_PointSize=size*uPixel*(1.0+moved*0.45);
}`;
export const FLOW_FRAG = /* glsl */ `
varying vec3 vC;varying float vKind;
void main(){
  vec2 c=gl_PointCoord*2.0-1.0;float r2=dot(c,c);if(r2>1.0)discard;
  float a;
  if(vKind>1.5)a=smoothstep(1.0,0.72,sqrt(r2));
  else if(vKind>0.5)a=exp(-r2*46.0)*1.5+(exp(-abs(c.x)*30.0)*exp(-abs(c.y)*4.2)+exp(-abs(c.y)*30.0)*exp(-abs(c.x)*4.2))*0.6*(1.0-r2);
  else a=exp(-r2*3.2);
  gl_FragColor=vec4(vC*a,1.0);
}`;

/* ------------------------------------------------------- background */

export const STAR_VERT = /* glsl */ `
attribute vec3 aStar;uniform float uPixel;uniform float uTime;uniform vec2 uShift;varying vec3 vC;
${STIR_GLSL}
void main(){
  vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0);p.xy+=uShift*p.w;
  float moved=stir(p,aStar.z,0.8);gl_Position=p;
  float m=aStar.x;gl_PointSize=(1.0+m*1.6)*uPixel*(1.0+moved*0.5);
  vC=mix(vec3(1.0,0.84,0.66),vec3(0.70,0.82,1.0),aStar.y)*(0.10+m*m*1.1)*(0.8+0.2*sin(uTime*(0.4+aStar.z)+aStar.z*50.0)+moved);
}`;
export const STAR_FRAG = /* glsl */ `
uniform float uIntro;varying vec3 vC;
void main(){vec2 c=gl_PointCoord*2.0-1.0;float r=dot(c,c);if(r>1.0)discard;gl_FragColor=vec4(vC*exp(-r*3.4)*uIntro,1.0);}`;

// Final grade: filmic curve, sRGB and a triangular dither that keeps the dark
// gradients free of banding.
export const GRADE = {
  uniforms: { tDiffuse: { value: null }, uSeed: { value: 0 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;uniform float uSeed;varying vec2 vUv;
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  vec3 x=texture2D(tDiffuse,vUv).rgb;
  x=clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);
  x=mix(x*12.92,1.055*pow(max(x,vec3(1e-5)),vec3(1.0/2.4))-0.055,step(vec3(0.0031308),x));
  float n=h12(gl_FragCoord.xy+uSeed)+h12(gl_FragCoord.xy+uSeed+71.7)-1.0;
  gl_FragColor=vec4(x+n/255.0,1.0);
}`,
};
