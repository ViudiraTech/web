// Kernel detail pages (#/projects/uinxed-kernel, #/projects/spaceos-9).
// All numbers come from public/data/strictabi/<release>/{measured.json,
// editorial.json, matrix_*.csv}; swapping those files (and versions.json)
// refreshes every chart and table. mountKernel() returns a cleanup that stops
// animations and observers.

import { parseCsv } from './csv.js';
import { phrases } from '../utils/phrases.js';
import { barChart, bindTooltips, esc, lineChart, markerSvg, radarChart } from './charts.js';
import { startHero, worldStill } from './hero-start.js';
import { CSV_KEY, gainTable } from './scoring.js';

const DATA_ROOT = new URL(`${import.meta.env.BASE_URL}data/strictabi/`, window.location.href.split('#')[0]);
const TZ = 'Asia/Shanghai';
const DIMS = ['A', 'B', 'C', 'E'];
const DIM_NAMES = { A: '系统调用', B: '内核接口', C: '启动 systemd', E: '稳定性' };

/* ---------------- formatting ---------------- */

const n2 = (v) => (v == null ? '—' : Number(v).toFixed(2));
const int = (v) => Number(v).toLocaleString('en-US');
const pct = (v) => `${v}%`;

const dtf = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
function cst(iso, { seconds = false, suffix = true } = {}) {
  if (!iso) return '';
  const parts = Object.fromEntries(dtf.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  const time = `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}${seconds ? `:${parts.second}` : ''}`;
  return suffix ? `${time} CST (+08:00)` : time;
}
const hm = (iso) => cst(iso, { suffix: false }).slice(11);

function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
function compact(v) {
  if (v >= 1e6) return `${+(v / 1e6).toFixed(v % 1e6 ? 1 : 0)}M`;
  if (v >= 1e3) return `${+(v / 1e3).toFixed(v % 1e3 ? 1 : 0)}k`;
  return `${v}`;
}
const ticksFor = (max, n = 5) => Array.from({ length: n + 1 }, (_, i) => +((max / n) * i).toFixed(6));

/* ---------------- data loading ---------------- */

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function load() {
  const versions = await getJson(new URL('versions.json', DATA_ROOT));
  const wanted = new URLSearchParams(location.search).get('release') || versions.default;
  const rel = versions.releases.find((r) => r.id === wanted) || versions.releases.find((r) => r.id === versions.default);
  const [measured, editorial] = await Promise.all([getJson(new URL(rel.measured, DATA_ROOT)), getJson(new URL(rel.editorial, DATA_ROOT))]);
  if (measured.release !== editorial.release) throw new Error(`release mismatch: ${measured.release} vs ${editorial.release}`);
  const csvUrl = new URL(`${rel.measured.replace(/[^/]+$/, '')}${measured.matrix.file}`, DATA_ROOT);
  const csvRes = await fetch(csvUrl, { cache: 'no-cache' });
  if (!csvRes.ok) throw new Error(`${csvRes.status} ${csvUrl}`);
  const matrix = parseCsv(await csvRes.text());
  return { versions, rel, measured, editorial, matrix, csvUrl: csvUrl.href };
}

/* ---------------- shared UI bits ---------------- */

const KA_MARK = `<svg class="sa-mark" viewBox="0 0 24 24" aria-label="Kernel Analysis"><circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M7.5 6.5v11M7.5 12l5.5-5.5M9.6 10l5 7.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="17" cy="16.5" r="1.4" fill="currentColor"/></svg>`;

function seg(name, options, active, small = false) {
  return `<div class="sa-seg${small ? ' sa-seg--sm' : ''}" role="tablist" data-seg="${name}">${options
    .map(([v, label]) => `<button type="button" role="tab" data-value="${esc(v)}" aria-selected="${v === active}">${label}</button>`)
    .join('')}</div>`;
}

function legend(items) {
  return `<ul class="sa-legend">${items.map((i) => `<li>${i.svg || markerSvg(i.marker || 'square', i.color)}<span>${esc(i.label)}</span></li>`).join('')}</ul>`;
}

const swatch = (color, outline = false) =>
  `<svg width="14" height="14" aria-hidden="true"><rect x="1.5" y="1.5" width="11" height="11" rx="2" fill="${color}" fill-opacity="${outline ? 0.2 : 1}" stroke="${outline ? color : 'currentColor'}" stroke-opacity="${outline ? 1 : 0.55}"/></svg>`;

function statusOf(row, key) {
  const r = row[`${key}_result`];
  if (r === 'pass') return 'pass';
  if (r === 'fail') return 'fail';
  return row.todo === 'true' ? 'todo' : 'unsup';
}
const STATUS_LABEL = { pass: 'PASS', fail: 'FAIL', todo: 'TODO', unsup: 'UNSUP' };
const statusChip = (s) => `<span class="sa-status sa-status--${s}">${STATUS_LABEL[s]}</span>`;

/* ---------------- page ---------------- */

let ROOT = document;
let charts = [];
let cleanups = [];
const $ = (sel) => ROOT.querySelector(sel);
function chart(el, render) {
  const entry = { el, render, w: 0 };
  charts.push(entry);
  const draw = () => {
    const w = Math.floor(el.clientWidth);
    if (!w || w === entry.w) return;
    entry.w = w;
    el.innerHTML = render(w);
  };
  entry.draw = () => {
    entry.w = 0;
    draw();
  };
  draw();
  return entry;
}
function watchCharts(target) {
  let raf = 0;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      for (const c of charts) {
        const w = Math.floor(c.el.clientWidth);
        if (w && w !== c.w) {
          c.w = w;
          c.el.innerHTML = c.render(w);
        }
      }
    });
  });
  ro.observe(target);
  cleanups.push(() => {
    cancelAnimationFrame(raf);
    ro.disconnect();
  });
}

function wireSeg(root, name, onChange) {
  const el = root.querySelector(`[data-seg="${name}"]`);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    onChange(b.dataset.value);
  });
  el.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const btns = [...el.querySelectorAll('button')];
    const i = btns.findIndex((x) => x.getAttribute('aria-selected') === 'true');
    const next = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length];
    next.focus();
    next.click();
  });
}

