// Kleine UI-helpers: escaping, toasts, klembord, mini-grafieken (SVG, geen libraries).

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** "82,5" of "82.5" → 82.5 ; leeg → null */
export const parseNum = (v) => {
  if (v == null || String(v).trim() === '') return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

let toastTimer;
export function toast(msg, level = 'ok') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast show ${level}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = 'toast'), 2600);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback voor oudere browsers / niet-secure context
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function download(filename, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Lijngrafiek. points: [{label, value}] */
export function lineChart(points, { height = 90, color = 'var(--cyan)', unit = '' } = {}) {
  if (points.length < 2) {
    return `<div class="chart-empty">${points.length ? `1 meting: ${points[0].value}${unit}` : 'Nog geen data'} — log meer om een trend te zien.</div>`;
  }
  const w = 300, h = height, pad = 6;
  const vals = points.map((p) => p.value);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (max - min < 1) { min -= 1; max += 1; }
  const x = (i) => pad + (i * (w - pad * 2)) / (points.length - 1);
  const y = (v) => h - pad - ((v - min) / (max - min)) * (h - pad * 2);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const area = `${d}L${x(points.length - 1)},${h}L${x(0)},${h}Z`;
  const id = 'g' + Math.random().toString(36).slice(2, 7);
  const last = points[points.length - 1];
  return `
  <svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Trend, laatste ${last.value}${unit}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${area}" fill="url(#${id})"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <circle cx="${x(points.length - 1)}" cy="${y(last.value)}" r="3.5" fill="${color}"/>
  </svg>
  <div class="chart-axis"><span>${esc(points[0].label)}</span><span>min ${fmt(min)} · max ${fmt(max)}${unit}</span><span>${esc(last.label)}</span></div>`;
}

/** Staafgrafiek. points: [{label, value}] */
export function barChart(points, { unit = '' } = {}) {
  const max = Math.max(1, ...points.map((p) => p.value));
  return `<div class="bars">${points
    .map((p, i) => `
      <div class="bar ${i === points.length - 1 ? 'current' : ''}" title="${esc(p.label)}: ${fmt(p.value)}${unit}">
        <span class="bar-val">${p.value ? fmtK(p.value) : ''}</span>
        <span class="bar-fill" style="height:${Math.max(2, (p.value / max) * 100)}%"></span>
        <span class="bar-label">${esc(p.label)}</span>
      </div>`)
    .join('')}</div>`;
}

const fmt = (v) => (Math.round(v * 10) / 10).toLocaleString('nl-NL');
const fmtK = (v) => (v >= 1000 ? (v / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 }) + 'k' : Math.round(v));

/** Horizontale stat-bar (0..1) */
export const statBar = (frac, cls = '') =>
  `<div class="statbar ${cls}"><span style="width:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%"></span></div>`;
