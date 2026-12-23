// Curated organization content. Facts here are taken from the public READMEs,
// the organization profile on GitHub and the KA StrictABI results; live numbers
// (stars, forks, update times) are merged in from the GitHub API at render time
// and never hard-coded.
//
// Voice: a release article. Say what exists, what it does and what it cannot do
// yet, in plain declarative sentences. Numbers carry their conditions.

export const ORG = Object.freeze({
  name: 'ViudiraTech',
  github: 'https://github.com/ViudiraTech',
  motto: 'We don’t just use systems. We build them.',
  mottoZh: '我们不只是使用系统，我们亲手构建它们。',
});

// The system stack from the first instruction up. On the homepage each layer is
// one stop of the 「系统栈」 scene.
// `|` in a title marks the preferred line break.
export const LAYERS = [
  {
    label: '固件与模拟',
    title: '机器醒来的|第一刻',
    copy: 'ApexBIOS 接管上电后的 x86 处理器。Sim6502 重现一台 Apple I 兼容机。PySpOS 用 Python 写出调度、进程与 ELF 执行，让操作系统的概念可以逐行阅读。',
    repos: ['ApexBIOS', 'Sim6502', 'PySpOS'],
  },
  {
    label: '内核',
    title: '从引导，|一路到桌面',
    copy: '内存管理、EEVDF 调度、文件系统与网络栈，均由我们自己实现。Uinxed-Kernel 的开发镜像已经可以启动 Alpine Linux 用户态，并运行 Xfce 桌面。',
    repos: ['Uinxed-Kernel', 'SpaceOS-9'],
  },
  {
    label: '编程语言',
    title: '为编写系统|而设计的语言',
    copy: 'Uinx 采用接近 Python 的缩进语法，没有垃圾回收，在编译期检查所有权。它经 LLVM 生成原生代码，也可以直接产出裸机内核工程。',
    repos: ['Uinx'],
  },
  {
    label: '工具与应用',
    title: '最后，|是你会打开的软件',
    copy: 'Uinxed-Agent 把 AI 编程助手带进终端，并为它准备了沙箱 Shell。Paizer 让终端和浏览器里的用户直接对话。',
    repos: ['Uinxed-Agent', 'Paizer-Open-source-instant-messenger'],
  },
];

export const KERNEL_STEPS = [
  {
    label: 'Uinxed-Kernel',
    title: '社区共同打磨的|旗舰内核',
    copy: '用 C 编写的 x86-64 宏内核，提供与 Linux 兼容的系统调用接口。开发镜像已经可以启动 Alpine Linux 用户态，并运行 Xfce 桌面。',
    repos: ['Uinxed-Kernel'],
  },
  {
    label: 'SpaceOS-9',
    title: '新的能力，|先在这里成立',
    copy: '用 Rust 重新实现的多架构内核，面向 x86_64、AArch64 与 RISC-V 64。新的子系统先在这里得到验证，再进入 Uinxed。',
    repos: ['SpaceOS-9'],
  },
];

// How work moves between the two kernels.
export const KERNEL_JOURNEY = [
  ['先在 SpaceOS-9 中实现', '新的子系统与 Linux 接口首先出现在研究平台上。在这里，尝试和推翻都没有负担。'],
  ['用真实的 Linux 检验', 'StrictABI 在同样的虚拟机里运行两款内核与真实的 Linux，逐项比对它们的行为。'],
  ['成熟后汇入 Uinxed-Kernel', '经过验证的设计，由社区旗舰重新落地，并在那里长期维护。'],
];

// Side by side: [property, Uinxed-Kernel, SpaceOS-9]. Facts follow each
// project's README and the notes in public/data/strictabi.
export const KERNEL_COMPARISON = [
  ['定位', '社区旗舰', '研究平台'],
  ['语言', 'C', 'Rust'],
  ['处理器架构', 'x86-64', 'x86-64、AArch64、RISC-V 64'],
  ['调度算法', 'EEVDF', 'EEVDF'],
  ['代表性子系统', '自研 TCP/IP 协议栈，统一页缓存', 'VirtIO GPU 图形，ALSA 兼容音频'],
  ['启动 systemd', '尚不能完整启动', '可以完整启动'],
  ['许可证', 'Apache-2.0', '尚未附带'],
  ['被测版本', '1.0.0-alpha.1', '6.0-spk，含未提交的修改'],
];

