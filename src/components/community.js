import { icons } from '../utils/icons.js';
import { CONTRIBUTION_WAYS, STARTING_POINTS } from '../data/organization.js';
import { sectionHeading, displayName } from './home-sections.js';

const WORKFLOW = ['阅读 README', '提出 Issue', '讨论方案', '编写代码', '提交 Pull Request', 'Review 与合并'];

export function community() {
  return `<section class="section section--tight" id="community">
      <div class="container">
        ${sectionHeading({ title: '每一处改动，都有意义' })}
        <div class="way-grid">
          ${CONTRIBUTION_WAYS.map(([title, copy]) => `<article class="way-card reveal"><h3>${title}</h3><p>${copy}</p></article>`).join('')}
        </div>
      </div>
    </section>

    <section class="section section--tight">
      <div class="container">
        ${sectionHeading({ title: '从 Issue 到合并，全程公开', copy: '先阅读，再提问，再修改。讨论与 Review 都在 GitHub 上进行，你可以看到每一处改动是怎样被接受的。' })}
        <ol class="workflow reveal">
          ${WORKFLOW.map((step, index) => `<li><span>${String(index + 1).padStart(2, '0')}</span>${step}</li>`).join('')}
        </ol>
      </div>
    </section>

    <section class="section section--tight">
      <div class="container">
        ${sectionHeading({ title: '选择你的起点' })}
        <div class="start-list reveal">
          ${STARTING_POINTS.map(([interest, repo, copy]) => `<a class="start-item" href="https://github.com/ViudiraTech/${repo}" target="_blank" rel="noreferrer">
            <span class="start-item__interest">${interest}</span>
            <strong>${displayName(repo)}</strong>
            <p>${copy}</p>
            <span class="start-item__arrow" aria-hidden="true">${icons.arrowUpRight(17)}</span>
          </a>`).join('')}
        </div>
      </div>
    </section>`;
}