function render(ctx, kernelId) {
  const { measured: M, editorial: E, matrix, rel, versions } = ctx;
  const light = document.documentElement.dataset.theme === 'light';
  // Series colours: pale on the dark canvas, deeper on white.
  const T = (id) => {
    const t = { ...M.targets[id], ...E.targets[id], id };
    if (light && t.colorLight) t.color = t.colorLight;
    if (t.kind === 'baseline') t.display = 'Linux';
    return t;
  };
  const K = T(kernelId);
  const B = T('linux-baseline');
  const intro = E.kernels.find((k) => k.id === kernelId);
  const otherIntro = E.kernels.find((k) => k.id !== kernelId);
  const other = T(otherIntro.id);
  const O = other;
  // Full three-way comparison on every page: this kernel, the other kernel,
  // and the real-Linux baseline.
  const trio = [K, O, B];
    const spec = `Linux ${M.spec.kernel} LTS + man-pages-${M.spec.manPages}`;
  const specPending = M.spec.status !== 'locked';
  const excludedIds = new Set(M.governance.baselineExcluded.map((x) => x.id));
  // A release may carry a projected next-suite score (v0.1 did); an official
  // v0.2 release does not.
  const v02 = E.v02 || null;
  const flipIds = new Set(v02?.matrixFlip || []);
  const v2K = v02?.targets[K.id] || null;
  const v2O = v02?.targets[O.id] || null;
  const suiteShort = M.suite.id.replace('StrictABI-', '');
  const gainOf = gainTable(matrix, M.targets['linux-baseline'], excludedIds);
  const members = gateMembers(matrix);
  const rows = Object.fromEntries(matrix.map((r) => [r.id, r]));
  const levels = ['L1', 'L2', 'L3', 'L4'];
  const hi = levels.indexOf(K.highestGate);
  const blocker = levels[hi + 1];
  const rawBlocked = levels.slice(hi + 1).filter((l) => K.gatesRaw[l] && !K.gates[l]);
  const blockerFails = blocker ? members[blocker].filter((id) => statusOf(rows[id], CSV_KEY[K.id]) !== 'pass').length : 0;
  const gateNote = rawBlocked.length ? `${rawBlocked.join('、')} 原始已 PASS，受 ${blocker} 阻断` : blocker ? `${blocker} 还差 ${blockerFails} 项` : '';

  document.title = `${K.display} — ViudiraTech`;

  // Plain-language sentences (numbers from the data, wording for people).
  const shortName = (t) => t.display.replace('-Kernel', '');
  const verdict =
    K.index === O.index
      ? `${K.display} 的总指数为 ${n2(K.index)}（真实的 Linux 为 100），与${otherIntro.compareLabel} 相同。`
      : `${K.display} 的总指数为 ${n2(K.index)}，${K.index === B.index ? '与真实的 Linux 持平' : '真实的 Linux 为 100'}。${otherIntro.compareLabel} 为 ${n2(O.index)}。`;
  const gatePlain = rawBlocked.length
    ? `${K.display} 已满足 ${rawBlocked.join('、')} 的要求，但 ${blocker} 仍差 ${blockerFails} 项，因此目前停在 ${K.highestGate}。`
    : blocker
      ? `${K.display} 目前停在 ${K.highestGate}，距离 ${blocker} 还差 ${blockerFails} 项。`
      : `${K.display} 已通过全部门槛。`;
  const bootS = (K.performance.bootToAgentMs / 1000).toFixed(1);
  const bootPct = Math.round(K.performance.bootRatio * 100);
  const rebootOk = K.reboot.filter((r) => r.ok).length;
  const runPlain = `从开机到可以接受评测指令，${shortName(K)} 用时 ${bootS} 秒，约为 Linux 的 ${bootPct}%。连续重启 ${K.reboot.length} 次，${rebootOk === K.reboot.length ? '全部成功' : `${rebootOk} 次成功`}。${
    K.performance.lmbenchSyscallUs == null
      ? '这次的运行环境较为精简，因此没有测量系统调用延迟。'
      : `单次系统调用延迟为 ${K.performance.lmbenchSyscallUs} 微秒，约为 Linux 的 ${Math.round(K.performance.lmbenchRatio * 100)}%。`
  }这些结果仅供参考，不计入总指数。`;

  /* ---------- hero ---------- */
  const heroPause = document.createElement('button');
  heroPause.className = 'sa-hero__pause';
  heroPause.type = 'button';
  $('.sa-hero').append(heroPause);
  cleanups.push(startHero($('#hero-art'), $('.sa-hero'), heroPause, kernelId === 'uinxed-kernel' ? 'uinxed' : 'spaceos', { still: kernelId }));

  /* The opening runs under the header, which keeps a light-on-dark palette
     until the reader has scrolled past the picture. */
  const hero = $('.sa-hero');
  const overHero = () => {
    const header = document.querySelector('.site-header, .site-nav')?.offsetHeight || 64;
    document.documentElement.dataset.overStage = hero.getBoundingClientRect().bottom > header ? 'dark' : 'off';
  };
  overHero();
  window.addEventListener('scroll', overHero, { passive: true });
  window.addEventListener('resize', overHero, { passive: true });
  cleanups.push(() => {
    window.removeEventListener('scroll', overHero);
    window.removeEventListener('resize', overHero);
    delete document.documentElement.dataset.overStage;
  });

  /* ---------- article ---------- */
  const art = $('#article');
  art.style.setProperty('--accent', K.color);
  art.innerHTML = `
<section class="sa-section sa-section--first" id="sa-overview" data-toc="概览">
  <p class="sa-eyebrow">${esc(intro.eyebrow)}</p>
  <h2 class="sa-display">${phrases(esc(intro.headline))}</h2>
  <p class="sa-lede">${esc(intro.lede)}</p>
  <div class="sa-cards" id="target-cards"></div>
  <p class="sa-updated">数据更新于 ${esc(cst(E.updatedAt))} · ${esc(M.suite.id)}</p>
</section>

<section class="sa-section" id="sa-eval" data-toc="评测">
  <h2>以真实的 Linux 为标尺</h2>
  <p>StrictABI 是 Kernel Analysis 平台上的兼容性基准。它把 ${esc(K.display)} 与真实的 Linux 放进同样的虚拟机，使用同一份系统文件，逐项比对 64 个接口的行为。</p>
  <p><strong>${esc(verdict)}</strong>${esc(intro.plainGap)}</p>

  <h3 id="sa-dims" data-toc="四个维度" data-sub>四个维度</h3>
  <p>总指数由四个维度构成：系统调用占 45%，内核接口占 35%，启动 systemd 与持续运行的稳定性各占 10%。${esc(K.display)} 通过了 ${K.dimensions.A.passed}/${K.dimensions.A.total} 项系统调用测试，以及 ${K.dimensions.E.passed}/${K.dimensions.E.total} 项稳定性测试。</p>
  <div class="sa-figure" id="fig-dims"></div>

  <h3 id="sa-gates" data-toc="四道门槛" data-sub>四道门槛</h3>
  <p>分数之外，还有四道必须依次通过的门槛：运行最基本的程序（L1），运行常用的命令行工具（L2），启动 systemd（L3），支持容器隔离（L4）。${esc(gatePlain)}</p>
  <div class="sa-figure" id="fig-gates"></div>

  <h3 id="sa-run" data-toc="启动与稳定" data-sub>启动与稳定</h3>
  <p>${esc(runPlain)}</p>
  <div class="sa-figure" id="fig-run"></div>

  <h3 id="sa-evo" data-toc="一天之内" data-sub>一天之内</h3>
  <p>${esc(intro.plainEvolution)}</p>
  <div class="sa-figure" id="fig-evo"></div>
</section>

<section class="sa-section" id="sa-fixes" data-toc="接下来">
  <h2>接下来</h2>
  <p>${esc(intro.plainFixes)}</p>
  <div id="fixes"></div>
</section>

<section class="sa-section" id="sa-full" data-toc="完整评测数据">
  <h2>完整评测数据</h2>
  <p>三方逐项对照、64 项测试结果、计分规则、镜像校验与更新日志。数据直接来自 Kernel Analysis 的官方结果文件。</p>
  <details class="sa-details sa-wide">
    <summary>展开完整评测数据</summary>
    <div class="sa-details__body">
      <div class="sa-update" role="note" aria-label="数据版本信息">
        <span class="sa-update__time">最后更新：${esc(cst(E.updatedAt))}</span>
        <span class="sa-muted">${esc(E.updatedAtNote)}；页面发布于 ${esc(cst(E.pagePublishedAt))}</span>
        <dl>
          <dt>评测平台</dt><dd>${esc(M.platform)}</dd>
          <dt>基准版本</dt><dd><strong>${esc(M.suite.id)}</strong>（${esc(M.suite.version)}，完整三轮官方实测）${v02 ? `；${esc(v02.suiteId)} 为换算值<span class="sa-star">*</span>` : ''}</dd>
          <dt>规范基线</dt><dd>${esc(spec)}${specPending ? ' · <span class="sa-tag sa-tag--warn">候选，待最终确认</span>' : ''}</dd>
          ${trio.map((t) => `<dt>${esc(t.display)}</dt><dd><code>${esc(t.commit)}</code> · ${esc(t.kernelVersion)}${t.commitTime ? ` · 提交于 ${esc(cst(t.commitTime, { seconds: true }))}` : ''}${t.commitNote ? ` · ${esc(t.commitNote)}` : ''}</dd>`).join('')}
          <dt>时区</dt><dd>全部时间为 Asia/Shanghai (UTC+08:00)</dd>
          <dt>数据版本</dt><dd><label class="sa-field"><span class="sa-visually-hidden">切换数据版本</span><select id="release-select"></select></label></dd>
        </dl>
      </div>
      <h3 class="sa-h3">三方逐项对照</h3>
      <div id="compare"></div>
      <h3 class="sa-h3">项目信息</h3>
      <dl class="sa-facts">${intro.facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
      ${intro.formNote ? `<p class="sa-note">${esc(intro.formNote)}</p>` : ''}
      <h3 class="sa-h3">64 项测试矩阵</h3>
      <div id="fig-matrix"></div>
      <div id="method"></div>
    </div>
  </details>
</section>

<a class="sa-nextcard" href="${esc(otherIntro.route)}" style="--accent:${other.color}">
  <img class="sa-nextcard__art" src="${worldStill(other.id, 640)}" alt="" loading="lazy" decoding="async" width="640" height="640" />
  <span class="sa-nextcard__body">
    <span class="sa-nextcard__k">另一款内核 · ${esc(other.role)}</span>
    <span class="sa-nextcard__t">${esc(otherIntro.title)}</span>
    <span class="sa-nextcard__d">${esc(otherIntro.card)}</span>
    <span class="sa-nextcard__go">查看介绍与评测 →</span>
  </span>
</a>

<footer class="sa-footer" id="sa-footer"></footer>`;

  const select = $('#release-select');
  select.innerHTML = versions.releases.map((r) => `<option value="${esc(r.id)}"${r.id === rel.id ? ' selected' : ''}>${esc(r.label)}</option>`).join('');
  select.addEventListener('change', () => {
    const u = new URL(location.href);
    u.searchParams.set('release', select.value);
    location.href = u.href;
  });

  renderCards([B, K, O], K);
  renderCompare({ K, O, B, E, intro, otherIntro, v2K, v2O, suiteShort, matrix, excludedIds, members, rows });
  renderDims(trio);
  renderGates(trio, E, matrix);
  renderRun(trio);
  renderEvolution(E, trio);
  renderFixes(E, v02, K, { gainOf, rows, members, blocker });
  renderMatrix(matrix, [B, T('spaceos-9'), T('uinxed-kernel')], excludedIds, flipIds, v02, M);
  renderMethod(M, E, [B, T('spaceos-9'), T('uinxed-kernel')], matrix, ctx);
  renderFooter(M, E, K, spec, specPending, v02);
  buildToc();
  cleanups.push(bindTooltips(art, $('#sa-tip')));
}


