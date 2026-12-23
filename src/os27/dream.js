import { hydrateLiquidGlass, destroyLiquidGlassWithin } from '../glass/liquid-glass.js';
import { appIcon } from './icons.js';
import { animate, reducedMotion } from './motion.js';

/*
 * A phone inside a phone.
 *
 * The simulated Safari opens this very site, and this site hides a simulator,
 * so visitors can stack them. Each level down behaves a little worse, and the
 * fifth one refuses to start: that is the joke, and it also keeps a real phone
 * from running an endless pile of web pages.
 */
export const DEEPEST = 5;
const SIM = '#/macos27';
const MESSAGE = 'viudiratech:dream';

/** 1 for the first simulator, 2 for one opened inside it, and so on. */
function framesAbove() {
  const frames = [];
  try {
    for (let w = window; w !== w.parent;) {
      w = w.parent;
      if (w.location.hash.startsWith(SIM)) frames.push(w);
    }
  } catch { /* some other site embeds us: nothing above belongs to the dream */ }
  return frames;
}
export const dreamDepth = () => framesAbove().length + 1;

const machine = (w) => { try { return w.document.querySelector('[data-macos27-sim]') ? 'Mac' : 'iPhone'; } catch { return 'iPhone'; } };

/** From the third level on, one minute passes backwards every second. */
const started = Date.now();
export function dreamDate(depth) {
  const now = Date.now();
  return new Date(depth < 3 ? now : started - Math.floor((now - started) / 1000) * 60_000);
}

/* Screen corruption --------------------------------------------------------
   Torn strips of the wallpaper and lost tiles from video memory. The pattern
   changes under three times a second and never whitens the screen, so it stays
   clear of the flashing that can hurt people (WCAG 2.3.1); with reduced motion
   it is one still picture. */
const INKS = ['#19e6c1', '#b14cff', '#2a6bff', '#ff4fa3', '#f2c14b', '#0b0d12'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);

export function glitch(root, { duration = 1500, amount = 1 } = {}) {
  root.querySelector('.os-glitch')?.remove();
  const W = root.clientWidth;
  const H = root.clientHeight;
  if (!W || !H) return Promise.resolve();
  const canvas = document.createElement('canvas');
  canvas.className = 'os-glitch';
  canvas.setAttribute('aria-hidden', 'true');
  /* Half resolution, drawn without smoothing: broken memory has no antialiasing. */
  canvas.width = Math.ceil(W / 2);
  canvas.height = Math.ceil(H / 2);
  root.append(canvas);
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const wall = root.querySelector(root.dataset.appearance === 'dark' ? 'img.is-dark' : 'img.is-light');
  const icons = [...root.querySelectorAll('img.os-icon')].filter((image) => image.complete && image.naturalWidth).slice(0, 12);

  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.imageSmoothingEnabled = false;
    if (wall?.complete && wall.naturalWidth) {
      for (let i = 0; i < 9 * amount; i += 1) {
        const y = between(0, h);
        const tall = between(4, h * 0.07);
        g.drawImage(wall, 0, (y / h) * wall.naturalHeight, wall.naturalWidth, (tall / h) * wall.naturalHeight, between(-w * 0.3, w * 0.3), y, w, tall);
        if (Math.random() < 0.6) { g.globalAlpha = 0.45; g.fillStyle = pick(INKS); g.fillRect(0, y, w, tall); g.globalAlpha = 1; }
      }
    }
    for (let i = 0; i < 5 * amount; i += 1) {
      const size = pick([8, 12, 16]);
      const x = Math.floor(between(-2, w / size)) * size;
      const y = Math.floor(between(0, h / size)) * size;
      const across = Math.ceil(between(3, 12));
      const down = Math.ceil(between(1, 5));
      for (let n = 0; n < across * down; n += 1) {
        if (Math.random() < 0.25) continue;
        g.fillStyle = pick(INKS);
        g.fillRect(x + (n % across) * size, y + Math.floor(n / across) * size, size, pick([size, size / 2, 2]));
      }
    }
    for (let i = 0; i < 4 * amount && icons.length; i += 1) {
      const icon = pick(icons);
      const size = between(22, 40);
      const x = between(-10, w);
      const y = between(0, h);
      for (let n = 0; n < 6; n += 1) g.drawImage(icon, x + n * 5, y + n * 3, size, size);
    }
    g.font = '600 13px monospace';
    for (let i = 0; i < 3 * amount; i += 1) {
      const y = between(10, h);
      g.fillStyle = 'rgb(8 10 16 / .85)';
      g.fillRect(0, y - 12, w, 17);
      g.fillStyle = pick(INKS.slice(0, 5));
      g.fillText(pick(['锟斤拷', '烫烫烫', '屯屯屯', '�口口']).repeat(12), between(-30, 0), y);
    }
  };
  draw();
  const still = reducedMotion();
  const timer = still ? 0 : setInterval(draw, 380);
  if (!still) canvas.animate([{ transform: 'none' }, { transform: 'translate3d(-3%,0,0)' }, { transform: 'translate3d(2%,0,0)' }, { transform: 'none' }], { duration: 760, iterations: Math.ceil(duration / 760), easing: 'steps(4)' });
  return new Promise((done) => {
    setTimeout(() => {
      clearInterval(timer);
      canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.catch(() => {}).then(() => { canvas.remove(); done(); });
    }, duration);
  });
}

