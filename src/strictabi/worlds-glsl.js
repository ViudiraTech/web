// Shaders for the two kernel worlds (see worlds.js).
//
// Surfaces are synthesised once into cube maps, so the terrain, city lights
// and storm bands can be as detailed as we like while each frame only samples
// textures. Everything is lit by one sun with an analytic atmosphere.

// Gradient noise with analytic derivatives (after Inigo Quilez, MIT) on a
// sine-free hash (after Dave Hoskins, MIT).
const NOISE = /* glsl */ `
vec3 hash33(vec3 p){
  p=fract(p*vec3(0.1031,0.1030,0.0973));p+=dot(p,p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
vec4 noised(vec3 x){
  vec3 i=floor(x);vec3 f=x-i;
  vec3 u=f*f*f*(f*(f*6.0-15.0)+10.0);vec3 du=30.0*f*f*(f*(f-2.0)+1.0);
  vec3 ga=hash33(i)*2.0-1.0;vec3 gb=hash33(i+vec3(1,0,0))*2.0-1.0;
  vec3 gc=hash33(i+vec3(0,1,0))*2.0-1.0;vec3 gd=hash33(i+vec3(1,1,0))*2.0-1.0;
  vec3 ge=hash33(i+vec3(0,0,1))*2.0-1.0;vec3 gf=hash33(i+vec3(1,0,1))*2.0-1.0;
  vec3 gg=hash33(i+vec3(0,1,1))*2.0-1.0;vec3 gh=hash33(i+vec3(1,1,1))*2.0-1.0;
  float va=dot(ga,f);float vb=dot(gb,f-vec3(1,0,0));
  float vc=dot(gc,f-vec3(0,1,0));float vd=dot(gd,f-vec3(1,1,0));
  float ve=dot(ge,f-vec3(0,0,1));float vf=dot(gf,f-vec3(1,0,1));
  float vg=dot(gg,f-vec3(0,1,1));float vh=dot(gh,f-vec3(1,1,1));
  float v=va+u.x*(vb-va)+u.y*(vc-va)+u.z*(ve-va)+u.x*u.y*(va-vb-vc+vd)+u.y*u.z*(va-vc-ve+vg)+u.z*u.x*(va-vb-ve+vf)+(-va+vb+vc-vd+ve-vf-vg+vh)*u.x*u.y*u.z;
  vec3 d=ga+u.x*(gb-ga)+u.y*(gc-ga)+u.z*(ge-ga)+u.x*u.y*(ga-gb-gc+gd)+u.y*u.z*(ga-gc-ge+gg)+u.z*u.x*(ga-gb-ge+gf)+(-ga+gb+gc-gd+ge-gf-gg+gh)*u.x*u.y*u.z
    +du*(vec3(vb,vc,ve)-va+u.yzx*vec3(va-vb-vc+vd,va-vc-ve+vg,va-vb-ve+vf)+u.zxy*vec3(va-vb-ve+vf,va-vb-vc+vd,va-vc-ve+vg)+u.yzx*u.zxy*(-va+vb+vc-vd+ve-vf-vg+vh));
  return vec4(v,d);
}
float noise(vec3 p){return noised(p).x;}
const mat3 ROT=mat3(0.0,0.8,0.6,-0.8,0.36,-0.48,-0.6,-0.48,0.64);
float fbm(vec3 p,int oct){float a=0.5;float s=0.0;for(int i=0;i<oct;i++){s+=a*noise(p);p=ROT*p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}
float ridged(vec3 p,int oct){float a=0.5;float s=0.0;float w=1.0;for(int i=0;i<oct;i++){float n=1.0-abs(noise(p)*1.7);n*=n*w;w=clamp(n*1.6,0.0,1.0);s+=a*n;p=ROT*p*2.07+vec3(3.1,1.2,7.7);a*=0.5;}return s;}
// Nearest and second-nearest distance plus the id of the nearest cell.
vec3 cells(vec3 p){
  vec3 i=floor(p);vec3 f=p-i;float a=9.0;float b=9.0;float id=0.0;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec3 g=vec3(x,y,z);vec3 h=hash33(i+g);float d=length(g+h-f);
    if(d<a){b=a;a=d;id=h.x*0.7+h.z*0.3;}else if(d<b)b=d;
  }
  return vec3(a,b,id);
}`;

