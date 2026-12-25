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

export function getJerseyIconSvg(number, color = '#38bdf8', size = 44) {
  const numText = number === null || number === undefined || number === '' ? '?' : String(number);
  const fillColor = color && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : '#38bdf8';

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:block;flex-shrink:0;">
      <!-- Tělo a rukávy dresu -->
      <path
        d="M20 10 L10 18 L4 32 L14 37 L18 28 L18 54 L46 54 L46 28 L50 37 L60 32 L54 18 L44 10 L38 14 C34 18 30 18 26 14 Z"
        fill="${fillColor}"
        stroke="#e2e8f0"
        stroke-width="2.5"
        stroke-linejoin="round"
      />
      <!-- Proužek na rukávech a spodku -->
      <rect x="18" y="45" width="28" height="4" fill="rgba(255,255,255,0.45)" />
      <!-- Límec -->
      <path
        d="M24 12 C28 19 36 19 40 12"
        fill="none"
        stroke="#ffffff"
        stroke-width="2.5"
        stroke-linecap="round"
      />
      <!-- Číslo dresu -->
      <text
        x="32"
        y="37"
        text-anchor="middle"
        fill="#ffffff"
        stroke="#0f172a"
        stroke-width="2.5"
        paint-order="stroke"
        font-family="'Plus Jakarta Sans', sans-serif"
        font-size="${numText.length > 2 ? '13' : '16'}"
        font-weight="800"
      >${numText}</text>
    </svg>
  `;
}

// Pro kartičky a celé profily: Martin "Mates" Dvořák
export function formatPlayerFull(p) {
  if (!p) return 'Hráč';
  const first = (p.first_name || '').trim();
  const last = (p.last_name || '').trim();
  const nick = (p.nickname || '').trim();
  if (nick) return `${first} "${nick}" ${last}`.trim();
  return `${first} ${last}`.trim() || 'Hráč';
}

// Pro náhled zápasu / led: přezdívka -> příjmení -> jméno
export function formatPlayerShort(p) {
  if (!p) return 'Hráč';
  const nick = (p.nickname || '').trim();
  const last = (p.last_name || '').trim();
  const first = (p.first_name || '').trim();
  return nick || last || first || 'Hráč';
}