/* ---------- overview cards (reference: three product cards) ---------- */
function renderCards(list, K) {
  const blurb = {
    'linux-baseline': '真实的 Linux 内核，满分的参照。',
    'spaceos-9': '用 Rust 编写。新的能力，先在这里成立。',
    'uinxed-kernel': '用 C 编写。经过验证的技术，最终汇入这里。',
  };
  const eyebrow = { 'linux-baseline': '参照', 'spaceos-9': '研究平台', 'uinxed-kernel': '社区旗舰' };
  const root = $('#target-cards');
  root.innerHTML = list
    .map(
      (t) => `<article class="sa-tcard${t.id === K.id ? ' sa-tcard--self' : ''}" style="--accent:${t.color}">
  <div class="sa-tcard__head"><div class="sa-tcard__eyebrow">${esc(eyebrow[t.id])}</div><h3 class="sa-tcard__name">${esc(t.display)}</h3></div>
  <img class="sa-tcard__art" src="${worldStill(t.id, 640)}" alt="" loading="lazy" decoding="async" width="640" height="640" />
  <div class="sa-tcard__desc">${esc(blurb[t.id])}</div>
  <div class="sa-tcard__foot">StrictABI ${n2(t.index)} · 门槛 ${esc(t.highestGate)}</div>
</article>`,
    )
    .join('');
}
/* ---------- three-way comparison ---------- */
function renderCompare({ K, O, B, E, intro, otherIntro, v2K, v2O, suiteShort, matrix, excludedIds }) {
  const kk = CSV_KEY[K.id];
  const ko = CSV_KEY[O.id];
  // The verdict is computed from the data, so it flips by itself if a later
  // release changes the order.
  const gap = /[A-Za-z0-9)]$/.test(otherIntro.compareLabel) ? ' ' : '';
  const lead =
    K.index === O.index
      ? `${K.display} 与${otherIntro.compareLabel}${gap}的 Linux ABI 覆盖相同`
      : K.index > O.index
        ? `${K.display} 的 Linux ABI 覆盖比${otherIntro.compareLabel}${gap}更完整`
        : `${K.display} 的 Linux ABI 覆盖尚不及${otherIntro.compareLabel}${gap}完整`;
  const dims = DIMS.map((d) => `${d} 维度 ${K.dimensions[d].passed}/${K.dimensions[d].total} 对 ${O.dimensions[d].passed}/${O.dimensions[d].total}`).join('，');
  const numbers = `StrictABI-${suiteShort} 相对总指数 ${n2(K.index)} 对 ${n2(O.index)}${v2K ? `（v0.2 换算 ${n2(v2K.index)}* 对 ${n2(v2O.index)}*）` : ''}，原始 stable 通过率 ${n2(K.rawIndex)} 对 ${n2(O.rawIndex)}；${dims}。两者距 Linux 基线（${n2(B.index)}）分别还差 ${n2(B.index - K.index)} 与 ${n2(B.index - O.index)}。`;
  const onlyO = matrix.filter((r) => statusOf(r, ko) === 'pass' && statusOf(r, kk) !== 'pass');
  const onlyK = matrix.filter((r) => statusOf(r, kk) === 'pass' && statusOf(r, ko) !== 'pass');
  const both = matrix.filter((r) => r.todo !== 'true' && statusOf(r, kk) !== 'pass' && statusOf(r, ko) !== 'pass');
  const chips = (list, key) =>
    list.length
      ? list.map((r) => `<span class="sa-diff"><code>${esc(r.id)}</code>${statusChip(statusOf(r, key))}${excludedIds.has(r.id) ? '<span class="sa-tag">baseline-excluded，不计分</span>' : ''}</span>`).join('')
      : '<span class="sa-muted">无</span>';
  const reboot = (t) => {
    const ok = t.reboot.filter((r) => r.ok).length;
    const bad = t.reboot.find((r) => !r.ok);
    if (bad) return `${ok}/5 · 第 ${bad.cycle} 次 ${int(bad.ms)} ms 超时${t.reboot.length < 5 ? '，后续未执行' : ''}`;
    return `${ok}/5 · ${int(Math.min(...t.reboot.map((r) => r.ms)))}–${int(Math.max(...t.reboot.map((r) => r.ms)))} ms`;
  };
  const ev = (t) => [t.stabilityEvents.panic, t.stabilityEvents.oops, t.stabilityEvents.lockup, t.stabilityEvents.oom].join(' / ');
  const cols = [K, O, B];
  const row = (label, f, note = '') => `<tr><th scope="row">${label}${note ? `<span class="sa-muted sa-small"> ${note}</span>` : ''}</th>${cols.map((t, i) => `<td${i === 0 ? ' class="is-self"' : ''}>${f(t)}</td>`).join('')}</tr>`;
  const v2 = { [K.id]: v2K, [O.id]: v2O };
  $('#compare').innerHTML = `
<p><strong>${esc(lead)}。</strong>${esc(numbers)}</p>
<p class="sa-note">${esc(intro.gapNote)}</p>
<div class="sa-table-wrap sa-ctable-wrap"><table class="sa-ctable">
  <thead><tr><th scope="col">指标</th>${cols.map((t, i) => `<th scope="col"${i === 0 ? ' class="is-self"' : ''}><span class="sa-dot" style="background:${t.color}"></span>${esc(t.display)}</th>`).join('')}</tr></thead>
  <tbody>
    ${row('相对总指数', (t) => `<b>${n2(t.index)}</b>`, suiteShort)}
    ${v2K ? row('v0.2 换算', (t) => (t.kind === 'baseline' ? n2(100) : `${n2(v2[t.id].index)}*`)) : ''}
    ${row('原始 stable 通过率', (t) => n2(t.rawIndex))}
    ${DIMS.map((d) => row(`${d}. ${DIM_NAMES[d]}`, (t) => `${t.dimensions[d].passed}/${t.dimensions[d].total} <span class="sa-muted">(${n2(t.dimensions[d].score)})</span>`, `${Math.round(t0(cols).dimensions[d].weight * 100)}%`)).join('')}
    ${row('最高连续门槛', (t) => esc(t.highestGate))}
    ${row('评测形态', (t) => esc(t.runForm))}
    ${row('启动到 Agent 就绪', (t) => `${int(t.performance.bootToAgentMs)} ms`, '不计分')}
    ${row('lmbench syscall', (t) => (t.performance.lmbenchSyscallUs == null ? '<span class="sa-muted">未测</span>' : `${t.performance.lmbenchSyscallUs} µs`), '不计分')}
    ${row('5 次重启', reboot, excludedIds.has('e_reboot_cycles') ? '本版不计分' : '')}
    ${row('Panic / Oops / Lockup / OOM', ev)}
    ${row('批次解析', (t) => t.batches.map((b) => `${b}`).join(' / '))}
  </tbody>
</table></div>
<dl class="sa-diffs">
  <dt>${esc(O.display)} 通过、${esc(K.display)} 未通过（${onlyO.length} 项）</dt><dd>${chips(onlyO, kk)}</dd>
  <dt>${esc(K.display)} 通过、${esc(O.display)} 未通过（${onlyK.length} 项）</dt><dd>${chips(onlyK, ko)}</dd>
  <dt>两者都未通过（不含 9 个 TODO stub，${both.length} 项）</dt><dd>${chips(both, kk)}</dd>
</dl>
<p class="sa-caption">${esc(E.compareCaption)}</p>`;
}
const t0 = (cols) => cols[0];

