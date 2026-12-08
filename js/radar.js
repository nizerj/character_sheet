import { ABILITIES } from './constants.js';
import { getAbilityLabel } from './i18n.js';

export function renderRadarChart(container, ranks, selectedAbilityId = null) {
  const styles = getComputedStyle(document.documentElement);
  const stroke = styles.getPropertyValue('--radar-stroke').trim() || '#a5b4fc';
  const fill = styles.getPropertyValue('--radar-fill').trim() || 'rgba(124, 109, 247, 0.30)';
  const gridColor = styles.getPropertyValue('--radar-grid').trim() || 'rgba(203, 213, 225, 0.25)';
  const gold = styles.getPropertyValue('--accent-gold').trim() || '#f5c542';
  const primary = styles.getPropertyValue('--accent-primary').trim() || '#7c6df7';
  const textBright = styles.getPropertyValue('--text-bright').trim() || '#ffffff';
  const textOnAccent = styles.getPropertyValue('--text-on-accent').trim() || '#070711';

  const cx = 235;
  const cy = 170;
  const r = 104;

  const labelOffsets = {
    academics:    [0, -28],
    culture:      [44, -6],
    fitness:      [30, 22],
    charisma:     [-32, 22],
    productivity: [-50, -6],
  };

  const angles = ABILITIES.map((_, i) => ((-90 + i * 72) * Math.PI) / 180);

  const polygonPoints = scale =>
    angles
      .map(a => `${(cx + r * scale * Math.cos(a)).toFixed(1)},${(cy + r * scale * Math.sin(a)).toFixed(1)}`)
      .join(' ');

  const rings = [0.2, 0.4, 0.6, 0.8, 1.0]
    .map(
      (s, i) =>
        `<polygon points="${polygonPoints(s)}" fill="none" stroke="${gridColor}" stroke-width="${i === 4 ? 1.5 : 1}" opacity="${(
          0.26 + s * 0.52
        ).toFixed(2)}"/>`
    )
    .join('');

  const axes = angles
    .map((a, i) => {
      const ab = ABILITIES[i];
      const isSel = selectedAbilityId === ab.id;
      return `<line x1="${cx}" y1="${cy}" x2="${(cx + r * Math.cos(a)).toFixed(1)}" y2="${(
        cy + r * Math.sin(a)
      ).toFixed(1)}" stroke="${isSel ? gold : gridColor}" stroke-width="${isSel ? 2.2 : 1}" opacity="${isSel ? '0.95' : '0.65'}"/>`;
    })
    .join('');

  const valueCoords = ABILITIES.map((ab, i) => {
    const score = Math.max(0.18, Math.min(1, ranks[ab.id]?.score ?? 0.2));
    const a = angles[i];
    return {
      ab,
      rankInfo: ranks[ab.id],
      x: cx + r * score * Math.cos(a),
      y: cy + r * score * Math.sin(a),
      angle: a,
    };
  });

  const valuePoly = valueCoords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  // Interactive diamond vertices
  const vertices = valueCoords
    .map(c => {
      const isSel = selectedAbilityId === c.ab.id;
      const sz = isSel ? 12 : 9;
      const half = sz / 2;
      return `
      <g class="radar-hit" data-radar-ability="${c.ab.id}" style="cursor:pointer;">
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="16" fill="transparent"/>
        ${isSel ? `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="11" fill="none" stroke="${gold}" stroke-width="1.5" opacity="0.7"/>` : ''}
        <rect x="${(c.x - half).toFixed(1)}" y="${(c.y - half).toFixed(1)}" width="${sz}" height="${sz}"
              transform="rotate(45 ${c.x.toFixed(1)} ${c.y.toFixed(1)})"
              fill="${isSel ? '#ffffff' : gold}" stroke="${isSel ? primary : '#070711'}" stroke-width="2">
          <title>${c.ab.label}: Rank ${c.rankInfo.rank} (${c.rankInfo.title}) — Click to inspect & filter</title>
        </rect>
      </g>
    `;
    })
    .join('');

  const labels = valueCoords
    .map(c => {
      const isSel = selectedAbilityId === c.ab.id;
      const [dx, dy] = labelOffsets[c.ab.id] || [0, 0];
      const lx = cx + (r + 22) * Math.cos(c.angle) + dx;
      const ly = cy + (r + 22) * Math.sin(c.angle) + dy;
      const badgeColor = isSel ? primary : c.rankInfo.capped ? '#f59e0b' : gold;
      return `
        <g class="radar-hit" data-radar-ability="${c.ab.id}" transform="translate(${lx.toFixed(1)},${ly.toFixed(1)})" style="cursor:pointer;">
          <rect x="-44" y="-16" width="88" height="42" fill="transparent"/>
          <text text-anchor="middle" fill="${isSel ? gold : textBright}" font-size="10.5" font-weight="900" font-style="italic" letter-spacing="1.2">${getAbilityLabel(c.ab.id).toUpperCase()}</text>
          <g transform="skewX(-12)">
            <rect x="-28" y="5" width="56" height="17" fill="${badgeColor}"/>
            <text x="0" y="17" text-anchor="middle" fill="${textOnAccent}" font-size="10" font-weight="900" font-family="monospace">RANK ${c.rankInfo.rank}</text>
          </g>
        </g>
      `;
    })
    .join('');

  container.innerHTML = `
    <svg viewBox="0 0 470 345" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="5-Axis Ability Radar">
      <defs>
        <filter id="radarGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      ${rings}
      ${axes}
      <polygon points="${valuePoly}" fill="${fill}" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="miter" filter="url(#radarGlow)" class="radar-poly"/>
      ${vertices}
      ${labels}
    </svg>
  `;
}
