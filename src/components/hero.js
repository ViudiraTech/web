import { phrases } from '../utils/phrases.js';
import { icons } from '../utils/icons.js';
import { ORG } from '../data/organization.js';
import { OPENINGS } from '../home/openings.js';
import { siteAction } from './site-action.js';
import { projectLink } from './home-sections.js';

// A full-screen opening. The picture is pinned while the copy steps scroll
// past; src/home/stage.js drives it. All copy is plain HTML, so the page reads
// the same without WebGL or motion.
export function hero(name = 'home') {
  const { scene, align, tone, date, title, stacked, deck, action, steps, railLabel } = OPENINGS[name];
  return `
    <section class="stage stage--${scene} stage--${align}" id="top" data-stage="${scene}" data-tone="${tone}" style="--steps:${steps.length}">
      <div class="stage__pin">
        <canvas class="stage__art" data-stage-art aria-hidden="true"></canvas>
        <div class="stage__title" data-stage-title>
          ${date ? `<p class="stage__date">${date}</p>` : ''}
          <h1${stacked ? ' class="is-stacked"' : ''}>${title.map((part) => `<span>${part}</span>`).join('')}</h1>
          <p class="stage__deck">${phrases(deck)}</p>
          <div class="button-row">
            ${siteAction({ label: action.label, href: action.href, attributes: action.jump ? `data-jump="${action.jump}"` : '', variant: 'primary' })}
            ${siteAction({ label: `${icons.github(17)} 在 GitHub 上查看`, href: ORG.github, external: true, scene: true })}
          </div>
        </div>
        ${steps.length ? `<div class="stage__steps">
          ${steps.map((step) => `<article class="stage__step" data-stage-step>
            <p class="stage__label">${step.label}</p>
            <h2>${step.title.split('|').map((part) => `<span>${part}</span>`).join('')}</h2>
            <p>${step.copy}</p>
            <p class="stage__links">${step.repos.map(projectLink).join('')}</p>
          </article>`).join('')}
        </div>
        <nav class="stage__rail" data-stage-rail aria-label="${railLabel}">
          ${steps.map((step, i) => `<button type="button" data-stage-jump="${i + 1}">${step.label}</button>`).join('')}
        </nav>` : ''}
      </div>
    </section>`;
}