/* ---------- evolution ---------- */
function renderEvolution(E, list) {
  const [K] = list;
  const root = $('#fig-evo');
  const ids = new Set(list.map((t) => t.id));
  const pts = E.evolution.filter((p) => ids.has(p.target));
  const used = new Set(pts.filter((p) => p.target !== 'linux-baseline').map((p) => p.round));
  const rounds = E.rounds.filter((r) => used.has(r.id));
  const roundIds = rounds.map((r) => r.id);
  const roundsById = Object.fromEntries(E.rounds.map((r) => [r.id, r]));
  root.innerHTML = `<div class="sa-card">
  <div class="sa-card__head"><h4 class="sa-card__title">${esc(E.evolutionTitle)}</h4>${KA_MARK}</div>
  ${legend(list.map((t) => ({ marker: t.marker, color: t.color, label: t.display })))}
  <div class="sa-chart" id="evo-chart"></div>
  <ul class="sa-milestones">${pts
    .filter((p) => p.target !== 'linux-baseline')
    .sort((a, b) => (a.target === K.id ? 0 : 1) - (b.target === K.id ? 0 : 1))
    .map((p) => [p, list.find((t) => t.id === p.target)])
    .map(
      ([p, t]) =>
        `<li>${markerSvg(t.marker, t.color, 12)}<span><strong>${esc(t.display)} <code>${esc(p.commit)}</code> · ${n2(p.index)}</strong> <span class="sa-muted">${esc(p.time ? cst(p.time, { seconds: p.time.slice(17, 19) !== '00' }) : `${roundsById[p.round].date}（${roundsById[p.round].note}）`)}</span><br>${esc(p.note)}</span></li>`,
    )
    .join('')}</ul>
  <p class="sa-caption">${esc(E.evolutionCaption || '时间均为北京时间（UTC+08:00）。')}</p>
</div>`;
  chart(root.querySelector('#evo-chart'), (w) =>
    lineChart({
      width: w,
      xCats: rounds.map((r) => ({ label: r.short, sub: r.sub || (r.start ? `${hm(r.start)}–${hm(r.end)}` : '时刻未记录') })),
      series: list.map((t) => ({
        label: t.display,
        color: t.color,
        marker: t.marker,
        dash: t.kind === 'baseline' ? '4 4' : null,
        labelPos: t.kind === 'baseline' || t.index >= Math.max(...list.filter((x) => x.kind !== 'baseline').map((x) => x.index)) ? 'above' : 'below',
        points: pts
          .filter((p) => p.target === t.id && roundIds.includes(p.round))
          .map((p, i) => ({
            xi: roundIds.indexOf(p.round),
            y: p.index,
            // The baseline is the flat 100 reference: label it once so it does
            // not sit on top of kernel labels that reach the same height.
            label: t.kind === 'baseline' && i > 0 ? '' : n2(p.index),
            tip: `<b>${esc(t.display)} <code>${esc(p.commit)}</code></b>${roundsById[p.round].suite ? ` · ${esc(roundsById[p.round].suite)}` : ''}<br><span class="k">相对总指数</span> ${n2(p.index)} · <span class="k">原始</span> ${n2(p.rawIndex)} · <span class="k">门槛</span> ${esc(p.gate)}<br><span class="k">${esc(p.time ? cst(p.time, { seconds: true }) : roundsById[p.round].date)}</span><br>${esc(p.note)}`,
          })),
      })),
      ticks: [0, 20, 40, 60, 80, 100],
      max: 112,
      fmt: pct,
      yTitle: '相对总指数',
      height: 320,
    }),
  );
}

