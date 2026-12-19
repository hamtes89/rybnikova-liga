export function getHockeyAvatarSvg(jerseyNumber = '?', primary = '#38bdf8', secondary = '#0f172a') {
    const num = jerseyNumber === null || jerseyNumber === undefined || jerseyNumber === '' ? '?' : String(jerseyNumber);
    return `
  <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hokejista číslo ${num}">
    <defs>
      <linearGradient id="bg-${num}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${primary}" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="${secondary}" stop-opacity="1"/>
      </linearGradient>
    </defs>
    <rect width="200" height="200" fill="url(#bg-${num})"/>
    <circle cx="100" cy="100" r="78" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="3"/>
    <path d="M148 34 L126 164 L170 168" fill="none" stroke="#e2e8f0" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M44 200 C44 138 66 118 100 118 C134 118 156 138 156 200 Z" fill="${primary}" fill-opacity="0.9"/>
    <path d="M48 164 H152" stroke="#ffffff" stroke-opacity="0.35" stroke-width="6"/>
    <circle cx="100" cy="76" r="32" fill="#0f172a" stroke="#e2e8f0" stroke-width="3"/>
    <path d="M72 78 C84 96 116 96 128 78" fill="none" stroke="${primary}" stroke-width="5" stroke-linecap="round"/>
    <text x="100" y="176" text-anchor="middle" fill="#04121f" font-family="system-ui, sans-serif" font-weight="900" font-size="38">${num}</text>
  </svg>`;
}

export function getJerseyIconSvg(jerseyNumber = '?', color = '#38bdf8', size = 64) {
    const num = jerseyNumber === null || jerseyNumber === undefined || jerseyNumber === '' ? '?' : String(jerseyNumber);
    return `
  <svg viewBox="0 0 100 92" width="${size}" height="${Math.round(size * 0.92)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dres #${num}">
    <path d="M32 6 L12 18 L4 44 L22 50 L26 36 L26 86 L74 86 L74 36 L78 50 L96 44 L88 18 L68 6 C63 16 37 16 32 6 Z"
          fill="${color}" stroke="#ffffff" stroke-opacity="0.7" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M26 70 H74" stroke="#ffffff" stroke-opacity="0.45" stroke-width="5"/>
    <text x="50" y="54" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif" font-weight="900" font-size="26"
          style="paint-order: stroke; stroke: rgba(0,0,0,0.45); stroke-width: 3px;">${num}</text>
  </svg>`;
}