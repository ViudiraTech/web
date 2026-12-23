import '@fontsource-variable/inter';
import '@fontsource-variable/noto-sans-sc';
import { navbar, bindNavbar, syncMobileNavbar } from './components/navbar.js';
import { initTheme } from './theme/theme.js';
import { bindLiquidBottomTabs, setLiquidBottomTabsSelected } from './components/liquid-bottom-tabs.js';
import { hero } from './components/hero.js';
import { projectExplorer } from './components/project-explorer.js';
import { projectCard } from './components/project-card.js';
import { drawerShell, renderDrawer } from './components/project-drawer.js';
import { community } from './components/community.js';
import { activitySection } from './components/activity.js';
import { joinSection } from './components/join.js';
import { footer } from './components/footer.js';
import {
  availabilityList,
  benchmarkNotes,
  homeAvailability,
  homeEvaluation,
  homeKernels,
  homeLede,
  homeLimits,
  homeNext,
} from './components/home-sections.js';
import { homeActivity } from './components/home-activity.js';
import { pageIntro } from './components/page-intro.js';
import { aboutCopy } from './components/about-copy.js';
import { kernelsPage } from './components/kernels-page.js';
import { glassTest } from './components/glass-test.js';
import { glassControlsLab, bindGlassControls } from './components/glass-controls.js';
import { settingsPage, bindSettingsPage } from './components/settings.js';
import { macos27Simulator, bindMacos27Simulator } from './components/macos27-sim.js';
import { ios27Simulator, bindIos27Simulator, prefersIos27Simulator } from './components/ios27-sim.js';
import { prepareReadabilityGlass } from './glass/readability-glass.js';
import { getSiteGlassPreferences, isSiteLiquidEnabled, setSiteGlassPreferences } from './glass/site-preferences.js';
import { bindLiquidButtons, destroyLiquidButtonsWithin } from './components/liquid-button.js';
import { fetchRepositories, fetchOrgActivity, fetchLanguages, fetchReadme } from './github/api.js';
import { curatedRepositories, CATEGORIES, normalizeRepository, sortRepositories } from './github/repositories.js';
import { initReveal } from './animation/reveal.js';
import {
  initLiquidGlass,
  preloadLiquidGlass,
  hydrateLiquidGlass,
  destroyLiquidGlass,
  destroyLiquidGlassWithin,
} from './glass/liquid-glass.js';
import { navSection, pageFromLocation, pageFromHref, routeHref } from './router/routes.js';
import { KERNEL_PAGES, kernelPage, kernelPageForRepo, mountKernel } from './strictabi/shell.js';
import { mountStage } from './home/stage.js';
import { mountFields } from './home/ambience.js';
import { mountUnderlay } from './glass/underlay.js';

const app = document.querySelector('#app');
let page = pageFromLocation();
let repositories = [];
let repoState = 'loading';
let activity = [];
let activityState = 'loading';
let activeFilter = 'All';
let drawerRepo = null;
let previousFocus = null;
let drawerTransitionCleanup = null;
let routeCleanup = null;

// Routes with their own long-lived work (canvas animation, observers) mount
// after hydration and must be torn down before #main is replaced.
function teardownRoute() {
  routeCleanup?.();
  routeCleanup = null;
}

function mountRoute(main) {
  teardownRoute();
  if (!main) return;
  const stops = [mountFields(main), mountUnderlay(main)];
  if (KERNEL_PAGES[page]) stops.push(mountKernel(main, page));
  else stops.push(mountStage(main));
  routeCleanup = () => stops.forEach((stop) => stop?.());
}

function stopDrawerTransitionWatch() {
  drawerTransitionCleanup?.();
  drawerTransitionCleanup = null;
}

