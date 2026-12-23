import L from 'leaflet';

/**
 * Exact top-down UNI "La Burra" bus graphic ported from Android `burra_map.html`
 * so the ERP maps and mobile app share identical visual iconography.
 */
export const UNI_BUS_SVG = `
<svg class="uni-bus-body" viewBox="0 0 72 32">
  <g stroke="#2b3340" stroke-width="1.6" stroke-linejoin="round">
    <path d="M62 4.5c1-2.5 3-3.5 5.5-3.3M62 25.5c1 2.5 3 3.5 5.5 3.3" fill="none" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M13 3.2h8M46 3.2h8M13 26.8h8M46 26.8h8" stroke-width="3.4" stroke-linecap="round"/>
    <rect x="2" y="8" width="65" height="22" rx="5" fill="#8f1d18"/>
    <path d="M5 26.5h56" stroke="#2b3340" stroke-width="2.6"/>
    <rect x="2" y="3" width="66" height="22" rx="5" fill="#fff"/>
    <path d="M58 5.5h4.5c3 0 4.5 2 4.5 4.5v10c0 2.5-1.5 4.5-4.5 4.5H58c1.6-6 1.6-13 0-19Z" fill="#2b3340" stroke="none"/>
    <path d="M62.5 8c1 4.5 1 9.5 0 14" fill="none" stroke="#7d8ea3" stroke-width="1.5"/>
    <rect x="14" y="10.5" width="9" height="9" rx="1.5" fill="#e3e7ec" stroke-width="1.1"/>
    <rect x="40" y="9.5" width="11" height="11" rx="1.5" fill="#e3e7ec" stroke-width="1.1"/>
  </g>
  <path d="M5.5 7v16" stroke="#7a1712" stroke-width="3" stroke-linecap="round"/>
</svg>
<svg class="uni-bus-arrow" viewBox="0 0 14 14">
  <path d="M1 1.5 13.5 7 1 12.5 4 7Z" fill="var(--bus-color)" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>
</svg>`;

export function computeBearingDeg(
  from: [number, number],
  to: [number, number],
): number {
  // Screen-plane approximation consistent with Leaflet Web Mercator orientation
  const dLat = to[0] - from[0];
  const dLon = to[1] - from[1];
  if (Math.abs(dLat) < 1e-8 && Math.abs(dLon) < 1e-8) return 0;
  // +X is east (dLon), +Y is south (-dLat) to match CSS rotate(deg)
  return (Math.atan2(-dLat, dLon) * 180) / Math.PI;
}

export function createUniBusIcon(opts: {
  colorHex: string;
  label: string;
  headingDeg?: number;
  selected?: boolean;
  overAforo?: boolean;
  nearAforo?: boolean;
  noSignal?: boolean;
}): L.DivIcon {
  const deg = Number.isFinite(opts.headingDeg) ? opts.headingDeg! : 0;
  const tagBg = opts.overAforo
    ? '#DC2626'
    : opts.nearAforo
      ? '#D97706'
      : opts.selected
        ? '#7A1610'
        : '#1d1716';
  const ringBorder = opts.overAforo
    ? '1.5px solid #FCA5A5'
    : opts.selected
      ? '1.5px solid #D9AE43'
      : '1px solid rgba(255,255,255,0.6)';

  return L.divIcon({
    className: `uni-bus-wrap ${opts.selected ? 'is-selected' : ''} ${opts.noSignal ? 'no-signal' : ''} ${opts.overAforo ? 'is-over' : ''}`,
    html: `
      <div class="uni-bus-inner" style="--bus-color:${opts.colorHex}">
        <span class="uni-bus-heading" style="transform:rotate(${deg.toFixed(1)}deg)">
          ${UNI_BUS_SVG}
        </span>
        <span class="uni-bus-tag" style="background:${tagBg};border:${ringBorder}">${opts.label}</span>
      </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}