/* Names on the home screen decay into the classic signs of broken text. */
function garble(root, signal) {
  const names = [...root.querySelectorAll('.ios-launcher > span')];
  if (!names.length) return;
  const timer = setInterval(() => {
    const name = pick(names);
    if (name.dataset.was) return;
    name.dataset.was = name.textContent;
    name.textContent = pick(['锟斤拷', '烫烫烫', '屯屯屯', '口口口', '404', '你猜']);
    setTimeout(() => { name.textContent = name.dataset.was; delete name.dataset.was; }, 5200);
  }, 1900);
  signal.addEventListener('abort', () => clearInterval(timer), { once: true });
}

/* Notices ----------------------------------------------------------------- */
function notice(root, { icon = 'settings', title, text, actions = [], stay = 9000 }) {
  root.querySelectorAll('.os-dream').forEach((old) => { destroyLiquidGlassWithin(old); old.remove(); });
  const card = document.createElement('div');
  card.className = 'os-dream os-glass';
  card.setAttribute('role', 'status');
  card.dataset.glassKeepActive = 'true';
  card.innerHTML = `${appIcon(icon)}<div><b></b><p></p></div>${actions.length ? `<footer>${actions.map(([label], i) => `<button type="button" data-do="${i}">${label}</button>`).join('')}</footer>` : ''}`;
  card.querySelector('b').textContent = title;
  card.querySelector('p').textContent = text;
  root.append(card);
  hydrateLiquidGlass(card);
  animate(card, [{ transform: 'translate3d(0,-160%,0)' }, { transform: 'none' }], { response: 0.5, damping: 0.8 });
  const away = () => {
    if (!card.isConnected || card.dataset.leaving) return;
    card.dataset.leaving = '1';
    animate(card, [{ transform: 'none', opacity: 1 }, { transform: 'translate3d(0,-160%,0)', opacity: 0.5 }], { duration: 240, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}).then(() => { destroyLiquidGlassWithin(card); card.remove(); });
  };
  /* The simulated screen starts its gestures on pointerdown; this card is not part of them. */
  card.addEventListener('pointerdown', (event) => event.stopPropagation());
  card.addEventListener('click', (event) => {
    event.stopPropagation();
    const action = event.target.closest('[data-do]');
    if (!action && actions.length) return;
    away();
    if (action) actions[Number(action.dataset.do)][1]?.();
  });
  setTimeout(away, stay);
}

/* Waking up ---------------------------------------------------------------- */
let leaving = false;
export function wake() {
  const above = framesAbove();
  if (!above.length || leaving) return;
  leaving = true;
  /* The kick starts at the bottom and arrives at the first phone last. */
  above.forEach((w, i) => w.postMessage({ type: MESSAGE, from: above.length + 1, order: i, top: i === above.length - 1 }, location.origin));
}

const TOP = `<svg class="os-top" viewBox="0 0 80 100" width="80" height="100" aria-hidden="true"><defs><linearGradient id="os-top-metal"><stop offset="0" stop-color="#5d6470"/><stop offset=".35" stop-color="#f4f6fa"/><stop offset=".6" stop-color="#9aa2b0"/><stop offset="1" stop-color="#3b414c"/></linearGradient></defs><path d="M37 4h6v24h-6zM8 40c0-7 14-12 32-12s32 5 32 12c0 10-20 20-29 46l-3 10-3-10C28 60 8 50 8 40z" fill="url(#os-top-metal)"/><ellipse cx="40" cy="39" rx="31" ry="8" fill="#fff" fill-opacity=".22"/></svg>`;

