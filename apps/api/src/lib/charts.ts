import { Resvg } from '@resvg/resvg-js';
import type ExcelJS from 'exceljs';

export interface ChartDataPoint {
  label: string;
  value: number;
}

const PALETTE = [
  '#2563EB',
  '#16A34A',
  '#EA580C',
  '#9333EA',
  '#0891B2',
  '#E11D48',
  '#CA8A04',
  '#4F46E5',
  '#0D9488',
  '#DC2626',
  '#65A30D',
  '#C026D3',
];

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateLabel(label: string, maxLen: number): string {
  return label.length > maxLen ? `${label.slice(0, maxLen - 1)}…` : label;
}

function renderSvgToPng(svg: string, width: number): ExcelJS.Buffer {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
  });
  return Buffer.from(resvg.render().asPng()) as unknown as ExcelJS.Buffer;
}

/**
 * Generates a programmatic vertical bar chart PNG buffer from numeric series data.
 */
export function renderBarChartPng(
  title: string,
  items: ChartDataPoint[],
  barColor = '#2563EB',
): ExcelJS.Buffer {
  const width = 760;
  const height = 380;
  const margin = { top: 56, right: 24, bottom: 72, left: 64 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const safeItems = items.filter((d) => Number.isFinite(d.value));
  const maxVal = Math.max(1, ...safeItems.map((d) => d.value));
  const count = Math.max(1, safeItems.length);
  const slotW = plotW / count;
  const barW = Math.min(48, Math.max(10, slotW * 0.62));

  const gridLines: string[] = [];
  for (let t = 0; t <= 4; t++) {
    const ratio = t / 4;
    const y = margin.top + plotH * (1 - ratio);
    const val = Math.round(maxVal * ratio);
    gridLines.push(
      `<line x1="${margin.left}" y1="${y.toFixed(1)}" x2="${width - margin.right}" y2="${y.toFixed(1)}" stroke="#E5E7EB" stroke-width="1"/>`,
      `<text x="${margin.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="DejaVu Sans, Arial, sans-serif" font-size="11" fill="#4B5563">${val}</text>`,
    );
  }

  const bars = safeItems.map((item, idx) => {
    const barH = (Math.max(0, item.value) / maxVal) * plotH;
    const x = margin.left + idx * slotW + (slotW - barW) / 2;
    const y = margin.top + plotH - barH;
    const labelX = margin.left + idx * slotW + slotW / 2;
    const labelY = margin.top + plotH + 18;
    const fill = items.length <= PALETTE.length && !barColor ? PALETTE[idx % PALETTE.length] : barColor;
    const shortLabel = escapeXml(truncateLabel(item.label, 12));

    return [
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="3" fill="${fill}"/>`,
      `<text x="${labelX.toFixed(1)}" y="${Math.max(margin.top - 4, y - 5).toFixed(1)}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="11" font-weight="600" fill="#111827">${item.value}</text>`,
      `<text x="${labelX.toFixed(1)}" y="${labelY}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="10" fill="#374151">${shortLabel}</text>`,
    ].join('');
  });

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#FFFFFF"/>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="#E5E7EB"/>
  <text x="${width / 2}" y="30" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700" fill="#111827">${escapeXml(title)}</text>
  ${gridLines.join('')}
  <line x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${margin.top + plotH}" stroke="#9CA3AF" stroke-width="1.2"/>
  <line x1="${margin.left}" y1="${margin.top + plotH}" x2="${width - margin.right}" y2="${margin.top + plotH}" stroke="#9CA3AF" stroke-width="1.2"/>
  ${bars.join('')}
</svg>`;

  return renderSvgToPng(svg, width);
}

/**
 * Generates a programmatic pie chart PNG buffer with legend and percentages.
 */
export function renderPieChartPng(title: string, items: ChartDataPoint[]): ExcelJS.Buffer {
  const width = 680;
  const height = 360;
  const cx = 175;
  const cy = 195;
  const radius = 115;

  const positive = items.filter((d) => d.value > 0);
  const total = positive.reduce((acc, d) => acc + d.value, 0);

  let slicesSvg = '';
  if (total <= 0) {
    slicesSvg = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="#E5E7EB"/>`;
  } else if (positive.length === 1) {
    slicesSvg = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${PALETTE[0]}"/>`;
  } else {
    let angle = -Math.PI / 2;
    slicesSvg = positive
      .map((item, idx) => {
        const sliceAngle = (item.value / total) * Math.PI * 2;
        const startX = cx + radius * Math.cos(angle);
        const startY = cy + radius * Math.sin(angle);
        angle += sliceAngle;
        const endX = cx + radius * Math.cos(angle);
        const endY = cy + radius * Math.sin(angle);
        const largeArc = sliceAngle > Math.PI ? 1 : 0;
        const color = PALETTE[idx % PALETTE.length];
        return `<path d="M ${cx} ${cy} L ${startX.toFixed(2)} ${startY.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${endX.toFixed(2)} ${endY.toFixed(2)} Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.5"/>`;
      })
      .join('');
  }

  const legendItems = (positive.length > 0 ? positive : items).slice(0, 10);
  const legendSvg = legendItems
    .map((item, idx) => {
      const y = 92 + idx * 25;
      const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0.0';
      const color = PALETTE[idx % PALETTE.length];
      return [
        `<rect x="330" y="${y - 11}" width="14" height="14" rx="3" fill="${color}"/>`,
        `<text x="352" y="${y}" font-family="DejaVu Sans, Arial, sans-serif" font-size="12" fill="#1F2937">${escapeXml(truncateLabel(item.label, 24))}: ${item.value} (${pct}%)</text>`,
      ].join('');
    })
    .join('');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#FFFFFF"/>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="#E5E7EB"/>
  <text x="${width / 2}" y="32" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700" fill="#111827">${escapeXml(title)}</text>
  ${slicesSvg}
  ${legendSvg}
</svg>`;

  return renderSvgToPng(svg, width);
}