/* ---------- run-time behaviour (not scored) ---------- */
function renderRun(list) {
  const root = $('#fig-run');
  const pair = list;
  let tab = 'boot';
  let stressor = 'cpu';
  const STRESS = { cpu: '计算', vm: '内存', hdd: '磁盘读写', switch: '任务切换' };
  const pctOfLinux = (r) => `Linux 的 ${Math.round(r * 100)}%`;
  root.innerHTML = `${seg('run', [['boot', '启动'], ['lm', '系统调用'], ['stress', '压力测试'], ['reboot', '连续重启']], tab)}
<div class="sa-card">
  <div class="sa-card__head"><h4 class="sa-card__title" id="run-title"></h4>${KA_MARK}</div>
  <div class="sa-card__tools" id="run-tools" hidden>${seg('stressor', ['cpu', 'vm', 'hdd', 'switch'].map((s) => [s, STRESS[s]]), stressor, true)}</div>
  ${legend(pair.map((t) => ({ marker: t.marker, color: t.color, label: t.display })))}
  <div class="sa-chart" id="run-chart"></div>
  <p class="sa-caption" id="run-cap"></p>
</div>`;
  const title = root.querySelector('#run-title');
  const cap = root.querySelector('#run-cap');
  const tools = root.querySelector('#run-tools');
  const perfBars = (w, boot) => {
    const vals = pair.map((t) => (boot ? t.performance.bootToAgentMs : t.performance.lmbenchSyscallUs)).filter((v) => v != null);
    const max = niceMax(Math.max(...vals) * 1.08);
    return barChart({
      width: w,
      cats: pair.map((t) => ({ label: t.display })),
      series: [
        {
          key: 'v',
          color: '#9a9a9a',
          values: pair.map((t) => {
            const v = boot ? t.performance.bootToAgentMs : t.performance.lmbenchSyscallUs;
            const r = boot ? t.performance.bootRatio : t.performance.lmbenchRatio;
            if (v == null) return { missing: true, color: t.color, label: '未测', tip: `<b>${esc(t.display)}</b><br>lmbench lat_syscall 依赖 libc.so.6，${esc(t.runForm)} 中没有动态运行环境，因此未测；不是 0。` };
            return {
              v,
              color: t.color,
              label: boot ? `${(v / 1000).toFixed(1)} 秒` : `${v} 微秒`,
              sub: t.kind === 'baseline' ? '参照' : pctOfLinux(r),
              tip: `<b>${esc(t.display)}</b><br><span class="k">${boot ? '启动到 Agent 就绪' : 'lmbench syscall'}</span> ${boot ? `${int(v)} ms` : `${v} us`}<br><span class="k">相对 linux-baseline</span> ${r.toFixed(4)}×`,
            };
          }),
        },
      ],
      max,
      ticks: ticksFor(max, 5),
      fmt: boot ? (v) => `${v / 1000} 秒` : (v) => `${+v.toFixed(2)}`,
      yTitle: boot ? '耗时' : '微秒',
      minBar: 40,
    });
  };
  const stressBars = (w) => {
    const vals = pair.map((t) => t.stress[stressor].metrics[0]?.bogoOps ?? 0);
    const max = niceMax(Math.max(...vals) * 1.05);
    return barChart({
      width: w,
      cats: pair.map((t) => ({ label: t.display })),
      series: [
        {
          key: stressor,
          color: '#9a9a9a',
          values: pair.map((t) => {
            const x = t.stress[stressor];
            const m = x.metrics[0];
            const fail = x.result !== 'pass';
            return {
              v: m.bogoOps,
              color: t.color,
              label: `${int(m.bogoOps)} 次`,
              sub: fail ? `${m.realTimeS.toFixed(2)} 秒时退出` : `${m.realTimeS.toFixed(0)} 秒`,
              flag: fail ? '未通过' : null,
              tip: `<b>${esc(t.display)} · ${esc(x.id)}</b><br><span class="k">判定</span> ${esc(x.result.toUpperCase())}（三轮 ${esc(x.runs.join(' / '))}，退出码 ${esc(x.exitCodes.join(' / '))}）<br>${x.metrics.map((r, i) => `<span class="k">run ${i + 1}</span> ${int(r.bogoOps)} bogo ops / ${r.realTimeS.toFixed(2)} s`).join('<br>')}`,
            };
          }),
        },
      ],
      max,
      ticks: ticksFor(max, 4),
      fmt: compact,
      yTitle: '完成次数',
      minBar: 40,
    });
  };
  const rebootMax = Math.max(...pair.flatMap((t) => t.reboot.map((r) => r.ms))) > 45000 ? 100000 : 50000;
  const rebootLines = (w) =>
    lineChart({
      width: w,
      xCats: [1, 2, 3, 4, 5].map((i) => ({ label: `第 ${i} 次`, short: [`${i}`] })),
      series: pair.map((t) => ({
        label: t.display,
        color: t.color,
        marker: t.marker,
        dash: t.kind === 'baseline' ? '4 4' : null,
        points: t.reboot.map((r) => ({ xi: r.cycle - 1, y: r.ms, tip: `<b>${esc(t.display)} · 第 ${r.cycle} 次</b><br>${r.ok ? '成功' : '超时失败'} · ${int(r.ms)} ms` })),
      })),
      log: true,
      min: 1000,
      max: rebootMax,
      ticks: [1000, 2000, 5000, 10000, 20000, 50000, 100000].filter((v) => v <= rebootMax),
      fmt: (v) => `${v / 1000} 秒`,
      yTitle: '耗时（对数刻度）',
      xTitle: '',
      height: 300,
    });
  const c = chart(root.querySelector('#run-chart'), (w) =>
    tab === 'boot' ? perfBars(w, true) : tab === 'lm' ? perfBars(w, false) : tab === 'stress' ? stressBars(w) : rebootLines(w),
  );
  const sync = () => {
    tools.hidden = tab !== 'stress';
    const stressFail = pair.filter((t) => t.stress[stressor].result !== 'pass');
    const name = (t) => t.display.replace('-Kernel', '');
    title.innerHTML = {
      boot: '从开机到可以工作的时间，越短越好',
      lm: '完成一次系统调用的时间，越短越好',
      stress: `${esc(STRESS[stressor])}压力测试：15 秒内完成的操作次数，越多越好${stressFail.map((t) => ` <span class="sa-tag" style="color:var(--sa-fail)">${esc(name(t))} 未通过</span>`).join('')}`,
      reboot: '连续重启 5 次，每次所需的时间，越短越好',
    }[tab];
    const failText = stressFail
      .map((t) => `${name(t)} 在 ${t.stress[stressor].metrics[0].realTimeS.toFixed(2)} 秒时报错退出，三轮结果相同，因此记为未通过。`)
      .join('');
    cap.textContent = {
      boot: '从虚拟机开机，到系统可以接受评测指令为止。三方的启动方式不同，因此仅供参考，不计入总指数。',
      lm: pair.some((t) => t.performance.lmbenchSyscallUs == null)
        ? '使用 lmbench 测量最简单的一次系统调用。Uinxed 这次运行在精简环境中，缺少测试工具所需的运行库，因此没有测量，并不代表结果为 0。'
        : '使用 lmbench 测量最简单的一次系统调用。仅供参考，不计入总指数。',
      stress: `让系统连续 15 秒满负荷执行${STRESS[stressor]}，记录它能否坚持到最后，以及完成了多少次操作。${failText || '三方均完整运行。'}悬停或轻点图表，可查看每一轮的结果。`,
      reboot: `连续重启 5 次，记录每次重新就绪的时间。${pair
        .map((t) => {
          const bad = t.reboot.find((r) => !r.ok);
          return bad ? `${name(t)} 第 ${bad.cycle} 次重启 ${(bad.ms / 1000).toFixed(1)} 秒仍未就绪，判为超时` : `${name(t)} ${t.reboot.filter((r) => r.ok).length}/5 次成功`;
        })
        .join('，')}。${pair.some((t) => t.reboot.some((r) => !r.ok) && t.kind === 'baseline') ? '由于 Linux 也没有通过这一项，按规则，本版重启测试不计入三方的总指数。' : ''}`,
    }[tab];
    c.draw();
  };
  wireSeg(root, 'run', (v) => {
    tab = v;
    sync();
  });
  wireSeg(root, 'stressor', (v) => {
    stressor = v;
    sync();
  });
  sync();
}

/* ---------- fixes ---------- */
function renderFixes(E, v02, K, { gainOf, rows, members, blocker }) {
  const f = E.fixes[K.id];
  // Gains are either quoted from the report (v0.1, on the projected basis) or
  // computed from the scoring rule for this release.
  const items = f.items.map((x) => ({
    ...x,
    gain: f.computeGains ? [...new Set(x.tests)].reduce((s, id) => s + gainOf(rows[id], K.id), 0) : x.gain,
    gate: f.computeGains && blocker && x.tests.some((id) => members[blocker].includes(id)) ? blocker : null,
  }));
  if (f.computeGains) items.sort((a, b) => b.gain - a.gain);
  items.forEach((x, i) => {
    if (f.computeGains) x.priority = i + 1;
  });
  const projected = !f.computeGains && v02 && v02.targets[K.id];
  const base = projected ? v02.targets[K.id].index : K.index;
  const totalGain = items.reduce((s, x) => s + (x.gain || 0), 0);
  const ranked = items.some((x) => x.priority);
  const item = (x) => {
    const tip = `<b>${esc(x.fix)}</b><br><span class="k">对应测试</span> ${x.tests.map(esc).join('、')}<br><span class="k">现在</span> ${esc(x.error)}<br><span class="k">应该</span> ${esc(x.spec)}`;
    const tag = x.unlock ? '修完可过第三道门槛' : x.gate ? `过 ${x.gate} 门槛需要` : '';
    return `<li data-tip="${esc(tip)}" tabindex="0">
  <span class="p">${x.priority ?? '·'}</span>
  <span class="t">${esc(x.plain || x.fix)}${tag ? ` <span class="sa-tag sa-tag--warn">${esc(tag)}</span>` : ''}</span>
  <span class="gain">${x.gain ? `+${x.gain.toFixed(2)} 分` : ''}</span>
  <span class="d">${esc(x.why || x.spec)}</span>
</li>`;
  };
  if (!items.length) {
    $('#fixes').innerHTML = `<div class="sa-progress" role="img" aria-label="${esc(`${n2(K.index)} 分`)}"><span style="width:${K.index}%;background:${K.color}"></span></div>
<div class="sa-progress-legend"><span>现在 ${n2(K.index)} 分</span><span>Linux 100.00 分</span></div>
<p>${esc(f.emptyNote || '')}</p>`;
    return;
  }
  $('#fixes').innerHTML = `${
    totalGain
      ? `<div class="sa-progress" role="img" aria-label="${esc(`从 ${n2(base)} 到 ${n2(base + totalGain)}`)}">
    <span style="width:${base}%;background:${K.color}"></span>
    ${items.map((x, i) => `<span style="width:${x.gain}%;background:${K.color};opacity:${(0.55 - (i / items.length) * 0.35).toFixed(2)}" data-tip="${esc(`<b>${x.priority ?? ''}. ${esc(x.plain || x.fix)}</b><br>+${x.gain.toFixed(2)} 分`)}" tabindex="0"></span>`).join('')}
  </div>
  <div class="sa-progress-legend"><span>现在 ${n2(base)} 分${projected ? '<span class="sa-star">*</span>' : ''}</span><span>全部修完 ${n2(Math.min(100, base + totalGain))} 分</span></div>`
      : ''
  }
<${ranked ? 'ol' : 'ul'} class="sa-fixes">${items.map(item).join('')}</${ranked ? 'ol' : 'ul'}>
<p class="sa-footnote">${esc(projected ? '* 按 v0.2 评测规则换算：其余项沿用正式结果，尚未完整重测。' : f.footnote && f.computeGains ? f.footnote : '以上问题均来自本次评测的实际观察。悬停或轻点任意一项，可查看对应的测试与报错。')}</p>`;
}