// Curated descriptions for featured repositories. `name` must match the GitHub
// repository name so live data (stars, forks, language) can be merged in.
export const FEATURED_PROJECTS = [
  {
    name: 'Uinxed-Kernel',
    title: 'Uinxed-Kernel',
    tagline: '社区共同打磨的 x86-64 旗舰内核',
    copy: '用 C 从零编写，经 Limine 以 UEFI 或 Legacy 启动，提供与 Linux 兼容的系统调用接口。开发镜像已经可以启动 Alpine Linux 用户态，并运行 Xfce 桌面。',
    language: 'C',
    license: 'Apache-2.0',
    flagship: true,
  },
  {
    name: 'SpaceOS-9',
    title: 'SpaceOS-9',
    tagline: '面向前沿的多架构研究平台',
    copy: '用 Rust 重新实现，由 SpaceKernel 驱动，面向 x86_64、AArch64 与 RISC-V 64。新的子系统与 Linux ABI 能力先在这里得到验证，再进入 Uinxed-Kernel。',
    language: 'Rust',
    flagship: true,
  },
  {
    name: 'Uinx',
    title: 'Uinx',
    tagline: '为编写系统而设计的 AOT 语言',
    copy: '接近 Python 的缩进语法，所有权与借用检查，没有垃圾回收。经自有前端与 MIR 编译到 LLVM IR，可生成 x86_64、aarch64 与 riscv64 裸机内核工程。',
    language: 'C++',
    license: 'BSD-3-Clause',
  },
  {
    name: 'PySpOS',
    title: 'PySpOS',
    tagline: '可以逐行阅读的教学型操作系统',
    copy: 'EEVDF 调度、fork/exec、作业控制、ELF 执行与 OTA 更新，全部以 Python 在用户态实现。为阅读和修改而写。',
    language: 'Python',
    license: 'MIT',
  },
  {
    name: 'ApexBIOS',
    title: 'ApexBIOS',
    tagline: '32 位保护模式的 x86 固件',
    copy: '用汇编与 C 编写的 BIOS。从机器上电后的第一条指令开始，理解启动流程。',
    language: 'C',
  },
  {
    name: 'Uinxed-Agent',
    title: 'Uinxed-Agent',
    tagline: '运行在终端里的 AI 编程助手',
    copy: '用 Go 编写。主代理与子代理分工协作，支持沙箱 Shell、流式输出与会话保存，兼容 OpenAI 风格接口。',
    language: 'Go',
    license: 'Apache-2.0',
  },
  {
    name: 'Paizer-Open-source-instant-messenger',
    title: 'Paizer',
    tagline: '连接终端与浏览器的即时通讯',
    copy: '一个服务端同时承载终端 TCP 客户端与浏览器 WebSocket 客户端，两边的用户可以直接对话。',
    language: 'Go',
    license: 'MIT',
  },
  {
    name: 'Sim6502',
    title: 'Sim6502',
    tagline: '兼容 Apple I 的 6502 模拟器',
    copy: '用 C 重现经典的 6502 处理器，以及一台与 Apple I 兼容的机器。',
    language: 'C',
  },
];

// The organization as a stack, from user applications down to firmware.
export const STACK_LAYERS = [
  { label: '工具与应用', repos: ['Uinxed-Agent', 'Paizer-Open-source-instant-messenger', 'ModLoader', 'GPT-2.0-Model-Training-Kit'] },
  { label: '编程语言', repos: ['Uinx'] },
  { label: '模拟与教学', repos: ['PySpOS', 'Sim6502'] },
  { label: '内核', repos: ['Uinxed-Kernel', 'SpaceOS-9'] },
  { label: '固件', repos: ['ApexBIOS'] },
];

// What the projects cannot do yet. The kernel items follow the StrictABI-v0.2
// fix lists in public/data/strictabi.
export const LIMITATIONS = [
  ['Uinxed-Kernel 还不能完整启动 systemd', 'io_uring 与跨进程 futex 等接口尚未可用，磁盘压力测试也没有通过。按计分规则，仅让 systemd 完整启动一项，就值 10 分。'],
  ['SpaceOS-9 的满分有其条件', '被测版本包含尚未提交到仓库的修改。命名空间、cgroup 等 9 项测试仍未写好，这部分真实的 Linux 同样没有通过。'],
  ['大多数项目仍处于实验阶段', '每个仓库的 README 会写明哪些部分仍在验证。在阅读这些说明之前，请不要将它们用于重要的数据或设备。'],
];

export const PRINCIPLES = [
  ['从零实现', '调度器、分配器、编译器前端，我们尽可能亲手写一遍。只有写过，才算理解。'],
  ['理解每一层', '固件、内核、语言与应用彼此相连。每个项目，都让我们更完整地看见整台机器。'],
  ['公开协作', '代码、Issue、讨论与 Review 都在 GitHub 上进行。任何人都可以阅读，也可以参与。'],
  ['如实说明', '实验性的功能就写明是实验性的。未通过的测试，与已通过的一同公布。'],
];

export const MEMBERS = [
  { login: 'FengHeting' },
  { login: 'Rainy101112' },
  { login: 'JiTianYu391' },
];

// Recent milestones as stated by each project's README.
export const RECENT_NOTES = [
  ['Uinxed-Kernel', '开发镜像可以启动 Alpine Linux 3.23，并运行 Xfce（X11）桌面与终端。'],
  ['Uinx', '0.3.0 发布。所有权检查器大幅增强，stage-0 编译器以 C++20 实现。'],
  ['Uinxed-Agent', '2.0 以纯 Go 重写，取代早期的 Node.js 与 React Ink 实现。'],
  ['PySpOS', '3.2.0 迁入 ViudiraTech 组织，这里成为唯一活跃的源码仓库。'],
];

export const CONTRIBUTION_WAYS = [
  ['报告问题', '在对应仓库提交 Issue，附上复现步骤、运行环境与日志。清晰的报告，本身就是贡献。'],
  ['提交代码', 'Fork 仓库，在分支上完成修改，再通过 Pull Request 参与 Review。'],
  ['改进文档', '补充构建说明、调试经验或设计文档，让下一位读者走得更快。'],
  ['测试与反馈', '在 QEMU 或真机上运行，把结果带回给维护者。'],
];

export const STARTING_POINTS = [
  ['理解操作系统的原理', 'PySpOS', '用 Python 阅读调度、进程与文件系统的实现。这里的门槛最低。'],
  ['编写内核代码', 'Uinxed-Kernel', '从驱动、文件系统或系统调用中选择一个模块，深入下去。'],
  ['研究编译器', 'Uinx', '前端、MIR、所有权检查与 LLVM 后端，都在持续演进。'],
  ['构建应用与工具', 'Uinxed-Agent', '用 Go 编写的终端工具，适合从功能与体验入手。'],
];
