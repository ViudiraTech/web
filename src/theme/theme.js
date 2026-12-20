// Site colour theme: 跟随系统 / 浅色 / 深色.
// The preference is stored in localStorage; index.html applies it before the
// first paint (same logic as below) so there is no flash. "system" follows
// prefers-color-scheme live. html[data-theme] always holds the resolved theme.

const KEY = 'viudiratech:theme:v1';
export const THEME_PREFS = ['system', 'light', 'dark'];
const LABELS = { system: '跟随系统', light: '浅色', dark: '深色' };
const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function getThemePref() {
  try {
    const v = localStorage.getItem(KEY);
    return THEME_PREFS.includes(v) ? v : 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(pref = getThemePref()) {
  if (pref === 'light' || pref === 'dark') return pref;
  return mq?.matches ? 'dark' : 'light';
}

export function currentTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function applyTheme() {
  const pref = getThemePref();
  const theme = resolveTheme(pref);
  const root = document.documentElement;
  const changed = root.dataset.theme !== theme;
  root.dataset.theme = theme;
  root.dataset.themePref = pref;
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#ffffff');
  document.querySelectorAll('[data-theme-choice]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.themeChoice === pref)));
  if (changed) window.dispatchEvent(new CustomEvent('sitetheme:change', { detail: { theme, pref } }));
}

export function setThemePref(pref) {
  if (!THEME_PREFS.includes(pref)) return;
  try {
    localStorage.setItem(KEY, pref);
  } catch {}
  applyTheme();
}

let bound = false;
export function initTheme() {
  applyTheme();
  if (bound) return;
  bound = true;
  mq?.addEventListener?.('change', () => {
    if (getThemePref() === 'system') applyTheme();
  });
  document.addEventListener('click', (event) => {
    const b = event.target.closest?.('[data-theme-choice]');
    if (!b) return;
    event.preventDefault();
    setThemePref(b.dataset.themeChoice);
  });
}

const ICONS = {
  system:
    '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 14h5M8 11.5V14" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  light:
    '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 1v1.6M8 13.4V15M1 8h1.6M13.4 8H15M3.05 3.05l1.13 1.13M11.82 11.82l1.13 1.13M3.05 12.95l1.13-1.13M11.82 4.18l1.13-1.13" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  dark: '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 10.2A6 6 0 0 1 5.8 2.5a6 6 0 1 0 7.7 7.7Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
};

// Three-way pill: 跟随系统 / 浅色 / 深色.
export function themeSwitch({ className = '' } = {}) {
  const pref = getThemePref();
  return `<div class="theme-switch ${className}" role="radiogroup" aria-label="颜色主题">${THEME_PREFS.map(
    (p) => `<button type="button" role="radio" class="theme-switch__opt" data-theme-choice="${p}" aria-checked="${p === pref}" title="${LABELS[p]}" aria-label="${LABELS[p]}">${ICONS[p]}<span class="theme-switch__label">${LABELS[p]}</span></button>`,
  ).join('')}</div>`;
}
