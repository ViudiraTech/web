// 「光场」: slow folds of light, one fragment shader and no dependencies.
// Used by the homepage option of the same name and, as a narrow band, behind
// the title of every inner page. Follows the light / dark theme.

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';
const FRAG = `
precision highp float;
uniform vec2 uRes;uniform float uTime;uniform float uLight;uniform vec2 uPointer;uniform float uSeed;uniform float uBand;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// Height of the cloth: sines bent by sines, so folds stay long and smooth.
float cloth(vec2 p){
  float t=uTime*0.055+uSeed;
  vec2 q=mat2(0.86,0.5,-0.5,0.86)*p*1.15;
  for(int i=1;i<5;i++){
    float k=float(i);
    q.x+=0.42/k*sin(k*1.35*q.y+t+k*1.7);
    q.y+=0.36/k*cos(k*1.15*q.x-t*0.8+k*2.3);
  }
  return sin(q.x*2.3+q.y*1.5)+0.32*sin(q.y*3.1-q.x*0.7+t);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;
  vec2 p=(gl_FragCoord.xy-0.5*uRes)/uRes.y;
  p+=uPointer*0.05;
  float e=0.012;
  float h=cloth(p);
  vec2 g=vec2(cloth(p+vec2(e,0.0))-h,cloth(p+vec2(0.0,e))-h)/e;
  vec3 n=normalize(vec3(-g*0.34,1.0));
  float blue=pow(max(dot(n,normalize(vec3(0.75,0.35,0.6))),0.0),2.6);
  float warm=pow(max(dot(n,normalize(vec3(-0.8,-0.25,0.55))),0.0),3.4);
  float spec=pow(max(dot(n,normalize(vec3(0.15,0.6,0.8))),0.0),60.0);
  float grain=(hash(gl_FragCoord.xy+fract(uTime)*61.0)-0.5);
  vec3 dark=vec3(0.004,0.008,0.016);
  dark+=vec3(0.13,0.30,0.72)*blue*1.05;
  dark+=vec3(0.95,0.46,0.13)*warm*0.95;
  dark+=vec3(0.82,0.90,1.0)*spec*0.30;
  dark*=0.55+0.6*smoothstep(-0.6,0.8,h);
  vec3 lite=vec3(0.965,0.972,0.985);
  lite=mix(lite,vec3(0.56,0.74,1.0),blue*0.78);
  lite=mix(lite,vec3(1.0,0.74,0.50),warm*0.85);
  lite+=spec*0.16;
  vec3 c=mix(dark,lite,uLight);
  vec3 page=mix(vec3(0.0),vec3(1.0),uLight);
  // Dissolve into the page at the bottom; calm the middle for the title.
  float veil=smoothstep(0.0,mix(0.42,0.85,uBand),uv.y);
  float hush=mix(exp(-dot(p*vec2(0.95,1.7),p*vec2(0.95,1.7))*2.2)*0.5,smoothstep(0.9,0.0,uv.x)*0.72,uBand);
  c=mix(c,page,hush);
  c=mix(page,c,veil);
  c+=grain*mix(0.035,0.022,uLight);
  gl_FragColor=vec4(c,1.0);
}`;

export function mountField(canvas, { seed = 0, band = false } = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['uRes', 'uTime', 'uLight', 'uPointer', 'uSeed', 'uBand'].map((k) => [k, gl.getUniformLocation(prog, k)]));
  gl.uniform1f(U.uSeed, seed);
  gl.uniform1f(U.uBand, band ? 1 : 0);

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0;
  let t = 4;
  let last = 0;
  let visible = true;
  let paused = false;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const draw = () => {
    gl.uniform1f(U.uTime, t);
    gl.uniform1f(U.uLight, document.documentElement.dataset.theme === 'light' ? 1 : 0);
    gl.uniform2f(U.uPointer, pointer.sx, pointer.sy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const size = () => {
    // The folds are soft: rendering below device resolution is not visible.
    const k = Math.min(1, 1100 / Math.max(1, canvas.clientWidth));
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * k));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * k));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    draw();
  };
  const loop = (now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    t += dt;
    pointer.sx += (pointer.x - pointer.sx) * dt * 2;
    pointer.sy += (pointer.y - pointer.sy) * dt * 2;
    draw();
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
  const onMove = (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = 1 - (e.clientY / window.innerHeight) * 2;
  };
  const onTheme = () => requestAnimationFrame(draw);
  const ro = new ResizeObserver(size);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    sync();
  });
  size();
  ro.observe(canvas);
  io.observe(canvas);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('sitetheme:change', onTheme);
  document.addEventListener('visibilitychange', sync);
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
    destroy() {
      paused = true;
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('sitetheme:change', onTheme);
      document.removeEventListener('visibilitychange', sync);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    },
  };
}