// The close control now uses a native live backdrop and therefore follows the
// Drawer/content compositor automatically. We only watch the Drawer transform so
// the lens remains active through the closing animation; no per-frame wallpaper
// coordinate chasing is needed anymore.
function watchDrawerTransform(drawer, { onDone } = {}) {
  stopDrawerTransitionWatch();
  if (!drawer) {
    onDone?.();
    return;
  }
  let finished = false;
  let timer = 0;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    drawer.removeEventListener('transitionend', onTransitionEnd);
    drawerTransitionCleanup = null;
    onDone?.();
  };
  const onTransitionEnd = (event) => {
    if (event.target === drawer && event.propertyName === 'transform') finish();
  };
  drawer.addEventListener('transitionend', onTransitionEnd);
  timer = window.setTimeout(finish, 620);
  drawerTransitionCleanup = () => {
    clearTimeout(timer);
    drawer.removeEventListener('transitionend', onTransitionEnd);
  };
}

let repoPromise = null;
let activityPromise = null;
let routeSerial = 0;

const routeMeta = {
  home: ['ViudiraTech — 从第一条指令开始', 'ViudiraTech 从零编写固件、操作系统内核、编程语言与开发工具。由学生发起，源码全部公开。'],
  projects: ['项目 — ViudiraTech', '从固件到终端里的 AI 助手，浏览 ViudiraTech 的全部公开项目。'],
  kernels: ['两款内核 — ViudiraTech', '隆重介绍 Uinxed-Kernel 与 SpaceOS-9：两款从零编写的操作系统内核，并排比较它们的定位、架构与 StrictABI 结果。'],
  'uinxed-kernel': ['Uinxed-Kernel — ViudiraTech', 'Uinxed-Kernel：ViudiraTech 社区驱动的 C 语言 x86-64 宏内核，附 Kernel Analysis (KA) StrictABI 真实评测数据。'],
  'spaceos-9': ['SpaceOS-9 — ViudiraTech', 'SpaceOS-9（SpaceKernel）：ViudiraTech 的多架构研究平台，用 Rust 编写，附 Kernel Analysis (KA) StrictABI 真实评测数据。'],
  'glass-ui': ['Liquid UI Lab — ViudiraTech', 'ViudiraTech Liquid UI Lab：Backdrop Catalog 风格 Liquid Glass 控件实验室。'],
  community: ['社区 — ViudiraTech', '了解如何参与 ViudiraTech：报告问题、提交代码、改进文档与测试。'],
  activity: ['动态 — ViudiraTech', 'ViudiraTech 公开仓库的最新提交、发布与讨论。'],
  about: ['关于我们 — ViudiraTech', 'ViudiraTech 的由来、原则、项目与成员。'],
  settings: ['设置 — ViudiraTech', '调整 ViudiraTech 网站界面的 Liquid Glass 透明度与模糊度。'],
  'glass-test': ['Liquid Glass Test — ViudiraTech', 'ViudiraTech Liquid Glass 折射测试。'],
  macos27: ['Apple OS 27 Simulator — ViudiraTech Easter Egg', 'ViudiraTech 隐藏的 OS 27 交互式系统模拟彩蛋：桌面端 macOS 27，手机端 iOS 27。'],
};

const pageIntros = {
  projects: {
    title: '我们公开构建的一切',
    copy: '从固件到终端里的 AI 助手，所有公开仓库都在这里。数据实时来自 GitHub。',
    seed: 11.3,
  },
  community: {
    title: '与我们一起构建',
    copy: '阅读代码，报告问题，或提交你的第一处改动。ViudiraTech 的协作对所有人公开。',
    seed: 5.7,
  },
  activity: {
    title: '工作，正在公开进行',
    copy: '来自组织公开仓库的最新提交、发布、Issue 与 Pull Request。',
    seed: 8.2,
  },
};