export const BAKE_VERT = /* glsl */ `
varying vec2 vUv2;
void main(){vUv2=position.xy;gl_Position=vec4(position.xy,0.0,1.0);}`;

const FACE = /* glsl */ `
uniform int uFace;varying vec2 vUv2;
vec3 faceDir(){
  float u=vUv2.x;float v=vUv2.y;
  if(uFace==0)return normalize(vec3(1.0,-v,-u));
  if(uFace==1)return normalize(vec3(-1.0,-v,u));
  if(uFace==2)return normalize(vec3(u,1.0,v));
  if(uFace==3)return normalize(vec3(u,-1.0,-v));
  if(uFace==4)return normalize(vec3(u,-v,1.0));
  return normalize(vec3(-u,-v,-1.0));
}`;

// Uinxed: r = height (0 is sea level), g = ground tone, b = lights, a = cloud.
export const BAKE_TERRA = /* glsl */ `
${FACE}
${NOISE}
vec3 swirl(vec3 d,vec3 c,float turn,float size){
  c=normalize(c);float k=exp(-dot(d-c,d-c)/(size*size));float a=turn*k;
  return d*cos(a)+cross(c,d)*sin(a)+c*dot(c,d)*(1.0-cos(a));
}
void main(){
  vec3 d=faceDir();
  vec3 w=vec3(fbm(d*1.7+3.1,5),fbm(d*1.7+17.7,5),fbm(d*1.7+41.3,5));
  float base=fbm(d*1.45+w*1.1+vec3(5.0,2.0,8.0),7)*1.9;
  float rough=fbm(d*7.0+w*2.0,7);
  float h=base+rough*0.30+0.015;
  float ridge=ridged(d*4.6+w*1.6,7);
  float height=h>0.0?0.05*smoothstep(0.0,0.03,h)+h*0.35+ridge*smoothstep(0.03,0.45,h)*0.62:h;
  float tone=fbm(d*3.1+w*2.4+9.0,6)*0.9+0.5;

  // People settle along coasts and valleys; roads join the settlements.
  float coast=exp(-abs(h-0.035)*9.0);
  float valley=1.0-smoothstep(0.18,0.5,ridge*smoothstep(0.03,0.45,h));
  float where=smoothstep(-0.08,0.34,fbm(d*2.6+21.0,4)+0.12*coast);
  float pop=smoothstep(0.004,0.02,h)*valley*where*(0.32+0.95*coast);
  vec3 j=vec3(noise(d*22.0),noise(d*22.0+7.0),noise(d*22.0+19.0))*0.05;
  vec3 c1=cells((d+j)*7.5);vec3 c2=cells((d+j*0.6)*19.0+4.0);vec3 c3=cells(d*52.0+11.0);vec3 c4=cells(d*118.0+31.0);
  float road1=smoothstep(0.022,0.0,c1.y-c1.x);
  float road2=smoothstep(0.045,0.0,c2.y-c2.x);
  float town1=(exp(-c1.x*c1.x*150.0)+0.25*exp(-c1.x*c1.x*26.0))*step(0.25,c1.z);
  float town2=(exp(-c2.x*c2.x*110.0)+0.2*exp(-c2.x*c2.x*20.0))*step(0.42,c2.z);
  float speck=smoothstep(0.24,0.03,c3.x)*step(0.5,c3.z)+smoothstep(0.36,0.05,c4.x)*step(0.45,c4.z)*0.85;
  float grain=0.12+0.88*smoothstep(0.52,0.06,c4.x);
  float lights=pop*(town1*2.6*grain+town2*1.5*grain+speck*(0.16+0.8*town1+0.5*town2+0.25*pop)+(road1*0.34+road2*0.17)*(0.4+0.6*grain));

  // Weather: warped fronts wound up by a few cyclones.
  vec3 q=d;
  q=swirl(q,vec3(0.35,0.42,0.84),3.6,0.30);q=swirl(q,vec3(-0.62,-0.38,0.68),-3.2,0.34);
  q=swirl(q,vec3(-0.75,0.5,-0.4),3.4,0.28);q=swirl(q,vec3(0.8,-0.45,-0.35),-3.8,0.32);
  q=swirl(q,vec3(-0.2,0.72,0.55),2.6,0.22);q=swirl(q,vec3(0.55,-0.2,0.81),-2.4,0.20);
  vec3 cw=vec3(fbm(q*2.4+61.0,5),fbm(q*2.4+73.0,5),fbm(q*2.4+87.0,5));
  float front=fbm(vec3(q.x,q.y*1.7,q.z)*2.1+cw*1.5+30.0,7)*1.8;
  float wisp=ridged(q*5.0+cw*2.6,6);
  float belt=0.10*cos(d.y*9.0);
  float cloud=smoothstep(-0.02,0.58,front+(wisp-0.42)*0.62+belt);
  gl_FragColor=vec4(height,clamp(tone,0.0,1.0),lights,cloud);
}`;

