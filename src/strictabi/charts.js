// Small SVG chart kit in the reference page's chart language: white 1px
// axes, monospace tick labels, value labels on marks, no gridlines, star /
// diamond / circle markers, and hover tooltips via [data-tip]. Charts are
// rendered at the container's real pixel width so text never scales down.

export const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const textW = (s, px = 12) => {
  let w = 0;
  for (const ch of String(s)) w += /[\u2E80-\uFFFF]/.test(ch) ? px : px * 0.62;
  return w;
};

export function markerPath(kind, x, y, s = 5) {
  if (kind === 'star') {
    const pts = [];
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 ? s * 0.45 : s * 1.15;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(`${(x + Math.cos(a) * r).toFixed(2)},${(y + Math.sin(a) * r).toFixed(2)}`);
    }
    return `M${pts.join('L')}Z`;
  }
  if (kind === 'diamond') return `M${x},${y - s * 1.1}L${x + s},${y}L${x},${y + s * 1.1}L${x - s},${y}Z`;
  if (kind === 'square') return `M${x - s},${y - s}h${s * 2}v${s * 2}h${-s * 2}Z`;
  return `M${x - s},${y}a${s},${s} 0 1,0 ${s * 2},0a${s},${s} 0 1,0 ${-s * 2},0`;
}