function pageBody() {
  if (page === 'home') return `${hero()}${homeLede()}${homeKernels()}${homeEvaluation()}${homeLimits()}${homeAvailability(repositories)}${homeNext()}<div data-home-live="activity">${homeActivity(activity, activityState)}</div>${joinSection()}${benchmarkNotes()}`;
  if (page === 'projects') return `${pageIntro(pageIntros.projects)}${projectExplorer(repositories, { state: repoState === 'error' ? 'error' : repoState === 'loading' ? 'loading' : 'ready', active: activeFilter })}`;
  if (page === 'community') return `${pageIntro(pageIntros.community)}${community()}${joinSection()}`;
  if (page === 'activity') return `${pageIntro(pageIntros.activity)}${activitySection(activity, activityState)}`;
  if (page === 'about') return `${hero('about')}${aboutCopy(repositories, repoState)}${joinSection()}`;
  if (page === 'kernels') return `${hero('kernels')}${kernelsPage()}`;
  if (KERNEL_PAGES[page]) return kernelPage(page);
  if (page === 'glass-ui') return glassControlsLab();
  if (page === 'settings') return settingsPage();
  if (page === 'glass-test') return glassTest();
  if (page === 'macos27') return prefersIos27Simulator() ? ios27Simulator() : macos27Simulator();
  return hero();
}

function needsRepos(target = page) {
  return ['home', 'projects', 'about'].includes(target);
}

function needsActivity(target = page) {
  return ['home', 'activity'].includes(target);
}

function updateMetadata() {
  const [title, description] = routeMeta[page] || routeMeta.home;
  document.title = title;
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute('content', description);
  // The full-screen simulators need to know how much the phone keeps for itself.
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', `width=device-width, initial-scale=1.0${page === 'macos27' ? ', viewport-fit=cover' : ''}`);
  document.body.dataset.page = page;
}

function mountShell() {
  teardownRoute();
  app.innerHTML = `${navbar(page)}<main id="main" data-spa-view tabindex="-1"></main>${footer()}${drawerShell()}`;
  document.querySelector('#main').innerHTML = pageBody();
  bindNavbar();
  bindGlobalInteractions();
  bindShellInteractions();
  bindRouteInteractions();
  updateMetadata();
  syncMobileNavbar(page);
  initReveal();
}

// Runs after every shell mount: hydrates glass for whatever is on screen and
// binds the controls of the current route.
async function activateShell() {
  prepareReadabilityGlass(document);
  await initLiquidGlass();
  bindLiquidButtons(document);
  if (page === 'glass-ui') bindGlassControls();
  if (page === 'settings') bindSettingsPage(document.querySelector('#main'));
  mountRoute(document.querySelector('#main'));
  if (page === 'macos27') {
    bindMacos27Simulator(document.querySelector('[data-macos27-sim]'));
    bindIos27Simulator(document.querySelector('[data-ios27-sim]'));
  }
}

// Switching Liquid Glass on/off re-renders the whole shell, because the header,
// buttons and filters are different components in each mode.
let mountedLiquid = null;
let remountTimer = 0;
async function remountForGlassMode() {
  remountTimer = 0;
  const liquid = isSiteLiquidEnabled();
  if (liquid === mountedLiquid) return;
  mountedLiquid = liquid;
  await remountShell();
}

// Glass lenses bake their surface tint at creation, so a theme change while
// Liquid Glass is on rebuilds the shell with the new tints.
async function remountShell() {
  const scrollY = window.scrollY;
  drawerRepo = null;
  stopDrawerTransitionWatch();
  document.body.style.overflow = '';
  destroyLiquidButtonsWithin(document);
  destroyLiquidGlass();
  mountShell();
  document.querySelectorAll('#main .reveal').forEach((node) => {
    node.dataset.revealBound = '1';
    node.classList.add('is-visible');
  });
  window.scrollTo({ top: scrollY, left: 0, behavior: 'instant' });
  await activateShell();
}

function filteredRepositories() {
  return activeFilter === 'All' ? repositories : repositories.filter((repo) => repo.category === activeFilter);
}

