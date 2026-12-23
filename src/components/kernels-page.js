import { icons } from '../utils/icons.js';
import { phrases } from '../utils/phrases.js';
import { KERNEL_COMPARISON, KERNEL_JOURNEY } from '../data/organization.js';
import { BENCHMARK } from '../data/benchmarks.js';
import { routeHref } from '../router/routes.js';
import { benchmarkNotes, noteRef } from './home-sections.js';
import { siteAction } from './site-action.js';

// 「两款内核」: what each kernel is for, side by side. The evaluation itself
// lives on the homepage and, in full, on each kernel's own page.
const KERNELS = [['uinxed-kernel', 'Uinxed-Kernel'], ['spaceos-9', 'SpaceOS-9']];
// Items of a list wrap as a whole.
const unbroken = (cell) => cell.split(/(?<=[，、])/).map((part) => `<span class="phrase">${part}</span>`).join('');
const index = (id) => BENCHMARK.targets.find((t) => t.id === id).index.toFixed(2);

function journey() {
  return `<section class="launch launch--lede">
    <div class="launch-prose reveal">
      <p class="launch-lead">${phrases('一款内核很难既稳定，又大胆。所以我们写了两款。')}</p>
      <p>它们从不同的方向出发，由同一条路径相连。一项新的能力，会依次经过三个阶段。</p>
      <ol class="journey">
        ${KERNEL_JOURNEY.map(([title, copy]) => `<li><h3>${title}</h3><p>${copy}</p></li>`).join('')}
      </ol>
    </div>
  </section>`;
}

function comparison() {
  const rows = [...KERNEL_COMPARISON, [`${BENCHMARK.suite} 总指数${noteRef(1)}`, ...KERNELS.map(([id]) => `<b>${index(id)}</b>`)]];
  return `<section class="launch" id="compare" tabindex="-1">
    <div class="launch-prose reveal">
      <h2>并排比较</h2>
      <p>同样从零开始，同样以运行现成的 Linux 程序为目标，两款内核做出了不同的选择。</p>
    </div>
    <div class="launch-wide reveal">
      <table class="compare">
        <thead><tr><td></td>${KERNELS.map(([id, name]) => `<th scope="col" class="compare__${id}">${name}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(([label, ...cells]) => `<tr><th scope="row">${label}</th>${cells.map((cell) => `<td>${unbroken(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
    </div>
  </section>`;
}

function start() {
  return `<section class="launch">
    <div class="launch-prose reveal">
      <h2>从哪一款开始</h2>
      <p>如果你想参与一款由社区共同维护的内核，或在上面运行现成的程序，从 Uinxed-Kernel 开始。它采用 Apache-2.0 许可证，开发镜像已经可以进入 Xfce 桌面。</p>
      <p>如果你更关心 Rust、多种处理器架构或尚在成形的子系统，从 SpaceOS-9 开始。它的源码公开，但目前没有附带开源许可证。</p>
      <div class="button-row launch-more">
        ${KERNELS.map(([id, name], i) => siteAction({ label: `${name} ${icons.arrow(15)}`, href: routeHref(id), variant: i ? 'secondary' : 'primary' })).join('')}
      </div>
    </div>
  </section>`;
}

export function kernelsPage() {
  return `${journey()}${comparison()}${start()}${benchmarkNotes()}`;
}
