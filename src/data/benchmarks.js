// Headline StrictABI numbers quoted in the homepage article. They mirror
// public/data/strictabi/<default release>/measured.json; `npm run check`
// (scripts/strictabi-verify.mjs) fails when the two drift apart.
export const BENCHMARK = Object.freeze({
  release: '2026-12-20-v0.2',
  suite: 'StrictABI-v0.2',
  date: '2026 年 12 月 20 日',
  tests: 64,
  dims: [
    { id: 'A', label: '系统调用', weight: 45 },
    { id: 'B', label: '内核接口', weight: 35 },
    { id: 'C', label: '启动 systemd', weight: 10 },
    { id: 'E', label: '稳定性', weight: 10 },
  ],
  targets: [
    { id: 'linux-baseline', name: 'Linux', index: 100, dims: { A: 100, B: 100, C: 100, E: 100 } },
    { id: 'spaceos-9', name: 'SpaceOS-9', index: 100, dims: { A: 100, B: 100, C: 100, E: 100 } },
    { id: 'uinxed-kernel', name: 'Uinxed-Kernel', index: 66.69, dims: { A: 87.1, B: 57.14, C: 0, E: 75 } },
  ],
});
