import { icons } from '../utils/icons.js';
import { ORG } from '../data/organization.js';
import { siteAction } from './site-action.js';
import { routeHref } from '../router/routes.js';

// Homepage first screen: the two flagship kernels as a living scene (the
// particle stream leaves SpaceOS-9's ring and flows into the Uinxed crystal),
// then the community's own introduction.
export function hero() {
  return `
    <section class="hero hero--stage" id="top">
      <div class="sa-hero sa-hero--duo" data-home-stage aria-label="Uinxed-Kernel 与 SpaceOS-9">
        <canvas class="sa-hero__art" data-home-art aria-hidden="true"></canvas>
        <p class="sa-hero__title sa-hero__title--links">
          <a class="sa-hero__left" href="${routeHref('uinxed-kernel')}" data-spa-route="uinxed-kernel">Uinxed</a>
          <a class="sa-hero__right" href="${routeHref('spaceos-9')}" data-spa-route="spaceos-9">SpaceOS-9</a>
        </p>
      </div>
      <div class="container">
        <div class="hero-intro reveal">
          <p class="kicker">独立开源技术社区 · 由学生发起</p>
          <h1 class="hero__title">我们不只是使用系统，<br />我们亲手构建它们。</h1>
          <p class="hero-lead">${ORG.summary}</p>
          <div class="button-row">
            ${siteAction({ label: `认识我们 ${icons.arrow(16)}`, href: '#/about', variant: 'primary' })}
            ${siteAction({ label: `${icons.github(17)} GitHub`, href: ORG.github, external: true })}
          </div>
        </div>
      </div>
    </section>`;
}
