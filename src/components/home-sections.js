import { phrases } from '../utils/phrases.js';
import { icons } from '../utils/icons.js';
import { escapeHtml } from '../utils/html.js';
import { FEATURED_PROJECTS, LAYERS, LIMITATIONS, MEMBERS } from '../data/organization.js';
import { BENCHMARK } from '../data/benchmarks.js';
import { getLaunchOptions } from '../home/options.js';
import { kernelPageForRepo } from '../strictabi/shell.js';
import { worldStill } from '../strictabi/hero-start.js';
import { routeHref } from '../router/routes.js';
import { siteAction } from './site-action.js';

export function repoByName(repos = [], name) {
  return repos.find((repo) => repo.name === name) || null;
}

export function displayName(name) {
  return FEATURED_PROJECTS.find((project) => project.name === name)?.title || name;
}

// Text link to a project: the kernels have their own page, everything else
// goes to its repository.
export function projectLink(name) {
  const kernel = kernelPageForRepo(`ViudiraTech/${name}`);
  return kernel
    ? `<a class="text-ref" href="${routeHref(kernel)}">${escapeHtml(displayName(name))}</a>`
    : `<a class="text-ref" href="https://github.com/ViudiraTech/${name}" target="_blank" rel="noreferrer">${escapeHtml(displayName(name))}</a>`;
}

export function sectionHeading({ title, copy = '', action = '' }) {
  return `<header class="section-heading reveal">
    <div>
      <h2>${phrases(title)}</h2>
      ${copy ? `<p class="section-heading__copy">${copy}</p>` : ''}
    </div>
    ${action ? `<div class="section-heading__action">${action}</div>` : ''}
  </header>`;
}

function stat(value, label, state) {
  return `<div class="stat"><strong>${state === 'loading' ? '—' : value}</strong><span>${label}</span></div>`;
}

export function orgStats(repos = [], state = 'loading') {
  const stars = repos.reduce((sum, repo) => sum + repo.stars, 0);
  const languages = new Set(repos.map((repo) => repo.language).filter(Boolean)).size;
  const live = state === 'error' ? 'loading' : state;
  return `<div class="stats reveal" aria-label="GitHub 公开数据">
    ${stat(repos.length, '公开仓库', live)}
    ${stat(stars, 'GitHub Stars', live)}
    ${stat(languages, '主要语言', live)}
    ${stat(MEMBERS.length, '核心成员', 'ready')}
  </div>`;
}

/* ---------- homepage article ---------- */

const score = (v) => v.toFixed(2);
const target = (id) => BENCHMARK.targets.find((t) => t.id === id);
const note = (n) => `<sup class="note-ref"><a href="#note-${n}" data-note="${n}" aria-label="脚注 ${n}">${n}</a></sup>`;

export function homeLede() {
  return `<section class="launch launch--lede">
    <div class="launch-prose reveal">
      <p class="launch-lead">计算机由许多层构成，而大多数人只接触最上面的一层。ViudiraTech 从另一端开始。</p>
      <p>我们是由中国学生发起的独立技术社区。我们从零编写固件、内核、编程语言与开发工具，以此理解一台机器从上电到运行程序的每一步，并公开过程中的全部代码。</p>
      <p>其中，两款内核已经走到可以被严格衡量的阶段。在检验 Linux 兼容性的 ${BENCHMARK.suite} 基准上，SpaceOS-9 的总指数为 ${score(target('spaceos-9').index)}，与真实的 Linux 内核持平。社区旗舰 Uinxed-Kernel 为 ${score(target('uinxed-kernel').index)}${note(1)}。</p>
    </div>
  </section>`;
}

export function homeLayers() {
  // The 「系统栈」 opening already walks through the layers.
  if (getLaunchOptions().stage === 'strata') return '';
  return `<section class="launch">
    <div class="launch-prose reveal">
      <h2>一层一层，向上构建</h2>
      <p>从机器执行的第一条指令，到用户打开的应用，我们的项目分布在系统栈的每一层。</p>
    </div>
    <div class="launch-wide layer-list">
      ${LAYERS.map((layer) => `<article class="layer reveal">
        <p class="layer__label">${layer.label}</p>
        <h3>${layer.title.replaceAll('|', '')}</h3>
        <div><p>${layer.copy}</p><p class="layer__links">${layer.repos.map(projectLink).join('')}</p></div>
      </article>`).join('')}
    </div>
  </section>`;
}

const KERNEL_PANELS = [
  { id: 'uinxed-kernel', name: 'Uinxed-Kernel', role: '社区旗舰', copy: '用 C 编写的 x86-64 宏内核。经过验证的技术，最终都会汇入这里。' },
  { id: 'spaceos-9', name: 'SpaceOS-9', role: '研究平台', copy: '用 Rust 重新实现，面向三种处理器架构。新的能力，先在这里成立。' },
];

export function homeKernels() {
  return `<section class="launch">
    <div class="launch-prose reveal">
      <h2>两款内核，各司其职</h2>
      <p>内核需要稳定，也需要冒险。我们把这两件事交给两个项目：SpaceOS-9 率先尝试新的子系统与接口，Uinxed-Kernel 吸收其中成熟的部分。二者互为补充，不分高下。</p>
    </div>
    <div class="launch-full kernel-panels" data-dark-scene>
      ${KERNEL_PANELS.map((k) => `<a class="kernel-panel kernel-panel--${k.id} reveal" href="${routeHref(k.id)}">
        <img src="${worldStill(k.id)}" srcset="${worldStill(k.id, 640)} 640w, ${worldStill(k.id)} 1400w" sizes="(max-width: 760px) 100vw, 50vw" alt="" loading="lazy" decoding="async" width="1400" height="1400" />
        <span class="kernel-panel__body">
          <span class="kernel-panel__role">${k.role}</span>
          <span class="kernel-panel__name">${k.name}</span>
          <span class="kernel-panel__copy">${k.copy}</span>
          <span class="kernel-panel__go">阅读介绍与评测 ${icons.arrow(16)}</span>
        </span>
      </a>`).join('')}
    </div>
  </section>`;
}