/* ---------- footer ---------- */
function renderFooter(M, E, K, spec, specPending, v02) {
  $('#sa-footer').innerHTML = `<div class="sa-footer__inner">
  <div class="sa-footer__tags"><span class="sa-pill">${esc(E.release)}</span><span class="sa-pill">${esc(M.suite.id)}</span><span class="sa-pill">${esc(M.platform)}</span></div>
  <dl>
    <dt>数据更新</dt><dd>${esc(cst(E.updatedAt, { seconds: true }))}</dd>
    <dt>评测基准</dt><dd>${esc(M.suite.id)}（${esc(M.suite.version)}，完整三轮官方实测）${v02 ? `；${esc(v02.suiteId)} 为换算值*` : ''}</dd>
    <dt>规范基线</dt><dd>${esc(spec)}${specPending ? '（候选，待最终确认）' : ''}</dd>
    <dt>Commit</dt><dd>${esc(K.display)} <code>${esc(K.commit)}</code> · ${esc(K.kernelVersion)}${K.commitNote ? `（${esc(K.commitNote)}）` : ''}</dd>
    <dt>作者</dt><dd>ViudiraTech · Kernel Analysis (KA)</dd>
  </dl>
  <p>评测在 QEMU + KVM 虚拟环境中完成，每项三轮多数表决；分数只反映 StrictABI 当前覆盖的 Linux ABI 范围，不代表内核的全部能力。评测过程未修改被测内核源码。</p>
  ${v02 ? `<p>${esc(v02.footnote)}</p>` : ''}
</div>`;
}

/* ---------- dimensions ---------- */
function renderDims(targets) {
  const root = $('#fig-dims');
  let view = 'bars';
  let metric = 'score';
  root.innerHTML = `${seg('view', [['bars', '柱状图'], ['radar', '雷达图']], view)}
<div class="sa-card">
  <div class="sa-card__head"><h4 class="sa-card__title">四个维度的得分</h4>${KA_MARK}</div>
  <div class="sa-card__tools">${seg('metric', [['score', '以 Linux 为 100'], ['rawScore', '通过比例']], metric, true)}</div>
  ${legend(targets.map((t) => ({ svg: swatch(t.color, t.kind === 'baseline'), label: t.display })))}
  <div class="sa-chart" id="dims-chart"></div>
  <p class="sa-caption">每项测试运行三轮，取多数结果，并以真实的 Linux 为 100 换算。尚未写好的测试（如命名空间与 cgroup）对三方均计为未通过。</p>
</div>`;
  const tip = (t, d) => {
    const x = t.dimensions[d];
    return `<b>${esc(t.display)} · ${d}. ${esc(DIM_NAMES[d])}</b><br><span class="k">通过</span> ${x.passed}/${x.total} · <span class="k">失败</span> ${x.failed} · <span class="k">unsupported</span> ${x.unsupported}${x.todo ? `（其中 TODO ${x.todo}）` : ''}<br><span class="k">原始分</span> ${n2(x.rawScore)} · <span class="k">相对分</span> ${n2(x.score)} · <span class="k">权重</span> ${Math.round(x.weight * 100)}%`;
  };
  const c = chart(root.querySelector('#dims-chart'), (w) =>
    view === 'bars'
      ? barChart({
          width: w,
          cats: DIMS.map((d) => ({ label: DIM_NAMES[d], sub: `占 ${Math.round(targets[0].dimensions[d].weight * 100)}%` })),
          series: targets.map((t) => ({
            key: t.id,
            label: t.display,
            color: t.color,
            style: t.kind === 'baseline' ? 'outline' : undefined,
            values: DIMS.map((d) => ({ v: t.dimensions[d][metric], label: n2(t.dimensions[d][metric]), tip: tip(t, d) })),
          })),
          fmt: pct,
          yTitle: metric === 'score' ? '得分' : '通过比例',
          minBar: 26,
        })
      : radarChart({
          width: w,
          axes: DIMS.map((d) => ({ key: d, label: DIM_NAMES[d] })),
          series: targets.map((t) => ({
            label: t.display,
            color: t.color,
            marker: t.marker,
            values: Object.fromEntries(DIMS.map((d) => [d, t.dimensions[d][metric]])),
            tips: Object.fromEntries(DIMS.map((d) => [d, tip(t, d)])),
          })),
        }),
  );
  wireSeg(root, 'view', (v) => {
    view = v;
    c.draw();
  });
  wireSeg(root, 'metric', (v) => {
    metric = v;
    c.draw();
  });
}

/* ---------- gates ---------- */
function gateMembers(matrix) {
  return {
    L1: matrix.filter((r) => r.gates.split(',').includes('L1')).map((r) => r.id),
    L2: matrix.filter((r) => r.subset === 'common' || r.gates.split(',').includes('L2')).map((r) => r.id),
    L3: ['c_systemd_multi_user', 'c_systemd_failed_units'],
    L4: matrix.filter((r) => r.gates.split(',').includes('L4')).map((r) => r.id),
  };
}

function renderGates(targets, E, matrix) {
  const root = $('#fig-gates');
  const members = gateMembers(matrix);
  const rows = Object.fromEntries(matrix.map((r) => [r.id, r]));
  const levels = E.gates.levels;
  const cell = (t, L) => {
    const key = CSV_KEY[t.id];
    const failing = members[L.id].filter((id) => statusOf(rows[id], key) !== 'pass');
    const raw = t.gatesRaw[L.id];
    const eff = t.gates[L.id];
    const list = failing.length ? `<br><span class="k">未通过：</span>${failing.map((x) => `<code>${esc(x)}</code>`).join('、')}` : '';
    const tipHtml = `<b>${esc(t.display)} · ${L.id} ${esc(L.name)}</b><br><span class="k">原始判定</span> ${raw ? 'PASS' : '未通过'} · <span class="k">连续规则后</span> ${eff ? 'PASS' : '未通过'}${list}`;
    if (eff) return `<td role="cell" class="is-pass" data-tip="${esc(tipHtml)}" tabindex="0"><b>达成</b></td>`;
    if (raw) return `<td role="cell" class="is-blocked" data-tip="${esc(tipHtml)}" tabindex="0"><b>已满足</b>前一道未过</td>`;
    return `<td role="cell" data-tip="${esc(tipHtml)}" tabindex="0"><b>—</b>${failing.length ? `${failing.length} 项未过` : '未过'}</td>`;
  };
  root.innerHTML = `<div class="sa-card">
  <div class="sa-card__head"><h4 class="sa-card__title">四道门槛的达成情况</h4>${KA_MARK}</div>
  <table class="sa-gates" role="table">
    <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader"><span class="sa-visually-hidden">目标</span></th>${levels.map((l) => `<th scope="col" role="columnheader">${l.id}<span> ${esc(l.name)}</span></th>`).join('')}</tr></thead>
    <tbody role="rowgroup">${targets.map((t) => `<tr role="row"><th scope="row" role="rowheader">${esc(t.display)} <span class="sa-muted sa-small">停在 ${esc(t.highestGate)}</span></th>${levels.map((l) => cell(t, l)).join('')}</tr>`).join('')}</tbody>
  </table>
  <dl class="sa-gate-defs">${levels.map((l) => `<div><dt>${l.id}</dt><dd><strong>${esc(l.name)}</strong> · ${esc(l.def)}</dd></div>`).join('')}</dl>
  ${targets.map((t) => (E.gates.notes[t.id] ? `<p class="sa-caption"><strong>${esc(t.display)}：</strong>${esc(E.gates.notes[t.id])}</p>` : '')).join('')}
</div>`;
}

