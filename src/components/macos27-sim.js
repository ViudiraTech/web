import { systemToggle, systemSlider, bindSystemControls } from './liquid-system-controls.js';
import { bindSystemGlassDynamics } from './system-glass-dynamics.js';
import { hydrateLiquidGlass, destroyLiquidGlassWithin, refreshSystemGlass } from '../glass/liquid-glass.js';
import { bakePane, bakeText, createGlassBaker } from '../glass/baked-glass.js';
import { SpringValue } from '../animation/catalog-motion.js';
import { BENCHMARK } from '../data/benchmarks.js';
import { escapeHtml } from '../utils/html.js';
import { appIcon, appIconUrl, fileIconUrl, symbol } from '../os27/icons.js';
import { DEEPEST, bottomScreen, deeperSite, dreamDate, dreamDepth, startDream } from '../os27/dream.js';
import { animate, clamp, lerp, perFrame, reducedMotion, setReducedMotion, smooth } from '../os27/motion.js';
import { player, timeText, tracks } from '../os27/player.js';
import { calculate, createCalculator } from '../os27/calculator.js';
import {
  clockText, conversations, dateText, events, home, monthCells, noteStore, photos, picture, walk, weather, weekdays,
} from '../os27/content.js';

/*
 * macOS 27 easter egg.
 *
 * Windows are created when an app opens and removed when it closes. Moving
 * things only ever changes transforms; the one live lens is the Dock.
 */

const MENU_H = 30;
const DOCK_APPS = ['finder', 'apps', 'safari', 'messages', 'photos', 'calendar', 'notes', 'music', 'terminal', 'settings'];
const LABELS = {
  finder: '访达', apps: 'App', safari: 'Safari 浏览器', messages: '信息', photos: '照片', calendar: '日历', notes: '备忘录',
  music: '音乐', terminal: '终端', settings: '系统设置', calculator: '计算器', about: '关于本机', trash: '废纸篓',
};
const WALLPAPERS = {
  bridge: { label: '金门', light: 'mac-light', dark: 'mac-dark' },
  dusk: { label: '日落', light: 'photo-1', dark: 'photo-1' },
  far: { label: '远眺', light: 'photo-6', dark: 'photo-4' },
  amber: { label: '琥珀', light: 'world-uinxed', dark: 'world-uinxed' },
  ring: { label: '环', light: 'world-spaceos', dark: 'world-spaceos' },
};
const ACCENTS = ['#0a7aff', '#af52de', '#ff2d78', '#ff3b30', '#ff9500', '#ffc600', '#34b94c', '#8e8e93'];

const macToggle = (options) => systemToggle({ platform: 'macos', ...options });
const macSlider = (options) => systemSlider({ platform: 'macos', ...options });
const button = (name, label, attrs = '', size = 16) => `<button class="mac-tool" type="button" aria-label="${label}" title="${label}" ${attrs}>${symbol(name, size)}</button>`;
const group = (...items) => `<span class="mac-tools os-glass">${items.join('')}</span>`;
const sideItem = (icon, label, attrs, color = '', active = false) => `<button class="mac-side__item${active ? ' is-active' : ''}" type="button" ${attrs}><i style="${color ? `--tint:${color}` : ''}">${symbol(icon, 15)}</i><span>${label}</span></button>`;

/* Desktop shell ----------------------------------------------------------- */
function monthWidget() {
  const now = new Date();
  return `<div class="mac-widget mac-widget--month os-bake" data-bake="month"><b>${now.getMonth() + 1}月</b><div class="mac-month">${weekdays.map((d) => `<small>${d}</small>`).join('')}${monthCells(now.getFullYear(), now.getMonth()).slice(0, 35).map((c) => `<span class="${c.today ? 'is-today' : ''}${c.inside ? '' : ' is-out'}">${c.day}</span>`).join('')}</div></div>`;
}

export function macos27Simulator() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const ticks = Array.from({ length: 12 }, (_, i) => `<i style="--r:${i * 30}deg"></i>`).join('');
  return `<section class="macos27-sim" data-macos27-sim data-appearance="${dark ? 'dark' : 'light'}" aria-label="macOS 27 模拟器">
    <div class="mac-wall" data-wall><img class="is-light" src="${picture('mac-light')}" alt="" draggable="false" /><img class="is-dark" src="${picture('mac-dark')}" alt="" draggable="false" /></div>
    <div class="mac-desk" data-desk>
      <div class="mac-widgets">
        <div class="mac-widget mac-widget--clock os-bake" data-bake="clock"><div class="mac-dial">${ticks}<b data-hand="h"></b><b data-hand="m"></b><b data-hand="s"></b></div></div>
        <div class="mac-widget mac-widget--weather os-bake" data-bake="sky"><span>${weather.city}</span><strong>${weather.now}°</strong>${symbol('sun', 17)}<small>${weather.text}<br />最高 ${weather.high}° 最低 ${weather.low}°</small></div>
        ${monthWidget()}
      </div>
      <div class="mac-desk__files" data-desk-files></div>
      <div class="mac-marquee" data-marquee hidden></div>
    </div>
    <div class="mac-windows" data-windows></div>
    <div class="mac-snap os-glass" data-snap></div>
    <header class="mac-menubar" data-menubar>
      <button class="mac-menubar__item is-logo" type="button" data-menu="logo" aria-label="系统菜单">${symbol('logo', 17)}</button>
      <button class="mac-menubar__item is-app" type="button" data-menu="app" data-menu-app>访达</button>
      ${['文件', '编辑', '显示', '前往', '窗口', '帮助'].map((label) => `<button class="mac-menubar__item" type="button" data-menu="${label}">${label}</button>`).join('')}
      <span class="mac-menubar__gap"></span>
      <span class="mac-menubar__item is-status" aria-label="电池 87%">${symbol('battery', 12)}</span>
      <button class="mac-menubar__item is-status" type="button" data-status="wifi" aria-label="无线局域网">${symbol('wifi', 13)}</button>
      <button class="mac-menubar__item is-status" type="button" data-status="spotlight" aria-label="聚焦">${symbol('search', 15)}</button>
      <button class="mac-menubar__item is-status" type="button" data-status="control" aria-label="控制中心">${symbol('controls', 16)}</button>
      <button class="mac-menubar__item" type="button" data-status="notifications" data-clock aria-label="通知中心"></button>
    </header>
    <nav class="mac-dock" data-dock aria-label="程序坞">
      <span class="mac-dock__glass liquid-glass" data-dock-glass data-glass-preset="macos-dock" data-glass-live="true" data-glass-keep-active="true" aria-hidden="true"></span>
      ${DOCK_APPS.map((id) => `<button class="mac-dock__item" type="button" data-dock-app="${id}" aria-label="${LABELS[id]}">${appIcon(id)}<i></i></button>`).join('')}
      <span class="mac-dock__rule" data-dock-rule aria-hidden="true"></span>
      <button class="mac-dock__item" type="button" data-dock-app="trash" aria-label="废纸篓">${appIcon('trash')}<i></i></button>
      <span class="mac-dock__tip os-glass" data-dock-tip aria-hidden="true"></span>
    </nav>
    <div class="mac-layer" data-layer></div>
    <div class="mac-brightness" data-brightness aria-hidden="true"></div>
    <div class="mac-cover" data-cover hidden></div>
  </section>`;
}