function updateProjectGrid() {
  const grid = document.querySelector('[data-project-grid]');
  if (!grid) return;
  document.querySelectorAll('#main [data-project-filter]').forEach((chip) => {
    chip.setAttribute('aria-pressed', String(chip.dataset.projectFilter === activeFilter));
  });
  const repos = filteredRepositories();
  // Tear down top-level LiquidButton proxies before replacing their owners.
  // Waiting for a MutationObserver sweep leaves a one-frame orphan that is very
  // visible on phones during rapid tab changes.
  destroyLiquidButtonsWithin(grid);
  destroyLiquidGlassWithin(grid);
  grid.innerHTML = repos.length ? repos.map(projectCard).join('') : '<div class="empty-state">这个分类下还没有公开仓库。</div>';
  prepareReadabilityGlass(grid);
  hydrateLiquidGlass(grid).then(() => bindLiquidButtons(grid));
  bindProjectCards();
  initReveal();
}

function bindProjectCards() {
  document.querySelectorAll('#main [data-repo]').forEach((card) => {
    if (card.dataset.repoBound === '1') return;
    card.dataset.repoBound = '1';
    const known = () => repositories.some((repo) => repo.fullName === card.dataset.repo);
    const kernel = kernelPageForRepo(card.dataset.repo);
    if (kernel) {
      // Uinxed-Kernel and SpaceOS-9 open their own intro + evaluation page.
      const go = (event) => {
        event.preventDefault();
        navigateSpa(kernel, { syncHeader: true });
      };
      card.addEventListener('click', (event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        go(event);
      });
      if (card.tagName !== 'A') card.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') go(event); });
      return;
    }
    // Featured cards are real links to GitHub; they only open the Drawer once
    // the repository metadata is loaded, so they still work without the API.
    card.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!known()) return;
      event.preventDefault();
      openDrawer(card.dataset.repo);
    });
    if (card.tagName === 'A') return;
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDrawer(card.dataset.repo); }
    });
  });
}

function bindRouteInteractions() {
  document.querySelectorAll('#main .project-filter-tabs[data-liquid-bottom-tabs]').forEach((tabs) => {
    if (tabs.dataset.projectFilterBound === '1') return;
    tabs.dataset.projectFilterBound = '1';
    bindLiquidBottomTabs(tabs);
    tabs.addEventListener('liquidtabs:change', (event) => {
      const category = event.detail?.tabId;
      if (!category || !CATEGORIES.includes(category) || category === activeFilter) return;
      activeFilter = category;
      updateProjectGrid();
    });
  });
  document.querySelectorAll('#main [data-project-filter]').forEach((chip) => {
    if (chip.dataset.projectFilterBound === '1') return;
    chip.dataset.projectFilterBound = '1';
    chip.addEventListener('click', () => {
      const category = chip.dataset.projectFilter;
      if (!CATEGORIES.includes(category) || category === activeFilter) return;
      activeFilter = category;
      updateProjectGrid();
    });
  });
  bindProjectCards();
  document.querySelector('#main [data-glass-test-close]')?.addEventListener('click', () => navigateSpa('home'));
}

// Element-level listeners for the shell; re-run whenever the shell is mounted.
function bindShellInteractions() {
  document.querySelector('[data-drawer-backdrop]')?.addEventListener('click', closeDrawer);
  document.querySelector('[data-drawer-close]')?.addEventListener('click', closeDrawerAfterButtonMotion);
}