/* ---------- matrix ---------- */
function renderMatrix(matrix, targets, excludedIds, flipIds, v02, M) {
  const root = $('#fig-matrix');
  const state = { dim: 'all', status: 'all', who: 'any', diverge: false, fails: false, q: '' };
  const keys = targets.map((t) => CSV_KEY[t.id]);
  const name = Object.fromEntries(targets.map((t) => [CSV_KEY[t.id], t.display]));
  root.innerHTML = `<div class="sa-filters">
  ${seg('mdim', [['all', '全部'], ['A', 'A'], ['B', 'B'], ['C', 'C'], ['E', 'E']], 'all', true)}
  <label class="sa-field">状态<select id="m-status"><option value="all">全部</option><option value="pass">PASS</option><option value="fail">FAIL</option><option value="todo">TODO</option><option value="unsup">UNSUP</option></select></label>
  <label class="sa-field">目标<select id="m-who"><option value="any">任一目标</option>${targets.map((t) => `<option value="${CSV_KEY[t.id]}">${esc(t.display)}</option>`).join('')}</select></label>
  <label class="sa-check"><input type="checkbox" id="m-div" />仅看分歧</label>
  <label class="sa-check"><input type="checkbox" id="m-fail" />仅看失败</label>
  <label class="sa-field sa-field--search"><span class="sa-visually-hidden">搜索</span><input type="search" id="m-q" placeholder="搜索 Test ID / 错误摘要" /></label>
  <span class="sa-count" id="m-count" aria-live="polite"></span>
</div>
<div class="sa-table-wrap"><table class="sa-table">
  <thead><tr><th class="num">#</th><th>Test ID</th><th>维度</th><th>ABI</th><th>门禁 / 子集</th>${targets.map((t) => `<th>${esc(t.display)}</th>`).join('')}</tr></thead>
  <tbody id="m-body"></tbody>
</table></div>
<p class="sa-caption">TODO = Dimension B 尚未实现的 stub（计为 unsupported 并留在分母）${matrix.some((r) => r.todo !== 'true' && targets.some((t) => r[`${CSV_KEY[t.id]}_result`] === 'unsupported')) ? '；UNSUP = 该形态下无法执行（如 initramfs 中没有 systemd）' : ''}。${v02 ? `<span class="sa-flip">v0.2 ✓</span> 表示该 FAIL 在 ${esc(v02.suiteId)} uname 复测中已转为 PASS，表格本身仍保留 v0.1 正式结果。` : ''}${M.governance.baselineExcluded.map((x) => `<code>${esc(x.id)}</code>`).join('、')} 在真实 Linux 上失败，已计入 baseline-excluded，不进入主指数。</p>`;

  const body = root.querySelector('#m-body');
  const count = root.querySelector('#m-count');
  const open = new Set();
  const firstLine = (s) => (s || '').split(' ; ')[0];

  const detail = (r) => {
    const col = (k) => {
      const runs = r[`${k}_runs`] || '';
      const st = statusOf(r, k);
      const msg = r[`${k}_detail`];
      return `<div><h5>${esc(name[k])} ${statusChip(st)}</h5><dl>
  <dt>三轮</dt><dd>${esc(runs.replace(/,/g, ' / '))}</dd>
  <dt>退出码</dt><dd>${esc((r[`${k}_exit_codes`] || '').replace(/,/g, ' / '))}</dd>
  <dt>耗时</dt><dd>${esc(r[`${k}_ms`])} ms</dd>
  ${r[`${k}_diag`] ? `<dt>diag</dt><dd>${esc(r[`${k}_diag`])}</dd>` : ''}
</dl>${st === 'fail' && msg ? `<pre>${esc(firstLine(msg))}</pre>` : ''}</div>`;
    };
    return `<tr class="sa-detail"><td colspan="${5 + keys.length}"><div class="sa-detail-grid">${keys.map(col).join('')}</div>
<div class="sa-detail__meta">规范出处：<a href="${esc(r.spec_ref)}" target="_blank" rel="noopener">${esc(r.spec_ref)}</a> · ${esc(r.spec_version)} · abi_level=${esc(r.abi_level)}${r.gates ? ` · gates=${esc(r.gates)}` : ''}${r.subset ? ` · subset=${esc(r.subset)}` : ''}</div></td></tr>`;
  };

  const draw = () => {
    const q = state.q.trim().toLowerCase();
    let shown = 0;
    let html = '';
    matrix.forEach((r, i) => {
      const sts = keys.map((k) => statusOf(r, k));
      if (state.dim !== 'all' && r.dimension !== state.dim) return;
      const pool = state.who === 'any' ? sts : [statusOf(r, state.who)];
      if (state.status !== 'all' && !pool.includes(state.status)) return;
      if (state.diverge && new Set(sts).size < 2) return;
      if (state.fails && !pool.includes('fail')) return;
      if (q && !`${r.id} ${keys.map((k) => r[`${k}_detail`] || '').join(' ')}`.toLowerCase().includes(q)) return;
      shown += 1;
      const tags = [];
      if (r.abi_level === 'testing') tags.push('<span class="sa-tag">testing</span>');
      if (excludedIds.has(r.id)) tags.push('<span class="sa-tag sa-tag--warn">baseline-excluded</span>');
      const exp = open.has(r.id);
      html += `<tr class="sa-row" data-id="${esc(r.id)}" aria-expanded="${exp}">
<td class="num">${i + 1}</td>
<td class="tid"><button type="button" aria-expanded="${exp}"><span class="sa-caret" aria-hidden="true">›</span>${esc(r.id)}</button> ${tags.join(' ')}</td>
<td>${esc(r.dimension)}</td><td>${esc(r.abi_level)}</td><td class="sa-mono">${esc([r.gates, r.subset].filter(Boolean).join(' · ') || (r.todo === 'true' ? 'TODO' : '—'))}</td>
${keys.map((k, j) => `<td>${statusChip(sts[j])}${flipIds.has(r.id) && sts[j] === 'fail' ? '<span class="sa-flip" title="StrictABI-v0.2 uname 复测 PASS">v0.2 ✓</span>' : ''}</td>`).join('')}
</tr>${exp ? detail(r) : ''}`;
    });
    body.innerHTML = html || `<tr><td class="sa-empty" colspan="${5 + keys.length}">没有符合条件的测试项</td></tr>`;
    count.textContent = `显示 ${shown} / ${matrix.length} 项`;
  };

  body.addEventListener('click', (e) => {
    const tr = e.target.closest('tr.sa-row');
    if (!tr || e.target.closest('a')) return;
    const id = tr.dataset.id;
    if (open.has(id)) open.delete(id);
    else open.add(id);
    draw();
    body.querySelector(`tr.sa-row[data-id="${CSS.escape(id)}"] button`)?.focus();
  });
  wireSeg(root, 'mdim', (v) => {
    state.dim = v;
    draw();
  });
  root.querySelector('#m-status').addEventListener('change', (e) => {
    state.status = e.target.value;
    draw();
  });
  root.querySelector('#m-who').addEventListener('change', (e) => {
    state.who = e.target.value;
    draw();
  });
  root.querySelector('#m-div').addEventListener('change', (e) => {
    state.diverge = e.target.checked;
    draw();
  });
  root.querySelector('#m-fail').addEventListener('change', (e) => {
    state.fails = e.target.checked;
    draw();
  });
  root.querySelector('#m-q').addEventListener('input', (e) => {
    state.q = e.target.value;
    draw();
  });
  draw();
}

