// Static shells for the kernel detail routes and the homepage hero. The heavy
// renderer (charts, WebGL, data loading) lives in page.js / hero3d.js and is
// loaded on demand.
import './strictabi.css';

export const KERNEL_PAGES = {
  'uinxed-kernel': { repo: 'ViudiraTech/Uinxed-Kernel', mode: 'uinxed', layout: 'split', a: 'Uinxed', b: 'Kernel', label: 'Uinxed-Kernel' },
  'spaceos-9': { repo: 'ViudiraTech/SpaceOS-9', mode: 'spaceos', layout: 'astra', a: 'SpaceKernel', b: 'SpaceOS-9', label: 'SpaceOS-9' },
};

export function kernelPageForRepo(fullName) {
  return Object.keys(KERNEL_PAGES).find((id) => KERNEL_PAGES[id].repo === fullName) || null;
}

function heroTitle(cfg) {
  if (cfg.layout === 'astra') {
    return `<h1 class="sa-hero__title sa-hero__title--astra" id="sa-hero-title">
      <span class="sa-hero__kicker">${cfg.a}</span>
      <span class="sa-hero__big">${cfg.b}</span>
    </h1>`;
  }
  return `<h1 class="sa-hero__title" id="sa-hero-title">
      <span class="sa-hero__left">${cfg.a}</span>
      <span class="sa-visually-hidden"> </span>
      <span class="sa-hero__right">${cfg.b}</span>
    </h1>`;
}

export function kernelPage(id) {
  const cfg = KERNEL_PAGES[id];
  return `<div class="sa-page" data-sa-root data-kernel="${id}">
  <section class="sa-hero sa-hero--${cfg.mode}" aria-labelledby="sa-hero-title">
    <canvas class="sa-hero__art" id="hero-art" aria-hidden="true"></canvas>
    ${heroTitle(cfg)}
  </section>
  <div class="sa-layout">
    <aside class="sa-toc" aria-label="目录"><nav><ol id="sa-toc"></ol></nav></aside>
    <article class="sa-article" id="article">
      <p class="sa-loading" id="loading">正在加载 ${cfg.label} 的介绍与评测数据…</p>
    </article>
  </div>
  <div class="sa-tip" id="sa-tip" role="tooltip" hidden></div>
</div>`;
}

export function mountKernel(root, id) {
  let cleanup = null;
  let cancelled = false;
  import('./page.js').then((mod) => {
    if (!cancelled) cleanup = mod.mountKernel(root, id);
  });
  return () => {
    cancelled = true;
    cleanup?.();
  };
}

// Homepage stage: the dual-body scene. Returns a cleanup.
export function mountHomeStage(root) {
  const stage = root.querySelector('[data-home-stage]');
  const canvas = stage?.querySelector('[data-home-art]');
  if (!stage || !canvas) return () => {};
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.className = 'sa-hero__pause';
  stage.append(pause);
  let stop = null;
  let cancelled = false;
  import('./hero-start.js').then(({ startHero }) => {
    if (!cancelled) stop = startHero(canvas, stage, pause, 'duo');
  });
  return () => {
    cancelled = true;
    stop?.();
  };
}