/* Behaviour --------------------------------------------------------------- */
export function bindMacos27Simulator(root = document.querySelector('[data-macos27-sim]')) {
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';
  const dream = dreamDepth();
  if (dream >= DEEPEST) { bottomScreen(root); return; }
  bindSystemControls(root);
  bindSystemGlassDynamics(root, { platform: 'macos' });

  const $ = (selector, scope = root) => scope.querySelector(selector);
  const $$ = (selector, scope = root) => [...scope.querySelectorAll(selector)];
  const life = new AbortController();
  const { signal } = life;
  const windowsEl = $('[data-windows]');
  const layer = $('[data-layer]');
  const dock = $('[data-dock]');
  const wins = new Map();
  const prefs = { wallpaper: 'bridge', accent: 0, glass: 32, brightness: 100, dockSize: 54, magnify: true, autohide: false };
  const toggles = { wifi: true, bluetooth: true, airdrop: true, focus: false };
  let zTop = 10;
  let active = null;
  let mission = false;
  let panel = null;

  const mount = (scope) => { bindSystemControls(scope); hydrateLiquidGlass(scope); };
  const area = () => ({ x: 0, y: MENU_H, w: root.clientWidth, h: root.clientHeight - MENU_H });

  // Floating glass is on screen at once, so it never waits to be scrolled in.
  const glaze = (element) => {
    for (const pane of [element, ...$$('.os-glass', element)]) pane.dataset.glassKeepActive = 'true';
    hydrateLiquidGlass(element);
  };

  /* Layered panels: menus, popovers, Spotlight. One at a time. */
  function closePanel() {
    if (!panel) return;
    const { element, onClose, out } = panel;
    panel = null;
    onClose?.();
    element.style.pointerEvents = 'none';
    animate(element, [{ opacity: 1 }, { opacity: 0, ...out }], { duration: 130, easing: 'ease-out', fill: 'forwards' }).finished.then(() => { destroyLiquidGlassWithin(element); element.remove(); }, () => {});
  }
  function openPanel(name, element, { enter = [{ opacity: 0, transform: 'scale(.96) translateY(-6px)' }, { opacity: 1, transform: 'none' }], out, onClose } = {}) {
    closePanel();
    layer.append(element);
    panel = { name, element, onClose, out };
    glaze(element);
    if (enter) animate(element, enter, { response: 0.3, damping: 0.86 });
    return element;
  }
  const make = (className, html) => {
    const element = document.createElement('div');
    element.className = className;
    element.innerHTML = html;
    return element;
  };

  /* Menus */
  function openMenu(name, items, x, y, { origin = 'top left', above = false, onClose } = {}) {
    const element = make('mac-menu os-glass', items.map((item, i) => {
      if (item === '-') return '<hr />';
      const [label, action, key = '', checked] = item;
      return `<button type="button" data-i="${i}" ${action ? '' : 'disabled'}>${checked === undefined ? '' : `<em>${checked ? '✓' : ''}</em>`}<span>${escapeHtml(label)}</span><kbd>${key}</kbd></button>`;
    }).join(''));
    element.setAttribute('role', 'menu');
    element.style.transformOrigin = origin;
    openPanel(name, element, { enter: null, onClose });
    const { offsetWidth: w, offsetHeight: h } = element;
    element.style.left = `${clamp(x, 6, root.clientWidth - w - 6)}px`;
    element.style.top = `${clamp(above ? y - h : y, MENU_H, root.clientHeight - h - 6)}px`;
    element.addEventListener('click', (event) => {
      const target = event.target.closest('[data-i]');
      if (!target) return;
      const action = items[Number(target.dataset.i)][1];
      /* The chosen row blinks once before the menu goes away. */
      animate(target, [{ background: 'transparent', color: 'inherit' }, {}], { duration: 90, easing: 'steps(1)' }).finished.then(() => { closePanel(); action(); }, () => {});
    });
  }

  const front = () => [...wins.values()].filter((w) => !w.min).sort((a, b) => b.z - a.z)[0] || null;
  const menusFor = () => {
    const win = front();
    const id = active || 'finder';
    const has = (fn) => (win ? fn : null);
    return {
      logo: [
        ['关于本机', () => open('about')], '-', ['系统设置…', () => open('settings')], '-',
        ['睡眠', () => cover('sleep')], ['重新启动…', () => cover('boot')], ['锁定屏幕', () => cover('lock'), '⌃⌘Q'], '-',
        ['退出模拟器', leave],
      ],
      app: [
        [`关于${LABELS[id]}`, () => banner(LABELS[id], '随 macOS 27 模拟器提供。', id)], '-', ['设置…', () => open('settings'), '⌘,'], '-',
        [`隐藏${LABELS[id]}`, has(() => minimize(win)), '⌘H'], ['全部显示', () => wins.forEach((w) => w.min && restore(w))], '-',
        [`退出${LABELS[id]}`, has(() => close(win)), '⌘Q'],
      ],
      文件: [
        ['新建访达窗口', () => open('finder'), '⌘N'], ['新建备忘录', () => { open('notes'); $('[data-note-new]')?.click(); }], '-',
        ['关闭窗口', has(() => close(win)), '⌘W'],
      ],
      编辑: [
        ['撤销', () => document.execCommand('undo'), '⌘Z'], ['重做', () => document.execCommand('redo'), '⇧⌘Z'], '-',
        ['拷贝', () => document.execCommand('copy'), '⌘C'], ['全选', () => document.execCommand('selectAll'), '⌘A'],
      ],
      显示: [
        ['浅色', () => appearance('light'), '', root.dataset.appearance === 'light'], ['深色', () => appearance('dark'), '', root.dataset.appearance === 'dark'], '-',
        ['程序坞放大效果', () => { prefs.magnify = !prefs.magnify; }, '', prefs.magnify], ['自动隐藏程序坞', () => autohide(!prefs.autohide), '⌥⌘D', prefs.autohide], '-',
        ['调度中心', () => setMission(true), 'F3'], ['聚焦', spotlight, '⌘空格'],
      ],
      前往: home.children.map((node) => [node.label, () => open('finder', { path: node.name === 'Applications' ? ['Applications'] : [node.name] })]),
      窗口: [
        ['最小化', has(() => minimize(win)), '⌘M'], ['缩放', has(() => tile(win, 'fill'))], '-',
        ['左半屏', has(() => tile(win, 'left'))], ['右半屏', has(() => tile(win, 'right'))], ['居中', has(() => tile(win, 'center'))], '-',
        ...([...wins.values()].map((w) => [w.title, () => (w.min ? restore(w) : focus(w)), '', w === win])),
      ],
      帮助: [['使用技巧', () => { open('messages'); }], ['打开“读我.md”', () => quickLook(home.children[1].children[0])]],
    };
  };
  function openBarMenu(item) {
    const rect = item.getBoundingClientRect();
    openMenu('bar', menusFor()[item.dataset.menu], rect.left - root.getBoundingClientRect().left, MENU_H, { onClose: () => $$('[data-menu].is-open').forEach((el) => el.classList.remove('is-open')) });
    item.classList.add('is-open');
  }
  $('[data-menubar]').addEventListener('pointerdown', (event) => {
    const item = event.target.closest('[data-menu]');
    if (!item) return;
    event.stopPropagation();
    if (item.classList.contains('is-open')) closePanel(); else openBarMenu(item);
  });
  $('[data-menubar]').addEventListener('pointerover', (event) => {
    const item = event.target.closest('[data-menu]');
    if (item && panel?.name === 'bar' && !item.classList.contains('is-open')) openBarMenu(item);
  });

  /* Windows --------------------------------------------------------------- */
  const place = (win) => {
    const { x, y, w, h } = win.rect;
    win.el.style.transform = `translate3d(${x}px,${y}px,0)`;
    win.el.style.width = `${w}px`;
    win.el.style.height = `${h}px`;
  };
  function focus(win) {
    if (!win) return;
    if (win.z !== zTop) { zTop += 1; win.z = zTop; win.el.style.zIndex = zTop; }
    wins.forEach((other) => other.el.classList.toggle('is-front', other === win));
    active = win.id;
    $('[data-menu-app]').textContent = LABELS[win.id] || win.title;
  }
  function focusNext() {
    const next = front();
    if (next) focus(next); else { active = 'finder'; $('[data-menu-app]').textContent = LABELS.finder; }
  }
  const dockItem = (id) => $(`[data-dock-app="${id}"]`);
  const running = (id, on) => dockItem(id)?.classList.toggle('is-running', on || id === 'finder');
  running('finder', true);

  function open(id, options = {}) {
    if (id === 'trash') return open('finder', { path: ['Trash'] });
    if (id === 'apps') return appsPanel();
    let win = wins.get(id);
    if (win) {
      if (win.min) restore(win); else focus(win);
      win.app.update?.(win, options);
      return win;
    }
    const app = APPS[id];
    if (!app) return null;
    const bounds = area();
    const [w0, h0] = app.size;
    const w = Math.min(w0, bounds.w - 24);
    const h = Math.min(h0, bounds.h - 110);
    const step = (wins.size % 5) * 26;
    const rect = {
      w, h,
      x: Math.round(clamp((bounds.w - w) / 2 + (id === 'about' ? 0 : step - 40), 12, bounds.w - w - 12)),
      y: Math.round(clamp(MENU_H + (bounds.h - 90 - h) / 2 + step - 20, MENU_H + 10, root.clientHeight - h - 20)),
    };
    const el = document.createElement('section');
    el.className = `mac-window mac-window--${id}`;
    el.setAttribute('aria-label', LABELS[id]);
    el.innerHTML = `${app.view(options)}<div class="mac-lights"><button type="button" class="is-close" data-act="close" aria-label="关闭"></button><button type="button" class="is-min" data-act="min" aria-label="最小化"></button><button type="button" class="is-zoom" data-act="zoom" aria-label="缩放"></button></div>${app.fixed ? '' : ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'].map((d) => `<span class="mac-grip mac-grip--${d}" data-grip="${d}"></span>`).join('')}`;
    win = { id, app, el, rect, z: 0, min: false, title: LABELS[id], cleanup: [] };
    wins.set(id, win);
    windowsEl.append(el);
    place(win);
    focus(win);
    running(id, true);
    app.bind?.(win, options);
    mount(el);
    const at = `translate3d(${rect.x}px,${rect.y}px,0)`;
    animate(el, [{ transform: `${at} scale(.9)`, offset: 0 }, { transform: `${at} scale(1)` }], { response: 0.34, damping: 0.8 });
    animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear' });
    return win;
  }
  function launch(id) {
    const fresh = !wins.has(id) && APPS[id];
    if (fresh && !reducedMotion()) {
      const img = $('img', dockItem(id) || root);
      if (dockItem(id)) img.animate([{ transform: 'none', easing: 'cubic-bezier(.2,.7,.4,1)' }, { transform: 'translateY(-26px)', easing: 'cubic-bezier(.6,0,.8,.3)' }, { transform: 'none' }], { duration: 460 });
    }
    return open(id);
  }
  function close(win) {
    win.cleanup.forEach((fn) => fn());
    wins.delete(win.id);
    running(win.id, false);
    const { x, y } = win.rect;
    const at = `translate3d(${x}px,${y}px,0)`;
    win.el.style.pointerEvents = 'none';
    animate(win.el, [{ opacity: 1, transform: at }, { opacity: 0, transform: `${at} scale(.95)` }], { duration: 150, easing: 'ease-out', fill: 'forwards' }).finished.then(() => { destroyLiquidGlassWithin(win.el); win.el.remove(); }, () => {});
    focusNext();
  }

  /* Minimise: the window pours into its Dock icon. */
  function pour(win) {
    const icon = (dockItem(win.id) || dockItem('finder')).getBoundingClientRect();
    const box = root.getBoundingClientRect();
    const { x, y, w, h } = win.rect;
    const tx = icon.left - box.left + icon.width / 2 - x;
    const floor = icon.top - box.top + 8;
    const tw = icon.width * 0.42;
    const rows = 18;
    return Array.from({ length: 25 }, (_, i) => {
      const t = i / 24;
      const pinch = smooth(t / 0.5);
      const dy = smooth((t - 0.22) / 0.78) * (floor - y);
      const left = [];
      const right = [];
      for (let j = 0; j <= rows; j += 1) {
        const line = Math.min((j / rows) * h, Math.max(floor - y - dy, 0));
        const k = smooth((line + dy) / Math.max(floor - y, 1)) * pinch;
        left.push(`${lerp(0, tx - tw, k).toFixed(1)}px ${line.toFixed(1)}px`);
        right.unshift(`${lerp(w, tx + tw, k).toFixed(1)}px ${line.toFixed(1)}px`);
      }
      return { transform: `translate3d(${x}px,${(y + dy).toFixed(1)}px,0)`, clipPath: `polygon(${left.concat(right).join(',')})`, opacity: t > 0.94 ? 0.2 : 1 };
    });
  }
  function minimize(win) {
    if (win.min) return;
    win.min = true;
    win.el.classList.add('is-moving');
    const done = () => { win.el.hidden = true; win.el.classList.remove('is-moving'); };
    if (reducedMotion()) done();
    else (win.motion = win.el.animate(pour(win), { duration: 480, easing: 'linear', fill: 'forwards' })).finished.then(() => { if (win.min) done(); win.motion?.cancel(); }, () => {});
    focusNext();
  }
  function restore(win) {
    win.motion?.cancel();
    win.min = false;
    win.el.hidden = false;
    focus(win);
    if (!reducedMotion()) win.motion = win.el.animate(pour(win), { duration: 440, easing: 'linear', direction: 'reverse' });
  }

  function moveTo(win, rect, { response = 0.38, damping = 0.86 } = {}) {
    const from = win.rect;
    win.rect = rect;
    place(win);
    animate(win.el, [
      { transform: `translate3d(${from.x}px,${from.y}px,0)`, width: `${from.w}px`, height: `${from.h}px` },
      { transform: `translate3d(${rect.x}px,${rect.y}px,0)`, width: `${rect.w}px`, height: `${rect.h}px` },
    ], { response, damping });
  }
  function zone(name) {
    const { w } = area();
    const gap = 8;
    const y = MENU_H + 2;
    const h = root.clientHeight - y - (prefs.autohide ? gap : dock.offsetHeight + 14);
    const half = (w - gap * 3) / 2;
    const tall = (h - gap) / 2;
    return {
      fill: { x: gap, y, w: w - gap * 2, h },
      left: { x: gap, y, w: half, h },
      right: { x: gap * 2 + half, y, w: half, h },
      tl: { x: gap, y, w: half, h: tall },
      tr: { x: gap * 2 + half, y, w: half, h: tall },
      bl: { x: gap, y: y + tall + gap, w: half, h: tall },
      br: { x: gap * 2 + half, y: y + tall + gap, w: half, h: tall },
    }[name];
  }
  function tile(win, name) {
    if (win.app.fixed) return;
    if (name === 'fill' && win.tiled === 'fill') name = 'restore';
    if (!win.tiled && name !== 'center') win.free = { ...win.rect };
    if (name === 'restore') { win.tiled = null; moveTo(win, win.free || win.rect); return; }
    if (name === 'center') { const { w, h } = win.rect; win.tiled = null; moveTo(win, { w, h, x: (root.clientWidth - w) / 2, y: MENU_H + (root.clientHeight - MENU_H - 90 - h) / 2 }); return; }
    win.tiled = name;
    moveTo(win, zone(name));
  }

  /* Dragging, resizing and edge tiling share one pointer session. */
  const snap = $('[data-snap]');
  let snapName = null;
  function showSnap(name, win) {
    if (name === snapName) return;
    const from = snapName ? null : win.rect;
    snapName = name;
    if (!name) { snap.classList.remove('is-on'); return; }
    const r = zone(name);
    if (from) { snap.style.transition = 'none'; Object.assign(snap.style, { left: `${from.x}px`, top: `${from.y}px`, width: `${from.w}px`, height: `${from.h}px` }); void snap.clientWidth; snap.style.transition = ''; }
    snap.classList.add('is-on');
    snap.style.zIndex = win.z - 1;
    Object.assign(snap.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  }
  windowsEl.addEventListener('pointerdown', (event) => {
    const el = event.target.closest('.mac-window');
    const win = el && [...wins.values()].find((w) => w.el === el);
    if (!win || event.button !== 0) return;
    if (mission) return;
    focus(win);
    const grip = event.target.closest('[data-grip]')?.dataset.grip;
    const handle = event.target.closest('[data-drag]');
    if (!grip && (!handle || event.target.closest('button,input,textarea,a,[data-no-drag]'))) return;
    event.preventDefault();
    document.activeElement?.blur?.();
    const start = { x: event.clientX, y: event.clientY, ...{ rect: { ...win.rect } } };
    let moved = false;
    const [minW, minH] = win.app.min || [460, 300];
    const update = perFrame((px, py) => {
      const dx = px - start.x;
      const dy = py - start.y;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      if (!moved) { moved = true; win.el.classList.add('is-moving'); root.classList.add('is-busy'); win.el.getAnimations().forEach((a) => a.finish()); }
      const r = start.rect;
      if (grip) {
        const next = { ...r };
        if (grip.includes('e')) next.w = Math.max(minW, r.w + dx);
        if (grip.includes('s')) next.h = Math.max(minH, r.h + dy);
        if (grip.includes('w')) { next.w = Math.max(minW, r.w - dx); next.x = r.x + r.w - next.w; }
        if (grip.includes('n')) { const top = Math.max(MENU_H, r.y + dy); next.h = Math.max(minH, r.y + r.h - top); next.y = r.y + r.h - next.h; }
        win.rect = next;
        win.tiled = null;
        place(win);
        return;
      }
      if (win.tiled) {
        /* Pulling a tiled window off the edge gives it its own size back. */
        const free = win.free || r;
        const ratio = (start.x - r.x) / r.w;
        start.rect = { ...r, w: free.w, h: free.h, x: start.x - free.w * ratio, y: r.y };
        win.tiled = null;
        win.rect = { ...start.rect };
        animate(win.el, [{ width: `${r.w}px`, height: `${r.h}px` }, { width: `${free.w}px`, height: `${free.h}px` }], { response: 0.3 });
        place(win);
        return;
      }
      win.rect = { ...win.rect, x: r.x + dx, y: Math.max(MENU_H, r.y + dy) };
      win.el.style.transform = `translate3d(${win.rect.x}px,${win.rect.y}px,0)`;
      const W = root.clientWidth;
      const H = root.clientHeight;
      const side = px < 6 ? 'left' : px > W - 7 ? 'right' : '';
      let name = null;
      if (side) name = py < H * 0.24 ? (side === 'left' ? 'tl' : 'tr') : py > H * 0.76 ? (side === 'left' ? 'bl' : 'br') : side;
      else if (py < 8) name = 'fill';
      showSnap(win.app.fixed ? null : name, win);
    });
    const target = grip ? event.target : handle;
    target.setPointerCapture(event.pointerId);
    const move = (e) => update(e.clientX, e.clientY);
    const end = () => {
      target.removeEventListener('pointermove', move);
      requestAnimationFrame(() => {
        win.el.classList.remove('is-moving');
        root.classList.remove('is-busy');
        if (snapName) { const name = snapName; win.free = { ...start.rect }; showSnap(null, win); win.tiled = name; moveTo(win, zone(name)); }
        win.app.resized?.(win);
      });
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end, { once: true });
    target.addEventListener('pointercancel', end, { once: true });
  });
  windowsEl.addEventListener('dblclick', (event) => {
    if (!event.target.closest('[data-drag]') || event.target.closest('button,input,[data-no-drag]')) return;
    const win = front();
    if (win) tile(win, 'fill');
  });
  let zoomHover = 0;
  windowsEl.addEventListener('pointerover', (event) => {
    const zoom = event.target.closest('[data-act="zoom"]');
    if (!zoom || mission) return;
    clearTimeout(zoomHover);
    zoomHover = setTimeout(() => {
      const win = [...wins.values()].find((w) => w.el.contains(zoom));
      if (!win || win.app.fixed || !zoom.matches(':hover')) return;
      const rect = zoom.getBoundingClientRect();
      const box = root.getBoundingClientRect();
      const element = make('mac-tiler os-glass', `<small>移动与调整大小</small><div>${['left', 'right', 'tl', 'br', 'fill'].map((n) => `<button type="button" data-tile="${n}" aria-label="${n}"><i class="is-${n}"></i></button>`).join('')}</div>`);
      element.style.left = `${rect.left - box.left - 14}px`;
      element.style.top = `${rect.bottom - box.top + 8}px`;
      openPanel('tiler', element);
      element.addEventListener('click', (e) => { const b = e.target.closest('[data-tile]'); if (b) { closePanel(); focus(win); tile(win, b.dataset.tile); } });
      element.addEventListener('pointerleave', closePanel);
    }, 480);
  });
  windowsEl.addEventListener('click', (event) => {
    const el = event.target.closest('.mac-window');
    const win = el && [...wins.values()].find((w) => w.el === el);
    if (!win) return;
    if (mission) { event.stopPropagation(); event.preventDefault(); setMission(false, win); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act) { clearTimeout(zoomHover); if (panel?.name === 'tiler') closePanel(); }
    if (act === 'close') close(win);
    if (act === 'min') minimize(win);
    if (act === 'zoom') tile(win, 'fill');
  }, true);

  /* Mission Control moves the real windows. */
  function setMission(on, pick = null) {
    if (on === mission) return;
    const list = [...wins.values()].filter((w) => !w.min).sort((a, b) => a.rect.x - b.rect.x);
    if (on && !list.length) return;
    mission = on;
    closePanel();
    root.classList.toggle('is-mission', on);
    const W = root.clientWidth;
    const H = root.clientHeight;
    const rows = list.length > 3 ? 2 : 1;
    const perRow = Math.ceil(list.length / rows);
    list.forEach((win, i) => {
      const from = getComputedStyle(win.el).transform;
      let to;
      if (on) {
        const row = Math.floor(i / perRow);
        const inRow = row === rows - 1 ? list.length - perRow * row : perRow;
        const cw = (W - 80) / inRow;
        const ch = (H - 150) / rows;
        const s = Math.min((cw - 40) / win.rect.w, (ch - 60) / win.rect.h, 0.82);
        const x = 40 + cw * (i - row * perRow) + (cw - win.rect.w * s) / 2;
        const y = 60 + ch * row + (ch - win.rect.h * s) / 2;
        to = `translate3d(${x}px,${y}px,0) scale(${s})`;
        win.el.style.setProperty('--inverse', 1 / s);
        win.el.dataset.title = win.title;
      } else to = `translate3d(${win.rect.x}px,${win.rect.y}px,0)`;
      win.el.style.transform = to;
      animate(win.el, [{ transform: from }, { transform: to }], { response: 0.44, damping: 0.9 });
    });
    if (!on && pick) focus(pick);
  }

  /* Dock ------------------------------------------------------------------ */
  const dockGlass = $('[data-dock-glass]');
  const dockRule = $('[data-dock-rule]');
  const dockTip = $('[data-dock-tip]');
  const dockItems = $$('.mac-dock__item');
  const dockState = { x: 0, hover: null };
  let slots = [];
  function layoutDock() {
    const size = prefs.dockSize;
    root.style.setProperty('--dock', `${size}px`);
    const gap = size * 0.13;
    let x = gap * 1.2;
    slots = [];
    dockItems.forEach((el, i) => {
      if (i === dockItems.length - 1) { slots.push({ el: dockRule, x, w: gap * 1.7, rule: true }); x += gap * 1.7; }
      slots.push({ el, x, w: size + gap });
      x += size + gap;
    });
    dock.style.width = `${x + gap * 1.2}px`;
    slots.forEach((slot) => { slot.el.style.left = `${slot.x + (slot.rule ? slot.w / 2 : gap / 2)}px`; });
    renderDock(0);
  }
  function renderDock(strength) {
    const size = prefs.dockSize;
    const reach = size * 2.7;
    const extra = prefs.magnify ? 0.72 * strength : 0;
    const mx = dockState.x;
    let total = 0;
    let shift = 0;
    const scaled = slots.map((slot) => {
      const c = slot.x + slot.w / 2;
      const near = clamp(1 - Math.abs(mx - c) / reach);
      const s = slot.rule ? 1 : 1 + extra * Math.sin((near * Math.PI) / 2) ** 2;
      const grown = slot.w * s;
      if (mx >= slot.x) shift = (total + clamp((mx - slot.x) / slot.w) * grown) - Math.min(mx - slots[0].x, slot.x - slots[0].x + slot.w);
      const at = total;
      total += grown;
      return { slot, s, at, grown };
    });
    const base = slots.reduce((sum, slot) => sum + slot.w, 0);
    scaled.forEach(({ slot, s, at, grown }) => {
      const dx = slots[0].x + at - shift + grown / 2 - (slot.x + slot.w / 2);
      slot.s = s;
      slot.dx = dx;
      slot.el.style.transform = `translate3d(${dx.toFixed(2)}px,0,0)${slot.rule ? '' : ` scale(${(s / 1.75).toFixed(4)})`}`;
    });
    const width = dock.offsetWidth || base;
    const left = -shift;
    dockGlass.style.transform = `translate3d(${(left + (total - base) / 2).toFixed(2)}px,0,0) scaleX(${((width + total - base) / width).toFixed(4)})`;
    if (dockState.hover) {
      const slot = slots.find((s) => s.el === dockState.hover);
      if (slot) dockTip.style.transform = `translate3d(calc(${(slot.x + slot.w / 2 + slot.dx).toFixed(1)}px - 50%),${(-(slot.s - 1) * size).toFixed(1)}px,0)`;
    }
  }
  const dockSpring = new SpringValue(0, (value) => renderDock(value));
  const trackDock = perFrame((x, target) => {
    dockState.x = clamp(x - dock.getBoundingClientRect().left, 0, dock.offsetWidth);
    const item = target.closest?.('.mac-dock__item') || null;
    if (item !== dockState.hover) {
      dockState.hover = item;
      if (item) dockTip.textContent = item.getAttribute('aria-label');
      dockTip.classList.toggle('is-on', Boolean(item));
    }
    if (dockSpring.target !== 1) dockSpring.to(1, { stiffness: 320, dampingRatio: 0.95, threshold: 0.002 });
    renderDock(dockSpring.value);
  });
  dock.addEventListener('pointermove', (event) => { if (event.pointerType === 'mouse') trackDock(event.clientX, event.target); });
  dock.addEventListener('pointerleave', () => requestAnimationFrame(() => { dockState.hover = null; dockTip.classList.remove('is-on'); dockSpring.to(0, { stiffness: 260, dampingRatio: 0.95, threshold: 0.002 }); }));
  dock.addEventListener('click', (event) => {
    const id = event.target.closest('[data-dock-app]')?.dataset.dockApp;
    if (!id) return;
    setMission(false);
    const win = wins.get(id);
    if (id === 'apps' && panel?.name === 'apps') { closePanel(); return; }
    if (win && !win.min && win === front()) return;
    launch(id);
  });
  dock.addEventListener('contextmenu', (event) => {
    const item = event.target.closest('[data-dock-app]');
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    const id = item.dataset.dockApp;
    const win = wins.get(id);
    const rect = item.getBoundingClientRect();
    openMenu('dock', win
      ? [[win.title, () => (win.min ? restore(win) : focus(win)), '', !win.min], '-', [win.min ? '显示' : '隐藏', () => (win.min ? restore(win) : minimize(win))], ['退出', () => close(win)]]
      : [['打开', () => launch(id)]], rect.left - root.getBoundingClientRect().left, rect.top - root.getBoundingClientRect().top - 12, { above: true, origin: 'bottom left' });
  });
  function autohide(on) {
    prefs.autohide = on;
    root.classList.toggle('is-dock-hidden', on);
  }
  layoutDock();

  /* Appearance ------------------------------------------------------------ */
  function appearance(mode) {
    root.dataset.appearance = mode;
    paintWidgets();
    $$('[data-cc="dark"]').forEach((el) => el.classList.toggle('is-on', mode === 'dark'));
    $$('[data-appearance-pick]').forEach((el) => el.classList.toggle('is-on', el.dataset.appearancePick === mode));
  }
  function wallpaper(id) {
    prefs.wallpaper = id;
    const [light, dark] = $$('[data-wall] img');
    light.src = picture(WALLPAPERS[id].light);
    dark.src = picture(WALLPAPERS[id].dark);
    paintWidgets();
  }

  /* Widgets lie on the wallpaper, so their glass is rendered once. */
  const baker = createGlassBaker();
  function bakeWidgets() {
    if (!baker) return;
    const dark = root.dataset.appearance === 'dark';
    const level = prefs.glass / 100;
    const pane = { bezel: 26, depth: 46, blur: lerp(1.5, 16, level) };
    const looks = {
      clock: { tint: lerp(0.06, 0.6, level), fill: dark ? [0.1, 0.11, 0.14] : [0.97, 0.98, 1] },
      sky: { tint: lerp(0.42, 0.9, level), fill: dark ? [0.07, 0.13, 0.29] : [0.12, 0.44, 0.88], foot: dark ? [0.19, 0.3, 0.52] : [0.42, 0.73, 0.97] },
      month: { tint: lerp(0.2, 0.8, level), fill: [0.12, 0.15, 0.23] },
    };
    $$('[data-bake]').forEach((el) => bakePane(baker, el, root, { ...pane, ...looks[el.dataset.bake] }));
  }
  async function paintWidgets() {
    const image = $(root.dataset.appearance === 'dark' ? '[data-wall] .is-dark' : '[data-wall] .is-light');
    const source = image.src;
    try { await image.decode(); } catch { return; }
    if (!baker || !root.isConnected || image.src !== source || !root.clientWidth) return;
    baker.setScene(image, root.clientWidth, root.clientHeight);
    bakeWidgets();
  }
  signal.addEventListener('abort', () => baker?.destroy());
  function glassLevel(value) {
    prefs.glass = value;
    const t = value / 100;
    root.style.setProperty('--os-glass-a', lerp(0.14, 0.94, t).toFixed(3));
    root.style.setProperty('--os-glass-blur', `${lerp(3, 34, t).toFixed(1)}px`);
    refreshSystemGlass(root);
    bakeWidgets();
  }
  const brightness = (value) => { prefs.brightness = value; $('[data-brightness]').style.opacity = ((1 - value / 100) * 0.72).toFixed(3); };
  glassLevel(prefs.glass);
  paintWidgets();

  /* Banners */
  function banner(title, text, icon = 'settings', action) {
    $('.mac-banner')?.remove();
    const element = make('mac-banner os-glass', `${appIcon(icon)}<div><b>${escapeHtml(title)}</b><p>${escapeHtml(text)}</p></div><time>现在</time>`);
    layer.append(element);
    glaze(element);
    animate(element, [{ transform: 'translateX(120%)' }, { transform: 'none' }], { response: 0.5, damping: 0.82 });
    const away = () => { if (element.isConnected) animate(element, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(120%)', opacity: 0.6 }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished.then(() => element.remove(), () => {}); };
    element.addEventListener('click', () => { away(); action?.(); });
    setTimeout(away, 6000);
  }

  /* Control Center */
  function controlCenter() {
    if (panel?.name === 'control') { closePanel(); return; }
    const round = (id, icon, label, sub) => `<button class="mac-cc__row${toggles[id] ? ' is-on' : ''}" type="button" data-cc="${id}"><i>${symbol(icon, 15)}</i><span><b>${label}</b><small data-cc-sub>${toggles[id] ? sub : '关闭'}</small></span></button>`;
    const element = make('mac-cc', `
      <div class="mac-cc__cell os-glass mac-cc__net">${round('wifi', 'wifi', '无线局域网', 'Viudira 5G')}${round('bluetooth', 'bluetooth', '蓝牙', '已打开')}${round('airdrop', 'airdrop', '隔空投送', '仅限联系人')}</div>
      <div class="mac-cc__cell os-glass mac-cc__music" data-cc-music></div>
      <button class="mac-cc__cell os-glass mac-cc__tile${toggles.focus ? ' is-on' : ''}" type="button" data-cc="focus"><i>${symbol('moon', 16)}</i><b>专注模式</b></button>
      <button class="mac-cc__cell os-glass mac-cc__tile${root.dataset.appearance === 'dark' ? ' is-on' : ''}" type="button" data-cc="dark"><i>${symbol('appearance', 16)}</i><b>深色模式</b></button>
      <button class="mac-cc__cell os-glass mac-cc__tile" type="button" data-cc="mission"><i>${symbol('mirror', 16)}</i><b>调度中心</b></button>
      <button class="mac-cc__cell os-glass mac-cc__tile" type="button" data-cc="lock"><i>${symbol('lock', 16)}</i><b>锁定屏幕</b></button>
      <div class="mac-cc__cell os-glass mac-cc__slider"><b>显示器</b><div>${symbol('sun', 14)}${macSlider({ value: prefs.brightness, min: 20, ariaLabel: '显示器亮度', setting: 'ccBrightness' })}</div></div>
      <div class="mac-cc__cell os-glass mac-cc__slider"><b>声音</b><div>${symbol('speaker', 15)}${macSlider({ value: Math.round(player.state.volume * 100), ariaLabel: '音量', setting: 'ccVolume' })}</div></div>
      <button class="mac-cc__exit os-glass" type="button" data-cc="exit">退出模拟器</button>`);
    const stop = player.subscribe((s) => {
      const host = $('[data-cc-music]', element);
      if (host) host.innerHTML = `<img src="${picture(s.track.art)}" alt="" /><div><b>${s.track.title}</b><small>${s.track.artist}</small></div><span><button type="button" data-music="previous" aria-label="上一首">${symbol('previous', 13)}</button><button type="button" data-music="toggle" aria-label="播放或暂停">${symbol(s.playing ? 'pause' : 'play', 18)}</button><button type="button" data-music="next" aria-label="下一首">${symbol('next', 13)}</button></span>`;
    });
    openPanel('control', element, { enter: null, out: { transform: 'scale(.96)' }, onClose: stop });
    [...element.children].forEach((cell, i) => animate(cell, [{ opacity: 0, transform: `translate(${28 - i * 2}px,${-26 - i * 6}px) scale(.72)` }, { opacity: 1, transform: 'none' }], { response: 0.34 + i * 0.022, damping: 0.78 }));
    mount(element);
    element.addEventListener('liquidslider:input', (event) => {
      const value = Number(event.detail?.value);
      if (event.target.closest('[data-setting-slider="ccBrightness"]')) brightness(value); else player.setVolume(value / 100);
    });
    element.addEventListener('click', (event) => {
      const id = event.target.closest('[data-cc]')?.dataset.cc;
      if (!id) return;
      if (id === 'exit') return leave();
      if (id === 'lock') { closePanel(); return cover('lock'); }
      if (id === 'mission') { closePanel(); return setMission(true); }
      if (id === 'dark') return appearance(root.dataset.appearance === 'dark' ? 'light' : 'dark');
      toggles[id] = !toggles[id];
      const el = event.target.closest('[data-cc]');
      el.classList.toggle('is-on', toggles[id]);
      const sub = $('[data-cc-sub]', el);
      if (sub) sub.textContent = toggles[id] ? { wifi: 'Viudira 5G', bluetooth: '已打开', airdrop: '仅限联系人' }[id] : '关闭';
      if (id === 'wifi') $('[data-status="wifi"]').classList.toggle('is-off', !toggles.wifi);
    });
  }

  /* Notification Center */
  function notifications() {
    if (panel?.name === 'notifications') { closePanel(); return; }
    const today = events.filter((e) => e.offset === 0);
    const element = make('mac-nc', `
      <article class="os-glass">${appIcon('messages')}<div><b>内核小组</b><p>好，页表那段多看两眼。</p></div><time>昨天</time></article>
      <article class="os-glass">${appIcon('calendar')}<div><b>${today[0].title}</b><p>今天 ${today[0].time}</p></div><time>提醒</time></article>
      <div class="mac-nc__widgets"><section class="os-glass"><small>${dateText().split(' ')[1]}</small><strong>${new Date().getDate()}</strong>${today.map((e) => `<p style="--c:${e.color}"><b>${e.title}</b>${e.time}</p>`).join('')}</section>
      <section class="os-glass is-sky"><small>${weather.city}</small><strong>${weather.now}°</strong>${symbol('sun', 18)}<p>${weather.text}</p><p>最高 ${weather.high}° 最低 ${weather.low}°</p></section></div>`);
    openPanel('notifications', element, { enter: null, out: { transform: 'translateX(60%)' } });
    $$('.os-glass', element).forEach((pane, i) => animate(pane, [{ transform: `translateX(${380 + i * 60}px)` }, { transform: 'none' }], { response: 0.42 + i * 0.04, damping: 0.84 }));
  }

  /* Spotlight and the Apps grid */
  const searchable = () => [
    ...Object.keys(APPS).map((id) => ({ icon: appIconUrl(id === 'about' ? 'settings' : id), label: LABELS[id], meta: '应用程序', words: `${id} ${LABELS[id]}`, run: () => launch(id) })),
    ...['wifi', 'appearance', 'wallpaper', 'dock', 'access'].map((id) => ({ icon: appIconUrl('settings'), label: SETTINGS[id].label, meta: '系统设置', words: SETTINGS[id].label, run: () => open('settings', { section: id }) })),
    ...walk(home).filter((f) => f.node.kind === 'file').map(({ node }) => ({ icon: iconOf(node), label: node.name, meta: '文稿', words: node.name, run: () => quickLook(node) })),
    ...photos.map((p) => ({ icon: picture(p.id), label: p.title, meta: `照片 · ${p.place}`, words: `${p.title} ${p.place}`, run: () => open('photos', { photo: p.id }), round: true })),
  ];
  function spotlight() {
    if (panel?.name === 'spotlight') { closePanel(); return; }
    const element = make('mac-spot os-glass', `<label>${symbol('search', 22)}<input type="text" placeholder="聚焦搜索" aria-label="聚焦搜索" spellcheck="false" autocomplete="off" /></label><div data-spot></div>`);
    openPanel('spotlight', element, { enter: [{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }], out: { transform: 'scale(1.03)' } });
    const input = $('input', element);
    const list = $('[data-spot]', element);
    const all = searchable();
    let hits = [];
    let index = 0;
    const paint = () => {
      const q = input.value.trim().toLowerCase();
      hits = q ? all.filter((item) => item.words.toLowerCase().includes(q)).slice(0, 7) : [];
      const sum = q ? calculate(q) : null;
      if (sum !== null && /[+\-*/×÷%]/.test(q)) hits.unshift({ icon: appIconUrl('calculator'), label: String(sum), meta: '计算器', big: true, run: () => open('calculator') });
      index = Math.min(index, Math.max(hits.length - 1, 0));
      list.innerHTML = hits.map((item, i) => `<button type="button" data-hit="${i}" class="${i === index ? 'is-on' : ''}${item.big ? ' is-big' : ''}"><img src="${item.icon}" alt="" class="${item.round ? 'is-round' : ''}" /><b>${escapeHtml(item.label)}</b><small>${item.meta}</small></button>`).join('') || (q ? '<p>没有找到结果</p>' : '');
    };
    const go = (i) => { const hit = hits[i]; if (hit) { closePanel(); hit.run(); } };
    input.addEventListener('input', () => { index = 0; paint(); });
    element.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); index = clamp(index + (event.key === 'ArrowDown' ? 1 : -1), 0, Math.max(hits.length - 1, 0)); paint(); }
      if (event.key === 'Enter') { event.preventDefault(); go(index); }
    });
    list.addEventListener('click', (event) => { const b = event.target.closest('[data-hit]'); if (b) go(Number(b.dataset.hit)); });
    input.focus();
  }
  function appsPanel() {
    if (panel?.name === 'apps') { closePanel(); return null; }
    const ids = Object.keys(APPS).filter((id) => id !== 'about');
    const element = make('mac-apps os-glass', `<label>${symbol('search', 16)}<input type="text" placeholder="App" aria-label="搜索 App" spellcheck="false" /></label><div>${ids.map((id) => `<button type="button" data-open="${id}">${appIcon(id)}<span>${LABELS[id]}</span></button>`).join('')}</div>`);
    openPanel('apps', element, { enter: [{ opacity: 0, transform: 'translateY(30px) scale(.94)' }, { opacity: 1, transform: 'none' }], out: { transform: 'translateY(16px) scale(.97)' } });
    $('input', element).addEventListener('input', (event) => { const q = event.target.value.trim().toLowerCase(); $$('[data-open]', element).forEach((b) => { b.hidden = !`${b.dataset.open} ${b.textContent}`.toLowerCase().includes(q); }); });
    element.addEventListener('click', (event) => { const id = event.target.closest('[data-open]')?.dataset.open; if (id) { closePanel(); launch(id); } });
    $('input', element).focus();
    return null;
  }

  /* Quick Look */
  function quickLook(node) {
    if (!node) return;
    const element = make('mac-look', `<header><b>${escapeHtml(node.label || node.name)}</b><button type="button" class="mac-tool" aria-label="关闭" data-close>${symbol('close', 14)}</button></header><div>${node.image ? `<img src="${picture(node.image)}" alt="" />` : node.text ? `<pre>${escapeHtml(node.text)}</pre>` : `<figure><img src="${iconOf(node)}" alt="" /><figcaption><b>${escapeHtml(node.label || node.name)}</b>${node.children ? `${node.children.length} 个项目` : node.size || ''}<br />修改时间：${node.date}</figcaption></figure>`}</div>`);
    openPanel('look', element, { enter: [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], out: { transform: 'scale(.9)' } });
    $('[data-close]', element).addEventListener('click', closePanel);
  }

  /* Desktop: files, marquee, context menu */
  const deskFiles = [home.children[5], home.children[1].children[0], { ...home.children[3].children[0] }];
  $('[data-desk-files]').innerHTML = deskFiles.map((node, i) => `<button type="button" class="mac-file" data-desk-file="${i}"><img src="${iconOf(node)}" alt="" draggable="false" /><span>${escapeHtml(node.label || node.name)}</span></button>`).join('');
  const desk = $('[data-desk]');
  const marquee = $('[data-marquee]');
  desk.addEventListener('dblclick', (event) => {
    const node = deskFiles[event.target.closest('[data-desk-file]')?.dataset.deskFile];
    if (node?.children) open('finder', { path: [node.name] }); else if (node) quickLook(node);
  });
  desk.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const pick = event.target.closest('[data-desk-file]');
    $$('.mac-file', desk).forEach((el) => el.classList.toggle('is-selected', el === pick));
    active = 'finder';
    $('[data-menu-app]').textContent = LABELS.finder;
    wins.forEach((w) => w.el.classList.remove('is-front'));
    if (pick) return;
    const box = root.getBoundingClientRect();
    const sx = event.clientX - box.left;
    const sy = event.clientY - box.top;
    const draw = perFrame((x, y) => {
      const r = { l: Math.min(sx, x), t: Math.min(sy, y), w: Math.abs(x - sx), h: Math.abs(y - sy) };
      marquee.hidden = r.w + r.h < 6;
      Object.assign(marquee.style, { transform: `translate(${r.l}px,${r.t}px)`, width: `${r.w}px`, height: `${r.h}px` });
      $$('.mac-file', desk).forEach((el) => { const b = el.getBoundingClientRect(); el.classList.toggle('is-selected', b.left - box.left < r.l + r.w && b.right - box.left > r.l && b.top - box.top < r.t + r.h && b.bottom - box.top > r.t); });
    });
    const move = (e) => draw(e.clientX - box.left, e.clientY - box.top);
    desk.setPointerCapture(event.pointerId);
    desk.addEventListener('pointermove', move);
    desk.addEventListener('pointerup', () => { desk.removeEventListener('pointermove', move); requestAnimationFrame(() => { marquee.hidden = true; }); }, { once: true });
  });
  desk.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const box = root.getBoundingClientRect();
    const ids = Object.keys(WALLPAPERS);
    openMenu('desk', [
      ['更换墙纸…', () => open('settings', { section: 'wallpaper' })], ['下一张墙纸', () => wallpaper(ids[(ids.indexOf(prefs.wallpaper) + 1) % ids.length])], '-',
      [root.dataset.appearance === 'dark' ? '使用浅色外观' : '使用深色外观', () => appearance(root.dataset.appearance === 'dark' ? 'light' : 'dark')], ['调度中心', () => setMission(true)], '-',
      ['退出模拟器', leave],
    ], event.clientX - box.left, event.clientY - box.top);
  });

  /* Sleep, lock and restart share one full-screen cover. */
  function cover(kind) {
    const el = $('[data-cover]');
    closePanel();
    el.className = `mac-cover is-${kind}`;
    el.hidden = false;
    if (kind === 'boot') {
      el.innerHTML = `${symbol('logo', 88)}<i><b></b></i>`;
      wins.forEach((w) => close(w));
      setTimeout(() => { if (el.classList.contains('is-boot')) lift(); }, reducedMotion() ? 200 : 2600);
      return;
    }
    el.innerHTML = kind === 'sleep' ? '' : `<img src="${$(root.dataset.appearance === 'dark' ? '[data-wall] .is-dark' : '[data-wall] .is-light').src}" alt="" /><div class="mac-lock"><small>${dateText()}</small><strong class="os-letters"><span>${clockText()}</span></strong></div><div class="mac-lock__user os-bake"><i>V</i><b>viudira</b><span>点按或按任意键进入</span></div>`;
    if (kind === 'lock' && baker) {
      const dark = root.dataset.appearance === 'dark';
      bakeText(baker, $('strong', el), root, { depth: 130, tint: dark ? 0.36 : 0.5 });
      bakePane(baker, $('.mac-lock__user', el), root, { bezel: 24, depth: 60, blur: 2, tint: 0.12, fill: dark ? [0.1, 0.11, 0.14] : [0.97, 0.98, 1] });
    }
    animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: kind === 'sleep' ? 700 : 260, easing: 'ease' });
  }
  function lift() {
    const el = $('[data-cover]');
    if (el.hidden) return;
    animate(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: el.classList.contains('is-lock') ? 'scale(1.08)' : 'none' }], { duration: 380, easing: 'ease-out' }).finished.then(() => { el.hidden = true; el.innerHTML = ''; }, () => {});
  }
  $('[data-cover]').addEventListener('click', () => { if (!$('[data-cover]').classList.contains('is-boot')) lift(); });

  function leave() { location.hash = '#/settings'; }

  /* Apps ------------------------------------------------------------------ */
  const shell = (side, bar, body, extra = '') => `${side ? `<aside class="mac-side os-glass"><div class="mac-side__top" data-drag></div><div class="mac-side__list">${side}</div></aside>` : ''}<div class="mac-main ${extra}"><header class="mac-bar${side ? '' : ' has-lights'}" data-drag>${bar}</header><div class="mac-body">${body}</div></div>`;
  const TRASH = { name: 'Trash', label: '废纸篓', kind: 'folder', children: [{ name: 'old-homepage.html', kind: 'file', ext: 'HTML', text: '<!-- 再见 -->\n', date: '今天 09:02', size: '1 KB' }], date: '今天 09:02' };
  const nodeAt = (path) => (path[0] === 'Trash' ? TRASH : path.reduce((node, name) => node?.children?.find((c) => c.name === name) || node, home));

  const APPS = {
    finder: {
      size: [900, 540], min: [560, 320],
      view: () => shell(
        `<small>个人收藏</small>${[['clock', '最近使用', 'recents', '#0a84ff'], ['apps', '应用程序', 'Applications', '#0a84ff'], ['desktop', '桌面', 'Desktop', '#5e5ce6'], ['doc', '文稿', 'Documents', '#ff9500'], ['download', '下载', 'Downloads', '#30b94e'], ['photo', '图片', 'Pictures', '#ff2d78'], ['folder', '项目', 'Projects', '#0a84ff']].map(([icon, label, path, c]) => sideItem(icon === 'apps' ? 'grid' : icon, label, `data-path="${path}"`, c)).join('')}<small>位置</small>${sideItem('airdrop', '隔空投送', 'data-path="airdrop"', '#0a84ff')}${sideItem('trash', '废纸篓', 'data-path="Trash"', '#8e8e93')}`,
        `${group(button('back', '后退', 'data-nav="-1"'), button('forward', '前进', 'data-nav="1"'))}<b data-title></b><span class="mac-gap"></span>${group(button('grid', '图标', 'data-view="grid"'), button('list', '列表', 'data-view="list"'))}<label class="mac-search os-glass">${symbol('search', 13)}<input type="text" placeholder="搜索" aria-label="搜索" data-filter /></label>`,
        '<div class="mac-files" data-files tabindex="0"></div><footer class="mac-status" data-status-line></footer>',
      ),
      bind(win, options) {
        const { el } = win;
        const files = $('[data-files]', el);
        const s = { stack: [options.path || ['recents']], at: 0, view: 'grid', shown: [] };
        const recents = () => { const all = walk(home).map((f) => f.node).filter((n) => n.kind === 'file'); return [...all.filter((n) => n.image).slice(0, 5), ...all.filter((n) => n.text)]; };
        const paint = () => {
          const path = s.stack[s.at];
          const q = $('[data-filter]', el).value.trim().toLowerCase();
          const key = path[0];
          const node = ['recents', 'airdrop'].includes(key) ? null : nodeAt(path);
          s.shown = (key === 'recents' ? recents() : key === 'airdrop' ? [] : key === 'Applications' ? Object.keys(APPS).filter((id) => id !== 'about').map((id) => ({ name: LABELS[id], app: id, kind: 'app', date: '2026年9月14日', size: '—' })) : node.children)
            .filter((n) => !q || (n.label || n.name).toLowerCase().includes(q));
          win.title = { recents: '最近使用', airdrop: '隔空投送' }[key] || node.label || node.name;
          $('[data-title]', el).textContent = win.title;
          $$('[data-path]', el).forEach((b) => b.classList.toggle('is-active', b.dataset.path === key));
          $$('[data-view]', el).forEach((b) => b.classList.toggle('is-on', b.dataset.view === s.view));
          $('[data-nav="-1"]', el).disabled = s.at === 0;
          $('[data-nav="1"]', el).disabled = s.at === s.stack.length - 1;
          files.classList.toggle('is-list', s.view === 'list');
          const kind = (n) => ({ app: '应用程序', folder: '文件夹' }[n.kind] || `${n.ext} 文稿`);
          files.innerHTML = key === 'airdrop'
            ? '<div class="mac-radar"><i></i><i></i><i></i><b>V</b><p>正在寻找附近的设备</p></div>'
            : (s.view === 'list' ? '<div class="mac-row is-head"><span>名称</span><span>修改日期</span><span>大小</span><span>种类</span></div>' : '')
              + s.shown.map((n, i) => (s.view === 'list'
                ? `<button type="button" class="mac-row" data-file="${i}"><span><img src="${iconOf(n)}" alt="" />${escapeHtml(n.label || n.name)}</span><span>${n.date}</span><span>${n.size || '—'}</span><span>${kind(n)}</span></button>`
                : `<button type="button" class="mac-file${n.image ? ' is-image' : ''}" data-file="${i}"><img src="${iconOf(n)}" alt="" draggable="false" /><span>${escapeHtml(n.label || n.name)}</span></button>`)).join('');
          $('[data-status-line]', el).textContent = key === 'airdrop' ? '' : `${s.shown.length} 个项目`;
        };
        const go = (path) => { s.stack = [...s.stack.slice(0, s.at + 1), path]; s.at += 1; $('[data-filter]', el).value = ''; paint(); };
        const enter = (node) => { if (!node) return; if (node.app) launch(node.app); else if (node.children) go(s.stack[s.at][0] === 'recents' ? [node.name] : [...s.stack[s.at], node.name]); else quickLook(node); };
        const selected = () => s.shown[$('.is-selected[data-file]', files)?.dataset.file];
        el.addEventListener('click', (event) => {
          const path = event.target.closest('[data-path]')?.dataset.path;
          const nav = event.target.closest('[data-nav]')?.dataset.nav;
          const view = event.target.closest('[data-view]')?.dataset.view;
          if (path) go([path]);
          if (nav) { s.at = clamp(s.at + Number(nav), 0, s.stack.length - 1); paint(); }
          if (view) { s.view = view; paint(); }
        });
        files.addEventListener('pointerdown', (event) => { const f = event.target.closest('[data-file]'); $$('[data-file]', files).forEach((b) => b.classList.toggle('is-selected', b === f)); });
        files.addEventListener('dblclick', (event) => { const f = event.target.closest('[data-file]'); if (f) enter(s.shown[f.dataset.file]); });
        files.addEventListener('keydown', (event) => {
          const list = $$('[data-file]', files);
          const at = list.findIndex((b) => b.classList.contains('is-selected'));
          const cols = s.view === 'list' ? 1 : Math.max(1, Math.round(files.clientWidth / 116));
          const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[event.key];
          if (step) { event.preventDefault(); const next = list[clamp(at + step, 0, list.length - 1)]; list.forEach((b) => b.classList.toggle('is-selected', b === next)); next?.focus(); }
          if (event.key === ' ') { event.preventDefault(); if (panel?.name === 'look') closePanel(); else quickLook(selected()); }
          if (event.key === 'Enter') { event.preventDefault(); enter(selected()); }
        });
        $('[data-filter]', el).addEventListener('input', paint);
        win.go = go;
        paint();
      },
      update(win, options) { if (options.path) win.go(options.path); },
    },

    safari: {
      size: [1040, 640], min: [560, 360],
      view: () => shell('', `${group(button('back', '后退', 'data-web="back"'), button('forward', '前进', 'data-web="forward"'))}<form class="mac-address os-glass" data-no-drag>${symbol('lock', 12)}<input type="text" aria-label="地址" spellcheck="false" placeholder="搜索或输入网站名称" /><button type="button" data-web="reload" aria-label="重新载入">${symbol('reload', 14)}</button></form>${group(button('plus', '起始页', 'data-web="home"'))}`, '<div class="mac-web" data-web-view></div>', 'is-web'),
      bind(win) {
        const { el } = win;
        const view = $('[data-web-view]', el);
        const input = $('input', el);
        const sites = [['ViudiraTech', '', 'V', '#111'], ['项目', '#/projects', '项', '#0a84ff'], ['Uinxed-Kernel', '#/projects/uinxed-kernel', 'U', '#c77a1c'], ['SpaceOS-9', '#/projects/spaceos-9', 'S', '#2f62e8'], ['社区', '#/community', '社', '#30b94e'], ['关于我们', '#/about', '关', '#8e5cf0'], ...deeperSite(dream)];
        const start = () => {
          input.value = '';
          view.innerHTML = `<div class="mac-start"><h3>个人收藏</h3><div>${sites.map(([name, hash, mark, c]) => `<button type="button" data-site="${hash}"><i style="background:${c}">${mark}</i><span>${name}</span></button>`).join('')}</div><h3>隐私报告</h3><p>这台模拟的 Mac 没有连接互联网，只能打开 ViudiraTech 自己的页面。</p></div>`;
        };
        const go = (hash) => {
          input.value = `viudiratech/${hash.replace('#/', '')}`;
          view.innerHTML = `<iframe title="ViudiraTech" src="${location.pathname}?embedded=${dream}${hash || '#/'}"></iframe>`;
        };
        view.addEventListener('click', (event) => { const b = event.target.closest('[data-site]'); if (b) go(b.dataset.site); });
        $('form', el).addEventListener('submit', (event) => {
          event.preventDefault();
          const q = input.value.trim().toLowerCase();
          const hit = q && sites.find(([name, hash]) => name.toLowerCase().includes(q) || (hash && hash.includes(q.replace(/^.*\//, '')) && q.includes('viudira')) || (!hash && q.includes('viudira')));
          if (hit) go(hit[1]);
          else view.innerHTML = `<div class="mac-start is-error"><h2>Safari 浏览器打不开此网页</h2><p>找不到“${escapeHtml(input.value)}”。这台模拟的 Mac 没有连接互联网。</p></div>`;
          input.blur();
        });
        el.addEventListener('click', (event) => {
          const act = event.target.closest('[data-web]')?.dataset.web;
          const frame = $('iframe', view);
          if (act === 'home') start();
          if (act === 'reload') frame?.contentWindow.location.reload();
          if (act === 'back') { if (frame) start(); }
        });
        start();
      },
    },

    messages: {
      size: [820, 540], min: [560, 360],
      view: () => shell(`<div class="mac-people" data-people></div>`, `<b data-title></b><span class="mac-gap"></span>${group(button('info', '详细信息'))}`, `<div class="mac-chat" data-chat></div><form class="mac-compose os-glass"><input type="text" placeholder="iMessage 信息" aria-label="输入信息" autocomplete="off" /><button type="submit" aria-label="发送">${symbol('send', 14)}</button></form>`, 'is-chat'),
      bind(win) { bindChat(win.el, $, win); },
    },

    photos: {
      size: [940, 600], min: [560, 360],
      view: () => shell(`<small>图库</small>${sideItem('photo', '全部照片', 'data-album="all"', '#0a84ff', true)}${sideItem('heart', '个人收藏', 'data-album="fav"', '#ff3b30')}<small>相簿</small>${sideItem('folder', '雾海之上', 'data-album="fog"', '#ff9500')}${sideItem('folder', '双星', 'data-album="worlds"', '#5e5ce6')}`, '<b data-title>全部照片</b><span class="mac-gap"></span><span class="mac-hint" data-count></span>', '<div class="mac-photos" data-photos></div><div class="mac-viewer" data-viewer hidden></div>', 'is-photos'),
      bind(win, options) {
        const { el } = win;
        const grid = $('[data-photos]', el);
        const viewer = $('[data-viewer]', el);
        const albums = { all: ['全部照片', () => true], fav: ['个人收藏', (p) => ['photo-1', 'photo-5', 'world-uinxed'].includes(p.id)], fog: ['雾海之上', (p) => p.id.startsWith('photo')], worlds: ['双星', (p) => p.id.startsWith('world')] };
        const show = (id) => {
          const [title, test] = albums[id];
          const list = photos.filter(test);
          $('[data-title]', el).textContent = title;
          $('[data-count]', el).textContent = `${list.length} 张照片`;
          $$('[data-album]', el).forEach((b) => b.classList.toggle('is-active', b.dataset.album === id));
          grid.innerHTML = list.map((p) => `<button type="button" data-photo="${p.id}"><img src="${picture(p.id)}" alt="${p.title}" loading="lazy" draggable="false" /></button>`).join('');
          viewer.hidden = true;
        };
        const zoom = (id, back) => {
          const thumb = $(`[data-photo="${id}"]`, grid);
          const a = thumb.getBoundingClientRect();
          const b = grid.parentElement.getBoundingClientRect();
          const small = { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})`, borderRadius: '30px' };
          const p = photos.find((x) => x.id === id);
          if (!back) { viewer.innerHTML = `<img src="${picture(id)}" alt="${p.title}" /><p><b>${p.title}</b>${p.place} · ${p.date}</p>`; viewer.hidden = false; }
          const run = animate($('img', viewer), back ? [{ transform: 'none' }, small] : [small, { transform: 'none' }], { response: 0.4, damping: back ? 1 : 0.86 });
          animate(viewer, [{ backgroundColor: back ? 'var(--mac-content)' : 'transparent' }, { backgroundColor: back ? 'transparent' : 'var(--mac-content)' }], { duration: 220, easing: 'linear' });
          if (back) run.finished.then(() => { viewer.hidden = true; }, () => {});
          viewer.dataset.photo = id;
        };
        grid.addEventListener('click', (event) => { const id = event.target.closest('[data-photo]')?.dataset.photo; if (id) zoom(id); });
        viewer.addEventListener('click', () => zoom(viewer.dataset.photo, true));
        el.addEventListener('click', (event) => { const id = event.target.closest('[data-album]')?.dataset.album; if (id) show(id); });
        show('all');
        win.zoom = (id) => { show('all'); requestAnimationFrame(() => zoom(id)); };
        if (options.photo) setTimeout(() => win.zoom(options.photo), 260);
      },
      update(win, options) { if (options.photo) win.zoom(options.photo); },
    },

    calendar: {
      size: [900, 600], min: [620, 420],
      view: () => shell('', `<b class="mac-calendar__title" data-title></b><span class="mac-gap"></span>${group(button('back', '上个月', 'data-shift="-1"'), button('forward', '下个月', 'data-shift="1"'))}<button class="mac-pill os-glass" type="button" data-shift="0">今天</button>`, '<div class="mac-calendar" data-grid></div>'),
      bind(win) {
        const { el } = win;
        const now = new Date();
        let offset = 0;
        const paint = () => {
          const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
          $('[data-title]', el).innerHTML = `${first.getMonth() + 1}月 <span>${first.getFullYear()}年</span>`;
          $('[data-grid]', el).innerHTML = weekdays.map((d) => `<small>周${d}</small>`).join('') + monthCells(first.getFullYear(), first.getMonth()).map((c) => {
            const list = events.filter((e) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + e.offset).toDateString() === c.date.toDateString());
            return `<div class="${c.inside ? '' : 'is-out'}${c.today ? ' is-today' : ''}"><b>${c.day}</b>${list.map((e) => `<p style="--c:${e.color}"><span>${e.title}</span>${e.time}</p>`).join('')}</div>`;
          }).join('');
        };
        el.addEventListener('click', (event) => { const s = event.target.closest('[data-shift]')?.dataset.shift; if (s === undefined) return; offset = s === '0' ? 0 : offset + Number(s); paint(); });
        paint();
      },
    },

    notes: {
      size: [820, 520], min: [560, 340],
      view: () => shell('<div class="mac-notes" data-notes></div>', `<span class="mac-gap"></span>${group(button('compose', '新建备忘录', 'data-note-new'), button('trash', '删除', 'data-note-del'))}`, '<div class="mac-paper"><time data-note-date></time><textarea data-note aria-label="备忘录正文" spellcheck="false"></textarea></div>'),
      bind(win) { bindNotes(win.el, $); },
    },

    music: {
      size: [880, 560], min: [600, 400],
      view: () => shell(`<small>资料库</small>${sideItem('clock', '最近添加', 'data-lib="recent"', '#ff2d55', true)}${sideItem('person', '艺人', 'data-lib="artist"', '#ff2d55')}${sideItem('list', '歌曲', 'data-lib="songs"', '#ff2d55')}`, '<b>最近添加</b><span class="mac-gap"></span>', `<div class="mac-albums">${['雾海之上', '双星'].map((album) => { const list = tracks.filter((t) => t.album === album); return `<section><img src="${picture(list[0].art)}" alt="" /><div><h3>${album}</h3><p>Viudira Ensemble · 2026</p>${list.map((t) => `<button type="button" data-track="${tracks.indexOf(t)}"><i></i><span>${t.title}</span><small>${timeText(t.length)}</small></button>`).join('')}</div></section>`; }).join('')}</div><footer class="mac-player os-glass" data-player></footer>`, 'is-music'),
      bind(win) {
        const { el } = win;
        const host = $('[data-player]', el);
        host.innerHTML = `<span><button type="button" data-music="previous" aria-label="上一首">${symbol('previous', 15)}</button><button type="button" data-music="toggle" aria-label="播放或暂停"></button><button type="button" data-music="next" aria-label="下一首">${symbol('next', 15)}</button></span><img alt="" /><div><b></b><small></small><i><u></u></i></div>`;
        const bar = $('u', host);
        const sync = (s) => {
          $('[data-music="toggle"]', host).innerHTML = symbol(s.playing ? 'pause' : 'play', 20);
          $('img', host).src = picture(s.track.art);
          $('b', host).textContent = s.track.title;
          $('small', host).textContent = `${s.track.artist} — ${s.track.album}`;
          $$('[data-track]', el).forEach((b) => b.classList.toggle('is-playing', Number(b.dataset.track) === s.index && s.playing));
          bar.style.transform = `scaleX(${s.position / s.track.length})`;
        };
        const stop = player.subscribe(sync);
        const timer = setInterval(() => { const s = player.state; if (s.playing) bar.style.transform = `scaleX(${s.position / s.track.length})`; }, 500);
        win.cleanup.push(stop, () => clearInterval(timer));
        $('i', host).addEventListener('click', (event) => { const r = $('i', host).getBoundingClientRect(); player.seek(((event.clientX - r.left) / r.width) * player.state.track.length); });
        el.addEventListener('click', (event) => { const t = event.target.closest('[data-track]'); if (t) player.play(Number(t.dataset.track)); });
      },
    },

    terminal: {
      size: [720, 440], min: [420, 260],
      view: () => shell('', '<b>viudira — zsh</b>', '<div class="mac-term" data-term><div data-out></div><form><label><span data-prompt></span><input type="text" aria-label="终端输入" autocomplete="off" autocapitalize="off" spellcheck="false" /></label></form></div>', 'is-term'),
      bind(win) { bindTerminal(win.el); },
    },

    calculator: {
      size: [248, 372], fixed: true,
      view: () => `<div class="mac-main is-calc"><header class="mac-bar has-lights" data-drag></header><output data-out>0</output><div class="mac-keys">${['AC', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '='].map((k) => `<button type="button" data-key="${k}" class="${'÷×−+='.includes(k) ? 'is-op' : ['AC', '±', '%'].includes(k) ? 'is-fn' : ''}${k === '0' ? ' is-wide' : ''}">${k}</button>`).join('')}</div></div>`,
      bind(win) {
        const calc = createCalculator((text) => { $('[data-out]', win.el).textContent = text; $('[data-out]', win.el).style.fontSize = text.length > 9 ? `${Math.max(20, 44 - (text.length - 9) * 3)}px` : ''; });
        win.el.addEventListener('click', (event) => { const k = event.target.closest('[data-key]')?.dataset.key; if (k) calc(k); });
        win.key = (event) => {
          const k = { Enter: '=', '*': '×', '/': '÷', '-': '−', Backspace: 'AC', c: 'AC' }[event.key] || event.key;
          const b = $(`[data-key="${CSS.escape(k)}"]`, win.el);
          if (!b) return false;
          b.click();
          b.classList.add('is-down');
          setTimeout(() => b.classList.remove('is-down'), 110);
          return true;
        };
      },
    },

    settings: {
      size: [780, 560], min: [620, 380],
      view: () => shell(`<div class="mac-me"><i>V</i><span><b>viudira</b><small>ViudiraTech 账户</small></span></div>${Object.entries(SETTINGS).map(([id, s]) => sideItem(s.icon, s.label, `data-section="${id}"`, s.color)).join('')}`, '<b data-title></b>', '<div class="mac-prefs" data-prefs></div>', 'is-prefs'),
      bind(win, options) {
        const { el } = win;
        const host = $('[data-prefs]', el);
        win.show = (id) => {
          destroyLiquidGlassWithin(host);
          $('[data-title]', el).textContent = SETTINGS[id].label;
          $$('[data-section]', el).forEach((b) => b.classList.toggle('is-active', b.dataset.section === id));
          host.innerHTML = SETTINGS[id].view();
          host.scrollTop = 0;
          mount(host);
        };
        el.addEventListener('click', (event) => {
          const section = event.target.closest('[data-section]')?.dataset.section;
          if (section) win.show(section);
          const mode = event.target.closest('[data-appearance-pick]')?.dataset.appearancePick;
          if (mode) appearance(mode);
          const wall = event.target.closest('[data-wall-pick]')?.dataset.wallPick;
          if (wall) { wallpaper(wall); $$('[data-wall-pick]', el).forEach((b) => b.classList.toggle('is-on', b.dataset.wallPick === wall)); }
          const accent = event.target.closest('[data-accent]')?.dataset.accent;
          if (accent) { prefs.accent = Number(accent); root.style.setProperty('--mac-accent', ACCENTS[prefs.accent]); $$('[data-accent]', el).forEach((b) => b.classList.toggle('is-on', b.dataset.accent === accent)); }
        });
        el.addEventListener('liquidslider:input', (event) => {
          const key = event.target.closest('[data-setting-slider]')?.dataset.settingSlider;
          const value = Number(event.detail?.value);
          ({ glass: () => glassLevel(value), dockSize: () => { prefs.dockSize = value; layoutDock(); }, brightness: () => brightness(value), volume: () => player.setVolume(value / 100) })[key]?.();
        });
        el.addEventListener('liquidtoggle:change', (event) => {
          const key = event.target.closest('[data-setting-toggle]')?.dataset.settingToggle;
          const on = Boolean(event.detail?.checked);
          ({
            magnify: () => { prefs.magnify = on; }, autohide: () => autohide(on),
            motion: () => { setReducedMotion(on); root.classList.toggle('is-still', on); },
            opaque: () => root.classList.toggle('is-opaque', on), contrast: () => root.classList.toggle('is-contrast', on),
          })[key]?.();
          if (key in toggles) { toggles[key] = on; if (key === 'wifi') $('[data-status="wifi"]').classList.toggle('is-off', !on); }
        });
        win.show(options.section || 'appearance');
      },
      update(win, options) { if (options.section) win.show(options.section); },
    },

    about: {
      size: [300, 440], fixed: true,
      view: () => `<div class="mac-main is-about"><header class="mac-bar has-lights" data-drag></header><i>${symbol('logo', 74)}</i><h2>Viudira Mac</h2><p>模拟器，2026 年</p><dl><dt>芯片</dt><dd>${navigator.hardwareConcurrency || 8} 个逻辑核心</dd><dt>显示器</dt><dd>${window.screen.width} × ${window.screen.height}</dd><dt>启动磁盘</dt><dd>这个标签页</dd><dt>macOS</dt><dd>模拟的 27</dd></dl><small>界面由 ViudiraTech 手工重绘。<br />与 Apple Inc. 没有关联。</small></div>`,
    },
  };

  const row = (label, control, hint = '') => `<div class="mac-pref"><span>${label}${hint ? `<small>${hint}</small>` : ''}</span>${control}</div>`;
  const SETTINGS = {
    wifi: { label: '无线局域网', icon: 'wifi', color: '#0a84ff', view: () => `<section>${row('无线局域网', macToggle({ checked: toggles.wifi, ariaLabel: '无线局域网', setting: 'wifi' }))}</section><h4>已知网络</h4><section>${row('Viudira 5G', `<em>已连接</em>${symbol('lock', 13)}${symbol('wifi', 12)}`)}${row('Lab', `${symbol('lock', 13)}${symbol('wifi', 12)}`)}</section>` },
    bluetooth: { label: '蓝牙', icon: 'bluetooth', color: '#0a84ff', view: () => `<section>${row('蓝牙', macToggle({ checked: toggles.bluetooth, ariaLabel: '蓝牙', setting: 'bluetooth' }))}</section><h4>我的设备</h4><section>${row('机械键盘', '<em>已连接</em>')}${row('触控板', '<em>已连接</em>')}</section>` },
    appearance: { label: '外观', icon: 'appearance', color: '#1c1c1e', view: () => `<section><div class="mac-looks">${[['light', '浅色'], ['dark', '深色']].map(([id, label]) => `<button type="button" data-appearance-pick="${id}" class="is-${id}${root.dataset.appearance === id ? ' is-on' : ''}"><i style="background-image:url(${picture(WALLPAPERS[prefs.wallpaper][id])})"><u></u></i>${label}</button>`).join('')}</div>${row('强调色', `<div class="mac-accents">${ACCENTS.map((c, i) => `<button type="button" data-accent="${i}" class="${i === prefs.accent ? 'is-on' : ''}" style="--c:${c}" aria-label="强调色 ${i + 1}"></button>`).join('')}</div>`)}</section><h4>Liquid Glass</h4><section>${row('透明度', `<div class="mac-range"><small>通透</small>${macSlider({ value: prefs.glass, ariaLabel: 'Liquid Glass 透明度', setting: 'glass' })}<small>着色</small></div>`, '菜单、面板与边栏会随之变化')}</section>` },
    wallpaper: { label: '墙纸', icon: 'photo', color: '#32ade6', view: () => `<section><div class="mac-walls">${Object.entries(WALLPAPERS).map(([id, w]) => `<button type="button" data-wall-pick="${id}" class="${prefs.wallpaper === id ? 'is-on' : ''}"><img src="${picture(w[root.dataset.appearance])}" alt="" />${w.label}</button>`).join('')}</div></section>` },
    dock: { label: '桌面与程序坞', icon: 'dock', color: '#1c1c1e', view: () => `<section>${row('大小', `<div class="mac-range">${macSlider({ value: prefs.dockSize, min: 38, max: 72, ariaLabel: '程序坞大小', setting: 'dockSize' })}</div>`)}${row('放大', macToggle({ checked: prefs.magnify, ariaLabel: '放大', setting: 'magnify' }))}${row('自动隐藏和显示程序坞', macToggle({ checked: prefs.autohide, ariaLabel: '自动隐藏程序坞', setting: 'autohide' }))}</section>` },
    display: { label: '显示器', icon: 'sun', color: '#0a84ff', view: () => `<section>${row('亮度', `<div class="mac-range">${macSlider({ value: prefs.brightness, min: 20, ariaLabel: '亮度', setting: 'brightness' })}</div>`)}${row('分辨率', `<em>${root.clientWidth} × ${root.clientHeight}</em>`)}</section>` },
    sound: { label: '声音', icon: 'speaker', color: '#ff2d55', view: () => `<section>${row('输出音量', `<div class="mac-range">${macSlider({ value: Math.round(player.state.volume * 100), ariaLabel: '输出音量', setting: 'volume' })}</div>`)}</section>` },
    access: { label: '辅助功能', icon: 'person', color: '#0a84ff', view: () => `<section>${row('减弱动态效果', macToggle({ checked: root.classList.contains('is-still'), ariaLabel: '减弱动态效果', setting: 'motion' }))}${row('降低透明度', macToggle({ checked: root.classList.contains('is-opaque'), ariaLabel: '降低透明度', setting: 'opaque' }))}${row('增强对比度', macToggle({ checked: root.classList.contains('is-contrast'), ariaLabel: '增强对比度', setting: 'contrast' }))}</section>` },
  };

  function bindTerminal(el) {
    const out = $('[data-out]', el);
    const input = $('input', el);
    const term = $('[data-term]', el);
    const history = [];
    let at = 0;
    let path = [];
    const prompt = () => `<i>viudira@mac</i> <b>${path.length ? path[path.length - 1] : '~'}</b> %`;
    const print = (html) => { const line = document.createElement('div'); line.innerHTML = html; out.append(line); };
    const here = () => nodeAt(path);
    const find = (name = '') => name.split('/').filter((s) => s && s !== '.' && s !== '~').reduce((node, part) => node?.children?.find((c) => c.name.toLowerCase() === part.toLowerCase()), here());
    const bar = (value) => `${'█'.repeat(Math.round(value / 5))}${'░'.repeat(20 - Math.round(value / 5))}`;
    const boot = ['Limine 引导完成', '页表就绪', '中断控制器就绪', '调度器启动', '挂载根文件系统', '执行 /sbin/init'];
    const commands = {
      help: () => '文件　 ls  cd  pwd  cat  tree  open\n系统　 uname  date  whoami  neofetch  history  clear  exit\n内核　 strictabi  boot',
      ls: ([name]) => { const node = name ? find(name) : here(); return node ? (node.children ? node.children.map((c) => (c.children ? `<b>${c.name}</b>` : escapeHtml(c.name))).join('　') : escapeHtml(node.name)) : `ls: ${escapeHtml(name)}: No such file or directory`; },
      cd: ([name]) => { if (!name || name === '~') { path = []; return ''; } if (name === '..') { path = path.slice(0, -1); return ''; } const node = find(name); if (!node?.children) return `cd: no such file or directory: ${escapeHtml(name)}`; const parts = name.split('/').filter((s) => s && s !== '.'); path = [...path, ...parts.map((p, i) => find(parts.slice(0, i + 1).join('/')).name)]; return ''; },
      pwd: () => ['/Users/viudira', ...path].join('/'),
      cat: ([name]) => { const node = name && find(name); return node?.text ? escapeHtml(node.text) : `cat: ${escapeHtml(name || '')}: ${node?.children ? 'Is a directory' : node ? '二进制文件，试试 open' : 'No such file or directory'}`; },
      tree: () => { const rows = ['.']; const step = (node, pre) => node.children?.forEach((c, i, l) => { const last = i === l.length - 1; rows.push(`${pre}${last ? '└── ' : '├── '}${c.children ? `<b>${c.name}</b>` : escapeHtml(c.name)}`); step(c, pre + (last ? '    ' : '│   ')); }); step(here(), ''); return rows.join('\n'); },
      open: ([name]) => { const node = name && find(name); if (node) { if (node.children) open('finder', { path: [...path, node.name] }); else quickLook(node); return ''; } const id = Object.keys(APPS).find((k) => k === (name || '').toLowerCase()); if (id) { launch(id); return ''; } return `用法：open &lt;文件或 App&gt;，例如 open music`; },
      uname: () => 'Darwin mac 27.0.0 (simulated) wasm32',
      whoami: () => 'viudira',
      date: () => new Date().toString(),
      history: () => history.map((h, i) => `${String(i + 1).padStart(4)}  ${escapeHtml(h)}`).join('\n'),
      neofetch: () => `<pre class="mac-fetch"><i>██╗   ██╗\n██║   ██║\n██║   ██║\n╚██╗ ██╔╝\n ╚████╔╝ \n  ╚═══╝  </i><span><b>viudira</b>@<b>mac</b>\n-----------\n<b>OS</b>      macOS 27（模拟）\n<b>Host</b>    ViudiraTech/web\n<b>Shell</b>   zsh\n<b>CPU</b>     ${navigator.hardwareConcurrency || 8} 核\n<b>Theme</b>   ${root.dataset.appearance === 'dark' ? '深色' : '浅色'}</span></pre>`,
      strictabi: () => `${BENCHMARK.suite}　${BENCHMARK.date}　${BENCHMARK.tests} 项测试\n${BENCHMARK.targets.map((t) => `${t.name.padEnd(14)} ${bar(t.index)} ${t.index.toFixed(2)}`).join('\n')}`,
      boot: () => { boot.forEach((line, i) => setTimeout(() => { print(`[<u> OK </u>] ${line}`); term.scrollTop = term.scrollHeight; }, 180 * (i + 1))); return '演示：Uinxed-Kernel 的启动顺序'; },
      echo: (args) => escapeHtml(args.join(' ')),
      sudo: () => 'viudira 不在 sudoers 文件中。此事不会被报告。',
      exit: () => { const win = wins.get('terminal'); if (win) close(win); return ''; },
    };
    print(`上次登录：${dateText()} ${clockText()}　输入 help 查看命令`);
    const refresh = () => { $('[data-prompt]', el).innerHTML = prompt(); term.scrollTop = term.scrollHeight; };
    $('form', el).addEventListener('submit', (event) => {
      event.preventDefault();
      const raw = input.value.trim();
      print(`${prompt()} ${escapeHtml(raw)}`);
      input.value = '';
      if (raw) {
        history.push(raw);
        at = history.length;
        const [name, ...args] = raw.split(/\s+/);
        if (name === 'clear') out.innerHTML = '';
        else { const text = commands[name] ? commands[name](args) : `zsh: command not found: ${escapeHtml(name)}`; if (text) print(text); }
      }
      refresh();
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); at = clamp(at + (event.key === 'ArrowUp' ? -1 : 1), 0, history.length); input.value = history[at] || ''; }
      if (event.key === 'Tab') { event.preventDefault(); const parts = input.value.split(/\s+/); const last = parts.pop(); const hit = [...(parts.length ? here().children.map((c) => c.name) : Object.keys(commands))].find((n) => n.toLowerCase().startsWith(last.toLowerCase())); if (hit) input.value = [...parts, hit].join(' '); }
    });
    term.addEventListener('click', () => { if (!getSelection().toString()) input.focus(); });
    refresh();
    setTimeout(() => input.focus(), 60);
  }

  /* Global wiring ---------------------------------------------------------- */
  root.addEventListener('pointerdown', (event) => {
    if (panel && !panel.element.contains(event.target) && !event.target.closest('[data-status],[data-dock-app="apps"]')) closePanel();
    if (mission && !event.target.closest('.mac-window,.mac-dock,.mac-menubar')) setMission(false);
  }, true);
  root.addEventListener('click', (event) => {
    const status = event.target.closest('[data-status]')?.dataset.status;
    if (status) ({ control: controlCenter, spotlight, notifications, wifi: () => open('settings', { section: 'wifi' }) })[status]?.();
    const music = event.target.closest('[data-music]')?.dataset.music;
    if (music) player[music]();
  });
  document.addEventListener('keydown', (event) => {
    const el = $('[data-cover]');
    if (!el.hidden) { if (!el.classList.contains('is-boot')) lift(); event.preventDefault(); return; }
    const typing = event.target.matches?.('input,textarea');
    const mod = event.metaKey || event.ctrlKey;
    const win = front();
    if ((mod && event.code === 'Space') || (mod && event.key.toLowerCase() === 'k')) { event.preventDefault(); spotlight(); return; }
    if (event.key === 'F3' || (event.ctrlKey && event.key === 'ArrowUp')) { event.preventDefault(); setMission(!mission); return; }
    if (event.key === 'Escape') { if (mission) setMission(false); else closePanel(); return; }
    if (mod && event.key.toLowerCase() === 'm' && win) { event.preventDefault(); minimize(win); return; }
    if (mod && event.key.toLowerCase() === 'w' && win) { event.preventDefault(); close(win); return; }
    if (!typing && !mod && !panel && win?.key?.(event)) event.preventDefault();
  }, { signal });
  window.addEventListener('resize', perFrame(() => {
    layoutDock();
    paintWidgets();
    wins.forEach((win) => {
      if (win.tiled) win.rect = zone(win.tiled);
      else win.rect = { ...win.rect, x: clamp(win.rect.x, 80 - win.rect.w, root.clientWidth - 80), y: clamp(win.rect.y, MENU_H, root.clientHeight - 60) };
      place(win);
    });
  }), { signal });

  const hands = Object.fromEntries($$('[data-hand]').map((el) => [el.dataset.hand, el]));
  let minute = -1;
  const tick = () => {
    if (!root.isConnected) { life.abort(); clearInterval(timer); player.stop(); setReducedMotion(false); return; }
    const now = dreamDate(dream);
    if (now.getMinutes() === minute) return;
    minute = now.getMinutes();
    $('[data-clock]').textContent = `${dateText(now).replace('星期', '周')} ${clockText(now)}`;
    const sec = now.getSeconds();
    hands.h.style.transform = `rotate(${(now.getHours() % 12) * 30 + minute / 2}deg)`;
    hands.m.style.transform = `rotate(${minute * 6}deg)`;
    if (dream < 3 || !hands.s.style.getPropertyValue('--from')) hands.s.style.setProperty('--from', `${sec * 6}deg`);
  };
  const timer = setInterval(tick, 1000);
  tick();

  requestAnimationFrame(() => {
    root.classList.add('is-ready');
    open('finder');
    startDream(root, { depth: dream, signal, browse: () => open('safari') });
    if (dream > 1) return;
    setTimeout(() => { if (root.isConnected) banner('欢迎使用 macOS 27 模拟器', '把窗口拖到屏幕边缘试试平铺。F3 打开调度中心。', 'finder', () => open('messages')); }, 1500);
  });
}

/* App helpers -------------------------------------------------------------- */
function iconOf(node) {
  if (node.app) return appIconUrl(node.app);
  if (node.image) return picture(node.image);
  return node.children ? fileIconUrl('folder') : fileIconUrl('sheet', (node.ext || 'TXT').slice(0, 4));
}

function bindChat(el, $) {
  let current = conversations[0];
  const people = $('[data-people]', el);
  const chat = $('[data-chat]', el);
  const input = $('.mac-compose input', el);
  const bubble = ([side, text], last) => `<p class="is-${side}${last ? ' has-tail' : ''}">${escapeHtml(text)}</p>`;
  const paint = () => {
    $('[data-title]', el).textContent = current.name;
    people.innerHTML = conversations.map((c) => `<button type="button" data-person="${c.id}" class="${c === current ? 'is-active' : ''}"><i style="background:linear-gradient(${c.color})">${c.name[0]}</i><span><b>${c.name}</b><small>${escapeHtml(c.messages[c.messages.length - 1][1])}</small></span><time>${c.time}</time></button>`).join('');
    chat.innerHTML = `<time>今天 ${clockText()}</time>${current.messages.map((m, i, list) => bubble(m, list[i + 1]?.[0] !== m[0])).join('')}`;
    chat.scrollTop = chat.scrollHeight;
  };
  const push = (side, text) => {
    current.messages.push([side, text]);
    paint();
    animate(chat.lastElementChild, [{ transform: side === 'out' ? 'translateY(34px) scale(.8)' : 'scale(.7)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { response: 0.36, damping: 0.74 });
  };
  people.addEventListener('click', (event) => { const id = event.target.closest('[data-person]')?.dataset.person; if (id) { current = conversations.find((c) => c.id === id); paint(); } });
  $('.mac-compose', el).addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    push('out', text);
    const to = current;
    to.turn = to.turn || 0;
    setTimeout(() => { if (current !== to || !chat.isConnected) return; chat.insertAdjacentHTML('beforeend', '<p class="is-in is-typing"><i></i><i></i><i></i></p>'); chat.scrollTop = chat.scrollHeight; }, 600);
    setTimeout(() => { if (!chat.isConnected) return; const reply = to.replies[to.turn % to.replies.length]; to.turn += 1; if (current === to) push('in', reply); else { to.messages.push(['in', reply]); paint(); } }, 1900);
  });
  paint();
}

function bindNotes(el, $) {
  const list = noteStore.load();
  let current = list[0];
  const area = $('[data-note]', el);
  const host = $('[data-notes]', el);
  const save = () => noteStore.save(list);
  const items = () => { host.innerHTML = list.map((n, i) => `<button type="button" data-n="${i}" class="${n === current ? 'is-active' : ''}"><b>${escapeHtml(n.title || '新备忘录')}</b><small>${n.date}　${escapeHtml((n.body || '无附加文本').split('\n')[0].slice(0, 22))}</small></button>`).join(''); };
  const paint = () => { items(); area.value = current ? `${current.title}\n${current.body}` : ''; $('[data-note-date]', el).textContent = current?.date || ''; };
  area.addEventListener('input', () => { if (!current) return; const [title, ...rest] = area.value.split('\n'); current.title = title; current.body = rest.join('\n'); current.date = `今天 ${clockText()}`; save(); items(); });
  el.addEventListener('click', (event) => {
    const n = event.target.closest('[data-n]')?.dataset.n;
    if (n !== undefined) { current = list[n]; paint(); }
    if (event.target.closest('[data-note-new]')) { current = { id: String(Date.now()), title: '', body: '', date: `今天 ${clockText()}` }; list.unshift(current); save(); paint(); area.focus(); }
    if (event.target.closest('[data-note-del]') && current) { list.splice(list.indexOf(current), 1); current = list[0]; save(); paint(); }
  });
  paint();
}
