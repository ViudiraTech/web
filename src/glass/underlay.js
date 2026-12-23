/*
 * Liquid Glass takes the palette of what is under it. The openings report
 * themselves (data-over-stage); this covers the dark pictures further down a
 * light page. One observer watches the line the bar's centre sits on, so
 * nothing runs while the page scrolls between them.
 */
export function mountUnderlay(root) {
  const scenes = [...(root?.querySelectorAll('[data-dark-scene]') || [])];
  const html = document.documentElement;
  if (!scenes.length || !('IntersectionObserver' in window)) return () => {};
  const under = new Set();
  let observer = null;
  const watch = () => {
    observer?.disconnect();
    under.clear();
    const bar = document.querySelector('.site-nav, .site-header')?.getBoundingClientRect();
    const line = Math.round(bar ? bar.top + bar.height / 2 : 40);
    observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) under[isIntersecting ? 'add' : 'delete'](target);
      if (under.size) html.dataset.under = 'dark'; else delete html.dataset.under;
    }, { rootMargin: `-${line}px 0px -${Math.max(0, window.innerHeight - line - 1)}px 0px` });
    scenes.forEach((scene) => observer.observe(scene));
  };
  watch();
  window.addEventListener('resize', watch);
  return () => {
    window.removeEventListener('resize', watch);
    observer?.disconnect();
    delete html.dataset.under;
  };
}