export function markerSvg(kind, color, size = 14) {
  const h = size / 2;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><path d="${markerPath(kind, h, h, size * 0.36)}" fill="${color}"/></svg>`;
}

const tipAttr = (html) => (html ? ` data-tip="${esc(html)}" tabindex="0"` : '');

function yAxis({ x, top, bottom, ticks, scale, fmt, title, h }) {
  let s = `<line x1="${x}" y1="${top - 4}" x2="${x}" y2="${bottom}" stroke="currentColor" stroke-width="1"/>`;
  for (const v of ticks) {
    const y = scale(v);
    s += `<line x1="${x - 4}" y1="${y}" x2="${x}" y2="${y}" stroke="currentColor"/>`;
    s += `<text class="ax" x="${x - 8}" y="${y}" text-anchor="end" dominant-baseline="middle">${esc(fmt(v))}</text>`;
  }
  if (title) s += `<text class="ax-title" transform="translate(12 ${(top + bottom) / 2}) rotate(-90)" text-anchor="middle" dominant-baseline="middle">${esc(title)}</text>`;
  return s;
}

/**
 * Grouped bar chart.
 * cats: [{ label, sub? }]
 * series: [{ key, label, color, style?: 'solid'|'outline', values: [{ v, label?, sub?, tip?, missing?, flag? }] }]
 */
export function barChart({ width, cats, series, max = 100, ticks = [0, 20, 40, 60, 80, 100], fmt = (v) => `${v}`, yTitle, height = 340, minBar = 22 }) {
  const nS = series.length;
  const left = yTitle ? 60 : 44;
  const plotW = width - left - 8;
  const groupW = plotW / cats.length;
  const barW = Math.min(56, (groupW * 0.78) / nS);
  const widestLabel = Math.max(
    ...series.flatMap((s) => s.values.map((v) => Math.max(textW(v.label ?? '', 12), textW(v.sub ?? '', 11), v.flag ? textW(v.flag, 11) : 0))),
  );
  const widestCat = Math.max(...cats.map((c) => textW(c.label, 13)));
  if (nS === 1 && widestCat > groupW - 10) return rowChart({ width, cats, series: series[0], max });
  if (barW < minBar || widestLabel > barW + (groupW - barW * nS) / Math.max(1, nS) + barW * 0.6) {
    return hBarChart({ width, cats, series, max, ticks, fmt });
  }

  const catLines = Math.max(...cats.map((c) => (c.sub ? 2 : 1)));
  const top = 40;
  const bottom = height - (catLines * 17 + 18);
  const scale = (v) => bottom - (Math.min(v, max) / max) * (bottom - top);
  let s = yAxis({ x: left, top, bottom, ticks, scale, fmt, title: yTitle });
  s += `<line x1="${left}" y1="${bottom}" x2="${width - 4}" y2="${bottom}" stroke="currentColor"/>`;

  cats.forEach((c, ci) => {
    const gx = left + groupW * ci + groupW / 2;
    const x0 = gx - (barW * nS + 6 * (nS - 1)) / 2;
    series.forEach((se, si) => {
      const d = se.values[ci];
      if (!d) return;
      const x = x0 + si * (barW + 6);
      if (d.missing) {
        const y = bottom - 46;
        s += `<g${tipAttr(d.tip)}><rect x="${x}" y="${y}" width="${barW}" height="46" fill="url(#sa-hatch)" stroke="${d.color ?? se.color}" stroke-opacity="0.6" stroke-dasharray="3 3" rx="2"/>`;
        s += `<text class="val-sub" x="${x + barW / 2}" y="${y - 8}" text-anchor="middle">${esc(d.label ?? '未测')}</text></g>`;
        return;
      }
      const y = scale(d.v);
      const h = Math.max(1.5, bottom - y);
      const col = d.color ?? se.color;
      const fill = se.style === 'outline' ? `${col}33` : col;
      s += `<g${tipAttr(d.tip)}><rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="2" fill="${fill}" stroke="${se.style === 'outline' ? col : 'currentColor'}" stroke-opacity="${se.style === 'outline' ? 1 : 0.55}" stroke-width="1"/>`;
      let ly = y - 8;
      if (d.sub) {
        s += `<text class="val-sub" x="${x + barW / 2}" y="${ly}" text-anchor="middle">${esc(d.sub)}</text>`;
        ly -= 14;
      }
      if (d.label != null) s += `<text class="val" x="${x + barW / 2}" y="${ly}" text-anchor="middle">${esc(d.label)}</text>`;
      if (d.flag) s += `<text class="val" x="${x + barW / 2}" y="${ly - 15}" text-anchor="middle" style="fill:var(--sa-fail)">${esc(d.flag)}</text>`;
      s += '</g>';
    });
    s += `<text class="cat" x="${gx}" y="${bottom + 20}" text-anchor="middle">${esc(c.label)}</text>`;
    if (c.sub) s += `<text class="val-sub" x="${gx}" y="${bottom + 37}" text-anchor="middle">${esc(c.sub)}</text>`;
  });

  // Headroom: flags may sit above the top tick; grow the canvas upward.
  return wrap(width, height, s, 24);
}

/* One measure on a narrow screen: a name, its value, and a bar underneath. */
function rowChart({ width, cats, series, max }) {
  const rowH = 58;
  const barH = 10;
  let s = '';
  cats.forEach((c, i) => {
    const d = series.values[i];
    if (!d) return;
    const y = i * rowH + 16;
    const col = d.color ?? series.color;
    s += `<g${tipAttr(d.tip)}><rect x="0" y="${y - 16}" width="${width}" height="${rowH - 6}" fill="transparent"/>`;
    s += `<text class="cat" x="0" y="${y}">${esc(c.label)}</text>`;
    s += `<text class="val" x="${width}" y="${y}" text-anchor="end">${d.flag ? `<tspan style="fill:var(--sa-fail)">${esc(d.flag)} · </tspan>` : ''}${esc(d.label ?? '未测')}${d.sub ? `<tspan class="val-sub" dx="8">${esc(d.sub)}</tspan>` : ''}</text>`;
    s += `<rect x="0" y="${y + 10}" width="${width}" height="${barH}" rx="2" fill="currentColor" fill-opacity="0.07"/>`;
    if (d.missing) s += `<rect x="0" y="${y + 10}" width="${width}" height="${barH}" rx="2" fill="url(#sa-hatch)"/>`;
    else s += `<rect x="0" y="${y + 10}" width="${Math.max(2, (Math.min(d.v, max) / max) * width).toFixed(1)}" height="${barH}" rx="2" fill="${col}"/>`;
    s += '</g>';
  });
  return wrap(width, cats.length * rowH - 12, s, 0);
}

function hBarChart({ width, cats, series, max, ticks, fmt }) {
  const nS = series.length;
  const labelW = Math.min(118, width * 0.3);
  const right = 86;
  const left = labelW + 10;
  const plotW = Math.max(60, width - left - right);
  const barH = 14;
  const gap = 5;
  const groupH = nS * barH + (nS - 1) * gap + 22;
  const top = 6;
  const bottom = top + groupH * cats.length;
  const sx = (v) => left + (Math.min(v, max) / max) * plotW;
  let s = `<line x1="${left}" y1="${top}" x2="${left}" y2="${bottom}" stroke="currentColor"/>`;
  s += `<line x1="${left}" y1="${bottom}" x2="${left + plotW}" y2="${bottom}" stroke="currentColor"/>`;
  const t = ticks.length > 4 ? ticks.filter((_, i) => i % 2 === 0) : ticks;
  for (const v of t) {
    s += `<line x1="${sx(v)}" y1="${bottom}" x2="${sx(v)}" y2="${bottom + 4}" stroke="currentColor"/>`;
    s += `<text class="ax" x="${sx(v)}" y="${bottom + 18}" text-anchor="middle">${esc(fmt(v))}</text>`;
  }
  cats.forEach((c, ci) => {
    const gy = top + ci * groupH + 11;
    const mid = gy + (nS * barH + (nS - 1) * gap) / 2;
    s += `<text class="cat" x="${labelW}" y="${mid - (c.sub ? 7 : 0)}" text-anchor="end" dominant-baseline="middle">${esc(c.label)}</text>`;
    if (c.sub) s += `<text class="val-sub" x="${labelW}" y="${mid + 9}" text-anchor="end" dominant-baseline="middle">${esc(c.sub)}</text>`;
    series.forEach((se, si) => {
      const d = se.values[ci];
      if (!d) return;
      const y = gy + si * (barH + gap);
      if (d.missing) {
        s += `<g${tipAttr(d.tip)}><rect x="${left}" y="${y}" width="40" height="${barH}" fill="url(#sa-hatch)" stroke="${d.color ?? se.color}" stroke-opacity="0.6" stroke-dasharray="3 3" rx="2"/>`;
        s += `<text class="val-sub" x="${left + 46}" y="${y + barH / 2}" dominant-baseline="middle">${esc(d.label ?? '未测')}</text></g>`;
        return;
      }
      const x2 = sx(d.v);
      const col = d.color ?? se.color;
      const fill = se.style === 'outline' ? `${col}33` : col;
      s += `<g${tipAttr(d.tip)}><rect x="${left}" y="${y}" width="${Math.max(1.5, x2 - left)}" height="${barH}" rx="2" fill="${fill}" stroke="${se.style === 'outline' ? col : 'currentColor'}" stroke-opacity="${se.style === 'outline' ? 1 : 0.55}"/>`;
      const txt = [d.flag, d.label].filter(Boolean).join(' ');
      s += `<text class="val" x="${x2 + 6}" y="${y + barH / 2}" dominant-baseline="middle"${d.flag ? ' style="fill:var(--sa-fail)"' : ''}>${esc(txt)}</text></g>`;
    });
  });
  return wrap(width, bottom + 26, s, 0);
}

function wrap(width, height, inner, headroom = 0) {
  return `<svg viewBox="0 ${-headroom} ${width} ${height + headroom}" width="${width}" height="${height + headroom}" role="img">
<defs><pattern id="sa-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-opacity="0.25" stroke-width="2"/></pattern></defs>${inner}</svg>`;
}

