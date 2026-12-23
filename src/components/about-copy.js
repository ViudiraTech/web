import { icons } from '../utils/icons.js';
import { escapeHtml } from '../utils/html.js';
import { ORG, PRINCIPLES, STACK_LAYERS, MEMBERS, RECENT_NOTES } from '../data/organization.js';
import { sectionHeading, displayName, repoByName, orgStats } from './home-sections.js';

function story(repos, state) {
  return `<section class="section section--tight">
    <div class="container story">
      <div class="story__copy reveal">
        <p>${ORG.summary}</p>
        <p>我们从小的实验开始：DLL 模组加载器 ModLoader，以及一套基于 GPT-2 的模型训练工具。随后，工作逐渐深入到系统的底层。x86-64 内核 Uinxed-Kernel 实现了与 Linux 兼容的系统调用接口，已经可以启动 Alpine Linux 用户态。以 Rust 重新实现的 SpaceOS-9 正在扩展到 AArch64 与 RISC-V。系统编程语言 Uinx 面向内核、驱动与嵌入式软件，并自带裸机内核工程生成器。</p>
        <p>我们相信，理解系统最好的方式，是亲手实现它。这些项目大多仍处于实验阶段，README 会写明哪些部分仍在验证。我们邀请你阅读代码、提出问题，并参与修改。</p>
        <blockquote class="motto">“${ORG.motto}”</blockquote>
      </div>
      <aside class="story__aside reveal">
        ${orgStats(repos, state)}
      </aside>
    </div>
  </section>`;
}

function principles() {
  return `<section class="section section--tight">
    <div class="container">
      ${sectionHeading({ title: '我们的原则' })}
      <div class="principle-grid">
        ${PRINCIPLES.map(([title, copy]) => `<article class="principle reveal"><h3>${title}</h3><p>${copy}</p></article>`).join('')}
      </div>
    </div>
  </section>`;
}

function stack(repos) {
  return `<section class="section section--tight">
    <div class="container">
      ${sectionHeading({ title: '从固件到应用', copy: '机器上电后执行的第一条指令，用户每天打开的工具，以及二者之间的每一层。选择任意项目，前往它的仓库。' })}
      <div class="stack reveal" role="list">
        ${STACK_LAYERS.map((layer) => `<div class="stack__layer" role="listitem">
          <span class="stack__label">${layer.label}</span>
          <div class="stack__repos">${layer.repos.map((name) => {
            const repo = repoByName(repos, name);
            const stars = repo?.stars != null ? `<small>${icons.star(12)} ${repo.stars}</small>` : '';
            return `<a class="stack__repo" href="https://github.com/ViudiraTech/${name}" target="_blank" rel="noreferrer">${escapeHtml(displayName(name))}${stars}</a>`;
          }).join('')}</div>
        </div>`).join('')}
      </div>
    </div>
  </section>`;
}

function members() {
  return `<section class="section section--tight">
    <div class="container">
      ${sectionHeading({ title: '核心成员', copy: '这里列出组织的公开成员。更多贡献者记录在各仓库的提交历史与 CREDITS 中。' })}
      <div class="member-grid">
        ${MEMBERS.map(({ login }) => `<a class="member reveal" href="https://github.com/${login}" target="_blank" rel="noreferrer">
          <img src="https://github.com/${login}.png?size=96" alt="" width="48" height="48" loading="lazy" decoding="async" />
          <span><strong>${login}</strong><small>@${login}</small></span>
          <span class="member__arrow" aria-hidden="true">${icons.arrowUpRight(16)}</span>
        </a>`).join('')}
      </div>
    </div>
  </section>`;
}

function recent() {
  return `<section class="section section--tight">
    <div class="container">
      ${sectionHeading({ title: '近期里程碑' })}
      <dl class="notes reveal">
        ${RECENT_NOTES.map(([repo, note]) => `<div><dt>${escapeHtml(displayName(repo))}</dt><dd>${note}</dd></div>`).join('')}
      </dl>
    </div>
  </section>`;
}

export function aboutCopy(repos = [], state = 'loading') {
  return `${story(repos, state)}${principles()}${stack(repos)}${members()}${recent()}`;
}
