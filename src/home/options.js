// Homepage opening: which scene plays (stage) and how it is introduced (voice).
// DEFAULT_LAUNCH is what visitors get. The other entries stay selectable in a
// review build (VITE_REVIEW=1, see review.js) until one direction is settled.

export const STAGES = {
  strata: { label: '系统栈', align: 'left', dark: true },
  duo: { label: '双星', align: 'center', dark: true },
  field: { label: '光场', align: 'center', dark: false },
};

// Each headline is a list of phrases that never break internally.
export const VOICES = {
  origin: {
    label: '从第一条指令开始',
    title: ['从第一条指令', '开始。'],
    deck: 'ViudiraTech 从零编写固件、内核、编程语言与开发工具。由学生发起，源码全部公开。',
  },
  release: {
    label: '隆重介绍',
    title: ['隆重介绍', 'Uinxed 与 SpaceOS-9'],
    stacked: true,
    deck: '两款从零编写的操作系统内核。一款由社区共同打磨，一款用来探索前沿。',
  },
  belief: {
    label: '我们亲手构建',
    title: ['我们不只是使用系统，', '我们亲手构建它们。'],
    stacked: true,
    deck: 'ViudiraTech 是由学生发起的独立技术社区。我们从零编写内核、语言、固件与工具，以此理解计算机的每一层。',
  },
};

export const DEFAULT_LAUNCH = Object.freeze({ stage: 'strata', voice: 'origin' });

let current = { ...DEFAULT_LAUNCH };

export function getLaunchOptions() {
  return current;
}

export function setLaunchOptions(next = {}) {
  const stage = STAGES[next.stage] ? next.stage : current.stage;
  const voice = VOICES[next.voice] ? next.voice : current.voice;
  current = { stage, voice };
  window.dispatchEvent(new CustomEvent('launch:options', { detail: current }));
}