/* ---------- methodology ---------- */
function renderMethod(M, E, targets, matrix, ctx) {
  const todo = matrix.filter((r) => r.todo === 'true').map((r) => r.id);
  const testing = matrix.filter((r) => r.abi_level === 'testing');
  const env = M.environment;
  const runModes = [...new Set(targets.map((t) => `${t.run.mode}, repeats=${t.run.repeats}`))].join(' / ');
  const files = [
    ['版本列表', new URL('versions.json', DATA_ROOT).href],
    ['实测数据', new URL(ctx.rel.measured, DATA_ROOT).href],
    ['编辑说明', new URL(ctx.rel.editorial, DATA_ROOT).href],
    ['64 项矩阵 CSV', ctx.csvUrl],
  ];
  $('#method').innerHTML = `
<div class="sa-prose">
  <h3 class="sa-h3" id="m-rules" style="margin-top:0">${esc(M.platform)} 计分规则</h3>
  <div class="sa-weights">${E.methodology.weights
    .map((w) => `<div class="sa-weight"><span>${w.dim}. ${esc(w.name)}</span><span class="sa-weight__bar"><span style="width:${w.weight * 100 / 0.45 * 100 / 100}%"></span></span><span class="sa-weight__pct">${Math.round(w.weight * 100)}%</span><span class="sa-weight__desc">${esc(w.desc)}</span></div>`)
    .join('')}</div>
  <ul>${E.methodology.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
  <p class="sa-note">${esc(E.methodology.excludedScope)}</p>

  <h3 class="sa-h3" id="m-buckets">非主指数治理桶</h3>
  <table class="sa-kv"><tbody>
    <tr><th>testing 附加分</th><td>${testing.map((r) => `<code>${esc(r.id)}</code>`).join(' ')} · ${targets.map((t) => `${esc(t.display)} ${n2(t.testing.score)}（${t.testing.passed}/${t.testing.total}）`).join('，')}</td></tr>
    <tr><th>baseline-excluded</th><td>${M.governance.baselineExcluded.map((x) => `<code>${esc(x.id)}</code>（${esc(x.reason)}）`).join('，')}<br><span class="sa-muted">${esc(E.excludedNote)}</span></td></tr>
    <tr><th>unverified / spec-conflict / spec-unclear</th><td>${M.governance.unverified} / ${M.governance.specConflict} / ${M.governance.specUnclear}</td></tr>
    <tr><th>TODO stub（计入分母）</th><td>${todo.length} 项，均属 B 维度、对应 L4</td></tr>
  </tbody></table>
  <div class="sa-chips">${todo.map((x) => `<code>${esc(x)}</code>`).join('')}</div>
  <p class="sa-small">晚于锁定基线 Linux ${esc(M.spec.kernel)} 新增、不计为失败的 syscall（newer-than-baseline，共 ${M.governance.newerThanBaseline.length} 个）：</p>
  <table class="sa-kv"><thead><tr><th>NR</th><th>名称</th><th>引入版本</th><th>出处</th></tr></thead><tbody>
    ${M.governance.newerThanBaseline.map((x) => `<tr><td class="sa-mono">${x.nr}</td><td><code>${esc(x.name)}</code></td><td>${esc(x.since)}</td><td><a href="${esc(x.specRef)}" target="_blank" rel="noopener">syscall_64.tbl</a></td></tr>`).join('')}
  </tbody></table>

  <h3 class="sa-h3" id="m-env">评测环境与镜像</h3>
  <table class="sa-kv"><tbody>
    <tr><th>QEMU</th><td>${esc(env.qemuVersion)}</td></tr>
    <tr><th>参数</th><td><code>${esc(env.qemuPublicArgs.join(' '))}</code></td></tr>
    <tr><th>运行方式</th><td>${esc(runModes)}，reboot_cycles=5</td></tr>
    <tr><th>宿主机内核</th><td>${esc(env.hostKernel)}</td></tr>
    <tr><th>共享 rootfs SHA-256</th><td><code>${esc(targets[0].rootfsSha256)}</code></td></tr>
    ${targets.map((t) => `<tr><th>${esc(t.display)} 镜像 SHA-256</th><td><code>${esc(t.imageSha256)}</code></td></tr>`).join('')}
    ${targets.map((t) => `<tr><th>${esc(t.display)} 批次解析</th><td>${t.batches.map((b, i) => `${i + 1}/3: ${b}`).join(', ')}<br><span class="sa-muted">${esc(t.batchNote)}</span></td></tr>`).join('')}
  </tbody></table>
  <p class="sa-note">${esc(E.hostClockNote)} 评测过程未修改 SpaceKernel 或 Uinxed-Kernel 的任何源码。</p>

  <h3 class="sa-h3" id="m-log">更新日志</h3>
  <ol class="sa-log">${E.changelog.map((c) => `<li><time${c.time ? ` datetime="${esc(c.time)}"` : ''}>${esc(c.time ? cst(c.time, { seconds: true }) : `${c.date}（时刻未记录）`)}</time>${esc(c.text)}</li>`).join('')}</ol>

  <h3 class="sa-h3" id="m-open">待确认事项</h3>
  <ul>${E.openQuestions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>

  <h3 class="sa-h3" id="m-refs">参考资料与数据文件</h3>
  <ul class="sa-links">${E.references.map((r) => `<li><a href="${esc(r.href)}" target="_blank" rel="noopener">${esc(r.label)}</a></li>`).join('')}</ul>
  <ul class="sa-links">${files.map(([l, h]) => `<li><a href="${esc(h)}">${esc(l)}</a></li>`).join('')}</ul>
</div>`;
}

/* ---------- table of contents ---------- */
function buildToc() {
  const toc = $('#sa-toc');
  const nodes = [...ROOT.querySelectorAll('[data-toc]')];
  // Hash routing owns location.hash, so in-page jumps scroll instead of
  // navigating; the href keeps the route for open-in-new-tab.
  toc.innerHTML = nodes
    .map((n) => `<li${n.hasAttribute('data-sub') ? ' class="is-sub"' : ''}><a href="#/projects/${esc(ROOT.dataset.kernel || '')}" data-sa-jump="${esc(n.id)}">${esc(n.dataset.toc)}</a></li>`)
    .join('');
  const links = new Map([...toc.querySelectorAll('a')].map((a) => [a.dataset.saJump, a]));
  const onScroll = () => {
    let best = null;
    for (const n of nodes) if (n.getBoundingClientRect().top < window.innerHeight * 0.3) best = n.id;
    links.forEach((a, id) => a.classList.toggle('is-active', id === best));
  };
  let raf = 0;
  const schedule = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(onScroll);
  };
  window.addEventListener('scroll', schedule, { passive: true });
  cleanups.push(() => {
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
  });
  onScroll();
}

function bindJumps(root) {
  root.addEventListener('click', (event) => {
    const a = event.target.closest('[data-sa-jump]');
    if (!a) return;
    const target = ROOT.querySelector(`#${CSS.escape(a.dataset.saJump)}`);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
}

/* ---------------- public API ---------------- */

export function mountKernel(root, kernelId) {
  const host = root.querySelector('[data-sa-root]');
  if (!host) return () => {};
  ROOT = host;
  charts = [];
  cleanups = [];
  let alive = true;
  const mine = cleanups;
  bindJumps(host);
  watchCharts(host);
  load()
    .then((ctx) => {
      if (!alive) return;
      render(ctx, kernelId);
    })
    .catch((err) => {
      if (!alive) return;
      console.error(err);
      const el = $('#loading');
      el.classList.add('is-error');
      el.textContent = `评测数据加载失败：${err.message}`;
    });
  return () => {
    alive = false;
    mine.splice(0).forEach((fn) => {
      try {
        fn?.();
      } catch {}
    });
    charts = [];
  };
}