// SpaceOS-9: latitude bands carried along a divergence-free flow for a while.
// r = band tone, g = fine filaments, b = bright cells, a = relief.
export const BAKE_GIANT = /* glsl */ `
${FACE}
${NOISE}
float jets(float y){return 0.55*sin(y*13.0+0.6)+0.35*sin(y*23.0+2.1)+0.25*sin(y*41.0+0.4);}
vec3 flow(vec3 d){
  float shear=0.45+0.55*abs(cos(d.y*13.0+0.6));
  vec3 g=noised(d*vec3(4.0,6.5,4.0)).yzw*vec3(4.0,6.5,4.0)*0.030*shear;
  g+=noised(d*vec3(10.0,15.0,10.0)+7.0).yzw*vec3(10.0,15.0,10.0)*0.0085*shear;
  g+=noised(d*vec3(25.0,36.0,25.0)+19.0).yzw*vec3(25.0,36.0,25.0)*0.0026;
  g+=noised(d*vec3(61.0,80.0,61.0)+3.0).yzw*vec3(61.0,80.0,61.0)*0.00055;
  vec3 v=cross(d,g);
  float c=sqrt(max(1.0-d.y*d.y,0.0));
  v+=normalize(cross(vec3(0.0,1.0,0.0),d)+1e-5)*jets(d.y)*c*0.18;
  // One long-lived oval storm and a smaller companion.
  vec3 s1=normalize(vec3(0.45,-0.36,0.82));vec3 e1=(d-s1)*vec3(1.0,1.9,1.0);
  v+=cross(s1,d)*exp(-dot(e1,e1)/0.017)*7.0;
  vec3 s2=normalize(vec3(-0.35,0.33,0.88));vec3 e2=(d-s2)*vec3(1.0,1.8,1.0);
  v+=cross(s2,d)*exp(-dot(e2,e2)/0.0035)*-9.0;
  return v;
}
float tone(float y){
  float b=0.0;
  b+=noise(vec3(y*3.1,1.3,4.0))*0.9;b+=noise(vec3(y*7.3,5.3,2.0))*0.75;
  b+=noise(vec3(y*17.0,9.3,7.0))*0.55;b+=noise(vec3(y*39.0,2.3,8.0))*0.32;
  b+=noise(vec3(y*83.0,6.3,1.0))*0.16;
  return b;
}
void main(){
  vec3 d=faceDir();vec3 p=d;
  const float STEP=0.034;
  for(int i=0;i<22;i++){p=normalize(p-flow(p)*STEP);}
  float t=tone(p.y);
  float fil=noise(p*vec3(9.0,70.0,9.0))*0.6+noise(p*vec3(26.0,150.0,26.0)+5.0)*0.4;
  float puff=smoothstep(0.18,0.55,noise(p*vec3(16.0,30.0,16.0)+13.0))*smoothstep(0.1,0.5,noise(p*3.0+31.0)+0.2);
  vec3 s1=normalize(vec3(0.45,-0.36,0.82));vec3 e1=(d-s1)*vec3(1.0,1.9,1.0);
  float eye=exp(-dot(e1,e1)/0.010);
  gl_FragColor=vec4(t*0.5+0.5,fil*0.5+0.5,clamp(puff*0.6+eye*0.55,0.0,1.0),t*0.35+fil*0.25);
}`;