function bindGlobalInteractions() {
  if (document.documentElement.dataset.spaBound === '1') return;
  document.documentElement.dataset.spaBound = '1';

  document.addEventListener('click', (event) => {
    const glassSwitch = event.target.closest('[data-glass-switch]');
    if (!glassSwitch) return;
    const next = !isSiteLiquidEnabled();
    document.querySelectorAll('[data-glass-switch]').forEach((node) => node.setAttribute('aria-checked', String(next)));
    setSiteGlassPreferences({ liquid: next });
  });
  window.addEventListener('sitetheme:change', () => {
    // Kernel pages bake series colours into their SVG charts: re-render.
    if (!isSiteLiquidEnabled()) {
      if (KERNEL_PAGES[page]) renderCurrentViewWithoutTransition();
      return;
    }
    clearTimeout(remountTimer);
    remountTimer = window.setTimeout(() => {
      remountTimer = 0;
      remountShell();
    }, 60);
  });
  // Footnotes and in-page jumps scroll by hand; a plain #note-1 would be read
  // as a route by the hash router.
  document.addEventListener('click', (event) => {
    const ref = event.target.closest('[data-note], [data-jump]');
    if (!ref) return;
    event.preventDefault();
    const { note, jump } = ref.dataset;
    const target = document.querySelector(note ? `#note-${note}` : `#${jump}`);
    target?.scrollIntoView({ block: note ? 'center' : 'start', behavior: 'smooth' });
    target?.focus({ preventScroll: true });
  });
  window.addEventListener('siteglass:change', (event) => {
    if (Boolean(event.detail?.liquid) === mountedLiquid) return;
    // Let the switch finish its own animation before the shell re-renders.
    clearTimeout(remountTimer);
    remountTimer = window.setTimeout(remountForGlassMode, 240);
  });

  document.querySelector('.skip-link')?.addEventListener('click', (event) => {
    event.preventDefault();
    document.querySelector('#main')?.focus({ preventScroll: false });
  });
  document.addEventListener('keydown', handleEscape);

  document.addEventListener('liquidtabs:navigate', (event) => {
    const next = pageFromHref(event.detail?.href);
    if (!next) return;
    event.preventDefault();
    navigateSpa(next, { syncHeader: false });
  });

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target.closest('a[href]');
    if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
    const next = pageFromHref(anchor.getAttribute('href'));
    if (!next) return;
    event.preventDefault();
    navigateSpa(next, { syncHeader: true });
  });

  const locationRoute = () => {
    const next = pageFromLocation();
    if (next !== page) navigateSpa(next, { historyMode: 'none', syncHeader: true, scrollToTop: false });
  };
  window.addEventListener('popstate', locationRoute);
  window.addEventListener('hashchange', locationRoute);
}

