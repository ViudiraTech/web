/*
 * Artwork shared by the two OS 27 easter eggs.
 *
 * appIcon()  Full-colour app icons. Each is an SVG document in a data URI, so
 *            the browser rasterises it once and moves it as a plain image.
 * symbol()   One-colour interface symbols, inline and drawn in currentColor.
 */

const uri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

/* Superellipse outline: continuous corners instead of circular ones. */
function squircle(size, inset = 0, n = 5) {
  const r = size / 2 - inset;
  const points = [];
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const x = size / 2 + Math.sign(c) * r * Math.abs(c) ** (2 / n);
    const y = size / 2 + Math.sign(s) * r * Math.abs(s) ** (2 / n);
    points.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
}
const TILE = squircle(120, 0.5);
const RIM = squircle(120, 1.4);

const stops = (colors) => colors.map((c, i) => `<stop offset="${(i / (colors.length - 1)).toFixed(3)}" stop-color="${c}"/>`).join('');
const down = (id, ...colors) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(colors)}</linearGradient>`;
const slant = (id, ...colors) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops(colors)}</linearGradient>`;

function tile({ defs = '', bg = '#fff', art = '', rim = 0.75, shade = 0.16 }) {
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="240" height="240" viewBox="0 0 120 120"><defs><clipPath id="t"><path d="${TILE}"/></clipPath><linearGradient id="rim" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${rim}"/><stop offset=".34" stop-color="#fff" stop-opacity=".08"/><stop offset=".66" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity="${rim * 0.62}"/></linearGradient><filter id="s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2.2" stdDeviation="2.4" flood-color="#000" flood-opacity="${shade}"/></filter>${defs}</defs><g clip-path="url(#t)"><rect width="120" height="120" fill="${bg}"/>${art}</g><path d="${RIM}" fill="none" stroke="url(#rim)" stroke-width="1.8"/></svg>`);
}

const rays = (n, draw) => Array.from({ length: n }, (_, i) => draw((i * 360) / n, i)).join('');
const FONT = "-apple-system,'SF Pro Display','Helvetica Neue','Segoe UI',Arial,sans-serif";

function gearPath(teeth, outer, inner, cx = 60, cy = 60) {
  const out = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i += 1) {
    const a = i * step;
    [[-0.27, inner], [-0.17, outer], [0.17, outer], [0.27, inner]].forEach(([k, r]) => {
      out.push(`${(cx + Math.cos(a + k * step) * r).toFixed(2)} ${(cy + Math.sin(a + k * step) * r).toFixed(2)}`);
    });
  }
  return `M${out.join('L')}Z`;
}

