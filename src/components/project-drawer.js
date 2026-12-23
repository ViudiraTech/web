import { icons } from '../utils/icons.js';
import { formatDate } from '../github/repositories.js';
import { escapeHtml } from '../utils/html.js';
import { liquidButton } from './liquid-button.js';
import { siteAction } from './site-action.js';
import { isSiteLiquidEnabled } from '../glass/site-preferences.js';
import { CATEGORY_LABELS } from '../github/repositories.js';
import { FEATURED_PROJECTS } from '../data/organization.js';

function closeButton() {
  if (!isSiteLiquidEnabled()) {
    return `<button class="icon-button drawer-close-floating" type="button" aria-label="关闭项目详情" data-drawer-close>${icons.close(19)}</button>`;
  }
  return liquidButton({ label: icons.close(19), preset: 'catalog-button-surface', className: 'catalog-icon-button drawer-close-floating', live: true, portal: true, attributes: 'aria-label="关闭项目详情" data-drawer-close data-glass-settings-scope="site"' });
}

function meta(label, value) {
  if (value === null || value === undefined || value === '') return '';
  return `<div class="drawer-meta"><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`;
}

export function drawerShell() {
  // On a phone the sheet fills the screen and has no visible edge to bend.
  const flat = window.matchMedia?.('(max-width: 760px)').matches ? ' data-glass-surface-only="true"' : '';
  return `<div class="drawer-backdrop" data-drawer-backdrop></div>
    <aside class="project-drawer" aria-hidden="true" aria-label="项目详情" data-drawer data-glass-settings-scope="site">
      <span class="project-drawer__glass liquid-glass" data-glass-preset="site-sheet" data-glass-live="true"${flat} aria-hidden="true"></span>
      <div class="project-drawer__surface">
        ${closeButton()}
        <div class="project-drawer__content" data-drawer-content>
          <div class="loading-state">选择一个项目，查看详细信息。</div>
        </div>
      </div>
    </aside>`;
}

function stripMarkdown(markdown = '') {
  return markdown
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[>*_~|-]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function readmeExcerpt(text) {
  const clean = stripMarkdown(text);
  if (!clean) return '这份 README 没有可以显示的文本摘要。';
  const excerpt = clean.length > 1200 ? `${clean.slice(0, 1200).trim()}…` : clean;
  return escapeHtml(excerpt);
}

function languageView(languages = {}) {
  const entries = Object.entries(languages).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, bytes]) => sum + bytes, 0) || 1;
  if (!entries.length) return '<p class="muted">GitHub 没有返回语言统计。</p>';
  return `<div class="language-bars">${entries.slice(0, 7).map(([name, bytes]) => {
    const pct = (bytes / total) * 100;
    return `<div class="language-row"><span>${escapeHtml(name)}</span><div class="language-track"><span style="width:${pct.toFixed(1)}%"></span></div><span class="language-pct">${pct.toFixed(1)}%</span></div>`;
  }).join('')}</div>`;
}

export function renderDrawer(repo, { readme = '', languages = {}, loading = false } = {}) {
  const curated = FEATURED_PROJECTS.find((project) => project.name === repo.name);
  return `
    <section class="drawer-summary drawer-summary--plain">
      <div class="drawer-summary__content">
        <div class="drawer-head"><span class="kicker">${escapeHtml(CATEGORY_LABELS[repo.category] || repo.category)}</span></div>
        <h2 class="drawer-title">${escapeHtml(curated?.title || repo.name)}</h2>
        <p class="drawer-desc">${escapeHtml(curated ? `${curated.tagline}。${curated.copy}` : repo.description)}</p>
        <div class="drawer-meta-grid">
          ${meta('语言', repo.language || '—')}${meta('Stars', repo.stars ?? '—')}${meta('Forks', repo.forks ?? '—')}${meta('许可证', repo.license || '未标注')}${meta('最近推送', formatDate(repo.pushedAt || repo.updatedAt))}${meta('默认分支', repo.defaultBranch || '—')}
        </div>
      </div>
    </section>
    <section class="drawer-section drawer-section-card"><h4>主题</h4><div class="chip-row">${repo.topics.length ? repo.topics.map((x) => `<span class="chip">${escapeHtml(x)}</span>`).join('') : '<span class="muted">未设置主题</span>'}</div></section>
    <section class="drawer-section drawer-section-card"><h4>语言构成</h4>${loading ? '<p class="muted">正在读取语言统计…</p>' : languageView(languages)}</section>
    <section class="drawer-section drawer-section-card"><h4>README 摘要</h4><div class="readme-summary">${loading ? '正在读取 README…' : readmeExcerpt(readme)}</div></section>
    <div class="button-row drawer-actions">
      ${siteAction({ label: `${icons.github(17)} 查看 GitHub`, href: repo.url, variant: 'primary', external: true, sampleMode: 'dynamic' })}
      ${repo.homepage ? siteAction({ label: `${icons.external(16)} 项目主页`, href: repo.homepage, external: true, sampleMode: 'dynamic' }) : ''}
    </div>`;
}
