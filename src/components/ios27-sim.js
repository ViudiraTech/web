import { systemTabs, systemToggle, systemSlider, bindSystemControls } from './liquid-system-controls.js';
import { bindSystemGlassDynamics } from './system-glass-dynamics.js';
import { hydrateLiquidGlass, destroyLiquidGlassWithin, refreshSystemGlass } from '../glass/liquid-glass.js';
import { SpringValue, queueCatalogRender } from '../animation/catalog-motion.js';
import { escapeHtml } from '../utils/html.js';
import { appIcon, appIconUrl, fileIconUrl, symbol } from '../os27/icons.js';
import { bakePane, bakeText, createGlassBaker, fogUrl } from '../glass/baked-glass.js';
import { DEEPEST, bottomScreen, deeperSite, dreamDate, dreamDepth, startDream } from '../os27/dream.js';
import { animate, clamp, lerp, reducedMotion, setReducedMotion } from '../os27/motion.js';
import { player, timeText, tracks } from '../os27/player.js';
import { calculate, createCalculator } from '../os27/calculator.js';
import {
  clockText, conversations, dateText, events, home, monthCells, noteStore, photos, picture, walk, weather, weekdays,
} from '../os27/content.js';

/*
 * iOS 27 easter egg.
 *
 * Every running app is a real layer. Opening, going home and the app switcher
 * all move that layer with springs that can be caught mid-flight, so a finger
 * always takes over from wherever the motion happens to be.
 *
 * Rule for everything a finger moves: only transform and opacity change, on
 * layers that already exist. No clip-path, no radius on live content that has to
 * be painted again, no full-screen backdrop filter. Glass that sits on the
 * wallpaper is rendered once (../glass/baked-glass.js).
 */

export function prefersIos27Simulator() {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 760;
}

const iosToggle = (options) => systemToggle({ platform: 'ios', ...options });
const iosSlider = (options) => systemSlider({ platform: 'ios', ...options });
const iosTabs = (options) => systemTabs({ platform: 'ios', ...options });

const LABELS = {
  phone: '电话', safari: 'Safari', messages: '信息', music: '音乐', calendar: '日历', photos: '照片', camera: '相机', clock: '时钟',
  weather: '天气', notes: '备忘录', reminders: '提醒事项', calculator: '计算器', files: '文件', store: 'App Store', settings: '设置',
};
const GRID = ['calendar', 'photos', 'camera', 'clock', 'weather', 'notes', 'reminders', 'calculator', 'files', 'store', 'settings'];
const DOCK = ['phone', 'safari', 'messages', 'music'];
const LIBRARY = [['建议', ['photos', 'music', 'messages', 'settings']], ['效率', ['notes', 'reminders', 'calendar', 'files']], ['创意', ['camera', 'photos', 'music']], ['工具', ['clock', 'calculator', 'weather', 'store']], ['社交', ['messages', 'phone']], ['浏览', ['safari', 'store']]];
const WALLS = [['ios-light', 'ios-dark', '金门'], ['photo-5', 'photo-5', '塔下'], ['photo-2', 'photo-4', '正午与夜'], ['world-uinxed', 'world-uinxed', '琥珀'], ['world-spaceos', 'world-spaceos', '环']];

const launcher = (id, label = true) => `<button class="ios-launcher" type="button" data-launch="${id}" aria-label="${LABELS[id]}">${appIcon(id)}${label ? `<span>${LABELS[id]}</span>` : ''}</button>`;

function lockWidgets() {
  return `<div class="ios-lock__widgets"><div>${symbol('sun', 20)}<span><b>${weather.now}°</b><small>${weather.low}° / ${weather.high}°</small></span></div><div>${symbol('clock', 20)}<span><b>${events[0].title}</b><small>${events[0].time} – ${events[0].end}</small></span></div></div>`;
}

export function ios27Simulator() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const today = events.filter((e) => e.offset === 0);
  const now = new Date();
  const walls = (kind) => `<div class="ios-wall" data-wall="${kind}"><img class="is-light" src="${picture('ios-light')}" alt="" draggable="false" /><img class="is-dark" src="${picture('ios-dark')}" alt="" draggable="false" /></div>`;
  /* On a real phone the bottom edge belongs to the phone's own home gesture, so
     the simulated screen ends above it (see "Real phones" below). */
  const held = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return `<section class="ios27-sim${held ? ' is-held' : ''}" data-ios27-sim data-appearance="${dark ? 'dark' : 'light'}" aria-label="iOS 27 模拟器">
    ${walls('home')}
    <div class="ios-home" data-home>
      <div class="ios-pages" data-pages>
        <div class="ios-page"><div class="ios-widgets">
          <button class="ios-widget is-weather os-bake" data-bake="sky" type="button" data-launch="weather" data-as="weather"><b>${weather.city}</b><strong>${weather.now}°</strong>${symbol('sun', 17)}<small>${weather.text}<br />最高 ${weather.high}° 最低 ${weather.low}°</small></button>
          <button class="ios-widget is-calendar os-bake" data-bake="paper" type="button" data-launch="calendar" data-as="calendar"><b>星期${weekdays[now.getDay()]}</b><strong>${now.getDate()}</strong>${today.map((e) => `<small style="--c:${e.color}"><i>${e.title}</i>${e.time}</small>`).join('')}</button>
          <span>天气</span><span>日历</span>
        </div><div class="ios-grid">${GRID.map((id) => launcher(id)).join('')}</div></div>
        <div class="ios-page is-library"><button class="ios-library__search os-bake" data-bake="pill" type="button" data-spotlight>${symbol('search', 16)}App 资源库</button><div class="ios-library">${LIBRARY.map(([name, ids]) => `<section><div class="os-bake" data-bake="folder">${ids.map((id) => launcher(id, false)).join('')}</div><b>${name}</b></section>`).join('')}</div></div>
      </div>
      <button class="ios-pill os-bake" type="button" data-spotlight data-pill data-bake="pill">${symbol('search', 12)}<span>搜索</span><i class="is-on"></i><i></i></button>
      <div class="ios-dock" data-dockbar><span class="ios-dock__glass os-bake" data-bake="dock" aria-hidden="true"></span>${DOCK.map((id) => launcher(id, false)).join('')}</div>
    </div>
    <div class="ios-veil" data-veil></div>
    <div class="ios-apps" data-apps></div>
    <div class="ios-spot" data-spot aria-hidden="true"><div class="ios-spot__list" data-spot-list></div><label class="os-bake" data-bake="field">${symbol('search', 18)}<input type="text" placeholder="搜索" aria-label="搜索" autocomplete="off" spellcheck="false" enterkeyhint="go" /></label></div>
    <div class="ios-cover" data-cover aria-label="锁定屏幕">
      ${walls('lock')}
      <div class="ios-lock"><div class="ios-lock__date" data-lock-date></div><div class="ios-lock__time os-letters" data-lock-clock><span data-lock-time></span></div>${lockWidgets()}</div>
      <div class="ios-notes" data-notes>
        ${[['messages', '内核小组', '好，页表那段多看两眼。', '刚刚'], ['calendar', today[0].title, `今天 ${today[0].time} 开始`, '10 分钟前'], ['photos', '新的回忆', '雾海之上，6 张照片', '1 小时前']].map(([id, title, text, time]) => `<article class="os-bake" data-bake="note" data-note-app="${id}">${appIcon(id)}<div><b>${title}</b><p>${text}</p></div><time>${time}</time></article>`).join('')}
      </div>
      <div class="ios-lock__actions"><button class="os-bake" data-bake="round" type="button" data-torch aria-label="手电筒">${symbol('torch', 24)}</button><span>向上轻扫以解锁</span><button class="os-bake" data-bake="round" type="button" data-lock-camera aria-label="相机">${symbol('camera', 25)}</button></div>
      <i class="ios-cover__shade" data-shade></i>
    </div>
    <div class="ios-cc" data-cc aria-hidden="true"></div>
    <div class="ios-dimmer" data-dimmer aria-hidden="true"></div>
    <div class="ios-status" data-status><b data-time></b><span class="ios-status__icons">${symbol('cellular', 12)}${symbol('wifi', 12.5)}${symbol('battery', 13)}</span></div>
    <button class="ios-island" type="button" data-island aria-label="灵动岛"></button>
    <div class="ios-homebar" data-homebar><i></i></div>
    <div class="ios-menu-layer" data-menu-layer></div>
    <p class="ios-toast os-glass" data-toast role="status"></p>
  </section>${held ? '<p class="ios-chin" data-chin aria-hidden="true">从横条处上滑，不会退出浏览器</p>' : ''}`;
}