function awake(root, from) {
  const cover = document.createElement('div');
  cover.className = 'os-awake';
  cover.setAttribute('role', 'status');
  cover.innerHTML = `<div class="os-awake__top">${TOP}</div><b>你醒了</b><p>从第 ${Number(from) || 2} 层回来。陀螺还在转，最好再确认一下。</p><small>轻点继续</small>`;
  root.append(cover);
  animate(cover, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  const go = () => {
    if (cover.dataset.leaving) return;
    cover.dataset.leaving = '1';
    animate(cover, [{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {}).then(() => cover.remove());
  };
  cover.addEventListener('pointerdown', (event) => event.stopPropagation());
  cover.addEventListener('click', (event) => { event.stopPropagation(); go(); });
  setTimeout(go, 6500);
}

/** `home` closes whatever is open; the simulated browser forgets its page. */
function listenForKick(root, { signal, home }) {
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.data?.type !== MESSAGE || !root.isConnected) return;
    const frame = [...root.querySelectorAll('iframe')].find((item) => item.contentWindow && event.source && (item.contentWindow === event.source || holds(item.contentWindow, event.source)));
    if (!frame) return;
    const { order, top, from } = event.data;
    setTimeout(() => {
      if (!frame.isConnected) return;
      const fall = animate(frame, [{ transform: 'none' }, { transform: 'rotate(-7deg) scale(.94)', offset: 0.35 }, { transform: 'translate3d(0,110%,0) rotate(16deg) scale(.8)' }], { duration: 620, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' });
      if (!top) return;
      fall.finished.catch(() => {}).then(() => {
        awake(root, from);
        setTimeout(() => { root.querySelectorAll('[data-web-home], [data-web="home"]').forEach((button) => button.click()); home?.(); }, 300);
      });
    }, Math.min(Number(order) || 0, DEEPEST) * 170);
  }, { signal });
}
function holds(outer, inner) {
  try {
    for (let w = inner; w !== w.parent; w = w.parent) if (w.parent === outer) return true;
  } catch { /* not ours */ }
  return false;
}

/* The bottom ---------------------------------------------------------------- */
export function bottomScreen(root) {
  const above = framesAbove();
  const self = root.matches('[data-macos27-sim]') ? 'Mac' : 'iPhone';
  root.dataset.dream = String(DEEPEST);
  root.classList.add('is-ready', 'is-bottom');
  root.innerHTML = `<div class="os-blue">
    <strong aria-hidden="true">:(</strong>
    <h1>你的 ${self} 遇到问题，需要醒来。</h1>
    <p>它发现自己装在另一台设备里，那台设备又装在另一台设备里，现在正在重新思考人生。</p>
    <p><span data-done>0</span>% 完成</p>
    <button type="button" data-wake>醒来</button>
    <pre>终止代码：TOO_MANY_PHONES
失败的操作：再套一层

${[self, ...above.map(machine)].map((name, i) => `#${i}  ${name}${i ? ' → Safari → ViudiraTech' : '（就是这台）'}`).join('\n')}
#${above.length + 1}  你手里那台（大概是真的）</pre>
  </div>`;
  const done = root.querySelector('[data-done]');
  /* Every progress bar in the world. */
  const steps = [3, 11, 27, 46, 46, 68, 83, 94, 99, 99, 99, 98, 99, 97, 99, 12, 99, 100];
  let at = 0;
  const timer = setInterval(() => {
    if (!root.isConnected || at >= steps.length) { clearInterval(timer); if (root.isConnected) done.parentElement.textContent = '100% 完成。什么也没发生，请手动醒来。'; return; }
    done.textContent = steps[at];
    at += 1;
  }, 900);
  root.querySelector('[data-wake]').addEventListener('click', wake);
  requestAnimationFrame(() => glitch(root, { duration: 1300, amount: 1.6 }));
}

/* What each level does ------------------------------------------------------
   `browse` brings the simulated Safari to the front. */
export function startDream(root, { depth, signal, home, browse }) {
  listenForKick(root, { signal, home });
  if (depth < 2) return;
  root.dataset.dream = String(depth);
  const parent = machine(framesAbove()[0]);
  const self = root.matches('[data-macos27-sim]') ? 'Mac' : 'iPhone';
  const later = (ms, task) => { const id = setTimeout(() => { if (root.isConnected) task(); }, ms); signal.addEventListener('abort', () => clearTimeout(id), { once: true }); };
  /* The deeper the level, the less of its dock is left on screen: the button goes there itself. */
  const down = () => {
    browse();
    later(650, () => {
      root.querySelector('[data-web-home], [data-web="home"]')?.click();
      root.querySelector(`[data-site="${SIM}"]`)?.click();
    });
  };
  const choices = (label) => [[label, down], ['醒来', wake]];

  if (depth === 2) {
    later(1600, () => notice(root, { title: `你正在一台 ${parent} 里用另一台 ${self}`, text: '还要往下走吗？越往下，东西越不靠谱。', actions: choices('再深一层') }));
    return;
  }
  if (depth === 3) {
    later(500, () => glitch(root, { duration: 1100, amount: 0.7 }));
    later(2200, () => notice(root, { icon: 'clock', title: '时间开始倒着走了', text: '好消息：再等一会儿，今天的会就都还没开始。', actions: choices('继续往下') }));
    garble(root, signal);
    return;
  }
  later(400, () => glitch(root, { duration: 1700, amount: 1.3 }));
  later(2600, () => notice(root, { icon: 'photos', title: '显卡说它尽力了', text: '壁纸已经上下颠倒，请把手机倒过来看。下面那层没人回来过。', actions: choices('我偏要去') }));
  garble(root, signal);
  const timer = setInterval(() => { if (!document.hidden && root.isConnected && !root.querySelector('iframe')) glitch(root, { duration: between(500, 1000), amount: between(0.4, 1) }); }, 11_000);
  signal.addEventListener('abort', () => clearInterval(timer), { once: true });
}

/** The way down, offered in Safari's favourites once somebody has found it. */
export const deeperSite = (depth) => (depth > 1 ? [['再深一层', SIM, '∞', '#5e5ce6']] : []);