/**
 * Line / scatter chart over categorical x positions.
 * series: [{ label, color, marker, dash?, labelPos?: 'above'|'below', points: [{ xi, y, label?, tip? }] }]
 */
export function lineChart({ width, xCats, series, min = 0, max = 100, ticks, fmt = (v) => `${v}`, yTitle, xTitle, height = 340, log = false }) {
  const narrow = width < 420;
  if (narrow) yTitle = '';
  const left = yTitle ? 66 : 50;
  const right = narrow ? 6 : 18;
  const top = 26;
  // Labels that would touch switch to their short form, one word per line.
  const slot = (width - left - right) / xCats.length;
  const tight = xCats.some((c) => Math.max(textW(c.label, 12), textW(c.sub ?? '', 11)) > slot - 8);
  xCats = xCats.map((c) => {
    if (!tight) return { ...c, lines: [c.label] };
    return { lines: c.short ?? c.label.split(' ') };
  });
  const xLines = Math.max(...xCats.map((c) => c.lines.length + (c.sub ? 1 : 0)));
  const bottom = height - (xLines * 16 + 20 + (xTitle ? 26 : 0));
  const tr = (v) => (log ? Math.log10(v) : v);
  const sy = (v) => bottom - ((tr(v) - tr(min)) / (tr(max) - tr(min))) * (bottom - top);
  const plotW = width - left - right;
  const sx = (i) => left + (plotW * (i + 0.5)) / xCats.length;
  let s = yAxis({ x: left, top, bottom, ticks, scale: sy, fmt, title: yTitle });
  s += `<line x1="${left}" y1="${bottom}" x2="${width - right}" y2="${bottom}" stroke="currentColor"/>`;
  xCats.forEach((c, i) => {
    s += `<line x1="${sx(i)}" y1="${bottom}" x2="${sx(i)}" y2="${bottom + 4}" stroke="currentColor"/>`;
    c.lines.forEach((line, n) => {
      s += `<text class="ax" x="${sx(i)}" y="${bottom + 18 + n * 16}" text-anchor="middle">${esc(line)}</text>`;
    });
    if (c.sub) s += `<text class="val-sub" x="${sx(i)}" y="${bottom + 18 + c.lines.length * 16}" text-anchor="middle">${esc(c.sub)}</text>`;
  });
  if (xTitle) s += `<text class="ax-title" x="${left + plotW / 2}" y="${height - 6}" text-anchor="middle">${esc(xTitle)}</text>`;

  for (const se of series) {
    const pts = se.points.filter((p) => p.y != null);
    if (pts.length > 1) {
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.xi).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
      s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="2" stroke-linejoin="round"${se.dash ? ` stroke-dasharray="${se.dash}"` : ''}/>`;
    }
  }
  for (const se of series) {
    for (const p of se.points) {
      if (p.y == null) continue;
      const x = sx(p.xi);
      const y = sy(p.y);
      s += `<g${tipAttr(p.tip)}><circle cx="${x}" cy="${y}" r="12" fill="transparent"/><path d="${markerPath(se.marker, x, y, 5.2)}" fill="${se.color}" style="stroke:var(--sa-bg)" stroke-width="1"/>`;
      if (p.label) {
        const below = (p.labelPos || se.labelPos) === 'below';
        s += `<text class="val" x="${x}" y="${below ? y + 20 : y - 12}" text-anchor="middle">${esc(p.label)}</text>`;
      }
      s += '</g>';
    }
  }
  return wrap(width, height, s, 6);
}

/** Radar chart. axes: [{ key, label }]; series: [{ label, color, marker, values: { key: v } , tips: { key: html } }] */
export function radarChart({ width, axes, series, max = 100, rings = [25, 50, 75, 100] }) {
  const size = Math.min(width, 460);
  const h = size * 0.92;
  const cx = width / 2;
  const cy = h / 2 + 6;
  const R = size / 2 - 64;
  const ang = (i) => -Math.PI / 2 + (i * Math.PI * 2) / axes.length;
  const pt = (i, v) => [cx + Math.cos(ang(i)) * (R * v) / max, cy + Math.sin(ang(i)) * (R * v) / max];
  let s = '';
  for (const r of rings) {
    const poly = axes.map((_, i) => pt(i, r).map((n) => n.toFixed(1)).join(',')).join(' ');
    s += `<polygon points="${poly}" fill="none" stroke="currentColor" stroke-opacity="${r === max ? 0.6 : 0.18}"/>`;
    const [lx, ly] = pt(0, r);
    s += `<text class="ax" x="${lx + 6}" y="${ly}" dominant-baseline="middle" style="font-size:10px;fill:var(--sa-muted)">${r}</text>`;
  }
  axes.forEach((a, i) => {
    const [x, y] = pt(i, max);
    s += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="currentColor" stroke-opacity="0.35"/>`;
    const [lx, ly] = pt(i, max * 1.17);
    const anchor = Math.abs(Math.cos(ang(i))) < 0.2 ? 'middle' : Math.cos(ang(i)) > 0 ? 'start' : 'end';
    s += `<text class="cat" x="${lx}" y="${ly}" text-anchor="${anchor}" dominant-baseline="middle">${esc(a.label)}</text>`;
  });
  for (const se of series) {
    const poly = axes.map((a, i) => pt(i, se.values[a.key] ?? 0).map((n) => n.toFixed(1)).join(',')).join(' ');
    s += `<polygon points="${poly}" fill="${se.color}" fill-opacity="0.1" stroke="${se.color}" stroke-width="2" stroke-linejoin="round"/>`;
  }
  for (const se of series) {
    axes.forEach((a, i) => {
      const [x, y] = pt(i, se.values[a.key] ?? 0);
      s += `<g${tipAttr(se.tips?.[a.key])}><circle cx="${x}" cy="${y}" r="11" fill="transparent"/><path d="${markerPath(se.marker, x, y, 4.6)}" fill="${se.color}" style="stroke:var(--sa-bg)"/></g>`;
    });
  }
  return wrap(width, h + 12, s, 0);
}

/** Wire a global tooltip to every [data-tip] inside root. */
export function bindTooltips(root, tip) {
  let current = null;
  const place = (x, y) => {
    const r = tip.getBoundingClientRect();
    let left = x + 14;
    let top = y + 14;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
  };
  const show = (el, x, y) => {
    if (current !== el) {
      tip.innerHTML = el.dataset.tip;
      current = el;
    }
    tip.hidden = false;
    place(x, y);
  };
  const hide = () => {
    tip.hidden = true;
    current = null;
  };
  root.addEventListener('pointermove', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (el && root.contains(el)) show(el, e.clientX, e.clientY);
    else if (current) hide();
  });
  root.addEventListener('pointerleave', hide);
  root.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    show(el, r.left + r.width / 2, r.top);
  });
  root.addEventListener('focusout', hide);
  const onScroll = () => current && hide();
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    window.removeEventListener('scroll', onScroll);
    hide();
  };
}