export function homeEvaluation() {
  const rows = BENCHMARK.targets;
  const bar = (t, v) => `<span class="eval-bar eval-bar--${t.id}" aria-hidden="true"><i style="--v:${v / 100}"></i></span>`;
  return `<section class="launch">
    <div class="launch-prose reveal">
      <h2>以真实的 Linux 为标尺</h2>
      <p>能够启动，只是开始。StrictABI 把每款内核与真实的 Linux 放进同样的虚拟机，使用同一份 Debian 系统盘，逐项比对 ${BENCHMARK.tests} 个接口的行为：系统调用、内核接口、能否启动 systemd，以及持续运行时的稳定性。</p>
      <p>SpaceOS-9 在计分范围内已经没有失败项。Uinxed-Kernel 的系统调用得分为 ${score(target('uinxed-kernel').dims.A)}，主要差距来自 systemd 与部分内核接口。</p>
    </div>
    <figure class="launch-wide eval reveal">
      <figcaption>${BENCHMARK.suite} 总指数<span>以真实 Linux 为 100，越高越好</span></figcaption>
      <dl class="eval-total">
        ${rows.map((t) => `<div><dt>${t.name}</dt><dd>${bar(t, t.index)}<b>${score(t.index)}</b></dd></div>`).join('')}
      </dl>
      <div class="eval-dims">
        ${BENCHMARK.dims.map((d) => `<div class="eval-dim">
          <h3>${d.label}<span>占 ${d.weight}%</span></h3>
          <dl>${rows.map((t) => `<div><dt>${t.name}</dt><dd>${bar(t, t.dims[d.id])}<b>${score(t.dims[d.id])}</b></dd></div>`).join('')}</dl>
        </div>`).join('')}
      </div>
      <p class="eval-note">每项测试运行三轮，取多数结果。评测于 ${BENCHMARK.date}在 QEMU 与 KVM 中完成${note(1)}。<a class="text-ref" href="${routeHref('uinxed-kernel')}">查看完整数据</a></p>
    </figure>
  </section>`;
}

export function homeLimits() {
  return `<section class="launch">
    <div class="launch-prose reveal">
      <h2>我们还没有做到的</h2>
      <p>我们把未通过的测试与已通过的一同公布。了解一个系统的边界，和了解它的能力同样重要。</p>
      <dl class="limits">
        ${LIMITATIONS.map(([title, copy]) => `<div><dt>${title}</dt><dd>${copy}</dd></div>`).join('')}
      </dl>
    </div>
  </section>`;
}

function availabilityRow(project, repos) {
  const repo = repoByName(repos, project.name);
  const fullName = `ViudiraTech/${project.name}`;
  const license = repo?.license && repo.license !== 'NOASSERTION' ? repo.license : project.license;
  return `<a class="avail" href="${repo?.url || `https://github.com/${fullName}`}" target="_blank" rel="noreferrer" data-repo="${fullName}">
    <span class="avail__name">${project.title}</span>
    <span class="avail__tag">${project.tagline}</span>
    <span class="avail__meta">${escapeHtml(repo?.language || project.language)}</span>
    <span class="avail__meta">${escapeHtml(license || '许可证未标注')}</span>
    <span class="avail__meta avail__stars">${repo?.stars != null ? `${icons.star(14)} ${repo.stars}` : ''}</span>
    <span class="avail__go" aria-hidden="true">${icons.arrowUpRight(18)}</span>
  </a>`;
}

export function availabilityList(repos = []) {
  return FEATURED_PROJECTS.map((project) => availabilityRow(project, repos)).join('');
}

export function homeAvailability(repos = []) {
  return `<section class="launch" id="availability">
    <div class="launch-prose reveal">
      <h2>可用性</h2>
      <p>以下项目均可在 GitHub 上获取。选择任意一项，查看它的语言构成与 README 摘要，或直接前往仓库。</p>
    </div>
    <div class="launch-wide avail-list reveal" data-home-live="projects">${availabilityList(repos)}</div>
    <div class="launch-wide launch-more">${siteAction({ label: `查看全部项目 ${icons.arrow(15)}`, href: '#/projects' })}</div>
  </section>`;
}

export function homeNext() {
  return `<section class="launch">
    <div class="launch-prose reveal">
      <h2>接下来</h2>
      <p>对 Uinxed-Kernel 而言，下一个里程碑是完整启动 systemd。对 SpaceOS-9 而言，是把工作区中的修复提交进仓库，让 100.00 对应到一个公开的提交。</p>
      <p>我们相信，理解系统最好的方式，是亲手实现它。如果你也这样想，我们期待与你一起构建。</p>
    </div>
  </section>`;
}

export function homeNotes() {
  return `<section class="launch launch--notes">
    <div class="launch-prose">
      <h2>脚注</h2>
      <ol>
        <li id="note-1" tabindex="-1">${BENCHMARK.suite} 只检验与 Linux ABI 的一致性，不代表内核的全部能力。被测版本为 Uinxed-Kernel 1.0.0-alpha.1（e2d9ba87），以及 SpaceOS-9 6.0-spk（基于 872d5ca，含尚未提交的修改）。9 项尚未写好的测试对三方均计为未通过，换算为相对指数后不影响总分。</li>
      </ol>
    </div>
  </section>`;
}
