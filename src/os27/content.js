/* Sample content shared by the macOS 27 and iOS 27 easter eggs. */
const base = import.meta.env.BASE_URL || './';
const os = (name) => `${base}assets/os27/${name}.webp`;
const world = (name, size = 1400) => `${base}assets/worlds/${name}-${size}.webp`;

export function picture(name) {
  if (name === 'world-uinxed') return world('uinxed-kernel');
  if (name === 'world-spaceos') return world('spaceos-9');
  if (name === 'world-linux') return world('linux-baseline');
  return os(name);
}

export const photos = [
  { id: 'photo-1', title: '日落时的主缆', place: '北塔', date: '12月21日' },
  { id: 'photo-3', title: '雾海', place: '桥东', date: '12月21日' },
  { id: 'photo-5', title: '塔下', place: '南塔', date: '12月21日' },
  { id: 'photo-2', title: '正午', place: '桥面', date: '12月20日' },
  { id: 'photo-4', title: '夜班', place: '北塔', date: '12月20日' },
  { id: 'photo-6', title: '远眺', place: '海角', date: '12月20日' },
  { id: 'world-uinxed', title: 'Uinxed-Kernel', place: '主视觉', date: '12月18日' },
  { id: 'world-spaceos', title: 'SpaceOS-9', place: '主视觉', date: '12月18日' },
  { id: 'world-linux', title: 'Linux', place: '主视觉', date: '12月18日' },
];

const file = (name, text, date = '今天 10:24') => ({ name, kind: 'file', ext: name.split('.').pop().toUpperCase(), text, date, size: `${Math.max(1, Math.round(new Blob([text]).size / 102.4) / 10)} KB` });
const image = (name, id, date) => ({ name, kind: 'file', ext: 'WEBP', image: id, date, size: '216 KB' });
const folder = (name, label, children, date = '昨天 21:06') => ({ name, label, kind: 'folder', children, date });

export const home = folder('viudira', 'viudira', [
  folder('Applications', '应用程序', []),
  folder('Desktop', '桌面', [
    file('读我.md', '# 欢迎\n\n这是 ViudiraTech 设置页里的隐藏桌面。\n\n- 把窗口拖到屏幕边缘，松手即可平铺\n- 把指针停在绿色按钮上，可以选择布局\n- F3 或 Control + ↑ 打开调度中心\n- 在访达里选中文件，按空格快速查看\n- 终端里输入 help，看看有哪些命令\n'),
  ]),
  folder('Documents', '文稿', [
    file('boot-notes.md', '# 启动笔记\n\n1. 固件把控制权交给引导程序\n2. Limine 装载内核\n3. 建立页表，打开中断\n4. 挂载根文件系统\n5. 执行第一个用户态程序\n'),
    file('ideas.txt', '调度器要不要画成时间线？\n把系统调用的失败原因写进日志。\n给新人写一页“如何跑起来”。\n', '星期一 09:12'),
  ]),
  folder('Downloads', '下载', [
    image('golden-gate.webp', 'photo-1', '今天 08:40'),
    file('checksums.txt', '校验和以项目发布页为准。\n', '昨天 18:30'),
  ]),
  folder('Pictures', '图片', photos.map((p) => image(`${p.title}.webp`, p.id, p.date))),
  folder('Projects', '项目', [
    folder('Uinxed-Kernel', 'Uinxed-Kernel', [
      file('README.md', '# Uinxed-Kernel\n\n社区共同打磨的 x86-64 内核。\n用 C 从零编写，经 Limine 以 UEFI 或 Legacy 启动，\n提供与 Linux 兼容的系统调用接口。\n\ngithub.com/ViudiraTech/Uinxed-Kernel\n'),
    ]),
    folder('web', 'web', [
      file('README.md', '# ViudiraTech/web\n\n你正在看的这个网站。\nVite、原生 JavaScript、three.js。\n'),
      file('macos27-sim.js', "import { symbol, appIcon } from '../os27/icons.js';\n\n// 你现在就在这个文件里。\nexport function macos27Simulator() {\n  return desktop();\n}\n"),
    ]),
  ]),
]);

