import { icons } from '../utils/icons.js';
import { siteAction } from './site-action.js';

export function joinSection({
  title = '与我们一起构建',
  copy = '无需申请。选择一个感兴趣的仓库，从阅读代码、提交 Issue 或改进一处文档开始。',
} = {}) {
  return `<section class="section section--tight">
    <div class="container">
      <div class="cta-band reveal">
        <div class="cta-band__inner">
          <h2>${title}</h2>
          <p>${copy}</p>
        </div>
        <div class="button-row">
          ${siteAction({ label: `${icons.github(17)} 在 GitHub 上开始`, href: 'https://github.com/ViudiraTech', variant: 'primary', external: true })}
          ${siteAction({ label: `了解参与方式 ${icons.arrow(15)}`, href: '#/community' })}
        </div>
      </div>
    </div>
  </section>`;
}