// Linux, the reference: an airless, cratered moon in neutral grey.
export const BAKE_MOON = /* glsl */ `
${FACE}
${NOISE}
vec2 crater(vec3 p,float s,float keep){
  vec3 q=p*s;vec3 i=floor(q);vec3 f=q-i;float h=0.0;float ray=0.0;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec3 g=vec3(x,y,z);vec3 r=hash33(i+g+s);if(r.y>keep)continue;
    float rad=0.16+0.30*r.x*r.x;float d=length(g+hash33(i+g+s*1.7)*0.8+0.1-f)/rad;
    if(d<2.4){
      float bowl=d<1.0?(d*d-1.0)*0.9:0.0;float rim=exp(-(d-1.0)*(d-1.0)*22.0)*0.42;
      h+=(max(bowl,-0.62)+rim)*rad;ray+=exp(-d*1.6)*step(0.86,r.z)*rad;
    }
  }
  return vec2(h/s,ray);
}
void main(){
  vec3 d=faceDir();
  vec3 w=vec3(noise(d*9.0),noise(d*9.0+5.0),noise(d*9.0+11.0))*0.025;vec3 p=d+w;
  vec2 c=vec2(0.0);
  c+=crater(p,3.0,0.45);c+=crater(p,6.0,0.55);c+=crater(p,12.0,0.6);c+=crater(p,25.0,0.65);c+=crater(p,52.0,0.7);c+=crater(p,104.0,0.7);
  float maria=smoothstep(0.02,0.30,fbm(d*1.5+vec3(2.0,7.0,4.0),6)*1.7);
  float h=c.x*(1.0-maria*0.55)+fbm(d*14.0,7)*0.02*(1.0-maria*0.6);
  gl_FragColor=vec4(h*6.0,0.55+fbm(d*8.0+4.0,6)*0.5+c.y*0.5,maria,0.0);
}`;

