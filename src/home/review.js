// Review builds only (npm run dev, or VITE_REVIEW=1 npm run build): a small bar
// that swaps the homepage opening and its headline. Never part of a normal
// production build: main.js imports it behind a build-time constant.
import { STAGES, VOICES, getLaunchOptions, setLaunchOptions } from './options.js';

const CSS = `
.review{position:fixed;left:50%;bottom:14px;z-index:200;display:flex;flex-wrap:wrap;justify-content:center;gap:6px 14px;max-width:calc(100vw - 20px);padding:8px 12px;border-radius:18px;transform:translateX(-50%);background:rgba(24,25,28,.92);color:#fff;font-size:13px;line-height:1.4;box-shadow:0 10px 40px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.14)}
.review[hidden]{display:none}
.review div{display:flex;align-items:center;gap:2px}
.review span{margin-right:6px;color:rgba(255,255,255,.6)}
.review button{min-height:32px;padding:0 11px;border:0;border-radius:999px;background:none;color:rgba(255,255,255,.8);font-size:13px;cursor:pointer}
.review button[aria-pressed=true]{background:#fff;color:#000}
.stage__rail{bottom:clamp(76px,11svh,96px)!important}
@media(max-width:760px){.review span{display:none}.review button{padding:0 9px;font-size:12px}.stage__rail{bottom:112px!important}.stage__step{bottom:170px!important}.stage--left .stage__title,.stage--center .stage__title{padding-bottom:128px!important}}`;

export function installReview() {
  const query = new URLSearchParams(location.search);
  setLaunchOptions({ stage: query.get('stage'), voice: query.get('voice') });
  if (query.has('bare')) return;
  const style = document.createElement('style');
  style.textContent = CSS;
  const bar = document.createElement('div');
  bar.className = 'review';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', '方案预览');
  const draw = () => {
    const now = getLaunchOptions();
    const row = (key, title, items) => `<div><span>${title}</span>${Object.entries(items)
      .map(([id, o]) => `<button type="button" data-k="${key}" data-v="${id}" aria-pressed="${now[key] === id}">${o.label}</button>`)
      .join('')}</div>`;
    bar.innerHTML = row('stage', '画面', STAGES) + row('voice', '标题', VOICES);
  };
  const sync = () => {
    bar.hidden = document.body.dataset.page !== 'home';
  };
  bar.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    setLaunchOptions({ [b.dataset.k]: b.dataset.v });
    draw();
  });
  draw();
  document.head.append(style);
  document.body.append(bar);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-page'] });
}
