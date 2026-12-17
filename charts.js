// Gráficos em SVG, sem bibliotecas.
import { money, monthShort } from './data.js';

// Rosca: segments = [{ value, color, label }]
export function donut(segments, { size = 150, thickness = 22, center = '' , sub = '' } = {}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = total
    ? segments.map((s) => {
        const len = (s.value / total) * c;
        const gap = segments.length > 1 ? Math.min(2, len / 3) : 0;
        const el = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${thickness}" stroke-dasharray="${Math.max(0, len - gap)} ${c}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${size / 2} ${size / 2})"><title>${s.label}: ${money(s.value)}</title></circle>`;
        offset += len;
        return el;
      }).join('')
    : `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${thickness}"/>`;
  return `<svg class="donut" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Gastos por categoria">${arcs}
    <text x="50%" y="47%" text-anchor="middle" class="donut-c">${center}</text>
    <text x="50%" y="62%" text-anchor="middle" class="donut-s">${sub}</text></svg>`;
}

// Barras lado a lado: months = [{ ym, income, out }]
export function bars(months, { height = 150 } = {}) {
  const w = 320, padB = 22, padT = 10;
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.out]));
  const slot = w / months.length;
  const bw = Math.min(16, slot / 3);
  const h = height - padB - padT;
  const y = (v) => padT + h - (v / max) * h;
  let g = '';
  months.forEach((m, i) => {
    const x = i * slot + slot / 2;
    const hi = Math.max(m.income ? 2 : 0, (m.income / max) * h);
    const ho = Math.max(m.out ? 2 : 0, (m.out / max) * h);
    g += `<rect x="${x - bw - 1}" y="${padT + h - hi}" width="${bw}" height="${hi}" rx="3" fill="var(--good)"><title>Entradas ${money(m.income)}</title></rect>`;
    g += `<rect x="${x + 1}" y="${padT + h - ho}" width="${bw}" height="${ho}" rx="3" fill="${m.out > m.income ? 'var(--bad)' : 'var(--out)'}"><title>Saídas ${money(m.out)}</title></rect>`;
    g += `<text x="${x}" y="${height - 6}" text-anchor="middle" class="axis${m.current ? ' cur' : ''}">${monthShort(m.ym)}</text>`;
  });
  return `<svg class="bars" viewBox="0 0 ${w} ${height}" preserveAspectRatio="none" role="img" aria-label="Entradas e saídas dos últimos meses">
    <line x1="0" x2="${w}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)"/>${g}</svg>`;
}