const art = {
  finder: () => tile({
    defs: down('a', '#38c6ff', '#1484f5') + down('b', '#f6fbff', '#cfe6fb'),
    bg: 'url(#a)',
    art: `<path d="M66 0c-7 18-11 37-11.500 58.500h13c-.6 21 1.200 41 6.300 61.500H120V0Z" fill="url(#b)"/>
      <g fill="none" stroke="#10243f" stroke-width="4.600" stroke-linecap="round"><path d="M36 39v10M84 39v10"/><path d="M27 77c20 16.500 46 16.500 66 0"/><path d="M66 1c-7 18-11 37-11.500 57.500h13c-.6 21 1.200 41 6.300 60.500" stroke-width="3.400"/></g>`,
  }),
  apps: () => tile({
    defs: down('a', '#fdfdff', '#dfe3ea'),
    bg: 'url(#a)',
    art: ['#ff5f57', '#ff9f0a', '#ffd60a', '#32d74b', '#40c8e0', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f']
      .map((c, i) => `<rect x="${23 + (i % 3) * 27}" y="${23 + Math.floor(i / 3) * 27}" width="20" height="20" rx="6.500" fill="${c}" filter="url(#s)"/>`).join(''),
    shade: 0.2,
  }),
  safari: () => tile({
    defs: down('a', '#ffffff', '#e4e9ef') + down('b', '#2fc3ff', '#1261ec') + slant('n', '#ff6d62', '#ee2d23'),
    bg: 'url(#a)',
    art: `<circle cx="60" cy="60" r="47" fill="url(#b)" filter="url(#s)"/>
      <g stroke="#fff" stroke-linecap="round">${rays(72, (a, i) => `<path d="M60 ${i % 2 ? 17.500 : 16.500}V${i % 2 ? 20.500 : 23.500}" stroke-width="${i % 2 ? 0.9 : 1.5}" opacity="${i % 2 ? 0.75 : 1}" transform="rotate(${a} 60 60)"/>`)}</g>
      <g filter="url(#s)" transform="rotate(45 60 60)"><path d="M60 22 67.500 60h-15Z" fill="url(#n)"/><path d="M60 98 52.500 60h15Z" fill="#fff"/><path d="M60 98 60 60h7.500Z" fill="#d5dde8"/><path d="M60 22 60 60h7.500Z" fill="#c81f18" opacity=".55"/></g>`,
    shade: 0.24,
  }),
  messages: () => tile({
    defs: down('a', '#6df07b', '#0fc02e') + down('b', '#ffffff', '#e9ffec'),
    bg: 'url(#a)',
    art: '<path filter="url(#s)" fill="url(#b)" d="M60 27c-23 0-41 14-41 31.500 0 10.700 6.700 20 17 25.600-.9 4.800-3.600 9.300-7.300 12.400 7.600-.4 14.600-3.200 19.700-7.800 3.700.8 7.600 1.300 11.600 1.300 23 0 41-14 41-31.500S83 27 60 27Z"/>',
  }),
  mail: () => tile({
    defs: down('a', '#54c7ff', '#1470f0') + down('b', '#ffffff', '#e3efff'),
    bg: 'url(#a)',
    art: '<g filter="url(#s)"><rect x="20" y="33" width="80" height="55" rx="9" fill="url(#b)"/><path d="M23 37.500 52.500 63.500c4.500 3.900 10.500 3.900 15 0L97 37.500" fill="none" stroke="#6db4ff" stroke-width="3.200" stroke-linecap="round"/><path d="m24 84 24-22M96 84 72 62" stroke="#a9d2ff" stroke-width="2.600" stroke-linecap="round"/></g>',
  }),
  phone: () => tile({
    defs: down('a', '#6df07b', '#0fc02e'),
    bg: 'url(#a)',
    art: '<path filter="url(#s)" fill="#fff" d="M41.500 26.500c-2.300-2.300-5.700-2.500-8.200-.4l-5.200 4.500c-3.400 3-4.900 7.500-4 12 5.300 26.600 26.700 48 53.300 53.300 4.500.9 9-.6 12-4l4.500-5.200c2.100-2.500 1.900-5.900-.4-8.200L80.700 65.700c-2.400-2.400-6.100-2.500-8.700-.5l-5.800 4.700c-1.100.9-2.600 1-3.800.2a46 46 0 0 1-12.500-12.500c-.8-1.200-.7-2.700.2-3.800l4.700-5.800c2.100-2.600 1.900-6.300-.5-8.700Z"/>',
  }),
  photos: () => tile({
    defs: down('a', '#ffffff', '#eef0f4'),
    bg: 'url(#a)',
    art: `<g style="isolation:isolate">${[['#ff9500', 0], ['#ffcc00', 45], ['#a4cf30', 90], ['#30b94e', 135], ['#28a7e6', 180], ['#5a6fe0', 225], ['#b052cf', 270], ['#ff3b4a', 315]]
      .map(([c, a]) => `<rect x="47" y="16" width="26" height="43" rx="13" fill="${c}" fill-opacity=".86" style="mix-blend-mode:multiply" transform="rotate(${a} 60 60)"/>`).join('')}</g>`,
    rim: 0.9,
  }),
  camera: () => tile({
    defs: down('a', '#f5f6f8', '#c9ced6') + down('b', '#4b5059', '#1e2126') + slant('l', '#3d6aa8', '#0b1220'),
    bg: 'url(#a)',
    art: `<path filter="url(#s)" fill="url(#b)" d="M43 34.500c1.200-3 3.300-4.500 6.500-4.500h21c3.200 0 5.300 1.500 6.500 4.500l1.700 4.500H90a10 10 0 0 1 10 10v31a10 10 0 0 1-10 10H30a10 10 0 0 1-10-10V49a10 10 0 0 1 10-10h11.300Z"/>
      <circle cx="60" cy="63" r="19.500" fill="#f2f4f7"/><circle cx="60" cy="63" r="16.500" fill="#14171c"/><circle cx="60" cy="63" r="12" fill="url(#l)"/><circle cx="55" cy="58" r="3.600" fill="#fff" opacity=".7"/><circle cx="65" cy="68" r="1.800" fill="#9cc8ff" opacity=".7"/><circle cx="88" cy="50" r="3" fill="#ffc93c"/>`,
    shade: 0.3,
  }),
  calendar: () => {
    const now = new Date();
    return tile({
      defs: down('a', '#ffffff', '#f0f1f4'),
      bg: 'url(#a)',
      art: `<text x="60" y="35" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="600" fill="#ff3b30">${'日一二三四五六'[now.getDay()] === '日' ? '周日' : `周${'日一二三四五六'[now.getDay()]}`}</text>
        <text x="60" y="95" text-anchor="middle" font-family="${FONT}" font-size="66" font-weight="300" letter-spacing="-2" fill="#16181c">${now.getDate()}</text>`,
      rim: 0.9,
    });
  },
  notes: () => tile({
    defs: down('a', '#ffffff', '#f1f1ee') + down('b', '#ffe066', '#ffc414'),
    bg: 'url(#a)',
    art: `<rect width="120" height="33" fill="url(#b)"/><path d="M0 33h120" stroke="#d6a200" stroke-opacity=".45" stroke-width="1.200"/>
      <g fill="#c9c9c6">${Array.from({ length: 17 }, (_, i) => `<circle cx="${5 + i * 6.900}" cy="39.500" r="1.350"/>`).join('')}</g><path d="M0 62h120M0 81h120M0 100h120" stroke="#d3d4d6" stroke-width="1.900"/>`,
    rim: 0.9,
  }),
  music: () => tile({
    defs: down('a', '#ff6a7d', '#f5173b') + down('b', '#ffffff', '#ffe4e8'),
    bg: 'url(#a)',
    art: '<path filter="url(#s)" fill="url(#b)" d="M86 27.500c0-2.700-2.300-4.600-5-4.100L50.500 29.200c-2.300.4-4 2.500-4 4.900v41.200c-2-.7-4.400-.8-6.900-.2-7 1.700-11.700 7.600-10.500 13.200 1.200 5.600 7.900 8.700 14.900 7 6-1.500 9.300-6 9.300-10.900V48.200l25.900-5v24.100c-2-.7-4.400-.8-6.900-.2-7 1.700-11.700 7.600-10.500 13.200 1.200 5.600 7.900 8.700 14.900 7 6-1.500 9.300-6 9.300-10.900Z"/>',
  }),
  settings: () => tile({
    defs: down('a', '#eceff3', '#aeb5bf') + down('b', '#8d95a1', '#565d68') + down('c', '#fbfcfd', '#d5dae1'),
    bg: 'url(#a)',
    art: `<g filter="url(#s)"><path d="${gearPath(28, 48, 42.5)}" fill="url(#b)"/><circle cx="60" cy="60" r="37.500" fill="url(#c)"/><path d="${gearPath(20, 33, 28.5)}" fill="url(#b)"/><circle cx="60" cy="60" r="24.500" fill="url(#c)"/>
      <g stroke="#6c7480" stroke-width="5">${rays(3, (a) => `<path d="M60 60V28" transform="rotate(${a + 90} 60 60)"/>`)}</g><circle cx="60" cy="60" r="8.500" fill="url(#b)"/><circle cx="60" cy="60" r="3.400" fill="#e9edf2"/></g>`,
    shade: 0.28,
  }),
  terminal: () => tile({
    defs: down('a', '#4a4f57', '#15171b') + down('b', '#1d2025', '#0a0b0d'),
    bg: 'url(#a)',
    art: '<rect x="9" y="9" width="102" height="102" rx="20" fill="url(#b)"/><path d="m27 34 14 12-14 12" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M48 60h22" stroke="#fff" stroke-width="6" stroke-linecap="round"/>',
    rim: 0.5,
  }),
  weather: () => tile({
    defs: down('a', '#1f7ff0', '#6cc3ff') + down('b', '#ffe34d', '#ffab00') + down('c', '#ffffff', '#dcecfd'),
    bg: 'url(#a)',
    art: '<circle cx="46" cy="47" r="20" fill="url(#b)"/><path filter="url(#s)" fill="url(#c)" d="M50 90c-10.500 0-18.500-7-18.500-16 0-8.500 6.600-15 15.200-15.700C50.300 49 58.700 43.500 68 43.500c12.600 0 22.800 9.200 23.700 21C98 66.700 102 72 102 78c0 7-5.700 12-13.400 12Z"/>',
  }),
  maps: () => tile({
    defs: down('a', '#c5ecae', '#97d984') + down('b', '#51b6ff', '#1d7df2'),
    bg: 'url(#a)',
    art: '<path d="M-4 86C24 74 34 96 62 88s34-30 64-26v62H-4Z" fill="#8fd0fb"/><path d="M84-4c-6 30-28 42-52 52S-2 66-4 74" fill="none" stroke="#fff" stroke-width="15"/><path d="M84-4c-6 30-28 42-52 52S-2 66-4 74" fill="none" stroke="#ffd257" stroke-width="9"/><path d="m18-4 46 60 60 34" fill="none" stroke="#fff" stroke-width="9"/><g filter="url(#s)"><circle cx="62" cy="58" r="25" fill="#fff"/><circle cx="62" cy="58" r="21.500" fill="url(#b)"/><path d="m62 43 11.500 27.500L62 64.500 50.500 70.500Z" fill="#fff"/></g>',
    shade: 0.26,
  }),
  clock: () => {
    const now = new Date();
    const m = now.getMinutes() * 6;
    const h = (now.getHours() % 12) * 30 + m / 12;
    return tile({
      defs: down('a', '#33363c', '#08090b') + down('b', '#ffffff', '#e8ebef'),
      bg: 'url(#a)',
      art: `<circle cx="60" cy="60" r="47" fill="url(#b)"/><g stroke="#23262b" stroke-linecap="round">${rays(60, (a, i) => (i % 5 ? '' : `<path d="M60 18.500v5.500" stroke-width="2.600" transform="rotate(${a} 60 60)"/>`))}</g>
        <g stroke="#14161a" stroke-linecap="round"><path d="M60 60V37" stroke-width="5" transform="rotate(${h.toFixed(1)} 60 60)"/><path d="M60 60V25" stroke-width="3.600" transform="rotate(${m} 60 60)"/></g><path d="M60 69V22" stroke="#ff9500" stroke-width="1.700" stroke-linecap="round" transform="rotate(212 60 60)"/><circle cx="60" cy="60" r="3.600" fill="#ff9500"/>`,
      rim: 0.45,
    });
  },
  store: () => tile({
    defs: down('a', '#3cc6ff', '#1463f0') + down('b', '#ffffff', '#e2f0ff'),
    bg: 'url(#a)',
    art: '<g filter="url(#s)" stroke="url(#b)" stroke-width="8.600" stroke-linecap="round" fill="none"><path d="M66.500 29.500 40 75.500M53.500 29.500 84.500 83.500M24 75.500h43M84 75.500h12M34.500 85l-3 5"/></g>',
  }),
  files: () => tile({
    defs: down('a', '#ffffff', '#e7ebf1') + down('b', '#58c4ff', '#1c86f5') + down('c', '#8ad8ff', '#3aa2fb'),
    bg: 'url(#a)',
    art: '<g filter="url(#s)"><path d="M20 40a8 8 0 0 1 8-8h19c2.600 0 4.700.9 6.400 2.700l4 4.300H92a8 8 0 0 1 8 8v8H20Z" fill="url(#b)"/><rect x="20" y="46" width="80" height="44" rx="8.500" fill="url(#c)"/></g>',
  }),
  calculator: () => tile({
    defs: down('a', '#4b4f56', '#16181b'),
    bg: 'url(#a)',
    art: ['#a9adb5', '#a9adb5', '#ff9f0a', '#5c6068', '#5c6068', '#ff9f0a', '#5c6068', '#5c6068', '#ff9f0a']
      .map((c, i) => `<circle cx="${33 + (i % 3) * 27}" cy="${33 + Math.floor(i / 3) * 27}" r="10.800" fill="${c}"/>`).join('')
      + '<g stroke="#fff" stroke-width="2.600" stroke-linecap="round"><path d="M81.500 33h11M87 27.500v11M81.500 60h11M81.500 85h11M81.500 89.500h11"/></g>',
    rim: 0.5,
  }),
  reminders: () => tile({
    defs: down('a', '#ffffff', '#eceef2'),
    bg: 'url(#a)',
    art: [['#0a84ff', 32], ['#ff3b30', 60], ['#ff9500', 88]].map(([c, y]) => `<circle cx="29" cy="${y}" r="8" fill="none" stroke="${c}" stroke-width="2.600"/><circle cx="29" cy="${y}" r="4.400" fill="${c}"/><path d="M46 ${y}h52" stroke="#c9cdd4" stroke-width="3.400" stroke-linecap="round"/>`).join(''),
    rim: 0.9,
  }),
  trash: () => uri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120"><defs>${down('a', '#ffffff', '#cfd6df')}<linearGradient id="b" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".78"/><stop offset=".5" stop-color="#e9eef4" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity=".7"/></linearGradient></defs><path d="M22 27h76l-8.500 78c-.6 5-3.500 7.500-8.500 7.500H39c-5 0-7.900-2.500-8.500-7.500Z" fill="url(#b)" stroke="#fff" stroke-opacity=".9" stroke-width="1.600"/><g stroke="#8d97a5" stroke-opacity=".55" stroke-width="2.200" stroke-linecap="round"><path d="M39 39l5.500 62M53 39l2.300 62M67 39l-2.300 62M81 39l-5.500 62"/></g><rect x="17" y="17" width="86" height="12" rx="6" fill="url(#a)" stroke="#fff" stroke-width="1.200"/></svg>`),
};

const cache = new Map();
/** Data URI for an app icon. */
export function appIconUrl(name) {
  if (!cache.has(name)) cache.set(name, (art[name] || art.files)());
  return cache.get(name);
}
export function appIcon(name, className = '') {
  return `<img class="os-icon${className ? ` ${className}` : ''}" src="${appIconUrl(name)}" alt="" draggable="false" decoding="async" />`;
}

/* Documents and folders for Finder and Files. */
const fileArt = {
  folder: () => uri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="200" viewBox="0 0 120 100"><defs>${down('a', '#5cc0f8', '#2f97ea')}${down('b', '#9ddcff', '#5bb8f7')}</defs><path d="M6 20a9 9 0 0 1 9-9h27c3 0 5.400 1 7.400 3.200l5 5.300H105a9 9 0 0 1 9 9V48H6Z" fill="url(#a)"/><rect x="6" y="28" width="108" height="63" rx="9.500" fill="url(#b)"/><path d="M15 29.200h90" stroke="#fff" stroke-opacity=".65" stroke-width="1.600" stroke-linecap="round"/></svg>`),
  sheet: (label, tint) => uri(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240" viewBox="0 0 100 120"><defs>${down('a', '#ffffff', '#eceff3')}</defs><path d="M10 12a8 8 0 0 1 8-8h43l29 29v75a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8Z" fill="url(#a)" stroke="#000" stroke-opacity=".14"/><path d="M61 4v21a8 8 0 0 0 8 8h21Z" fill="#dfe4ea" stroke="#000" stroke-opacity=".1"/><g stroke="#c5cbd3" stroke-width="3" stroke-linecap="round"><path d="M23 47h54M23 57h54M23 67h38"/></g><text x="50" y="100" text-anchor="middle" font-family="${FONT}" font-size="17" font-weight="700" fill="${tint}">${label}</text></svg>`),
};
export function fileIconUrl(kind, label = '') {
  const key = `file:${kind}:${label}`;
  if (!cache.has(key)) {
    const tint = { C: '#3573d9', MD: '#5b6472', JS: '#c79a00', PDF: '#e0362c', TXT: '#5b6472', ISO: '#7a52d8' }[label] || '#5b6472';
    cache.set(key, kind === 'folder' ? fileArt.folder() : fileArt.sheet(label, tint));
  }
  return cache.get(key);
}

