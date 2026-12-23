import { phrases } from '../utils/phrases.js';
import { icons } from '../utils/icons.js';
import { ORG, LAYERS, KERNEL_STEPS } from '../data/organization.js';
import { BENCHMARK } from '../data/benchmarks.js';
import { STAGES, VOICES, getLaunchOptions } from '../home/options.js';
import { siteAction } from './site-action.js';
import { projectLink } from './home-sections.js';

// Homepage opening. The picture is pinned while the copy steps scroll past;
// src/home/stage.js drives it. All copy is plain HTML, so the page reads the
// same without WebGL or motion.
const STEPS = { strata: LAYERS, duo: KERNEL_STEPS, field: [] };

export function hero() {
  const { stage, voice } = getLaunchOptions();
  const { align } = STAGES[stage];
  const { title, deck, stacked } = VOICES[voice];
  const steps = STEPS[stage];
  return `
    <section class="stage stage--${stage} stage--${align}" id="top" data-home-stage data-stage="${stage}" style="--steps:${steps.length}">
      <div class="stage__pin">
        <canvas class="stage__art" data-home-art aria-hidden="true"></canvas>
        <div class="stage__title" data-stage-title>
          <p class="stage__date">${BENCHMARK.date}</p>
          <h1${stacked ? ' class="is-stacked"' : ''}>${title.map((part) => `<span>${part}</span>`).join('')}</h1>
          <p class="stage__deck">${phrases(deck)}</p>
          <div class="button-row">
            ${siteAction({ label: '了解两款内核', href: '#/projects/uinxed-kernel', variant: 'primary' })}
            ${siteAction({ label: `${icons.github(17)} 在 GitHub 上查看`, href: ORG.github, external: true })}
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
        <nav class="stage__rail" data-stage-rail aria-label="${stage === 'strata' ? '系统栈的层' : '两款内核'}">
          ${steps.map((step, i) => `<button type="button" data-stage-jump="${i + 1}">${step.label}</button>`).join('')}
        </nav>` : ''}
      </div>
    </section>`;
}
