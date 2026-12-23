// The three openings of the site. Each page that starts with a full-screen
// scene names one: the system stack on the homepage, the two bodies on the
// kernels page, the field of light on 「关于我们」.
import { LAYERS, KERNEL_STEPS } from '../data/organization.js';
import { BENCHMARK } from '../data/benchmarks.js';

// `title` is a list of phrases that never break internally; `stacked` puts each
// on its own line. `tone` is what the header sits on: dark, or the page theme.
export const OPENINGS = {
  home: {
    scene: 'strata',
    align: 'left',
    tone: 'dark',
    date: BENCHMARK.date,
    title: ['从第一条指令', '开始。'],
    deck: 'ViudiraTech 从零编写固件、内核、编程语言与开发工具。由学生发起，源码全部公开。',
    action: { label: '了解两款内核', href: '#/kernels' },
    steps: LAYERS,
    railLabel: '系统栈的层',
  },
  kernels: {
    scene: 'duo',
    align: 'center',
    tone: 'dark',
    date: BENCHMARK.date,
    title: ['隆重介绍', 'Uinxed 与 SpaceOS-9'],
    stacked: true,
    deck: '两款从零编写的操作系统内核。一款由社区共同打磨，一款用来探索前沿。',
    action: { label: '并排比较', jump: 'compare' },
    steps: KERNEL_STEPS,
    railLabel: '两款内核',
  },
  about: {
    scene: 'field',
    align: 'center',
    tone: 'soft',
    title: ['我们不只是使用系统，', '我们亲手构建它们。'],
    stacked: true,
    deck: 'ViudiraTech 由中国学生发起。我们从零编写内核、语言、固件与工具，以此理解计算机的每一层，并公开过程中的全部代码。',
    action: { label: '参与构建', href: '#/community' },
    steps: [],
  },
};