/* Interface symbols ------------------------------------------------------- */
const line = (body, width = 1.7) => `<g fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
const solid = (d) => `<path fill="currentColor" fill-rule="evenodd" d="${d}"/>`;

const symbols = {
  logo: ['0 0 24 24', '<path fill="currentColor" d="M3.600 5h5l3.500 9.400L15.700 5h4.700l-6.300 14.500h-4Z"/>'],
  wifi: ['0 0 24 18', solid('M12 1.200c4.400 0 8.400 1.700 11.300 4.600.4.400.4.900 0 1.300l-1.300 1.300c-.3.300-.9.300-1.200 0A12.500 12.500 0 0 0 12 4.800c-3.400 0-6.500 1.300-8.800 3.600-.3.300-.9.300-1.200 0L.7 7.100c-.4-.4-.4-.9 0-1.300A16 16 0 0 1 12 1.200Zm0 6c2.700 0 5.200 1.100 7 2.900.4.400.4.900 0 1.300l-1.300 1.300c-.3.300-.8.300-1.200 0a6.400 6.400 0 0 0-9 0c-.4.300-.9.300-1.200 0L5 11.400c-.4-.4-.4-.9 0-1.300a10 10 0 0 1 7-2.900Zm0 6c1 0 2 .4 2.700 1 .4.400.4.900.1 1.300l-2.200 2.200c-.3.300-.9.300-1.200 0l-2.200-2.200c-.3-.4-.3-.9.100-1.300.700-.6 1.700-1 2.700-1Z')],
  cellular: ['0 0 24 18', '<rect x="0" y="11.500" width="4.600" height="6" rx="1.400" fill="currentColor"/><rect x="6.400" y="8" width="4.600" height="9.500" rx="1.400" fill="currentColor"/><rect x="12.800" y="4.300" width="4.600" height="13.200" rx="1.400" fill="currentColor"/><rect x="19.200" y=".5" width="4.600" height="17" rx="1.400" fill="currentColor"/>'],
  battery: ['0 0 32 16', '<rect x=".75" y=".75" width="27" height="14.500" rx="4.600" fill="none" stroke="currentColor" stroke-opacity=".42" stroke-width="1.300"/><rect x="2.700" y="2.700" width="19.500" height="10.600" rx="2.900" fill="currentColor"/><path d="M29.400 5.300c1.500.4 2.300 1.500 2.300 2.700s-.8 2.300-2.300 2.700Z" fill="currentColor" fill-opacity=".45"/>'],
  search: ['0 0 24 24', line('<circle cx="10.500" cy="10.500" r="6.600"/><path d="m15.500 15.500 5 5"/>', 2.1)],
  controls: ['0 0 24 24', '<rect x="2" y="3.400" width="20" height="7.600" rx="3.800" fill="none" stroke="currentColor" stroke-width="1.700"/><circle cx="17.900" cy="7.200" r="2.100" fill="currentColor"/><rect x="2" y="13" width="20" height="7.600" rx="3.800" fill="currentColor"/>'],
  chevron: ['0 0 24 24', line('<path d="m9 5 7 7-7 7"/>', 2.4)],
  back: ['0 0 24 24', line('<path d="m15.500 4.500-7.500 7.500 7.500 7.500"/>', 2.3)],
  forward: ['0 0 24 24', line('<path d="m8.500 4.500 7.500 7.500-7.500 7.500"/>', 2.3)],
  down: ['0 0 24 24', line('<path d="m5 9 7 7 7-7"/>', 2.4)],
  plus: ['0 0 24 24', line('<path d="M12 4.500v15M4.500 12h15"/>', 2)],
  minus: ['0 0 24 24', line('<path d="M4.500 12h15"/>', 2)],
  close: ['0 0 24 24', line('<path d="m6 6 12 12M18 6 6 18"/>', 2.2)],
  sidebar: ['0 0 24 24', line('<rect x="2.500" y="4.500" width="19" height="15" rx="3.600"/><path d="M9 4.500v15M5 8h1.500M5 11h1.500"/>', 1.6)],
  grid: ['0 0 24 24', line('<rect x="3.500" y="3.500" width="7" height="7" rx="1.800"/><rect x="13.500" y="3.500" width="7" height="7" rx="1.800"/><rect x="3.500" y="13.500" width="7" height="7" rx="1.800"/><rect x="13.500" y="13.500" width="7" height="7" rx="1.800"/>', 1.7)],
  list: ['0 0 24 24', line('<path d="M8.500 6h12M8.500 12h12M8.500 18h12M4 6h.01M4 12h.01M4 18h.01"/>', 2)],
  share: ['0 0 24 24', line('<path d="M12 15V3m0 0L8 7m4-4 4 4M7 10.500H5.500v10h13v-10H17"/>')],
  compose: ['0 0 24 24', line('<path d="M11 4.500H6.500a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V13"/><path d="m9.500 14.500.5-3 8.300-8.300a1.700 1.700 0 0 1 2.500 2.500L12.500 14Z"/>')],
  trash: ['0 0 24 24', line('<path d="M4 6.500h16M9 6.500V4.700c0-.7.5-1.200 1.200-1.200h3.600c.7 0 1.200.5 1.200 1.200v1.800M6 6.500l.9 12.200a2 2 0 0 0 2 1.800h6.200a2 2 0 0 0 2-1.800L18 6.500M10 10.500l.3 6M14 10.500l-.3 6"/>', 1.6)],
  folder: ['0 0 24 24', line('<path d="M2.800 8V6.800a2.300 2.300 0 0 1 2.300-2.300h3.700c.7 0 1.300.3 1.800.8l1.200 1.200h7.100a2.300 2.300 0 0 1 2.300 2.300v8.400a2.300 2.300 0 0 1-2.300 2.300H5.100a2.300 2.300 0 0 1-2.300-2.300ZM2.800 10h18.400"/>', 1.6)],
  doc: ['0 0 24 24', line('<path d="M6 5a2 2 0 0 1 2-2h5.500L18.500 8v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2ZM13.300 3v5.200h5.200M9 12.500h6.500M9 16h6.500"/>', 1.6)],
  desktop: ['0 0 24 24', line('<rect x="2.500" y="4" width="19" height="13" rx="2.600"/><path d="M9 20.500h6M12 17v3.500"/>', 1.6)],
  download: ['0 0 24 24', line('<circle cx="12" cy="12" r="9"/><path d="M12 7v9.500m0 0-3.800-3.800M12 16.500l3.800-3.800"/>', 1.6)],
  clock: ['0 0 24 24', line('<circle cx="12" cy="12" r="9"/><path d="M12 6.800V12l3.400 2.400"/>', 1.7)],
  airdrop: ['0 0 24 24', line('<path d="M7.200 17.500a7.200 7.200 0 1 1 9.600 0M9.300 14.800a3.800 3.800 0 1 1 5.400 0"/><path d="m12 13.500 4.500 7h-9Z" fill="currentColor" stroke="none"/>', 1.7)],
  bluetooth: ['0 0 24 24', line('<path d="m6.500 7.500 11 9-5.500 4.500V3l5.500 4.500-11 9"/>', 1.8)],
  airplane: ['0 0 24 24', solid('M21.800 12c0-1.100-1.500-1.800-3.300-1.800h-4.200L9.200 3.300c-.3-.4-.7-.6-1.100-.6H6.700l2.600 7.500H5.100L3.400 8H2.200l1 4-1 4h1.200l1.700-2.200h4.200l-2.600 7.500h1.400c.4 0 .8-.2 1.100-.6l5.100-6.900h4.200c1.800 0 3.300-.7 3.300-1.800Z')],
  moon: ['0 0 24 24', solid('M20.800 14.700A9 9 0 0 1 9.300 3.200c.2-.6-.4-1-.9-.8a9.900 9.900 0 1 0 13.200 13.200c.2-.5-.2-1.100-.8-.9Z')],
  sun: ['0 0 24 24', '<circle cx="12" cy="12" r="4.600" fill="currentColor"/>' + line('<path d="M12 2v2.200M12 19.800V22M2 12h2.200M19.800 12H22M4.900 4.900l1.600 1.600M17.500 17.500l1.600 1.600M19.100 4.900l-1.600 1.600M6.500 17.500l-1.600 1.600"/>', 2)],
  speaker: ['0 0 24 24', solid('M12.300 4.300v15.400c0 .8-1 1.300-1.600.7L6.300 16.500H3.800C2.800 16.500 2 15.700 2 14.700V9.300c0-1 .8-1.800 1.800-1.800h2.500l4.400-3.900c.6-.6 1.600-.1 1.600.7Z') + line('<path d="M15.500 9a4.300 4.300 0 0 1 0 6M18.200 6.200a8.200 8.200 0 0 1 0 11.600"/>', 1.9)],
  play: ['0 0 24 24', solid('M7 4.700c0-1.100 1.200-1.800 2.200-1.200l11 6.900c1 .6 1 2.100 0 2.700l-11 6.900c-1 .6-2.200-.1-2.200-1.200Z')],
  pause: ['0 0 24 24', '<rect x="5.500" y="4" width="4.700" height="16" rx="1.500" fill="currentColor"/><rect x="13.800" y="4" width="4.700" height="16" rx="1.500" fill="currentColor"/>'],
  next: ['0 0 28 24', solid('M2.500 6c0-1 1.100-1.600 1.900-1.100l9 5.800c.7.500.7 1.500 0 2l-9 5.800c-.8.500-1.900-.1-1.900-1.100Zm12 0c0-1 1.100-1.600 1.900-1.100l9 5.800c.7.500.7 1.500 0 2l-9 5.800c-.8.500-1.900-.1-1.900-1.100Z')],
  previous: ['0 0 28 24', solid('M25.500 6c0-1-1.100-1.600-1.900-1.100l-9 5.800c-.7.500-.7 1.500 0 2l9 5.800c.8.500 1.900-.1 1.900-1.100Zm-12 0c0-1-1.100-1.600-1.900-1.100l-9 5.800c-.7.500-.7 1.500 0 2l9 5.800c.8.500 1.900-.1 1.900-1.100Z')],
  lock: ['0 0 24 24', solid('M7 9.500V7.300a5 5 0 0 1 10 0v2.200c1.400.2 2.300 1.200 2.300 2.700v6.100c0 1.700-1.100 2.700-2.800 2.700h-9c-1.700 0-2.800-1-2.800-2.700v-6.100c0-1.500.9-2.500 2.300-2.700Zm2-.1h6v-2a3 3 0 0 0-6 0Z')],
  torch: ['0 0 24 24', solid('M7 2.500h10c.6 0 1 .4 1 1v1.300H6V3.500c0-.6.4-1 1-1ZM6 6.300h12c0 2.300-1 3.300-2 4.700-.6.800-.8 1.500-.8 2.500v6.300c0 1-.8 1.700-1.700 1.700h-3c-.9 0-1.700-.7-1.700-1.700v-6.300c0-1-.2-1.700-.8-2.500-1-1.400-2-2.400-2-4.700Zm6 6a1.300 1.300 0 1 0 0 2.700 1.300 1.300 0 0 0 0-2.700Z')],
  camera: ['0 0 24 24', solid('M8.200 5.300c.4-1 1.100-1.500 2.200-1.500h3.200c1.100 0 1.800.5 2.200 1.500l.4 1h2.600c1.700 0 2.700 1 2.700 2.700v8c0 1.700-1 2.700-2.700 2.700H5.200c-1.700 0-2.700-1-2.700-2.700V9c0-1.700 1-2.700 2.700-2.700h2.600ZM12 8.600a4.300 4.300 0 1 0 0 8.600 4.300 4.300 0 0 0 0-8.600Zm0 1.700a2.600 2.600 0 1 1 0 5.200 2.600 2.600 0 0 1 0-5.200Z')],
  timer: ['0 0 24 24', line('<path d="M12 3v3.600M6 6.300a8.600 8.600 0 1 0 12 0"/><path d="m8.500 9 3.500 4"/>', 1.9)],
  calculator: ['0 0 24 24', line('<rect x="5" y="2.800" width="14" height="18.400" rx="3"/><path d="M8.500 7h7M8.700 11.500h.01M12 11.500h.01M15.300 11.500h.01M8.700 14.700h.01M12 14.700h.01M15.300 14.700h.01M8.700 17.900h3.300M15.300 17.900h.01"/>', 1.8)],
  rotation: ['0 0 24 24', line('<path d="M5 9.500A7.600 7.600 0 0 1 19.500 11M19 14.500A7.600 7.600 0 0 1 4.500 13M19.800 6.500V11h-4.500M4.200 17.500V13h4.500"/>', 1.7) + solid('M10 11.300v-.8a2 2 0 0 1 4 0v.8c.6.100 1 .6 1 1.200v2c0 .8-.5 1.300-1.300 1.300h-3.400c-.8 0-1.300-.5-1.300-1.300v-2c0-.6.400-1.100 1-1.200Zm1.100 0h1.800v-.8a.9.9 0 0 0-1.800 0Z')],
  mirror: ['0 0 24 24', line('<rect x="2.500" y="4.500" width="13" height="10" rx="2.600"/><path d="M18.500 9h.4a2.600 2.600 0 0 1 2.600 2.600v5.300a2.600 2.600 0 0 1-2.600 2.600h-7.800a2.600 2.600 0 0 1-2.600-2.500"/>', 1.7)],
  phone: ['0 0 24 24', solid('M7.300 3.200c-.6-.6-1.500-.7-2.200-.1L3.700 4.300c-.9.8-1.300 2-1.100 3.200 1.400 7.100 7.100 12.800 14.200 14.200 1.200.2 2.400-.2 3.200-1.100l1.200-1.400c.6-.7.5-1.600-.1-2.200l-3.300-3.300c-.6-.6-1.600-.7-2.300-.1l-1.500 1.200c-.3.300-.7.300-1 .1a12.300 12.300 0 0 1-3.300-3.300c-.2-.3-.2-.7.1-1L11 9.100c.6-.7.5-1.700-.1-2.300Z')],
  person: ['0 0 24 24', solid('M12 3a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9Zm0 10.500c4.900 0 8.500 2.600 8.500 5.400 0 1.400-1 2.100-2.600 2.100H6.100c-1.600 0-2.600-.7-2.600-2.100 0-2.800 3.600-5.400 8.500-5.400Z')],
  bell: ['0 0 24 24', solid('M12 2.500c.8 0 1.500.6 1.500 1.400 2.700.6 4.500 2.900 4.500 5.800v2.800c0 1 .4 1.900 1.200 2.700.9.900.4 2.300-.9 2.300H5.700c-1.300 0-1.800-1.400-.9-2.300.8-.8 1.200-1.700 1.200-2.700V9.700c0-2.900 1.800-5.200 4.500-5.800 0-.8.700-1.400 1.500-1.400ZM9.500 19h5a2.500 2.500 0 0 1-5 0Z')],
  appearance: ['0 0 24 24', line('<circle cx="12" cy="12" r="9"/>', 1.8) + solid('M12 3a9 9 0 0 1 0 18Z')],
  photo: ['0 0 24 24', line('<rect x="2.800" y="4.500" width="18.400" height="15" rx="3.200"/><path d="m3.500 16.500 4.700-4.600 3.600 3.500 3.700-4 5 5"/>', 1.7) + '<circle cx="8.300" cy="8.800" r="1.500" fill="currentColor"/>'],
  dock: ['0 0 24 24', line('<rect x="2.500" y="4" width="19" height="16" rx="3.400"/><path d="M7 16h10" stroke-width="2.600"/>', 1.7)],
  glass: ['0 0 24 24', line('<circle cx="9.500" cy="12" r="6.500"/><circle cx="14.500" cy="12" r="6.500"/>', 1.7)],
  info: ['0 0 24 24', line('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500h.01"/>', 1.9)],
  power: ['0 0 24 24', line('<path d="M12 3v8.500M6.800 6.400a8 8 0 1 0 10.400 0"/>', 2)],
  person2: ['0 0 24 24', line('<circle cx="9" cy="8" r="3.400"/><path d="M2.800 18.500c0-3 2.700-5 6.200-5s6.200 2 6.200 5M15.500 4.900a3.400 3.400 0 0 1 0 6.200M17.500 13.900c2.300.6 3.900 2.300 3.900 4.600"/>', 1.7)],
  send: ['0 0 24 24', line('<path d="M12 19V5m0 0-6 6m6-6 6 6"/>', 2.8)],
  star: ['0 0 24 24', solid('M12 2.800c.5 0 .9.300 1.100.8l2.100 5 5.400.4c1.100.1 1.500 1.400.7 2.100l-4.100 3.600 1.200 5.300c.3 1-.9 1.800-1.800 1.300L12 18.500l-4.600 2.800c-.9.500-2.100-.3-1.800-1.300l1.200-5.300-4.100-3.600c-.8-.7-.4-2 .7-2.100l5.400-.4 2.100-5c.2-.5.6-.8 1.100-.8Z')],
  heart: ['0 0 24 24', line('<path d="M12 20.300S3.300 15.200 3.300 9.200a4.700 4.700 0 0 1 8.700-2.500 4.700 4.700 0 0 1 8.700 2.500c0 6-8.700 11.100-8.700 11.100Z"/>')],
  aa: ['0 0 24 24', '<text x="12" y="17.500" text-anchor="middle" font-size="15" font-weight="600" fill="currentColor">Aa</text>'],
  reload: ['0 0 24 24', line('<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.700 3v4.500h-4.500"/>', 1.9)],
  tabs: ['0 0 24 24', line('<rect x="3" y="7.500" width="13.500" height="13.500" rx="3"/><path d="M7.500 4.200A3 3 0 0 1 9.600 3h8.400a3 3 0 0 1 3 3v8.400a3 3 0 0 1-1.200 2.100"/>', 1.7)],
  backspace: ['0 0 24 24', line('<path d="M8.500 5.500H19a2.300 2.300 0 0 1 2.300 2.300v8.400a2.300 2.300 0 0 1-2.300 2.300H8.500L2.500 12ZM11.500 9.300l5.400 5.400M16.900 9.300l-5.400 5.400"/>', 1.7)],
};

export function symbol(name, size = 18, className = '') {
  const [box, body] = symbols[name] || symbols.info;
  const [, , w, h] = box.split(' ').map(Number);
  return `<svg class="os-symbol${className ? ` ${className}` : ''}" viewBox="${box}" width="${((size * w) / h).toFixed(1)}" height="${size}" aria-hidden="true" focusable="false">${body}</svg>`;
}

export const appIconNames = Object.keys(art);
