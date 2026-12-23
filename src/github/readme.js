import { Marked } from 'marked';
import DOMPurify from 'dompurify';

/*
 * A README, shown the way GitHub shows it.
 *
 * marked reads GitHub's dialect, DOMPurify removes whatever could act on this
 * page, and the rest of this file does what GitHub does around them: relative
 * pictures and links are resolved against the repository, headings get anchors,
 * wide tables scroll on their own, and [!NOTE] quotes become notices.
 *
 * Loaded on demand (see project details in main.js).
 */
const parser = new Marked({ gfm: true, breaks: false });

const CLEAN = {
  USE_PROFILES: { html: true },
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea', 'dialog', 'video', 'audio'],
  FORBID_ATTR: ['style', 'tabindex', 'accesskey', 'autofocus', 'contenteditable', 'popover'],
};

const NOTICES = { NOTE: '说明', TIP: '提示', IMPORTANT: '重要', WARNING: '警告', CAUTION: '当心' };
const slug = (text) => text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
const encode = (path) => path.split('/').map((part) => { try { return encodeURIComponent(decodeURIComponent(part)); } catch { return encodeURIComponent(part); } }).join('/');

/** 'docs/x.png' seen from 'readme/README.md' → 'readme/docs/x.png'; null for a full address. */
function inRepository(href, folder) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) return null;
  const [, path, tail] = href.match(/^([^?#]*)(.*)$/s);
  const parts = path.startsWith('/') ? [] : folder.split('/').filter(Boolean);
  for (const part of path.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return { path: encode(parts.join('/')), tail };
}

export function renderReadme(markdown, { fullName, branch, path = 'README.md', dark = false }) {
  const ref = encode(branch || 'HEAD');
  const folder = path.split('/').slice(0, -1).join('/');
  const page = document.createElement('template');
  page.innerHTML = DOMPurify.sanitize(parser.parse(markdown), CLEAN);
  const root = page.content;
  const all = (selector) => [...root.querySelectorAll(selector)];

  const raw = (href) => {
    const own = inRepository(href, folder);
    if (own) return `https://raw.githubusercontent.com/${fullName}/${ref}/${own.path}`;
    /* A link to GitHub's page about a picture, where the picture was meant. */
    return href.replace(/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/(?:blob|raw)\//i, 'https://raw.githubusercontent.com/$1/');
  };

  /* Only our own class names may survive: the site's styles hang on classes. */
  all('[class]').forEach((node) => {
    const language = node.matches('code') && [...node.classList].find((name) => name.startsWith('language-'));
    node.removeAttribute('class');
    if (language) node.parentElement?.setAttribute('data-language', language.slice(9));
  });
  all('[id], [name]').forEach((node) => {
    const id = node.id || node.getAttribute('name');
    node.removeAttribute('name');
    node.id = `readme-${id}`;
  });

  const taken = new Map();
  all('h1, h2, h3, h4, h5, h6').forEach((node) => {
    const base = slug(node.textContent);
    const seen = taken.get(base) || 0;
    taken.set(base, seen + 1);
    if (!node.id) node.id = `readme-${base}${seen ? `-${seen}` : ''}`;
  });

  /* <picture> follows the theme of this site, not that of the device. */
  all('picture').forEach((picture) => {
    const image = picture.querySelector('img');
    if (!image) { picture.remove(); return; }
    const match = [...picture.querySelectorAll('source')].find((source) => {
      const media = source.getAttribute('media') || '';
      return media.includes('prefers-color-scheme') && media.includes('dark') === dark;
    });
    const source = match?.getAttribute('srcset')?.trim().split(/[\s,]+/)[0];
    if (source) image.setAttribute('src', source);
    picture.replaceWith(image);
  });
  all('source').forEach((node) => node.remove());
  all('img').forEach((image) => {
    const src = image.getAttribute('src') || '';
    const only = src.match(/#gh-(dark|light)-mode-only$/)?.[1];
    if (!src || (only && (only === 'dark') !== dark)) { image.remove(); return; }
    image.removeAttribute('srcset');
    image.setAttribute('src', raw(src));
    image.setAttribute('loading', 'lazy');
    image.setAttribute('decoding', 'async');
    image.setAttribute('referrerpolicy', 'no-referrer');
    if (/^https:\/\/(?:img\.shields\.io|badgen\.net|deepwiki\.com\/badge)|\/badge[./]/i.test(image.getAttribute('src'))) image.className = 'is-badge';
  });

  all('a[href]').forEach((link) => {
    const href = link.getAttribute('href');
    if (href.startsWith('#')) {
      let id = href.slice(1);
      try { id = decodeURIComponent(id); } catch { /* keep it as written */ }
      link.setAttribute('data-readme-jump', `readme-${id}`);
      return;
    }
    const own = inRepository(href, folder);
    if (own) link.setAttribute('href', `https://github.com/${fullName}/blob/${ref}/${own.path}${own.tail}`);
    link.target = '_blank';
    link.rel = 'noreferrer noopener';
  });

  all('table').forEach((table) => {
    const frame = document.createElement('div');
    frame.className = 'readme__table';
    frame.tabIndex = 0;
    table.replaceWith(frame);
    frame.append(table);
  });
  all('input').forEach((box) => { if (box.type === 'checkbox') { box.disabled = true; box.closest('li')?.classList.add('is-task'); } else box.remove(); });
  all('blockquote').forEach((quote) => {
    const first = quote.querySelector('p');
    const kind = first?.innerHTML.match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br>)?\s*/i);
    if (!kind) return;
    first.innerHTML = first.innerHTML.slice(kind[0].length);
    const name = kind[1].toUpperCase();
    quote.className = `readme__notice is-${name.toLowerCase()}`;
    const title = document.createElement('strong');
    title.textContent = NOTICES[name];
    quote.prepend(title);
    if (!first.textContent.trim() && !first.children.length) first.remove();
  });
  return page.innerHTML;
}

/** The same picture from a mirror, for readers GitHub's file host does not reach. */
function mirror(src) {
  const [, name, ref, path] = src.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/([^/]+)\/(.+)$/) || [];
  if (!path) return '';
  return `https://cdn.jsdelivr.net/gh/${name}${ref === 'HEAD' ? '' : `@${ref}`}/${path}`;
}

/** Pictures that fail try the mirror once, then leave their description. */
export function watchReadme(root) {
  root.querySelectorAll('img').forEach((image) => {
    const failed = () => {
      const next = image.dataset.mirrored ? '' : mirror(image.src);
      if (next) { image.dataset.mirrored = 'true'; image.src = next; return; }
      const note = document.createElement('span');
      note.className = image.classList.contains('is-badge') ? 'readme__lost is-badge' : 'readme__lost';
      note.textContent = image.alt || '图片暂时无法载入';
      image.replaceWith(note);
    };
    image.addEventListener('error', failed);
  });
  root.addEventListener('click', (event) => {
    const link = event.target.closest('[data-readme-jump]');
    if (!link) return;
    /* A plain #heading would be read as a route by the hash router. */
    event.preventDefault();
    root.querySelector(`#${CSS.escape(link.dataset.readmeJump)}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
}