export const BODY_VERT = /* glsl */ `
varying vec3 vN;varying vec3 vP;
void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.0);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;

// Path length through the atmosphere towards the sun, in scale heights.
const AIR = /* glsl */ `
uniform vec3 uTau;
float airmass(float mu){
  return mu>0.0?1.0/(mu+0.094*exp(-7.0*mu)):10.6*exp(min(mu*mu*36.0,5.0));
}
vec3 sunlight(float mu){return exp(-uTau*airmass(mu));}`;

const BUMP = /* glsl */ `
vec3 bump(samplerCube map,vec3 d,float k,float e,float sea){
  vec3 t=normalize(cross(d,abs(d.y)<0.95?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0)));vec3 b=cross(d,t);
  float x=max(texture(map,d+t*e).r,sea)-max(texture(map,d-t*e).r,sea);
  float y=max(texture(map,d+b*e).r,sea)-max(texture(map,d-b*e).r,sea);
  return normalize(d-(t*x+b*y)*k/e);
}`;

export const TERRA_FRAG = /* glsl */ `
uniform samplerCube tMap;uniform mat3 uToBody;uniform vec3 uSun;uniform float uIntro;uniform float uDrift;uniform float uLights;uniform float uTexel;
varying vec3 vN;varying vec3 vP;
${AIR}
${BUMP}
vec3 turn(vec3 d,float a){float c=cos(a);float s=sin(a);return vec3(c*d.x+s*d.z,d.y,c*d.z-s*d.x);}
void main(){
  vec3 N=normalize(vN);vec3 V=normalize(cameraPosition-vP);vec3 L=uSun;
  vec3 d=uToBody*N;vec3 l=uToBody*L;
  vec4 m=texture(tMap,d);
  float land=smoothstep(-0.004,0.010,m.r);
  float h=max(m.r,0.0);
  vec3 nb=bump(tMap,d,0.030,uTexel*1.2,0.0);
  vec3 Nb=normalize(nb*uToBody);

  vec3 ground=mix(vec3(0.105,0.060,0.034),vec3(0.34,0.205,0.105),smoothstep(0.15,0.8,m.g));
  ground=mix(ground,vec3(0.46,0.35,0.235),smoothstep(0.16,0.42,h));
  ground=mix(ground,vec3(0.80,0.75,0.69),smoothstep(0.42,0.62,h+0.30*smoothstep(0.62,0.95,abs(d.y))));
  vec3 sea=mix(vec3(0.0035,0.0075,0.0115),vec3(0.012,0.030,0.036),smoothstep(-0.22,0.0,m.r));
  vec3 albedo=mix(sea,ground,land);

  float mu=dot(N,L);
  vec3 sun=sunlight(mu)*vec3(1.0,0.94,0.86)*2.3;
  float cloud=texture(tMap,turn(d,uDrift)).a;
  vec3 lt=l-d*dot(l,d);
  float shade=texture(tMap,turn(normalize(d+lt*0.014),uDrift)).a;
  float day=smoothstep(-0.02,0.03,mu);
  vec3 col=albedo*sun*max(dot(Nb,L),0.0)*day*(1.0-0.72*shade);

  // Sun glint on open water.
  vec3 H=normalize(L+V);float nh=max(dot(N,H),0.0);
  float fres=0.02+0.98*pow(1.0-max(dot(H,V),0.0),5.0);
  col+=sun*fres*(pow(nh,90.0)*2.2+pow(nh,900.0)*7.0)*(1.0-land)*(1.0-cloud)*max(mu,0.0);

  // Clouds: wrapped light, darker cores, a little relief from their own slope.
  float slope=clamp((cloud-shade)*1.5,-0.45,0.45);
  vec3 cloudCol=sun*vec3(0.52,0.495,0.465)*clamp(mu*0.94+0.06,0.0,1.0)*day*(1.0+slope);
  col=mix(col,cloudCol,cloud*0.94);

  // Night side.
  float night=smoothstep(0.10,-0.16,mu);
  float glow=m.b*land;
  vec3 lamp=mix(vec3(1.0,0.50,0.17),vec3(1.0,0.80,0.50),smoothstep(0.3,1.6,glow));
  col+=lamp*glow*night*uLights*(1.0-0.86*cloud);
  col+=albedo*vec3(0.010,0.013,0.020)*(1.0-day)+vec3(0.0011,0.0013,0.0018)*cloud*(1.0-day);

  // Loss along the way back to the eye.
  col*=exp(-uTau*0.45*min(1.0/max(dot(N,V),0.09),11.0)*0.6);
  gl_FragColor=vec4(col*uIntro,1.0);
}`;

export const MOON_FRAG = /* glsl */ `
uniform samplerCube tMap;uniform mat3 uToBody;uniform vec3 uSun;uniform float uIntro;uniform float uTexel;
varying vec3 vN;varying vec3 vP;
${BUMP}
void main(){
  vec3 N=normalize(vN);vec3 V=normalize(cameraPosition-vP);
  vec3 d=uToBody*N;vec4 m=texture(tMap,d);
  vec3 Nb=normalize(bump(tMap,d,0.075,uTexel*1.6,-9.0)*uToBody);
  vec3 albedo=mix(vec3(0.150,0.148,0.145),vec3(0.052,0.054,0.058),m.b*0.85)*(0.5+m.g*0.9);
  float mu=max(dot(Nb,uSun),0.0);float mv=max(dot(N,V),0.05);
  float ls=mu/(mu+mv)*1.55;
  gl_FragColor=vec4(albedo*mix(mu,ls,0.55)*smoothstep(-0.02,0.05,dot(N,uSun))*3.0*uIntro,1.0);
}`;

export const GIANT_FRAG = /* glsl */ `
uniform samplerCube tMap;uniform sampler2D tRing;uniform mat3 uToBody;uniform vec3 uSun;uniform vec3 uPole;uniform float uIntro;uniform float uTexel;uniform vec2 uRingSpan;
varying vec3 vN;varying vec3 vP;
${AIR}
${BUMP}
void main(){
  vec3 N=normalize(vN);vec3 V=normalize(cameraPosition-vP);vec3 L=uSun;
  vec3 d=uToBody*N;vec4 m=texture(tMap,d);
  vec3 Nb=normalize(bump(tMap,d,0.0032,uTexel*1.5,-9.0)*uToBody);
  float t=m.r+(m.g-0.5)*0.22;
  vec3 col=mix(vec3(0.030,0.078,0.200),vec3(0.085,0.190,0.400),smoothstep(0.18,0.48,t));
  col=mix(col,vec3(0.235,0.390,0.600),smoothstep(0.46,0.70,t));
  col=mix(col,vec3(0.560,0.650,0.730),smoothstep(0.68,0.98,t));
  col=mix(col,vec3(0.70,0.76,0.81),m.b*0.42);
  col=mix(col,vec3(0.022,0.060,0.150),smoothstep(0.55,0.98,abs(d.y))*0.75);

  float mu=dot(N,L);float mv=max(dot(N,V),0.0);
  vec3 sun=sunlight(mu)*vec3(1.0,0.97,0.93)*1.75;
  float lit=max(dot(Nb,L),0.0);
  // Minnaert limb darkening: gas giants fall off towards the edge.
  lit=pow(lit,0.86)*pow(max(mv,0.02),0.20)*smoothstep(-0.03,0.06,mu);

  // Shadow of the rings.
  float k=-dot(N,uPole)/dot(L,uPole);
  if(k>0.0){
    float r=length(N+L*k);float u=(r-uRingSpan.x)/(uRingSpan.y-uRingSpan.x);
    float a=(u>0.0&&u<1.0)?textureLod(tRing,vec2(u,0.5),5.0).a:0.0;
    lit*=1.0-a*0.90;
  }
  vec3 c=col*sun*lit;
  // Ring light on the night side.
  c+=col*vec3(0.010,0.014,0.022)*smoothstep(0.1,-0.3,mu)*(0.4+0.6*abs(dot(N,uPole)));
  c*=exp(-uTau*0.4*min(1.0/max(mv,0.1),10.0));
  gl_FragColor=vec4(c*uIntro,1.0);
}`;

export const AIR_FRAG = /* glsl */ `
uniform vec3 uCenter;uniform float uRadius;uniform float uTop;uniform float uScaleH;uniform vec3 uSun;uniform vec3 uTint;uniform float uGain;uniform float uIntro;
varying vec3 vN;varying vec3 vP;
${AIR}
void main(){
  vec3 o=(cameraPosition-uCenter)/uRadius;vec3 rd=normalize(vP-cameraPosition);
  float b=dot(o,rd);float oo=dot(o,o);
  float q=b*b-oo+uTop*uTop;if(q<=0.0)discard;
  float t0=max(-b-sqrt(q),0.0);float t1=-b+sqrt(q);
  float g=b*b-oo+1.0;
  if(g>0.0&&-b-sqrt(g)>0.0)t1=-b-sqrt(g);
  const int N=14;float dt=(t1-t0)/float(N);float od=0.0;vec3 sum=vec3(0.0);
  for(int i=0;i<N;i++){
    vec3 p=o+rd*(t0+(float(i)+0.5)*dt);float r=length(p);
    float rho=exp(-(r-1.0)/uScaleH);od+=rho*dt/uScaleH;
    float pl=dot(p,uSun);float mu=pl/r;
    float dark=pl<0.0?smoothstep(0.972,1.012,sqrt(max(r*r-pl*pl,0.0))):1.0;
    sum+=exp(-uTau*(od+rho*airmass(mu)))*rho*dark;
  }
  float cosT=dot(rd,uSun);
  float phase=0.75*(1.0+cosT*cosT)*0.6+0.4*(1.0-0.5776)/pow(1.0+0.5776-1.52*cosT,1.5);
  vec3 c=sum*dt/uScaleH*uTau*uTint*phase*uGain;
  gl_FragColor=vec4(c*uIntro,1.0);
}`;

export const RING_FRAG = /* glsl */ `
uniform sampler2D tRing;uniform vec3 uCenter;uniform float uRadius;uniform vec3 uSun;uniform vec3 uPole;uniform vec2 uRingSpan;uniform float uIntro;
varying vec3 vN;varying vec3 vP;
void main(){
  vec3 p=(vP-uCenter)/uRadius;float r=length(p);
  float u=(r-uRingSpan.x)/(uRingSpan.y-uRingSpan.x);if(u<0.0||u>1.0)discard;
  vec4 tx=texture(tRing,vec2(u,0.5));
  vec3 V=normalize(cameraPosition-vP);
  float sunSide=dot(uSun,uPole);float eyeSide=dot(V,uPole);
  float slant=1.0/max(abs(eyeSide),0.12);
  float a=1.0-pow(1.0-clamp(tx.a,0.0,0.995),clamp(slant*0.35,0.8,2.2));
  // Lit face reflects; the far face only shows what leaks through thin parts.
  float reflect_=0.95*tx.a;
  float leak=tx.a*(1.0-tx.a)*1.9;
  float face=smoothstep(-0.03,0.03,sunSide*eyeSide);
  float cosT=dot(-V,uSun);
  float forward=0.35/pow(1.0+0.5625-1.5*cosT,1.5);
  float light=mix(leak*0.75,reflect_*(0.72+0.5*tx.g*tx.g),face)+leak*forward*0.9;
  // The planet's shadow falls across the rings.
  float along=dot(p,uSun);float perp=length(p-uSun*along);
  float shadow=along<0.0?smoothstep(0.985,1.02,perp):1.0;
  vec3 c=tx.rgb*vec3(1.0,0.97,0.93)*light*(0.006+shadow)*0.62*(0.55+0.75*abs(sunSide));
  gl_FragColor=vec4(c*uIntro,a*uIntro);
}`;

// The link: trains of small craft on the transfer orbit from SpaceOS-9 to
// Uinxed, and the ones already circling Uinxed. They only shine in sunlight.
const CRAFT = /* glsl */ `
uniform vec3 uCenter;uniform float uRadius;uniform vec3 uSun;
float sunlit(vec3 w){
  vec3 q=(w-uCenter)/uRadius;float al=dot(q,uSun);
  return al<0.0?smoothstep(0.97,1.03,length(q-uSun*al)):1.0;
}`;
const TRANSFER = /* glsl */ `
uniform vec3 uP[4];
vec3 transfer(float s){float k=1.0-s;return uP[0]*k*k*k+uP[1]*3.0*k*k*s+uP[2]*3.0*k*s*s+uP[3]*s*s*s;}
vec3 linkTone(float s){return mix(vec3(0.52,0.74,1.0),vec3(1.0,0.76,0.42),smoothstep(0.25,0.85,s));}`;

// aCraft: x phase, y place in the train (0 leads), z spare, w size.
export const TRANSFER_VERT = /* glsl */ `
attribute vec4 aCraft;uniform float uTime;uniform float uPixel;uniform float uAlpha;varying vec3 vC;
${CRAFT}
${TRANSFER}
void main(){
  float s=fract(aCraft.x+uTime*0.021)-aCraft.y*0.0072;
  vec3 w=transfer(max(s,0.0));
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0);
  float lead=exp(-aCraft.y*0.085);
  float a=step(0.0,s)*smoothstep(0.0,0.07,s)*(1.0-smoothstep(0.95,1.0,s));
  gl_PointSize=(1.7+1.5*lead*aCraft.w)*uPixel;
  vC=mix(linkTone(s),vec3(1.0),0.35*lead)*a*(0.16+1.5*lead)*(0.12+0.88*sunlit(w))*uAlpha;
}`;
export const TRANSFER_LINE_VERT = /* glsl */ `
uniform float uAlpha;varying vec3 vC;
${CRAFT}
${TRANSFER}
void main(){
  float s=position.x;vec3 w=transfer(s);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0);
  vC=linkTone(s)*smoothstep(0.0,0.2,s)*(1.0-smoothstep(0.88,1.0,s))*0.16*(0.15+0.85*sunlit(w))*uAlpha;
}`;
// aCraft: x phase, y place in the train, z orbital plane, w size.
export const ORBIT_VERT = /* glsl */ `
attribute vec4 aCraft;uniform float uTime;uniform float uPixel;uniform float uAlpha;varying vec3 vC;
${CRAFT}
void main(){
  float inc=0.55+aCraft.z*0.33;float node=aCraft.z*1.9+0.5;
  float ang=aCraft.x*6.28318+uTime*(0.075-aCraft.z*0.006)-aCraft.y*0.0155;
  vec3 e1=vec3(cos(node),0.0,sin(node));
  vec3 e2=vec3(-sin(node)*cos(inc),sin(inc),cos(node)*cos(inc));
  vec3 w=uCenter+uRadius*(1.085+aCraft.z*0.017)*(e1*cos(ang)+e2*sin(ang));
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0);
  float lead=exp(-aCraft.y*0.10);
  gl_PointSize=(1.5+1.3*lead*aCraft.w)*uPixel;
  vC=mix(vec3(1.0,0.78,0.48),vec3(1.0,0.97,0.92),lead)*(0.13+1.3*lead)*sunlit(w)*uAlpha;
}`;
export const CRAFT_FRAG = /* glsl */ `
varying vec3 vC;
void main(){vec2 c=gl_PointCoord*2.0-1.0;float r=dot(c,c);if(r>1.0)discard;gl_FragColor=vec4(vC*exp(-r*2.6),1.0);}`;
export const LINE_FRAG = 'varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.0);}';

export const STAR_VERT = /* glsl */ `
attribute vec3 aStar;uniform float uPixel;uniform vec2 uShift;varying vec3 vC;
void main(){
  vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0);p.xy+=uShift*p.w;gl_Position=p;
  float m=aStar.x;gl_PointSize=(1.15+m*1.9)*uPixel;
  vC=mix(vec3(1.0,0.80,0.62),vec3(0.66,0.79,1.0),aStar.y)*(0.10+m*m*1.5);
}`;
export const STAR_FRAG = /* glsl */ `
uniform float uIntro;varying vec3 vC;
void main(){vec2 c=gl_PointCoord*2.0-1.0;float r=dot(c,c);if(r>1.0)discard;gl_FragColor=vec4(vC*exp(-r*3.4)*uIntro,1.0);}`;

// Final grade: filmic curve, sRGB and a triangular dither that keeps the dark
// gradients free of banding.
export const GRADE = {
  uniforms: { tDiffuse: { value: null }, uExposure: { value: 1 }, uSeed: { value: 0 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;uniform float uExposure;uniform float uSeed;varying vec2 vUv;
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  vec3 x=texture2D(tDiffuse,vUv).rgb*uExposure;
  x=clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);
  x=mix(x*12.92,1.055*pow(max(x,vec3(1e-5)),vec3(1.0/2.4))-0.055,step(vec3(0.0031308),x));
  float n=h12(gl_FragCoord.xy+uSeed)+h12(gl_FragCoord.xy+uSeed+71.7)-1.0;
  gl_FragColor=vec4(x+n/255.0,1.0);
}`,
};