function handleEscape(event) {
  if (!drawerRepo) return;
  if (event.key === 'Escape') { closeDrawer(); return; }
  if (event.key !== 'Tab') return;
  const drawer = document.querySelector('[data-drawer]');
  const focusable = [...(drawer?.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])') || [])];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

async function openDrawer(fullName) {
  const repo = repositories.find((item) => item.fullName === fullName);
  if (!repo) return;
  drawerRepo = repo;
  previousFocus = document.activeElement;
  const drawer = document.querySelector('[data-drawer]');
  const backdrop = document.querySelector('[data-drawer-backdrop]');
  const content = document.querySelector('[data-drawer-content]');
  if (!drawer || !backdrop || !content) return;
  bindLiquidButtons(drawer);
  destroyLiquidButtonsWithin(content);
  content.innerHTML = renderDrawer(repo, { loading: true });
  content.scrollTop = 0;
  await hydrateLiquidGlass(content);
  bindLiquidButtons(content);
  drawer.classList.add('is-open');
  backdrop.classList.add('is-open');
  drawer.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  // The close button uses the shared top-level optical proxy. Its rectangle is
  // synchronized by the LiquidButton controller during ancestor transforms;
  // backdrop pixels remain a real live capture rather than a copied wallpaper.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  watchDrawerTransform(drawer);
  drawer.querySelector('[data-drawer-close]')?.focus();

  const [readmeResult, languagesResult, reader] = await Promise.allSettled([fetchReadme(fullName), fetchLanguages(fullName), import('./github/readme.js')]);
  if (drawerRepo?.fullName !== fullName) return;
  const languages = languagesResult.status === 'fulfilled' ? languagesResult.value.data || {} : {};
  let readme = '';
  let readmeFailed = readmeResult.status !== 'fulfilled' || reader.status !== 'fulfilled';
  if (!readmeFailed && readmeResult.value.text.trim()) {
    const { text, path } = readmeResult.value;
    try {
      readme = reader.value.renderReadme(text, { fullName, path, branch: repo.defaultBranch, dark: document.documentElement.dataset.theme === 'dark' });
    } catch { readmeFailed = true; }
  }
  const { scrollTop } = content;
  destroyLiquidButtonsWithin(content);
  destroyLiquidGlassWithin(content);
  content.innerHTML = renderDrawer(repo, { readme, readmeFailed, languages, loading: false });
  content.scrollTop = scrollTop;
  const article = content.querySelector('[data-readme]');
  if (article) reader.value.watchReadme(article);
  await hydrateLiquidGlass(content);
  bindLiquidButtons(content);
}

let drawerClosePending = false;

async function closeDrawerAfterButtonMotion(event) {
  event?.preventDefault?.();
  if (drawerClosePending || !drawerRepo) return;
  drawerClosePending = true;
  const button = document.querySelector('[data-drawer-close]');
  try {
    // A fast click may happen within one frame, before the press spring becomes
    // visible. The shared LiquidButton completes a real activation pulse and
    // only resolves after the release is stably at rest.
    const controller = button?._liquidButtonController;
    if (controller?.completeActivationAndWait) {
      await controller.completeActivationAndWait({ timeout: 1700, minimumPeak: 0.72 });
    } else {
      await controller?.waitForRest?.({ timeout: 1400, stableFrames: 3 });
    }
  } finally {
    drawerClosePending = false;
  }
  if (drawerRepo) closeDrawer();
}

function closeDrawer() {
  drawerRepo = null;
  const drawerElement = document.querySelector('[data-drawer]');
  const drawerContent = document.querySelector('[data-drawer-content]');
  const focusToRestore = previousFocus;
  previousFocus = null;

  if (drawerContent) {
    destroyLiquidButtonsWithin(drawerContent);
    destroyLiquidGlassWithin(drawerContent);
  }
  document.querySelector('[data-drawer-backdrop]')?.classList.remove('is-open');
  drawerElement?.setAttribute('aria-hidden', 'true');

  if (!drawerElement) {
    document.body.style.overflow = '';
    if (focusToRestore instanceof HTMLElement && focusToRestore.isConnected) focusToRestore.focus();
    return;
  }

  // Keep the close button's real lens alive while the Drawer slides out. The old
  // code suspended it at the first closing frame, which visibly turned it into a
  // plain surface and also froze its sampled backdrop at the old coordinate.
  drawerElement.classList.remove('is-open');
  watchDrawerTransform(drawerElement, {
    onDone: () => {
      drawerElement.querySelector('[data-drawer-close]')?._liquidButtonController?.destroy?.();
      document.body.style.overflow = '';
      if (focusToRestore instanceof HTMLElement && focusToRestore.isConnected) focusToRestore.focus();
    },
  });
}

async function hydrateCurrentView(serial = routeSerial) {
  const main = document.querySelector('#main');
  if (!main || serial !== routeSerial) return;
  prepareReadabilityGlass(main);
  await hydrateLiquidGlass(main);
  if (serial !== routeSerial) return;
  bindLiquidButtons(main);
  if (page === 'glass-ui') bindGlassControls();
  if (page === 'settings') bindSettingsPage(main);
  mountRoute(main);
  if (page === 'macos27') {
    bindMacos27Simulator(main.querySelector('[data-macos27-sim]'));
    bindIos27Simulator(main.querySelector('[data-ios27-sim]'));
  }
  initReveal();
}

function renderCurrentViewWithoutTransition() {
  const main = document.querySelector('#main');
  if (!main) return;
  teardownRoute();
  destroyLiquidButtonsWithin(main);
  destroyLiquidGlassWithin(main);
  main.innerHTML = pageBody();
  bindRouteInteractions();
  hydrateCurrentView();
}

// Live GitHub data lands in place on the homepage: re-rendering the whole view
// would restart the opening scene.
function refreshHomeData(slot) {
  const node = document.querySelector(`#main [data-home-live="${slot}"]`);
  if (!node) return;
  destroyLiquidButtonsWithin(node);
  destroyLiquidGlassWithin(node);
  node.innerHTML = slot === 'projects' ? availabilityList(repositories) : homeActivity(activity, activityState);
  prepareReadabilityGlass(node);
  hydrateLiquidGlass(node).then(() => bindLiquidButtons(node));
  bindProjectCards();
  initReveal();
}

async function navigateSpa(next, {
  historyMode = 'push',
  syncHeader = true,
  scrollToTop = true,
} = {}) {
  if (!routeMeta[next]) next = 'home';
  if (next === page) return;
  const serial = ++routeSerial;
  closeDrawer();

  if (historyMode === 'push') history.pushState({ page: next }, '', routeHref(next));
  else if (historyMode === 'replace') history.replaceState({ page: next }, '', routeHref(next));

  if (syncHeader) {
    const tabs = document.querySelector('.site-nav__tabs[data-liquid-bottom-tabs]');
    setLiquidBottomTabsSelected(tabs, navSection(next), { animate: true });
  }

  const main = document.querySelector('#main');
  const swap = () => {
    if (serial !== routeSerial || !main) return;
    teardownRoute();
    destroyLiquidButtonsWithin(main);
    destroyLiquidGlassWithin(main);
    page = next;
    main.innerHTML = pageBody();
    // Inside the transition, so the new view is never captured half way down.
    if (scrollToTop) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    // Route transitions already provide the entrance motion. Mark reveal nodes
    // visible before the new-view snapshot so we do not crossfade into an
    // intentionally invisible IntersectionObserver state.
    main.querySelectorAll('.reveal').forEach((node) => {
      node.dataset.revealBound = '1';
      node.classList.add('is-visible');
    });
    updateMetadata();
    syncMobileNavbar(page);
    bindRouteInteractions();
  };

  if (document.startViewTransition && main) {
    const root = document.documentElement;
    root.classList.add('is-switching');
    const transition = document.startViewTransition(swap);
    transition.ready.catch(() => {});
    transition.finished.catch(() => {}).then(() => {
      if (serial === routeSerial) root.classList.remove('is-switching');
    });
    try { await transition.updateCallbackDone; } catch {}
  } else {
    swap();
  }

  if (serial !== routeSerial) return;
  await hydrateCurrentView(serial);
  ensureDataForPage(page);
}

function ensureRepos() {
  if (repoPromise || repoState === 'ready' || repoState === 'stale') return repoPromise;
  repoState = 'loading';
  repoPromise = fetchRepositories()
    .then((result) => {
      repositories = sortRepositories(result.data.filter((repo) => !repo.private && repo.name !== '.github').map(normalizeRepository));
      repoState = result.stale ? 'stale' : 'ready';
    })
    .catch(() => {
      repositories = curatedRepositories();
      repoState = 'error';
    })
    .finally(() => {
      repoPromise = null;
      if (page === 'home') refreshHomeData('projects');
      else if (needsRepos()) renderCurrentViewWithoutTransition();
    });
  return repoPromise;
}

function ensureActivity() {
  if (activityPromise || activityState === 'ready') return activityPromise;
  activityState = 'loading';
  activityPromise = fetchOrgActivity()
    .then((result) => {
      activity = Array.isArray(result.data) ? result.data : [];
      activityState = 'ready';
    })
    .catch(() => { activityState = 'error'; })
    .finally(() => {
      activityPromise = null;
      if (page === 'home') refreshHomeData('activity');
      else if (needsActivity()) renderCurrentViewWithoutTransition();
    });
  return activityPromise;
}

function ensureDataForPage(target = page) {
  if (needsRepos(target)) ensureRepos();
  if (needsActivity(target)) ensureActivity();
}

async function boot() {
  initTheme();
  if (!location.hash) history.replaceState({ page }, '', routeHref(page));
  mountedLiquid = getSiteGlassPreferences().liquid;
  mountShell();
  preloadLiquidGlass().catch(() => {});
  await activateShell();
  ensureDataForPage(page);
}

boot();