export const conversations = [
  { id: 'tips', name: '使用技巧', color: ['#5ac8fa', '#0a84ff'], time: '刚刚', messages: [
    ['in', '欢迎来到模拟器。'],
    ['in', '这里的窗口、菜单、手势都可以真的操作。'],
  ], replies: ['音乐 App 里的曲子是现场合成的，按下播放听听看。', '系统设置里可以换壁纸，也可以调玻璃的透明度。', '想回到网站？从屏幕左上角的 V 菜单，或控制中心里退出。'] },
  { id: 'kernel', name: '内核小组', color: ['#ffb340', '#ff6b00'], time: '昨天', messages: [
    ['in', '新的启动日志贴到群里了。'], ['out', '看到了，今晚跟一遍。'], ['in', '好，页表那段多看两眼。'],
  ], replies: ['收到。', '先把复现步骤记下来，再动手改。', '合并之前再跑一遍测试。'] },
  { id: 'design', name: '设计', color: ['#d6a2ff', '#7d4cf0'], time: '星期一', messages: [
    ['out', '双星那版的颜色定了吗？'], ['in', '琥珀和冰蓝，不再加别的。'],
  ], replies: ['同意。', '留白再大一点。'] },
];

export const notes = [
  { id: 'n1', title: '从第一条指令开始', date: '上午 10:24', body: '固件交出控制权的那一刻，机器上还什么都没有。\n\n没有文件，没有进程，没有时钟。\n接下来的每一件事，都得有人写出来。' },
  { id: 'n2', title: '本周', date: '昨天', body: '读完调度器的改动\n给启动流程补一张图\n回复新人的问题' },
  { id: 'n3', title: '书单', date: '星期日', body: '操作系统：三部简易作品\n计算机系统要素\nIntel SDM 第三卷' },
];

export const events = [
  { offset: 0, time: '20:00', end: '21:00', title: '内核例会', color: '#0a84ff' },
  { offset: 0, time: '21:30', end: '22:00', title: '整理启动日志', color: '#ff9500' },
  { offset: 2, time: '19:30', end: '20:30', title: '代码审阅', color: '#30b94e' },
  { offset: 5, time: '14:00', end: '16:00', title: '新人答疑', color: '#af52de' },
];

const pad = (n) => String(n).padStart(2, '0');
export const clockText = (date = new Date()) => `${date.getHours()}:${pad(date.getMinutes())}`;
export const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
export const dateText = (date = new Date()) => `${date.getMonth() + 1}月${date.getDate()}日 星期${weekdays[date.getDay()]}`;

/** Month grid as 42 cells: [day, inMonth, isToday]. */
export function monthCells(year, month) {
  const now = new Date();
  const first = new Date(year, month, 1).getDay();
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(year, month, i - first + 1);
    return { date: d, day: d.getDate(), inside: d.getMonth() === month, today: d.toDateString() === now.toDateString() };
  });
}

export const weather = {
  city: '天津', now: 3, text: '晴', high: 5, low: -6,
  hours: [['现在', 'sun', 3], ['15时', 'sun', 4], ['16时', 'sun', 3], ['17时', 'sun', 1], ['18时', 'moon', -1], ['19时', 'moon', -2], ['20时', 'moon', -3], ['21时', 'moon', -4], ['22时', 'moon', -4], ['23时', 'moon', -5]],
  days: [[0, -6, 5], [1, -7, 3], [2, -8, 1], [3, -5, 4], [4, -3, 6], [5, -4, 5], [6, -6, 2]],
};

/** Notes persist in the visitor's own browser and are shared by both systems. */
const notesKey = 'viudira.os27.notes';
export const noteStore = {
  load() {
    try { const saved = JSON.parse(localStorage.getItem(notesKey)); if (Array.isArray(saved)) return saved; } catch { /* storage may be blocked */ }
    return notes.map((note) => ({ ...note }));
  },
  save(list) { try { localStorage.setItem(notesKey, JSON.stringify(list)); } catch { /* storage may be blocked */ } },
};

export function walk(node, path = []) {
  return node.children ? node.children.flatMap((child) => [{ node: child, path: [...path, child.name] }, ...walk(child, [...path, child.name])]) : [];
}