export function bindIos27Simulator(root = document.querySelector('[data-ios27-sim]')) {
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';
  const dream = dreamDepth();
  if (dream >= DEEPEST) { bottomScreen(root); return; }
  bindSystemControls(root);
  bindSystemGlassDynamics(root, { platform: 'ios' });

  const $ = (selector, scope = root) => scope.querySelector(selector);
  const $$ = (selector, scope = root) => [...scope.querySelectorAll(selector)];
  const life = new AbortController();
  const { signal } = life;
  const homeEl = $('[data-home]');
  const pages = $('[data-pages]');
  const appsEl = $('[data-apps]');
  const veil = $('[data-veil]');
  const cover = $('[data-cover]');
  const cc = $('[data-cc]');
  const spot = $('[data-spot]');
  const island = $('[data-island]');
  let W = root.clientWidth;
  let H = root.clientHeight;
  const wallEl = $('[data-wall="home"]');
  const dockEl = $('[data-dockbar]');
  const shade = $('[data-shade]');
  const pillEl = $('[data-pill]');
  const running = new Map();
  const ready = new Map();
  const captured = [];
  const state = { mode: 'home', app: null, locked: true, page: 0, brightness: 1, glass: 30, appearanceAuto: true };
  const toggles = { airplane: false, cellular: true, wifi: true, bluetooth: true, focus: false, rotation: true, torch: false };

  const SPRING_APP = { stiffness: 210, dampingRatio: 0.84, threshold: 0.2 };
  const SPRING_SHEET = { stiffness: 230, dampingRatio: 0.92, threshold: 0.0008 };
  const mount = (scope) => { bindSystemControls(scope); hydrateLiquidGlass(scope); };
  const spring = (value, render) => new SpringValue(value, () => queueCatalogRender(render));
  const local = (event) => { const r = root.getBoundingClientRect(); return { x: event.clientX - r.left, y: event.clientY - r.top }; };

  /* One pointer session with slop, axis choice and release velocity (px/s). */
  function track(event, { begin, move, end, slop = 8 }) {
    const id = event.pointerId;
    const from = { x: event.clientX, y: event.clientY };
    const log = [];
    let on = false;
    const session = new AbortController();
    const read = (e) => ({ dx: e.clientX - from.x, dy: e.clientY - from.y });
    const options = { signal: session.signal };
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const d = read(e);
      log.push([performance.now(), d.dx, d.dy]);
      if (log.length > 12) log.shift();
      if (!on) {
        if (Math.hypot(d.dx, d.dy) < slop) return;
        if (begin && begin(d.dx, d.dy) === false) { session.abort(); return; }
        on = true;
      }
      move?.(d.dx, d.dy, e);
    }, options);
    const finish = (e) => {
      if (e.pointerId !== id) return;
      session.abort();
      const t = performance.now();
      const old = log.find(([at]) => t - at < 90) || log[log.length - 1];
      const last = log[log.length - 1];
      const dt = old && last ? Math.max(t - old[0], 8) : 1;
      const v = old && last && t - last[0] < 70 ? { vx: ((last[1] - old[1]) / dt) * 1000, vy: ((last[2] - old[2]) / dt) * 1000 } : { vx: 0, vy: 0 };
      if (on) root.addEventListener('click', (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true, signal: AbortSignal.timeout(60) });
      end?.({ ...read(e), ...v, moved: on, cancelled: e.type === 'pointercancel', event: e });
    };
    window.addEventListener('pointerup', finish, options);
    window.addEventListener('pointercancel', finish, options);
  }

  /* Home screen ----------------------------------------------------------- */
  const depth = spring(0, renderHome);
  const pageSpring = spring(0, renderHome);
  const coverSpring = spring(1, renderCover);
  function renderHome() {
    const d = clamp(depth.value, 0, 1.1);
    const c = clamp(coverSpring.value);
    const s = 1 - 0.09 * d - 0.14 * c;
    homeEl.style.transform = `scale(${s.toFixed(4)})`;
    wallEl.style.transform = `scale(${(1 + 0.1 * d).toFixed(4)})`;
    const o = clamp(1 - d * 0.9 - c * 0.8, 0.01).toFixed(3);
    for (const el of [pages, dockEl, pillEl]) el.style.opacity = o;
    pages.style.transform = `translate3d(${(-pageSpring.value * W).toFixed(2)}px,0,0)`;
    const down = `translate3d(0,${(clamp(pageSpring.value) * 175).toFixed(1)}px,0)`;
    dockEl.style.transform = down;
    pillEl.style.transform = down;
  }
  function goPage(index, velocity = 0) {
    state.page = clamp(index, 0, 1);
    $$('[data-pill] i').forEach((dot, i) => dot.classList.toggle('is-on', i === state.page));
    pageSpring.velocity = velocity;
    pageSpring.to(state.page, { stiffness: 200, dampingRatio: 0.92, threshold: 0.0005 });
  }

  /* App layers ------------------------------------------------------------ */
  function iconRect(id) {
    const el = $$(`[data-launch="${id}"] .os-icon`, homeEl).find((img) => { const r = img.getBoundingClientRect(); const b = root.getBoundingClientRect(); return r.width && r.left >= b.left - 2 && r.right <= b.right + 2; });
    if (!el || (state.page && !el.closest('.is-library'))) return { x: W / 2, y: H * 0.46, w: W * 0.16, el: null };
    const base = root.getBoundingClientRect();
    const old = homeEl.style.transform;
    homeEl.style.transform = 'none';
    const r = el.getBoundingClientRect();
    homeEl.style.transform = old;
    return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, w: r.width, el };
  }
  function layerFor(id) {
    if (running.has(id)) return running.get(id);
    const layer = ready.get(id) || build(id);
    ready.delete(id);
    running.set(id, layer);
    if (running.size > 6) { const oldest = [...running.values()].filter((l) => l !== layer).sort((a, b) => a.order - b.order)[0]; discard(oldest); }
    return layer;
  }
  function build(id) {
    const app = APPS[id];
    const el = document.createElement('div');
    el.className = 'ios-card';
    el.dataset.app = id;
    el.innerHTML = `<div class="ios-card__tag">${appIcon(id)}<b>${LABELS[id]}</b></div><div class="ios-card__clip"><div class="ios-card__clip"><div class="ios-card__screen${app.dark ? ' is-dark-app' : ''}"><div class="ios-app ios-app--${id}">${app.view()}</div><img class="ios-card__icon" src="${appIconUrl(id)}" alt="" draggable="false" /></div></div></div>`;
    el.classList.add('is-warm');
    appsEl.append(el);
    const layer = { id, app, el, clips: $$('.ios-card__clip', el), screen: $('.ios-card__screen', el), icon: $('.ios-card__icon', el), tag: $('.ios-card__tag', el), cleanup: [], closing: false, order: 0 };
    const draw = () => renderLayer(layer);
    Object.assign(layer, { x: spring(W / 2, draw), y: spring(H / 2, draw), w: spring(W, draw), h: spring(H, draw), m: spring(0, draw) });
    app.bind?.(layer, el);
    mount(el);
    /* One laid-out frame while invisible; content-visibility keeps the result. */
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('is-warm')));
    return layer;
  }
  function discard(layer) {
    layer.cleanup.forEach((fn) => fn());
    destroyLiquidGlassWithin(layer.el);
    layer.el.remove();
    running.delete(layer.id);
  }
  function renderLayer(layer) {
    const w = Math.max(layer.w.value, 1);
    const h = Math.max(layer.h.value, 1);
    const k = w / W;
    const m = clamp(layer.m.value);
    layer.el.style.transform = `translate3d(${(layer.x.value - w / 2).toFixed(2)}px,${(layer.y.value - h / 2).toFixed(2)}px,0) scale(${k.toFixed(5)})`;
    const away = clamp((W - w) / (W * 0.05));
    const radius = lerp(w * 0.235, 40 * away, m) / k;
    /* Two rounded windows, the inner one pushed up by what must be cut off:
       the outer rounds the top corners, the inner the bottom ones. */
    const cut = Math.max(0, H - h / k).toFixed(1);
    const round = `${radius < 0.3 ? 0 : radius.toFixed(1)}px`;
    layer.clips.forEach((clip) => { clip.style.borderRadius = round; });
    layer.clips[1].style.transform = `translate3d(0,${-cut}px,0)`;
    layer.screen.style.transform = `translate3d(0,${cut}px,0)`;
    layer.el.classList.toggle('is-away', away > 0.001 || m < 0.999);
    layer.icon.style.opacity = clamp(1 - (m - 0.18) / 0.4).toFixed(3);
    if (layer.closing && layer.w.isSettled(3) && layer.x.isSettled(3) && layer.y.isSettled(3)) finishClose(layer);
  }
  /* Apps are built while nothing else is happening, so opening one only moves it. */
  const idle = window.requestIdleCallback ? (task) => requestIdleCallback(task) : (task) => setTimeout(task, 60);
  let touched = -1000;
  function warm(ids) {
    const id = ids.find((name) => !running.has(name) && !ready.has(name));
    if (!id || !root.isConnected) return;
    const still = performance.now() - touched > 700 && state.mode !== 'switcher';
    if (still) ready.set(id, build(id));
    setTimeout(() => idle(() => warm(ids)), still ? 160 : 500);
  }
  function finishClose(layer) {
    layer.closing = false;
    layer.el.classList.remove('is-shown');
    if (layer.source) layer.source.style.visibility = '';
  }
  const fullScreen = (layer, velocity) => {
    if (velocity) { layer.x.velocity = velocity.vx || 0; layer.y.velocity = velocity.vy || 0; }
    layer.closing = false;
    layer.x.to(W / 2, SPRING_APP);
    layer.y.to(H / 2, SPRING_APP);
    layer.w.to(W, SPRING_APP);
    layer.h.to(H, SPRING_APP);
    layer.m.to(1, { stiffness: 260, dampingRatio: 1, threshold: 0.001 });
  };
  function open(id, from) {
    if (!APPS[id]) return null;
    closeSpot();
    const fresh = !running.get(id)?.el.classList.contains('is-shown');
    const layer = layerFor(id);
    if (state.mode === 'app' && state.app && state.app !== layer) { hideLayer(state.app); }
    layer.order = performance.now();
    layer.el.style.zIndex = Math.round(layer.order);
    if (fresh) {
      const at = from || iconRect(id);
      layer.source = at.el || null;
      layer.x.snap(at.x); layer.y.snap(at.y); layer.w.snap(at.w); layer.h.snap(at.h || at.w); layer.m.snap(0);
      if (layer.source) layer.source.style.visibility = 'hidden';
    }
    layer.el.classList.add('is-shown');
    setMode('app', layer);
    fullScreen(layer);
    depth.to(1, SPRING_SHEET);
    layer.app.shown?.(layer);
    return layer;
  }
  function hideLayer(layer) {
    layer.el.classList.remove('is-shown');
    if (layer.source) { layer.source.style.visibility = ''; layer.source = null; }
  }
  function goHome(velocity = {}) {
    const layer = state.app;
    running.forEach((other) => { if (other !== layer && !other.closing) hideLayer(other); });
    setMode('home', null);
    depth.to(0, { stiffness: 190, dampingRatio: 0.9, threshold: 0.0008 });
    if (!layer) return;
    document.activeElement?.blur?.();
    const at = iconRect(layer.id);
    if (layer.source && layer.source !== at.el) layer.source.style.visibility = '';
    layer.source = at.el;
    if (at.el) at.el.style.visibility = 'hidden';
    layer.closing = true;
    layer.el.classList.add('is-shown');
    if (velocity.vx) layer.x.velocity = velocity.vx * 0.7;
    if (velocity.vy) layer.y.velocity = velocity.vy * 0.7;
    const s = { stiffness: 175, dampingRatio: 0.83, threshold: 0.2 };
    layer.x.to(at.x, s);
    layer.y.to(at.y, { ...s, stiffness: 195 });
    layer.w.to(at.w, { ...s, dampingRatio: 0.92 });
    layer.h.to(at.w, { ...s, dampingRatio: 0.92 });
    layer.m.to(0, { stiffness: 150, dampingRatio: 1, threshold: 0.001 });
  }
  /* Full-screen pictures and the player are dark in either appearance. */
  const inkFor = (app) => root.classList.toggle('is-ink-light', Boolean(app?.el.querySelector('.ios-now[aria-hidden="false"], .ios-viewer:not([hidden])')));
  const inHomeZone = (event) => local(event).y > H - HOME_ZONE;
  function setMode(mode, app) {
    state.mode = mode;
    state.app = app;
    root.dataset.mode = mode;
    inkFor(app);
    const light = mode === 'app' && !app.app.dark && root.dataset.appearance === 'light';
    root.classList.toggle('is-ink-dark', light);
    veil.classList.toggle('is-on', mode === 'switcher');
  }

  /* App switcher */
  const deck = spring(0, layoutDeck);
  const recents = () => [...running.values()].sort((a, b) => b.order - a.order);
  const CARD = 0.68;
  function layoutDeck() {
    if (state.mode !== 'switcher') return;
    const step = W * CARD + 16;
    recents().forEach((layer, i) => { if (!layer.lifted) layer.x.direct(W / 2 - (i - deck.value) * step); });
  }
  function switcher(velocity) {
    const list = recents();
    if (!list.length) return;
    const step = W * CARD + 16;
    const current = state.app;
    setMode('switcher', current);
    depth.to(1, SPRING_SHEET);
    deck.snap(current ? Math.max(0, list.indexOf(current)) : 0);
    list.forEach((layer, i) => {
      const x = W / 2 - (i - deck.value) * step;
      const s = { stiffness: 190, dampingRatio: 0.88, threshold: 0.2 };
      layer.closing = false;
      if (!layer.el.classList.contains('is-shown')) { layer.x.snap(x - W * 0.5); layer.y.snap(H * 0.5); layer.w.snap(W * CARD); layer.h.snap(H * CARD); layer.m.snap(1); layer.el.classList.add('is-shown'); }
      if (layer === current && velocity) layer.y.velocity = velocity.vy || 0;
      layer.x.to(x, s); layer.y.to(H * 0.5, s); layer.w.to(W * CARD, s); layer.h.to(H * CARD, s); layer.m.to(1, s);
    });
  }
  function deckGesture(event) {
    const card = event.target.closest('.ios-card');
    const layer = card && running.get(card.dataset.app);
    const start = deck.value;
    const y0 = layer?.y.value;
    let axis = '';
    deck.interrupt();
    track(event, {
      begin: (dx, dy) => { axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (axis === 'y' && !layer) return false; if (axis === 'y') layer.lifted = true; return true; },
      move: (dx, dy) => {
        const max = running.size - 1;
        if (axis === 'x') { const raw = start + dx / (W * CARD + 16); deck.direct(raw < 0 ? raw * 0.35 : raw > max ? max + (raw - max) * 0.35 : raw); } else layer.y.direct(y0 + (dy > 0 ? dy * 0.25 : dy));
      },
      end: ({ dy, vx, vy, moved }) => {
        if (!moved) { if (layer) { state.app = layer; layer.order = performance.now(); layer.el.style.zIndex = Math.round(layer.order); recents().forEach((l) => { if (l !== layer) l.x.to(l.x.value + (l.x.value < layer.x.value ? -W : W) * 0.6, SPRING_APP); }); setMode('app', layer); fullScreen(layer); setTimeout(() => { if (state.app === layer && state.mode === 'app') recents().forEach((l) => l !== layer && hideLayer(l)); }, 420); } else goHome(); return; }
        if (axis === 'x') { deck.velocity = vx / (W * CARD + 16); deck.to(clamp(Math.round(deck.value + (vx / W) * 0.32), 0, running.size - 1), { stiffness: 170, dampingRatio: 0.95, threshold: 0.0008 }); return; }
        if (dy < -H * 0.2 || vy < -700) {
          layer.y.velocity = vy;
          layer.y.to(-H * 0.6, { stiffness: 160, dampingRatio: 1, threshold: 1 });
          if (state.app === layer) state.app = null;
          setTimeout(() => {
            discard(layer);
            if (state.mode !== 'switcher') return;
            if (!running.size) { goHome(); return; }
            const list = recents();
            const to = clamp(Math.round(deck.value), 0, list.length - 1);
            deck.value = to; deck.target = to;
            list.forEach((l, i) => l.x.to(W / 2 - (i - to) * (W * CARD + 16), SPRING_APP));
          }, 190);
        } else { layer.lifted = false; layer.y.velocity = vy; layer.y.to(H * 0.5, SPRING_APP); }
      },
    });
  }

  /* Real phones ------------------------------------------------------------
     Pages cannot turn off the system's swipe up, and iPhone Safari has no
     element fullscreen. So: nothing here starts in the bottom strip, the
     system's back gesture steps back inside the simulator first, and tapping
     the bar is an alternative to swiping it. */
  const held = root.classList.contains('is-held');
  const HOME_ZONE = held ? 36 : 26;
  const EDGE_ZONE = held ? 44 : 24;
  const toastEl = $('[data-toast]');
  let toastTimer = 0;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2200);
  }
  function stepBack() {
    const menu = $('[data-menu-layer]');
    if (menu.firstChild) { menu.innerHTML = ''; return; }
    if (ccSpring.target) { setCC(0); return; }
    if (spotSpring.target) { closeSpot(); return; }
    if (coverSpring.target && !state.locked) { setCover(false); return; }
    if (state.mode === 'app' && state.app?.back?.()) return;
    if (state.mode === 'app' && state.app?.nav?.depth > 1) { state.app.nav.pop(); return; }
    if (state.mode !== 'home') { goHome(); return; }
    if (state.page) { goPage(0); return; }
    toast('再返回一次，退出模拟器');
  }
  if (held) {
    /* A spare history entry catches one back gesture. It is laid down again on
       the next touch, so two in a row still leave. */
    let guarded = false;
    root.addEventListener('pointerup', () => {
      if (guarded) return;
      guarded = true;
      setTimeout(() => { if (root.isConnected) history.pushState({ page: 'macos27', guard: true }, '', location.href); }, 0);
    }, { signal });
    window.addEventListener('popstate', () => {
      if (!guarded || !root.isConnected || !location.hash.startsWith('#/macos27')) return;
      guarded = false;
      stepBack();
    }, { signal });
    setTimeout(() => $('[data-chin]', root.parentElement)?.classList.add('is-quiet'), 9000);
  }

  /* Bottom edge: home, switcher, neighbouring app */
  function homeGesture(event) {
    if (spotSpring.target) { track(event, { end: ({ dy }) => { if (dy < -10) closeSpot(); } }); return; }
    if (ccSpring.target) { track(event, { end: ({ dy }) => { if (dy < -10) setCC(0); } }); return; }
    if (state.mode === 'home') { track(event, { end: ({ dy }) => { if (dy < -24) { if (state.page) goPage(0); else if (running.size) switcher(); } } }); return; }
    const layer = state.app;
    if (!layer) return;
    let axis = '';
    let peek = null;
    track(event, {
      slop: 5,
      begin: (dx, dy) => {
        axis = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'x' : 'y';
        if (axis === 'x') {
          const list = recents();
          peek = { older: list[1], width: W + 14 };
          if (peek.older) { const o = peek.older; o.x.snap(W / 2 - peek.width); o.y.snap(H / 2); o.w.snap(W); o.h.snap(H); o.m.snap(1); o.el.classList.add('is-shown'); }
        }
        return true;
      },
      move: (dx, dy) => {
        if (axis === 'x') { const x = peek.older && dx > 0 ? dx : dx * 0.3; layer.x.direct(W / 2 + x); peek.older?.x.direct(W / 2 + x - peek.width); return; }
        /* The lower edge stays under the finger while the card shrinks. */
        const up = Math.min(dy, 0);
        const p = clamp(-up / (H * 0.7));
        const w = W * Math.max(0.3, 1 + (1.2 * up) / H);
        layer.w.direct(w);
        layer.h.direct(H * (w / W));
        layer.x.direct(W / 2 + dx * 0.85);
        layer.y.direct(H / 2 + up * 0.32);
        depth.direct(1 - p * 0.5);
      },
      end: ({ dx, dy, vx, vy, moved }) => {
        if (!moved) { goHome(); return; }
        if (axis === 'x') {
          if (peek.older && (dx > W * 0.3 || vx > 500)) {
            const older = peek.older;
            layer.x.velocity = vx; older.x.velocity = vx;
            layer.x.to(W / 2 + peek.width, SPRING_APP);
            older.x.to(W / 2, SPRING_APP);
            setMode('app', older);
            setTimeout(() => { if (state.app === older) hideLayer(layer); older.order = performance.now(); older.el.style.zIndex = Math.round(older.order); }, 420);
          } else { fullScreen(layer, { vx }); if (peek.older) { peek.older.x.to(W / 2 - peek.width, SPRING_APP); setTimeout(() => state.app === layer && hideLayer(peek.older), 400); } }
          return;
        }
        if (vy < -520 || (dy < -H * 0.12 && vy < -160)) goHome({ vx, vy });
        else if (dy < -H * 0.12) switcher({ vy });
        else { fullScreen(layer, { vx, vy }); depth.to(1, SPRING_SHEET); }
      },
    });
  }

  /* Cover sheet: lock screen and Notification Center are the same thing ---- */
  function renderCover() {
    const c = clamp(coverSpring.value);
    cover.style.transform = `translate3d(0,${(-(1 - c) * 100).toFixed(3)}%,0)`;
    shade.style.opacity = clamp(c * 7).toFixed(3);
    cover.inert = c < 0.002;
    root.classList.toggle('is-covered', c > 0.55);
    renderHome();
  }
  function setCover(on, velocity = 0) {
    coverSpring.velocity = velocity;
    coverSpring.to(on ? 1 : 0, SPRING_SHEET);
    if (!on) state.locked = false;
  }
  function coverGesture(event, opening) {
    if (opening) $('.ios-lock__actions span').textContent = '向上轻扫以关闭';
    const start = opening ? 0 : 1;
    const note = !opening && event.target.closest('[data-note-app]');
    let axis = 'y';
    track(event, {
      begin: (dx, dy) => { axis = note && Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; return true; },
      move: (dx, dy) => { if (axis === 'x') { note.style.transform = `translateX(${dx < 0 ? dx : dx * 0.2}px)`; note.style.opacity = clamp(1 + dx / (W * 0.9)); return; } coverSpring.direct(clamp(start + dy / H, 0, 1)); },
      end: ({ dx, dy, vx, vy, moved, event: e }) => {
        if (axis === 'x' && moved) {
          if (dx < -W * 0.3 || vx < -600) { const h = note.offsetHeight; animate(note, [{ transform: `translateX(${dx}px)`, height: `${h}px`, marginBottom: '0px' }, { transform: `translateX(${-W * 1.2}px)`, height: `${h}px`, offset: 0.5 }, { transform: `translateX(${-W * 1.2}px)`, height: '0px', marginBottom: '-8px' }], { duration: 380, easing: 'ease-out' }).finished.then(() => { note.remove(); bakeGlass('note'); }, () => {}); } else { note.style.transform = ''; note.style.opacity = ''; animate(note, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { response: 0.3 }); }
          return;
        }
        if (!moved) { if (note) { setCover(false); open(note.dataset.noteApp, { x: W / 2, y: H * 0.7, w: W * 0.9, h: 76, el: null }); note.remove(); } else if (!e.target.closest('button')) animate(cover, [{ transform: 'none' }, { transform: 'translateY(-22px)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }); return; }
        const show = opening ? dy > H * 0.3 || vy > 500 : !(dy < -H * 0.22 || vy < -450);
        setCover(show, vy / H);
      },
    });
  }

  /* Control Center -------------------------------------------------------- */
  const ccSpring = spring(0, renderCC);
  function renderCC() {
    const v = clamp(ccSpring.value, 0, 1.15);
    cc.style.opacity = clamp(v * 1.2).toFixed(3);
    cc.classList.toggle('is-on', v > 0.004);
    cc.inert = v < 0.004;
    const body = cc.firstElementChild;
    if (body) body.style.transform = `translate3d(0,${((1 - v) * -46).toFixed(2)}px,0) scale(${(0.92 + 0.08 * v).toFixed(4)})`;
    root.classList.toggle('is-control', v > 0.5);
  }
  const round = (id, icon, label, pane) => `<button type="button" class="ios-cc__round${toggles[id] ? ' is-on' : ''}${pane ? ' os-bake" data-bake="knob' : ''}" data-cc-toggle="${id}" aria-label="${label}">${symbol(icon, 22)}</button>`;
  function buildCC() {
    if (cc.firstElementChild) return;
    cc.innerHTML = `<div class="ios-cc__body"><header>${document.fullscreenEnabled ? '<button type="button" data-cc-full>全屏</button>' : ''}<button type="button" data-cc-exit aria-label="退出模拟器">${symbol('power', 22)}</button></header>
      <div class="ios-cc__grid">
        <section class="ios-cc__net os-bake" data-bake="module">${round('airplane', 'airplane', '飞行模式')}${round('cellular', 'cellular', '蜂窝数据')}${round('wifi', 'wifi', '无线局域网')}${round('bluetooth', 'bluetooth', '蓝牙')}</section>
        <section class="ios-cc__music os-bake" data-bake="module"><div data-cc-music></div></section>
        ${round('rotation', 'rotation', '竖排方向锁定', true)}
        <button type="button" class="ios-cc__round os-bake" data-bake="knob" data-cc-dark aria-label="深色模式">${symbol('appearance', 24)}</button>
        <div class="ios-cc__fader os-bake" data-bake="module" data-fader="brightness" role="slider" aria-label="亮度" tabindex="0"><i></i>${symbol('sun', 26)}</div>
        <div class="ios-cc__fader os-bake" data-bake="module" data-fader="volume" role="slider" aria-label="音量" tabindex="0"><i></i>${symbol('speaker', 26)}</div>
        <button type="button" class="ios-cc__focus os-bake${toggles.focus ? ' is-on' : ''}" data-bake="knob" data-cc-toggle="focus"><i>${symbol('moon', 20)}</i><b>专注模式</b></button>
        ${round('torch', 'torch', '手电筒', true)}
        ${['clock', 'calculator', 'camera'].map((id) => `<button type="button" class="ios-cc__round os-bake" data-bake="knob" data-cc-app="${id}" aria-label="${LABELS[id]}">${symbol(id === 'clock' ? 'timer' : id, 24)}</button>`).join('')}
      </div></div>`;
    player.subscribe((s) => {
      const host = $('[data-cc-music]');
      if (!host) return;
      host.innerHTML = `<img src="${picture(s.track.art)}" alt="" /><b>${s.track.title}</b><small>${s.track.artist}</small><span><button type="button" data-music="previous" aria-label="上一首">${symbol('previous', 16)}</button><button type="button" data-music="toggle" aria-label="播放或暂停">${symbol(s.playing ? 'pause' : 'play', 24)}</button><button type="button" data-music="next" aria-label="下一首">${symbol('next', 16)}</button></span>`;
    });
    paintFaders();
  }
  function paintFaders() {
    const values = { brightness: state.brightness, volume: player.state.volume };
    $$('[data-fader]').forEach((el) => { const v = values[el.dataset.fader]; el.firstElementChild.style.transform = `translateY(${((1 - v) * 100).toFixed(1)}%)`; el.setAttribute('aria-valuenow', Math.round(v * 100)); });
    $('[data-dimmer]').style.opacity = ((1 - state.brightness) * 0.75).toFixed(3);
  }
  function fader(event, el) {
    const key = el.dataset.fader;
    const start = key === 'brightness' ? state.brightness : player.state.volume;
    track(event, {
      slop: 2,
      move: (dx, dy) => {
        const raw = start - dy / el.offsetHeight;
        const v = clamp(raw);
        const over = clamp((raw - v) * 0.6, -0.16, 0.16);
        el.style.transform = over ? `scale(${1 - Math.abs(over) * 0.35},${1 + Math.abs(over)})` : '';
        el.style.transformOrigin = over > 0 ? '50% 100%' : '50% 0';
        if (key === 'brightness') state.brightness = v; else player.setVolume(v);
        paintFaders();
      },
      end: () => { if (el.style.transform) { animate(el, [{ transform: el.style.transform }, { transform: 'none' }], { response: 0.34, damping: 0.6 }); el.style.transform = ''; } },
    });
  }
  function setCC(on, velocity = 0) {
    buildCC();
    cc.setAttribute('aria-hidden', String(!on));
    ccSpring.velocity = velocity;
    ccSpring.to(on ? 1 : 0, { stiffness: 240, dampingRatio: on ? 0.82 : 1, threshold: 0.001 });
  }
  function ccGesture(event) {
    buildCC();
    const start = ccSpring.value;
    track(event, {
      begin: (dx, dy) => (start < 0.5 ? dy > 0 : true),
      move: (dx, dy) => { const raw = start + dy / 260; ccSpring.direct(raw > 1 ? 1 + (raw - 1) * 0.12 : Math.max(raw, 0)); },
      end: ({ dy, vy, moved, event: e }) => {
        if (!moved) { if (start > 0.5 && !e.target.closest('.ios-cc__body button,.ios-cc__grid section,[data-fader]')) setCC(0); else if (start <= 0.5) setCC(1); return; }
        setCC(start < 0.5 ? dy > 90 || vy > 350 : !(dy < -60 || vy < -350), vy / 260);
      },
    });
  }

  /* Spotlight ------------------------------------------------------------- */
  const spotSpring = spring(0, renderSpot);
  const spotInput = $('input', spot);
  function renderSpot() {
    const v = clamp(spotSpring.value, 0, 1.1);
    spot.style.opacity = clamp(v * 1.3).toFixed(3);
    spot.classList.toggle('is-on', v > 0.004);
    spot.inert = v < 0.004;
    $('[data-spot-list]').style.transform = `translate3d(0,${((v - 1) * 60).toFixed(2)}px,0)`;
    $('label', spot).style.transform = `translate3d(0,${((1 - v) * 50).toFixed(2)}px,0)`;
    if (state.mode === 'home') depth.direct(clamp(v) * 0.75);
  }
  function setSpot(on, velocity = 0) {
    if (on) { spotInput.value = ''; paintSpot(); }
    spot.setAttribute('aria-hidden', String(!on));
    spotSpring.velocity = velocity;
    spotSpring.to(on ? 1 : 0, { stiffness: 230, dampingRatio: 0.94, threshold: 0.001 });
    if (on) spotInput.focus({ preventScroll: true }); else spotInput.blur();
  }
  function closeSpot() { if (spotSpring.target) setSpot(false); }
  function paintSpot() {
    const q = spotInput.value.trim().toLowerCase();
    const list = $('[data-spot-list]');
    // The suggestions never change, so their glass is only rendered once.
    if (!q && list.dataset.blank) return;
    if (q) delete list.dataset.blank; else list.dataset.blank = '1';
    if (!q) { list.innerHTML = `<h4>建议</h4><div class="ios-spot__apps os-bake" data-bake="tray">${['photos', 'music', 'messages', 'settings', 'weather', 'notes', 'camera', 'calculator'].map((id) => launcher(id)).join('')}</div>`; bakeGlass('tray'); return; }
    const sum = calculate(q);
    const appsHit = Object.keys(LABELS).filter((id) => `${id} ${LABELS[id]}`.toLowerCase().includes(q)).slice(0, 4);
    const photosHit = photos.filter((p) => `${p.title}${p.place}`.toLowerCase().includes(q)).slice(0, 4);
    list.innerHTML = (sum !== null && /[+\-*/×÷%]/.test(q) ? `<button class="ios-spot__sum os-bake" data-bake="tray" type="button" data-launch="calculator">${escapeHtml(q)} = <b>${sum}</b></button>` : '')
      + (appsHit.length ? `<h4>App</h4><div class="ios-spot__apps os-bake" data-bake="tray">${appsHit.map((id) => launcher(id)).join('')}</div>` : '')
      + (photosHit.length ? `<h4>照片</h4><div class="ios-spot__photos">${photosHit.map((p) => `<button type="button" data-launch="photos" aria-label="${p.title}"><img src="${picture(p.id)}" alt="" /></button>`).join('')}</div>` : '')
      || '<p>没有结果</p>';
    bakeGlass('tray');
  }
  spotInput.addEventListener('input', paintSpot);
  spotInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') $('[data-launch]', spot)?.click(); if (event.key === 'Escape') closeSpot(); });

  /* Home gestures: pages, Spotlight pull, long-press menu ------------------ */
  function homeScreenGesture(event) {
    const icon = event.target.closest('[data-launch]');
    let axis = '';
    let hold = 0;
    const start = pageSpring.value;
    if (icon && !icon.dataset.as) {
      icon.classList.add('is-pressed');
      hold = setTimeout(() => { hold = -1; icon.classList.remove('is-pressed'); contextMenu(icon); }, 460);
    }
    const release = () => { if (hold > 0) clearTimeout(hold); icon?.classList.remove('is-pressed'); };
    track(event, {
      begin: (dx, dy) => { release(); if (hold < 0) return false; axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (axis === 'y' && dy < 0) return false; if (axis === 'x') pageSpring.interrupt(); else { spotInput.value = ''; paintSpot(); } return true; },
      move: (dx, dy) => { if (axis === 'x') { const raw = start - dx / W; pageSpring.direct(raw < 0 ? raw * 0.35 : raw > 1 ? 1 + (raw - 1) * 0.35 : raw); } else spotSpring.direct(clamp(dy / 190, 0, 1.06)); },
      end: ({ dx, dy, vx, vy, moved }) => {
        release();
        if (!moved) return;
        if (axis === 'x') goPage(vx < -300 ? Math.floor(start) + 1 : vx > 300 ? Math.ceil(start) - 1 : Math.round(start - dx / W), -vx / W);
        else setSpot(dy > 80 || vy > 400, vy / 190);
      },
    });
  }
  const QUICK = {
    camera: [['拍照', 'camera'], ['查看相簿', 'photos']], messages: [['新信息', 'messages']], notes: [['新建备忘录', 'notes']], music: [['播放夜航星', () => player.play(0)], ['下一首', () => player.next()]],
    settings: [['切换深浅色', () => appearance(root.dataset.appearance === 'dark' ? 'light' : 'dark')], ['退出模拟器', () => leave()]], clock: [['秒表', 'clock']],
  };
  function contextMenu(icon) {
    const id = icon.dataset.launch;
    const host = $('[data-menu-layer]');
    const base = root.getBoundingClientRect();
    const r = $('.os-icon', icon).getBoundingClientRect();
    const items = [...(QUICK[id] || []), ['打开', id]];
    const up = r.top - base.top > H * 0.55;
    const left = clamp(r.left - base.left, 16, W - 246);
    navigator.vibrate?.(8);
    host.innerHTML = `<div class="ios-menu-bg"></div><img src="${appIconUrl(id)}" alt="" style="left:${r.left - base.left}px;top:${r.top - base.top}px;width:${r.width}px" /><div class="ios-menu os-glass" data-glass-keep-active="true" style="left:${left}px;${up ? `bottom:${H - (r.top - base.top) + 12}px` : `top:${r.bottom - base.top + 12}px`};transform-origin:${r.left - base.left + r.width / 2 - left}px ${up ? '100%' : '0'}">${items.map(([label], i) => `<button type="button" data-quick="${i}">${label}</button>`).join('')}</div>`;
    hydrateLiquidGlass(host);
    animate($('.ios-menu', host), [{ transform: 'scale(.2)', opacity: 0 }, { transform: 'none', opacity: 1 }], { response: 0.36, damping: 0.76 });
    animate($('img', host), [{ transform: 'none' }, { transform: 'scale(1.1)' }], { response: 0.3, damping: 0.7, fill: 'forwards' });
    animate($('.ios-menu-bg', host), [{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease' });
    host.onclick = (event) => {
      const pick = items[event.target.closest('[data-quick]')?.dataset.quick];
      animate(host, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease' }).finished.then(() => { destroyLiquidGlassWithin(host); host.innerHTML = ''; }, () => {});
      if (pick) { if (typeof pick[1] === 'function') pick[1](); else open(pick[1]); }
    };
  }

  /* Dynamic Island -------------------------------------------------------- */
  let islandOpen = false;
  function renderIsland(s = player.state) {
    const live = s.playing || (islandOpen && s.position > 0);
    if (!live) islandOpen = false;
    const next = !live ? 'idle' : islandOpen ? 'open' : 'live';
    if (island.dataset.size !== next || island.dataset.track !== String(s.index) || island.dataset.on !== String(s.playing)) {
      island.dataset.size = next;
      island.dataset.track = s.index;
      island.dataset.on = s.playing;
      const bars = '<span class="ios-bars"><u></u><u></u><u></u><u></u></span>';
      island.innerHTML = next === 'idle' ? '' : next === 'live' ? `<img src="${picture(s.track.art)}" alt="" />${bars}`
        : `<span class="ios-island__head"><img src="${picture(s.track.art)}" alt="" /><span><b>${s.track.title}</b><small>${s.track.artist}</small></span>${bars}</span><span class="ios-island__time"><small data-at>${timeText(s.position)}</small><i><u style="transform:scaleX(${s.position / s.track.length})"></u></i><small>-${timeText(s.track.length - s.position)}</small></span><span class="ios-island__keys"><em data-music="previous">${symbol('previous', 20)}</em><em data-music="toggle">${symbol(s.playing ? 'pause' : 'play', 28)}</em><em data-music="next">${symbol('next', 20)}</em></span>`;
    }
  }
  player.subscribe(renderIsland);
  island.addEventListener('click', (event) => {
    event.stopPropagation();
    const act = event.target.closest('[data-music]')?.dataset.music;
    if (act) { player[act](); return; }
    if (!player.state.playing && !islandOpen) return;
    if (islandOpen) { islandOpen = false; renderIsland(); if (coverSpring.target) setCover(false); open('music', { x: W / 2, y: 28, w: 122, h: 36, el: null }); } else { islandOpen = true; renderIsland(); }
  });

  /* Appearance */
  function appearance(mode) {
    root.dataset.appearance = mode;
    $('[data-cc-dark]')?.classList.toggle('is-on', mode === 'dark');
    paintGlass();
    if (state.mode === 'app') setMode('app', state.app);
  }
  function wallpaper(index) {
    $$('.ios-wall').forEach((el) => { $('.is-light', el).src = picture(WALLS[index][0]); $('.is-dark', el).src = picture(WALLS[index][1]); });
    state.wall = index;
    paintGlass();
  }

  /* Glass on the wallpaper, rendered once per wallpaper and size. Control Centre
     and Spotlight lie on a fogged copy of it. */
  const baker = createGlassBaker();
  const WHITE = [0.97, 0.98, 1];
  const INK = [0.1, 0.11, 0.14];
  function paneLook(kind) {
    const dark = root.dataset.appearance === 'dark';
    const level = state.glass / 100;
    const fill = dark ? INK : WHITE;
    return {
      dock: { bezel: 24, depth: 52, blur: lerp(1, 12, level), tint: lerp(0.05, 0.5, level), fill },
      pill: { bezel: 13, depth: 24, blur: lerp(1, 9, level), tint: lerp(0.05, 0.4, level), fill },
      round: { bezel: 20, depth: 42, blur: lerp(0.8, 6, level), tint: lerp(0.04, 0.3, level), fill },
      note: { bezel: 20, depth: 40, blur: lerp(2, 20, level), tint: lerp(dark ? 0.12 : 0.24, 0.88, level), fill },
      folder: { bezel: 26, depth: 54, blur: lerp(1.5, 14, level), tint: lerp(0.08, 0.55, level), fill },
      sky: { bezel: 22, depth: 46, blur: lerp(3, 14, level), tint: lerp(0.5, 0.9, level), fill: dark ? [0.07, 0.14, 0.31] : [0.12, 0.45, 0.88], foot: dark ? [0.2, 0.34, 0.58] : [0.44, 0.74, 0.97] },
      paper: { bezel: 22, depth: 46, blur: lerp(5, 18, level), tint: lerp(0.52, 0.94, level), fill: dark ? [0.1, 0.1, 0.12] : [1, 1, 1] },
      module: { from: 'fog', bezel: 26, depth: 74, tint: 0.17, blur: 1, vivid: 1.12, fill: WHITE },
      knob: { from: 'fog', bezel: 24, depth: 70, tint: 0.17, blur: 1, vivid: 1.12, fill: WHITE },
      tray: { from: 'fog', bezel: 26, depth: 74, tint: 0.17, blur: 1, vivid: 1.12, fill: WHITE },
      field: { from: 'fog', bezel: 18, depth: 46, tint: 0.22, blur: 1, vivid: 1.12, fill: WHITE },
    }[kind];
  }
  function bakeGlass(kind) {
    if (!baker || !W) return;
    $$(kind ? `[data-bake="${kind}"]` : '[data-bake]').forEach((el) => bakePane(baker, el, root, { shiftX: el.closest('.ios-page')?.offsetLeft || 0, ...paneLook(el.dataset.bake) }));
    if (!kind) bakeClock();
  }
  function bakeClock() {
    if (baker) bakeText(baker, $('[data-lock-clock]'), root, { depth: 120, tint: root.dataset.appearance === 'dark' ? 0.36 : 0.52 });
  }
  async function paintGlass() {
    const image = $(root.dataset.appearance === 'dark' ? '.is-dark' : '.is-light', wallEl);
    const source = image.src;
    try { await image.decode(); } catch { return; }
    if (!root.isConnected || image.src !== source || !W || !H) return;
    const mist = fogUrl(image, W, H, true);
    root.style.setProperty('--ios-fog', `url(${fogUrl(image, W, H)})`);
    root.style.setProperty('--ios-mist', `url(${mist})`);
    if (!baker) return;
    baker.setScene(image, W, H);
    const fog = new Image();
    fog.src = mist;
    await fog.decode().catch(() => {});
    if (!root.isConnected || image.src !== source) return;
    if (fog.naturalWidth) baker.setScene(fog, W, H, 'fog');
    bakeGlass();
  }
  function leave() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); location.hash = '#/settings'; }

  /* Navigation stacks inside apps ----------------------------------------- */
  function navStack(layer, first) {
    const host = $('[data-nav]', layer.el);
    const stack = [];
    const pageHtml = ({ title, back, body, action = '', large = false, tone = '' }) => `<div class="ios-nav__page ${tone}"><header class="ios-bar">${back ? `<button type="button" class="ios-round os-glass" data-back aria-label="返回">${symbol('back', 19)}</button>` : '<span></span>'}<b class="${large ? 'is-hidden' : ''}">${title}</b>${action || '<span></span>'}</header><div class="ios-scroll">${large ? `<h1>${title}</h1>` : ''}${body}</div></div>`;
    const place = (page, x, under) => { page.style.transform = x ? `translate3d(${x}%,0,0)` : ''; if (under) under.style.transform = x < 100 ? `translate3d(${(x - 100) * 0.28}%,0,0)` : ''; };
    const slide = (page, under, from, to) => { place(page, to, null); if (under) under.style.transform = ''; const o = { response: 0.42, damping: 1 }; const run = animate(page, [{ transform: `translate3d(${from}%,0,0)` }, { transform: `translate3d(${to}%,0,0)` }], o); if (under) animate(under, [{ transform: `translate3d(${(from - 100) * 0.28}%,0,0)` }, { transform: `translate3d(${(to - 100) * 0.28}%,0,0)` }], o); return run; };
    const nav = {
      push(page, still = false) {
        const under = stack[stack.length - 1]?.el;
        host.insertAdjacentHTML('beforeend', pageHtml({ ...page, back: stack.length > 0 }));
        const el = host.lastElementChild;
        stack.push({ el, page });
        mount(el);
        page.bind?.(el, nav);
        const scroller = $('.ios-scroll', el);
        const title = $('.ios-bar b', el);
        if (page.large) scroller.addEventListener('scroll', () => title.classList.toggle('is-hidden', scroller.scrollTop < 44), { passive: true });
        if (under && !still) slide(el, under, 100, 0).finished.then(() => { under.style.display = 'none'; }, () => {});
        return el;
      },
      pop(from = 0) {
        if (stack.length < 2) return;
        const { el, page } = stack.pop();
        const under = stack[stack.length - 1];
        under.el.style.display = '';
        document.activeElement?.blur?.();
        page.leave?.();
        under.page.returned?.(under.el);
        slide(el, under.el, from, 100).finished.then(() => { destroyLiquidGlassWithin(el); el.remove(); }, () => {});
      },
      edge(event) {
        if (stack.length < 2) return false;
        const el = stack[stack.length - 1].el;
        const under = stack[stack.length - 2].el;
        track(event, {
          begin: (dx, dy) => { if (dx < Math.abs(dy)) return false; under.style.display = ''; return true; },
          move: (dx) => place(el, clamp((dx / W) * 100, 0, 100) || 0.01, under),
          end: ({ dx, vx, moved }) => { if (!moved) return; const at = clamp((dx / W) * 100, 0, 100); if (dx > W * 0.4 || vx > 420) nav.pop(at); else { slide(el, under, at, 0).finished.then(() => { under.style.display = 'none'; }, () => {}); } },
        });
        return true;
      },
      get depth() { return stack.length; },
    };
    host.addEventListener('click', (event) => { if (event.target.closest('[data-back]')) nav.pop(); });
    layer.nav = nav;
    nav.push(first, true);
    return nav;
  }
  const NAV = '<div class="ios-nav" data-nav></div>';
  const cell = (label, { icon, color, value = '', attrs = '', control = '', chevron = true, danger = false } = {}) => `<${control ? 'div' : 'button type="button"'} class="ios-cell${danger ? ' is-danger' : ''}" ${attrs}>${icon ? `<i style="--c:${color}">${symbol(icon, 16)}</i>` : ''}<span>${label}</span>${value ? `<em>${value}</em>` : ''}${control || (chevron ? symbol('chevron', 13) : '')}</${control ? 'div' : 'button'}>`;
  const list = (...cells) => `<section class="ios-list">${cells.join('')}</section>`;

  /* Apps ------------------------------------------------------------------ */
  const APPS = {
    settings: {
      view: () => NAV,
      bind(layer, el) {
        const nav = navStack(layer, {
          title: '设置', large: true,
          body: `<button type="button" class="ios-me" data-go="about"><i>V</i><span><b>viudira</b><small>ViudiraTech 账户、设备与关于</small></span>${symbol('chevron', 13)}</button>
            ${list(cell('飞行模式', { icon: 'airplane', color: '#ff9500', control: iosToggle({ checked: toggles.airplane, ariaLabel: '飞行模式', setting: 'airplane' }) }), cell('无线局域网', { icon: 'wifi', color: '#0a84ff', value: 'Viudira 5G', attrs: 'data-go="wifi"' }), cell('蓝牙', { icon: 'bluetooth', color: '#0a84ff', value: '打开', attrs: 'data-go="bluetooth"' }))}
            ${list(cell('显示与亮度', { icon: 'sun', color: '#0a84ff', attrs: 'data-go="display"' }), cell('墙纸', { icon: 'photo', color: '#32ade6', attrs: 'data-go="wall"' }), cell('Liquid Glass', { icon: 'glass', color: '#5e5ce6', attrs: 'data-go="glass"' }), cell('辅助功能', { icon: 'person', color: '#0a84ff', attrs: 'data-go="access"' }))}
            ${list(cell('退出模拟器', { icon: 'power', color: '#ff3b30', attrs: 'data-exit', chevron: false }))}`,
        });
        const looks = () => `<section class="ios-list ios-looks">${[['light', '浅色'], ['dark', '深色']].map(([id, label]) => `<button type="button" data-look="${id}" class="${root.dataset.appearance === id ? 'is-on' : ''}"><img src="${picture(id === 'dark' ? 'ios-dark' : 'ios-light')}" alt="" /><span>${label}</span><i></i></button>`).join('')}</section>`;
        const subpages = {
          about: () => ({ title: '关于本机', body: list(cell('名称', { value: 'Viudira iPhone', chevron: false }), cell('系统', { value: 'iOS 27（模拟）', chevron: false }), cell('屏幕', { value: `${W} × ${H}`, chevron: false }), cell('照片', { value: String(photos.length + captured.length), chevron: false })) + '<p class="ios-foot">界面由 ViudiraTech 手工重绘，与 Apple Inc. 没有关联。</p>' }),
          wifi: () => ({ title: '无线局域网', body: list(cell('无线局域网', { control: iosToggle({ checked: toggles.wifi, ariaLabel: '无线局域网', setting: 'wifi' }) })) + '<h3 class="ios-head">我的网络</h3>' + list(cell('Viudira 5G', { value: '已连接', chevron: false }), cell('Lab', { chevron: false })) }),
          bluetooth: () => ({ title: '蓝牙', body: list(cell('蓝牙', { control: iosToggle({ checked: toggles.bluetooth, ariaLabel: '蓝牙', setting: 'bluetooth' }) })) + '<h3 class="ios-head">我的设备</h3>' + list(cell('Viudira Mac', { value: '已连接', chevron: false })) }),
          display: () => ({ title: '显示与亮度', body: `<h3 class="ios-head">外观</h3>${looks()}<h3 class="ios-head">亮度</h3><section class="ios-list ios-slide">${symbol('sun', 16)}${iosSlider({ value: Math.round(state.brightness * 100), ariaLabel: '亮度', setting: 'brightness' })}${symbol('sun', 23)}</section>` }),
          wall: () => ({ title: '墙纸', body: `<div class="ios-walls">${WALLS.map(([light, dark, label], i) => `<button type="button" data-wall-pick="${i}" class="${(state.wall || 0) === i ? 'is-on' : ''}"><img src="${picture(root.dataset.appearance === 'dark' ? dark : light)}" alt="" /><span>${label}</span></button>`).join('')}</div>` }),
          glass: () => ({ title: 'Liquid Glass', body: `<section class="ios-list ios-slide"><small>通透</small>${iosSlider({ value: state.glass, ariaLabel: 'Liquid Glass 透明度', setting: 'glass' })}<small>着色</small></section><p class="ios-foot">通知、菜单与播放条会随之变化。</p>` }),
          access: () => ({ title: '辅助功能', body: list(cell('减弱动态效果', { control: iosToggle({ checked: reducedMotion(), ariaLabel: '减弱动态效果', setting: 'motion' }) }), cell('降低透明度', { control: iosToggle({ checked: root.classList.contains('is-opaque'), ariaLabel: '降低透明度', setting: 'opaque' }) })) }),
        };
        el.addEventListener('click', (event) => {
          const page = event.target.closest('[data-go]')?.dataset.go;
          if (page) nav.push(subpages[page]());
          if (event.target.closest('[data-exit]')) leave();
          const look = event.target.closest('[data-look]')?.dataset.look;
          if (look) { appearance(look); $$('[data-look]', el).forEach((b) => b.classList.toggle('is-on', b.dataset.look === look)); }
          const wall = event.target.closest('[data-wall-pick]')?.dataset.wallPick;
          if (wall) { wallpaper(Number(wall)); $$('[data-wall-pick]', el).forEach((b) => b.classList.toggle('is-on', b.dataset.wallPick === wall)); }
        });
        el.addEventListener('liquidslider:input', (event) => {
          const key = event.target.closest('[data-setting-slider]')?.dataset.settingSlider;
          const v = Number(event.detail?.value) / 100;
          if (key === 'brightness') { state.brightness = v; paintFaders(); }
          if (key === 'glass') { state.glass = v * 100; root.style.setProperty('--os-glass-a', lerp(0.14, 0.94, v).toFixed(3)); root.style.setProperty('--os-glass-blur', `${lerp(2, 26, v).toFixed(1)}px`); refreshSystemGlass(root); bakeGlass(); }
        });
        el.addEventListener('liquidtoggle:change', (event) => {
          const key = event.target.closest('[data-setting-toggle]')?.dataset.settingToggle;
          const on = Boolean(event.detail?.checked);
          if (key === 'motion') setReducedMotion(on);
          if (key === 'opaque') root.classList.toggle('is-opaque', on);
          if (key in toggles) { toggles[key] = on; $(`[data-cc-toggle="${key}"]`)?.classList.toggle('is-on', on); }
        });
      },
    },

    messages: {
      view: () => NAV,
      bind(layer, el) {
        const rows = () => conversations.map((c) => `<button type="button" class="ios-thread" data-chat="${c.id}"><i style="background:linear-gradient(${c.color})">${c.name[0]}</i><span><b>${c.name}</b><small>${escapeHtml(c.messages[c.messages.length - 1][1])}</small></span><time>${c.time}${symbol('chevron', 11)}</time></button>`).join('');
        const nav = navStack(layer, { title: '信息', large: true, body: `<div data-rows>${rows()}</div>`, returned: (page) => { $('[data-rows]', page).innerHTML = rows(); } });
        el.addEventListener('click', (event) => {
          const c = conversations.find((item) => item.id === event.target.closest('[data-chat]')?.dataset.chat);
          if (!c) return;
          const bubble = ([side, text], last) => `<p class="is-${side}${last ? ' has-tail' : ''}">${escapeHtml(text)}</p>`;
          const page = nav.push({ title: c.name, tone: 'is-chat', body: '<div class="ios-chat" data-log></div>', bind: (host) => { host.insertAdjacentHTML('beforeend', `<form class="ios-compose"><label class="os-glass"><input type="text" placeholder="iMessage 信息" aria-label="输入信息" autocomplete="off" enterkeyhint="send" /><button type="submit" aria-label="发送">${symbol('send', 15)}</button></label></form>`); } });
          const log = $('[data-log]', page);
          const scroller = $('.ios-scroll', page);
          const paint = () => { log.innerHTML = `<time>今天 ${clockText()}</time>${c.messages.map((m, i, all) => bubble(m, all[i + 1]?.[0] !== m[0])).join('')}`; scroller.scrollTop = scroller.scrollHeight; };
          const push = (side, text) => { c.messages.push([side, text]); if (!log.isConnected) return; paint(); animate(log.lastElementChild, [{ transform: side === 'out' ? 'translateY(44px) scale(.8)' : 'scale(.6)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { response: 0.38, damping: 0.72 }); };
          $('form', page).addEventListener('submit', (e) => {
            e.preventDefault();
            const input = $('input', page);
            const text = input.value.trim();
            if (!text) return;
            input.value = '';
            push('out', text);
            c.turn = c.turn || 0;
            setTimeout(() => { log.insertAdjacentHTML('beforeend', '<p class="is-in is-typing"><i></i><i></i><i></i></p>'); scroller.scrollTop = scroller.scrollHeight; }, 650);
            setTimeout(() => { push('in', c.replies[c.turn % c.replies.length]); c.turn += 1; }, 2000);
          });
          paint();
        });
      },
    },

    notes: {
      view: () => NAV,
      bind(layer, el) {
        const items = noteStore.load();
        const rows = () => `<section class="ios-list">${items.map((n, i) => `<button type="button" class="ios-note" data-n="${i}"><b>${escapeHtml(n.title || '新备忘录')}</b><small>${n.date}　${escapeHtml((n.body || '无附加文本').split('\n')[0].slice(0, 26))}</small></button>`).join('')}</section>`;
        const nav = navStack(layer, { title: '备忘录', large: true, action: `<button type="button" class="ios-round os-glass" data-new aria-label="新建">${symbol('compose', 19)}</button>`, body: `<div data-rows>${rows()}</div>`, returned: (page) => { $('[data-rows]', page).innerHTML = rows(); } });
        const edit = (n) => {
          const page = nav.push({ title: '', tone: 'is-paper', body: `<time>${n.date}</time><textarea aria-label="备忘录正文" spellcheck="false"></textarea>` });
          const area = $('textarea', page);
          area.value = n.title || n.body ? `${n.title}\n${n.body}` : '';
          area.addEventListener('input', () => { const [title, ...rest] = area.value.split('\n'); Object.assign(n, { title, body: rest.join('\n'), date: `今天 ${clockText()}` }); noteStore.save(items); });
          return area;
        };
        el.addEventListener('click', (event) => {
          const n = event.target.closest('[data-n]')?.dataset.n;
          if (n !== undefined) edit(items[n]);
          if (event.target.closest('[data-new]')) { const note = { id: String(Date.now()), title: '', body: '', date: `今天 ${clockText()}` }; items.unshift(note); edit(note).focus(); }
        });
      },
    },

    files: {
      view: () => NAV,
      bind(layer, el) {
        const page = (node) => ({ title: node === home ? '我的 iPhone' : node.label || node.name, large: true, body: `<div class="ios-files">${node.children.filter((c) => c.name !== 'Applications').map((c) => `<button type="button" data-node="${escapeHtml(c.name)}"><img src="${c.image ? picture(c.image) : c.children ? fileIconUrl('folder') : fileIconUrl('sheet', c.ext.slice(0, 4))}" alt="" class="${c.image ? 'is-image' : ''}" /><b>${escapeHtml(c.label || c.name)}</b><small>${c.children ? `${c.children.length} 项` : c.size}</small></button>`).join('')}</div>` });
        const trail = [home];
        const nav = navStack(layer, page(home));
        el.addEventListener('click', (event) => {
          const name = event.target.closest('[data-node]')?.dataset.node;
          if (!name) return;
          const node = trail[nav.depth - 1].children.find((c) => c.name === name);
          if (node.children) { trail[nav.depth] = node; nav.push(page(node)); } else nav.push({ title: node.name, tone: node.image ? 'is-black' : 'is-paper', body: node.image ? `<img class="ios-fit" src="${picture(node.image)}" alt="" />` : `<pre>${escapeHtml(node.text)}</pre>` });
        });
      },
    },

    photos: {
      view: () => `<div class="ios-photos" data-library></div><div class="ios-viewer" data-viewer hidden></div>
        ${iosTabs({className:'ios27-app-tabbar ios27-tabbar-shared', panelPreset:'site-tabs-panel', indicatorPreset:'site-tabs-lens', ariaLabel:'照片分栏', items:[{ id:'library', label:'图库' }, { id:'albums', label:'精选集' }]})}`,
      bind(layer, el) {
        const host = $('[data-library]', el);
        const viewer = $('[data-viewer]', el);
        const all = () => [...captured, ...photos];
        const thumb = (p) => `<button type="button" data-photo="${p.id}" aria-label="${p.title}"><img src="${p.src || picture(p.id)}" alt="" draggable="false" /></button>`;
        const show = (tab) => {
          host.innerHTML = tab === 'albums'
            ? `<div class="ios-scroll"><h1>精选集</h1>${[['雾海之上', (p) => p.id.startsWith('photo')], ['双星', (p) => p.id.startsWith('world')]].map(([name, test]) => { const set = photos.filter(test); return `<section class="ios-album"><button type="button" data-photo="${set[0].id}"><img src="${picture(set[0].id)}" alt="" /><b>${name}</b><small>${set.length} 张照片</small></button></section>`; }).join('')}</div>`
            : `<div class="ios-scroll"><h1>图库</h1><div class="ios-photos__grid">${all().map(thumb).join('')}</div></div>`;
        };
        let current = 0;
        const closeViewer = () => { viewer.hidden = true; inkFor(layer); };
        const zoom = (id, button) => {
          const items = all();
          current = Math.max(0, items.findIndex((p) => p.id === id));
          const p = items[current];
          viewer.innerHTML = `<header><button type="button" class="ios-round os-glass" data-close aria-label="返回">${symbol('back', 19)}</button><span><b>${p.place}</b><small>${p.date}</small></span><button type="button" class="ios-round os-glass" aria-label="收藏">${symbol('heart', 19)}</button></header><img src="${p.src || picture(p.id)}" alt="${p.title}" draggable="false" />`;
          viewer.hidden = false;
          inkFor(layer);
          if (button) {
            const base = root.getBoundingClientRect();
            const r = button.getBoundingClientRect();
            animate($(':scope > img', viewer), [{ transform: `translate(${r.left - base.left + r.width / 2 - W / 2}px,${r.top - base.top + r.height / 2 - H / 2}px) scale(${r.width / W})` }, { transform: 'none' }], { response: 0.42, damping: 0.86 });
            animate(viewer, [{ backgroundColor: 'transparent' }, {}], { duration: 200, easing: 'linear' });
          }
        };
        viewer.addEventListener('pointerdown', (event) => {
          if (event.target.closest('button') || inHomeZone(event)) return;
          const img = $(':scope > img', viewer);
          let axis = '';
          event.stopPropagation();
          track(event, {
            begin: (dx, dy) => { axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; return true; },
            move: (dx, dy) => { img.style.transform = axis === 'x' ? `translateX(${dx}px)` : `translate(${dx}px,${dy}px) scale(${1 - clamp(Math.abs(dy) / H) * 0.6})`; if (axis === 'y') viewer.style.background = `rgb(0 0 0 / ${1 - clamp(Math.abs(dy) / 300)})`; },
            end: ({ dx, dy, vx, vy, moved }) => {
              if (!moved) return;
              const from = img.style.transform;
              img.style.transform = '';
              viewer.style.background = '';
              const items = all();
              const step = dx < -W * 0.25 || vx < -400 ? 1 : dx > W * 0.25 || vx > 400 ? -1 : 0;
              if (axis === 'y' && (Math.abs(dy) > 110 || Math.abs(vy) > 600)) { closeViewer(); return; }
              if (axis === 'x' && step && items[current + step]) { zoom(items[current + step].id); animate($(':scope > img', viewer), [{ transform: `translateX(${step * W + dx}px)` }, { transform: 'none' }], { response: 0.38, damping: 1 }); return; }
              animate(img, [{ transform: from }, { transform: 'none' }], { response: 0.36, damping: 0.84 });
            },
          });
        });
        el.addEventListener('liquidtabs:change', (event) => show(event.detail?.tabId));
        el.addEventListener('click', (event) => { const b = event.target.closest('[data-photo]'); if (b) zoom(b.dataset.photo, b); if (event.target.closest('[data-close]')) closeViewer(); });
        layer.refresh = () => show('library');
        layer.back = () => { const open = !viewer.hidden; closeViewer(); return open; };
        show('library');
      },
      shown: (layer) => { if (captured.length !== layer.seen) { layer.seen = captured.length; layer.refresh(); } },
    },

    camera: {
      dark: true,
      view: () => `<div class="ios-finder"><img src="${picture('photo-5')}" alt="" data-scene draggable="false" /><i></i><i></i><i></i><i></i><u data-flash></u></div><div class="ios-zoom">${[['0.5', 0.5], ['1×', 1], ['3', 3]].map(([label, z]) => `<button type="button" data-zoom="${z}" class="${z === 1 ? 'is-on' : ''}">${label}</button>`).join('')}</div><div class="ios-modes"><span>视频</span><b>照片</b><span>人像</span></div><footer><button type="button" class="ios-last" data-last aria-label="打开照片"><img src="${picture('photo-1')}" alt="" /></button><button type="button" class="ios-shutter" data-shutter aria-label="拍照"></button><button type="button" class="ios-round os-glass" data-flip aria-label="切换场景">${symbol('reload', 21)}</button></footer>`,
      bind(layer, el) {
        const scenes = ['photo-5', 'photo-2', 'photo-1', 'photo-4'];
        const scene = $('[data-scene]', el);
        let at = 0;
        let zoom = 1;
        const frame = () => { scene.style.transform = `scale(${1.18 * (zoom === 0.5 ? 0.9 : zoom)})`; };
        frame();
        el.addEventListener('click', (event) => {
          const z = event.target.closest('[data-zoom]')?.dataset.zoom;
          if (z) { zoom = Number(z); $$('[data-zoom]', el).forEach((b) => b.classList.toggle('is-on', b.dataset.zoom === z)); frame(); }
          if (event.target.closest('[data-flip]')) { at = (at + 1) % scenes.length; scene.src = picture(scenes[at]); animate(scene.parentElement, [{ transform: 'perspective(900px) rotateY(80deg)' }, { transform: 'none' }], { response: 0.5, damping: 0.9 }); }
          if (event.target.closest('[data-last]')) open('photos');
          if (event.target.closest('[data-shutter]')) {
            animate($('[data-flash]', el), [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out' });
            const canvas = document.createElement('canvas');
            const size = 900;
            canvas.width = size * 0.75; canvas.height = size;
            const s = 1.18 * (zoom === 0.5 ? 0.9 : zoom);
            const cover2 = Math.max(canvas.width / scene.naturalWidth, canvas.height / scene.naturalHeight) * s;
            canvas.getContext('2d').drawImage(scene, (canvas.width - scene.naturalWidth * cover2) / 2, (canvas.height - scene.naturalHeight * cover2) / 2, scene.naturalWidth * cover2, scene.naturalHeight * cover2);
            const src = canvas.toDataURL('image/webp', 0.8);
            captured.unshift({ id: `shot-${Date.now()}`, src, title: '刚刚拍摄', place: '现在', date: `今天 ${clockText()}` });
            const last = $('[data-last] img', el);
            last.src = src;
            animate(last, [{ transform: 'scale(.4)' }, { transform: 'none' }], { response: 0.36, damping: 0.66 });
          }
        });
      },
    },

    weather: {
      dark: true,
      view: () => {
        const min = Math.min(...weather.days.map((d) => d[1]));
        const max = Math.max(...weather.days.map((d) => d[2]));
        const day = (offset) => (offset === 0 ? '今天' : `周${weekdays[(new Date().getDay() + offset) % 7]}`);
        return `<div class="ios-sky"><i></i></div><div class="ios-scroll"><header class="ios-weather__head"><h2>${weather.city}</h2><strong>${weather.now}°</strong><b>${weather.text}</b><span>最高 ${weather.high}°　最低 ${weather.low}°</span></header>
          <section class="ios-pane os-rim"><small>全天晴朗，傍晚起风。</small><div class="ios-hours">${weather.hours.map(([t, icon, c]) => `<div><b>${t}</b><i class="is-${icon}">${symbol(icon, 21)}</i><b>${c}°</b></div>`).join('')}</div></section>
          <section class="ios-pane os-rim"><small>7 日天气预报</small>${weather.days.map(([o, low, high]) => `<div class="ios-day"><b>${day(o)}</b><i class="is-sun">${symbol('sun', 19)}</i><span>${low}°</span><u style="--a:${((low - min) / (max - min)) * 100}%;--b:${((max - high) / (max - min)) * 100}%"></u><b>${high}°</b></div>`).join('')}</section>
          <div class="ios-tiles"><section class="ios-pane os-rim"><small>体感温度</small><h3>-1°</h3><p>风让人感觉更冷。</p></section><section class="ios-pane os-rim"><small>湿度</small><h3>34%</h3><p>露点 -11°。</p></section><section class="ios-pane os-rim"><small>风</small><h3>14 km/h</h3><p>西北风。</p></section><section class="ios-pane os-rim"><small>日落</small><h3>16:53</h3><p>日出 07:27。</p></section></div></div>`;
      },
    },

    clock: {
      dark: true,
      view: () => `<div data-panes><section data-pane="world"><div class="ios-scroll"><h1>世界时钟</h1>${[['天津', 'Asia/Shanghai', '今天'], ['旧金山', 'America/Los_Angeles', ''], ['伦敦', 'Europe/London', ''], ['东京', 'Asia/Tokyo', '']].map(([city, zone]) => `<div class="ios-zone"><span><small data-diff="${zone}"></small><b>${city}</b></span><strong data-zone="${zone}"></strong></div>`).join('')}</div></section>
        <section data-pane="watch" hidden><div class="ios-watch"><time data-watch>00:00.00</time><div><button type="button" data-lap>计次</button><button type="button" class="is-go" data-run>启动</button></div><ol data-laps></ol></div></section></div>
        ${iosTabs({ panelPreset: 'site-tabs-panel', indicatorPreset: 'site-tabs-lens', className: 'ios27-app-tabbar ios27-tabbar-shared', ariaLabel: '时钟分栏', items: [{ id: 'world', label: '世界时钟' }, { id: 'watch', label: '秒表' }] })}`,
      bind(layer, el) {
        const paint = () => {
          const now = new Date();
          $$('[data-zone]', el).forEach((t) => { t.textContent = new Intl.DateTimeFormat('zh-CN', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: t.dataset.zone }).format(now); });
          $$('[data-diff]', el).forEach((t) => { const there = new Date(now.toLocaleString('en-US', { timeZone: t.dataset.diff })); const h = Math.round((there - new Date(now.toLocaleString('en-US'))) / 36e5); t.textContent = `${there.getDate() === now.getDate() ? '今天' : there < now ? '昨天' : '明天'}，${h ? `${h > 0 ? '早' : '晚'} ${Math.abs(h)} 小时` : '本地'}`; });
        };
        paint();
        const timer = setInterval(paint, 5000);
        let base = 0;
        let from = 0;
        let frame = 0;
        let laps = [];
        const face = $('[data-watch]', el);
        const text = (ms) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`;
        const value = () => base + (from ? performance.now() - from : 0);
        const loop = () => { face.textContent = text(value()); frame = from && layer.el.isConnected ? requestAnimationFrame(loop) : 0; };
        el.addEventListener('click', (event) => {
          if (event.target.closest('[data-run]')) { if (from) { base = value(); from = 0; } else { from = performance.now(); loop(); } }
          if (event.target.closest('[data-lap]')) { if (from) laps.unshift(value()); else { base = 0; laps = []; face.textContent = text(0); } }
          const run = $('[data-run]', el);
          run.textContent = from ? '停止' : '启动';
          run.className = from ? 'is-stop' : 'is-go';
          $('[data-lap]', el).textContent = from || !base ? '计次' : '复位';
          $('[data-laps]', el).innerHTML = laps.map((ms, i) => `<li><span>计次 ${laps.length - i}</span>${text(ms - (laps[i + 1] || 0))}</li>`).join('');
        });
        el.addEventListener('liquidtabs:change', (event) => $$('[data-pane]', el).forEach((p) => { p.hidden = p.dataset.pane !== event.detail?.tabId; }));
        layer.cleanup.push(() => { clearInterval(timer); cancelAnimationFrame(frame); });
      },
    },

    calculator: {
      dark: true,
      view: () => `<output data-out>0</output><div class="ios-keys">${['AC', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '='].map((k) => `<button type="button" data-key="${k}" class="${'÷×−+='.includes(k) ? 'is-op' : ['AC', '±', '%'].includes(k) ? 'is-fn' : ''}${k === '0' ? ' is-wide' : ''}">${k}</button>`).join('')}</div>`,
      bind(layer, el) {
        const out = $('[data-out]', el);
        const press = createCalculator((text) => { out.textContent = text; out.style.fontSize = text.length > 7 ? `${Math.max(34, 88 - (text.length - 7) * 8)}px` : ''; });
        el.addEventListener('click', (event) => { const k = event.target.closest('[data-key]')?.dataset.key; if (k) press(k); });
      },
    },

    calendar: {
      view: () => `<header class="ios-bar"><button type="button" class="ios-round os-glass" data-shift="-1" aria-label="上个月">${symbol('back', 19)}</button><b></b><button type="button" class="ios-round os-glass" data-shift="1" aria-label="下个月">${symbol('forward', 19)}</button></header><div class="ios-scroll"><h1 data-title></h1><div class="ios-month" data-month></div><h3 class="ios-head" data-day></h3><div data-events></div></div>`,
      bind(layer, el) {
        const now = new Date();
        let offset = 0;
        let picked = now;
        const on = (date) => events.filter((e) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + e.offset).toDateString() === date.toDateString());
        const paint = () => {
          const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
          $('[data-title]', el).textContent = `${first.getFullYear()}年${first.getMonth() + 1}月`;
          $('[data-month]', el).innerHTML = weekdays.map((d) => `<small>${d}</small>`).join('') + monthCells(first.getFullYear(), first.getMonth()).map((c) => `<button type="button" data-date="${c.date.toISOString()}" class="${c.inside ? '' : 'is-out'}${c.today ? ' is-today' : ''}${c.date.toDateString() === picked.toDateString() ? ' is-on' : ''}">${c.day}<i>${on(c.date).map((e) => `<u style="background:${e.color}"></u>`).join('')}</i></button>`).join('');
          const today = on(picked);
          $('[data-day]', el).textContent = dateText(picked);
          $('[data-events]', el).innerHTML = today.length ? today.map((e) => `<div class="ios-event" style="--c:${e.color}"><b>${e.title}</b><small>${e.time} – ${e.end}</small></div>`).join('') : '<p class="ios-foot">没有日程</p>';
        };
        el.addEventListener('click', (event) => {
          const s = event.target.closest('[data-shift]')?.dataset.shift;
          const d = event.target.closest('[data-date]')?.dataset.date;
          if (s) offset += Number(s);
          if (d) picked = new Date(d);
          if (s || d) paint();
        });
        paint();
      },
    },

    reminders: {
      view: () => `<div class="ios-scroll"><h1 style="color:#0a84ff">提醒事项</h1><section class="ios-list" data-remind></section><form class="ios-add"><input type="text" placeholder="新提醒事项" aria-label="新提醒事项" enterkeyhint="done" /></form></div>`,
      bind(layer, el) {
        const items = [['给启动流程补一张图', false], ['回复新人的问题', true], ['合并前再跑一遍测试', false]];
        const paint = () => { $('[data-remind]', el).innerHTML = items.map(([text, done], i) => `<button type="button" class="ios-remind${done ? ' is-done' : ''}" data-remind-item="${i}"><i></i><span>${escapeHtml(text)}</span></button>`).join(''); };
        el.addEventListener('click', (event) => { const b = event.target.closest('[data-remind-item]'); if (b) { const item = items[b.dataset.remindItem]; item[1] = !item[1]; b.classList.toggle('is-done', item[1]); } });
        $('form', el).addEventListener('submit', (event) => { event.preventDefault(); const input = $('.ios-add input', el); if (input.value.trim()) { items.push([input.value.trim(), false]); input.value = ''; paint(); } });
        paint();
      },
    },

    phone: {
      view: () => `<div class="ios-dial"><output data-number></output><div>${[['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', '']].map(([k, s]) => `<button type="button" data-digit="${k}">${k}<small>${s}</small></button>`).join('')}<span></span><button type="button" class="is-call" data-call aria-label="呼叫">${symbol('phone', 30)}</button><button type="button" class="is-erase" data-erase aria-label="删除">${symbol('backspace', 26)}</button></div></div><div class="ios-calling" data-calling hidden></div>`,
      bind(layer, el) {
        const out = $('[data-number]', el);
        const panel = $('[data-calling]', el);
        let number = '';
        let timer = 0;
        const paint = () => { out.textContent = number.replace(/^(\d{3})(\d{1,4})(\d*)$/, (m, a, b, c) => [a, b, c].filter(Boolean).join(' ')); el.classList.toggle('has-number', Boolean(number)); };
        el.addEventListener('click', (event) => {
          const d = event.target.closest('[data-digit]')?.dataset.digit;
          if (d && number.length < 13) number += d;
          if (event.target.closest('[data-erase]')) number = number.slice(0, -1);
          if (event.target.closest('[data-call]') && number) {
            panel.hidden = false;
            panel.innerHTML = `<img src="${picture('ios-dark')}" alt="" /><b>${escapeHtml(out.textContent)}</b><span data-state>正在呼叫…</span><button type="button" data-hang aria-label="挂断">${symbol('phone', 32)}</button>`;
            animate(panel, [{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }], { response: 0.4, damping: 1 });
            timer = setTimeout(() => { const s = $('[data-state]', panel); if (s) s.textContent = '模拟器没有信号，无法接通'; }, 2600);
          }
          if (event.target.closest('[data-hang]')) { clearTimeout(timer); animate(panel, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease' }).finished.then(() => { panel.hidden = true; }, () => {}); }
          paint();
        });
        paint();
      },
    },

    safari: {
      view: () => `<div class="ios-web" data-web></div><form class="ios-address os-glass">${symbol('aa', 20)}<input type="text" aria-label="地址" placeholder="搜索或输入网站名称" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" /><button type="button" data-web-home aria-label="起始页">${symbol('tabs', 19)}</button></form>`,
      bind(layer, el) {
        const view = $('[data-web]', el);
        const input = $('input', el);
        const sites = [['ViudiraTech', '', 'V', '#111'], ['项目', '#/projects', '项', '#0a84ff'], ['Uinxed', '#/projects/uinxed-kernel', 'U', '#c77a1c'], ['SpaceOS-9', '#/projects/spaceos-9', 'S', '#2f62e8'], ['社区', '#/community', '社', '#30b94e'], ['动态', '#/activity', '动', '#ff375f'], ['关于', '#/about', '关', '#8e5cf0'], ...deeperSite(dream)];
        const start = () => { input.value = ''; view.innerHTML = `<div class="ios-scroll"><h1>个人收藏</h1><div class="ios-favs">${sites.map(([name, hash, mark, c]) => `<button type="button" data-site="${hash}"><i style="background:${c}">${mark}</i><span>${name}</span></button>`).join('')}</div><p class="ios-foot">这台模拟的 iPhone 没有连接互联网，只能打开 ViudiraTech 自己的页面。</p></div>`; };
        /* Browsers refuse a frame whose address repeats those above it, so each level has its own. */
        const go = (hash) => { input.value = `viudiratech/${hash.replace('#/', '')}`; view.innerHTML = `<iframe title="ViudiraTech" src="${location.pathname}?embedded=${dream}${hash || '#/'}"></iframe>`; };
        el.addEventListener('click', (event) => { const b = event.target.closest('[data-site]'); if (b) go(b.dataset.site); if (event.target.closest('[data-web-home]')) start(); });
        $('form', el).addEventListener('submit', (event) => {
          event.preventDefault();
          const q = input.value.trim().toLowerCase();
          const hit = q && sites.find(([name, hash]) => name.toLowerCase().includes(q) || (!hash && q.includes('viudira')));
          if (hit) go(hit[1]); else view.innerHTML = `<div class="ios-scroll ios-offline"><h2>Safari 打不开此网页</h2><p>找不到“${escapeHtml(input.value)}”。</p></div>`;
          input.blur();
        });
        start();
      },
    },

    store: {
      view: () => `<div class="ios-scroll"><small class="ios-kicker">${dateText()}</small><h1>Today</h1><a class="ios-hero" href="https://github.com/ViudiraTech/Uinxed-Kernel" target="_blank" rel="noopener noreferrer"><img src="${picture('world-uinxed')}" alt="" /><span><small>社区旗舰</small><b>Uinxed-Kernel</b>从第一条指令开始，写一个内核。</span></a>
        <h3 class="ios-head">来自 ViudiraTech</h3><section class="ios-list">${[['SpaceOS-9', '用 Rust 编写的研究内核', 'S', '#2f62e8', 'SpaceOS-9'], ['ApexBIOS', '32 位保护模式的 x86 固件', 'A', '#d9431e', 'ApexBIOS'], ['Sim6502', '兼容 Apple I 的 6502 模拟器', '65', '#30b94e', 'Sim6502'], ['Paizer', '连接终端与浏览器的即时通讯', 'P', '#8e5cf0', 'Paizer-Open-source-instant-messenger']].map(([name, text, mark, c, repo]) => `<div class="ios-product"><i style="background:${c}">${mark}</i><span><b>${name}</b><small>${text}</small></span><a href="https://github.com/ViudiraTech/${repo}" target="_blank" rel="noopener noreferrer">查看</a></div>`).join('')}</section></div>`,
    },

    music: {
      view: () => `<div class="ios-scroll"><h1>资料库</h1>${['雾海之上', '双星'].map((album) => { const set = tracks.filter((t) => t.album === album); return `<section class="ios-record"><img src="${picture(set[0].art)}" alt="" /><div><b>${album}</b><small>Viudira Ensemble</small></div>${set.map((t) => `<button type="button" data-track="${tracks.indexOf(t)}"><span>${t.title}</span><small>${timeText(t.length)}</small></button>`).join('')}</section>`; }).join('')}<p class="ios-foot">每首曲子都由浏览器现场合成。</p></div><button type="button" class="ios-mini os-glass" data-expand></button><div class="ios-now" data-now aria-hidden="true"></div>`,
      bind(layer, el) {
        const mini = $('[data-expand]', el);
        const now = $('[data-now]', el);
        const rise = spring(0, () => { const v = clamp(rise.value, 0, 1.02); now.style.transform = `translate3d(0,${((1 - v) * 101).toFixed(2)}%,0)`; now.style.visibility = v < 0.003 ? 'hidden' : 'visible'; });
        const setNow = (on, velocity = 0) => { rise.velocity = velocity; rise.to(on ? 1 : 0, SPRING_SHEET); now.setAttribute('aria-hidden', String(!on)); inkFor(layer); };
        now.innerHTML = `<div class="ios-now__bg"><img alt="" /></div><i class="ios-grab"></i><img class="ios-now__art" alt="" draggable="false" /><div class="ios-now__text"><b></b><small></small></div><div class="ios-now__bar" data-seek><i><u></u></i><span><small data-at></small><small data-left></small></span></div><div class="ios-now__keys"><button type="button" data-music="previous" aria-label="上一首">${symbol('previous', 30)}</button><button type="button" data-music="toggle" aria-label="播放或暂停"></button><button type="button" data-music="next" aria-label="下一首">${symbol('next', 30)}</button></div>`;
        const clock = () => { const s = player.state; $('u', now).style.transform = `scaleX(${s.position / s.track.length})`; $('[data-at]', now).textContent = timeText(s.position); $('[data-left]', now).textContent = `-${timeText(s.track.length - s.position)}`; };
        const sync = (s) => {
          const art = picture(s.track.art);
          mini.innerHTML = `<img src="${art}" alt="" /><b>${s.track.title}</b><span data-music="toggle">${symbol(s.playing ? 'pause' : 'play', 21)}</span><span data-music="next">${symbol('next', 19)}</span>`;
          $$('img', now).forEach((img) => { if (img.getAttribute('src') !== art) img.src = art; });
          $('.ios-now__text b', now).textContent = s.track.title;
          $('.ios-now__text small', now).textContent = `${s.track.artist} — ${s.track.album}`;
          $('.ios-now__keys [data-music="toggle"]', now).innerHTML = symbol(s.playing ? 'pause' : 'play', 46);
          now.classList.toggle('is-playing', s.playing);
          $$('[data-track]', el).forEach((b) => b.classList.toggle('is-on', Number(b.dataset.track) === s.index && s.playing));
          clock();
        };
        layer.cleanup.push(player.subscribe(sync));
        const timer = setInterval(() => { if (player.state.playing && rise.target) clock(); }, 500);
        layer.cleanup.push(() => clearInterval(timer));
        el.addEventListener('click', (event) => { const t = event.target.closest('[data-track]'); if (t) player.play(Number(t.dataset.track)); if (event.target.closest('[data-expand]') && !event.target.closest('[data-music]')) setNow(true); });
        now.addEventListener('pointerdown', (event) => {
          if (event.target.closest('button') || inHomeZone(event)) return;
          const bar = event.target.closest('[data-seek]');
          if (bar) { const r = bar.getBoundingClientRect(); const seek = (x) => player.seek(clamp((x - r.left) / r.width) * player.state.track.length); seek(event.clientX); track(event, { slop: 1, move: (dx, dy, e) => seek(e.clientX) }); return; }
          track(event, { begin: (dx, dy) => dy > Math.abs(dx), move: (dx, dy) => rise.direct(1 - clamp(dy / H)), end: ({ dy, vy, moved }) => { if (moved) setNow(!(dy > H * 0.25 || vy > 500), -vy / H); } });
        });
        layer.back = () => { const open = Boolean(rise.target); if (open) setNow(false); return open; };
        rise.snap(0);
        now.style.visibility = 'hidden';
        now.style.transform = 'translate3d(0,101%,0)';
      },
    },
  };

  /* Pointer routing: edges first, then whatever is on top. ----------------- */
  root.addEventListener('pointerdown', (event) => {
    if (event.button || $('[data-menu-layer]').firstChild) return;
    const { x, y } = local(event);
    touched = performance.now();
    const next = state.mode === 'home' && !coverSpring.target && event.target.closest('[data-launch]')?.dataset.launch;
    if (next && APPS[next] && !running.has(next) && !ready.has(next)) setTimeout(() => { if (!running.has(next) && !ready.has(next)) ready.set(next, build(next)); }, 0);
    if (islandOpen && !event.target.closest('[data-island]')) { islandOpen = false; renderIsland(); }
    if (event.target.closest('[data-island]')) return;
    if (ccSpring.target || ccSpring.value > 0.1) {
      const bar = event.target.closest('[data-fader]');
      if (bar) fader(event, bar); else ccGesture(event);
      return;
    }
    if (y < 44) { event.preventDefault(); if (x > W * 0.6) ccGesture(event); else if (!coverSpring.target) coverGesture(event, true); return; }
    if (coverSpring.target) { coverGesture(event, false); return; }
    if (inHomeZone(event)) { event.preventDefault(); homeGesture(event); return; }
    if (state.mode === 'switcher') { event.preventDefault(); deckGesture(event); return; }
    if (spotSpring.target) { if (event.target === spot || event.target.closest('[data-spot-list]') === event.target) track(event, { end: ({ dy, moved }) => { if (!moved || dy < -40) closeSpot(); } }); return; }
    if (state.mode === 'home') { homeScreenGesture(event); return; }
    if (state.mode === 'app' && x < EDGE_ZONE) state.app?.nav?.edge(event);
  });
  root.addEventListener('click', (event) => {
    const music = event.target.closest('[data-music]')?.dataset.music;
    if (music) { player[music](); return; }
    const launch = event.target.closest('[data-launch]');
    if (launch && !coverSpring.target && (state.mode === 'home' || launch.closest('[data-spot]')) && !$('[data-menu-layer]').firstChild) {
      if (launch.dataset.as) {
        const base = root.getBoundingClientRect();
        const r = launch.getBoundingClientRect();
        open(launch.dataset.launch, { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, w: r.width, h: r.height, el: null });
      } else open(launch.dataset.launch);
      return;
    }
    if (event.target.closest('[data-spotlight]')) { setSpot(true); return; }
    if (event.target.closest('[data-torch]')) { toggles.torch = !toggles.torch; $('[data-torch]').classList.toggle('is-on', toggles.torch); return; }
    if (event.target.closest('[data-lock-camera]')) { setCover(false); open('camera', { x: W - 58, y: H - 76, w: 52, el: null }); return; }
    if (event.target.closest('[data-cc-exit]')) { leave(); return; }
    if (event.target.closest('[data-cc-full]')) { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => toast('这台设备不支持全屏')); setCC(0); return; }
    if (event.target.closest('[data-cc-dark]')) { appearance(root.dataset.appearance === 'dark' ? 'light' : 'dark'); return; }
    const app = event.target.closest('[data-cc-app]')?.dataset.ccApp;
    if (app) { setCC(0); if (coverSpring.target) setCover(false); open(app); return; }
    const toggle = event.target.closest('[data-cc-toggle]');
    if (toggle) { const id = toggle.dataset.ccToggle; toggles[id] = !toggles[id]; toggle.classList.toggle('is-on', toggles[id]); if (id === 'torch') $('[data-torch]').classList.toggle('is-on', toggles.torch); }
  });
  root.addEventListener('contextmenu', (event) => event.preventDefault());
  root.addEventListener('dragstart', (event) => event.preventDefault());
  document.addEventListener('keydown', (event) => { if (event.key !== 'Escape') return; if (ccSpring.target) setCC(0); else if (spotSpring.target) closeSpot(); else if (state.mode !== 'home') goHome(); }, { signal });
  let resized = 0;
  window.addEventListener('resize', () => {
    /* The on-screen keyboard also fires this; keep layers glued to the screen. */
    W = root.clientWidth;
    H = root.clientHeight;
    running.forEach((layer) => { if (layer === state.app && state.mode === 'app') { layer.x.snap(W / 2); layer.y.snap(H / 2); layer.w.snap(W); layer.h.snap(H); } });
    renderHome();
    clearTimeout(resized);
    resized = setTimeout(paintGlass, 180);
  }, { signal });

  let minute = -1;
  const tick = () => {
    if (!root.isConnected) { life.abort(); clearInterval(timer); [...running.values(), ...ready.values()].forEach((l) => l.cleanup.forEach((fn) => fn())); baker?.destroy(); player.stop(); setReducedMotion(false); return; }
    if (islandOpen) { const s = player.state; const bar = $('.ios-island__time u'); if (bar) { bar.style.transform = `scaleX(${s.position / s.track.length})`; $('[data-at]', island).textContent = timeText(s.position); } }
    const now = dreamDate(dream);
    if (now.getMinutes() === minute) return;
    minute = now.getMinutes();
    $('[data-time]').textContent = clockText(now);
    $('[data-lock-time]').textContent = clockText(now);
    $('[data-lock-date]').textContent = dateText(now);
    if (root.classList.contains('is-ready') && (dream < 3 || coverSpring.value > 0.01)) bakeClock();
  };
  const timer = setInterval(tick, 1000);
  tick();
  ccSpring.snap(0);
  spotSpring.snap(0);
  coverSpring.snap(1);
  buildCC();
  paintSpot();
  paintGlass();
  setTimeout(() => warm(['messages', 'photos', 'settings', 'music', 'safari', 'notes', 'clock', 'weather', 'calendar', 'files']), 500);
  root.classList.add('is-ready');
  startDream(root, { depth: dream, signal, home: () => { if (coverSpring.target) return; if (state.mode !== 'home') goHome(); }, browse: () => { setCC(0); closeSpot(); setCover(false); open('safari'); } });
}
