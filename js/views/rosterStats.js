import { supabase } from '../supabaseClient.js';
import { getHockeyAvatarSvg } from '../utils/avatarSvg.js';

const ACTION_IMAGES = [
  './assets/player-action-1.png',
  './assets/player-action-2.png',
  './assets/player-action-3.png',
  './assets/player-action-4.png',
  './assets/player-action-5.png'
];

export async function renderStats(container, profile) {
  container.innerHTML = '<div class="loader">Načítám hráčské kartičky…</div>';

  const { data: stats, error } = await supabase
    .from('v_player_stats')
    .select('*')
    .order('goals', { ascending: false });

  if (error) {
    container.innerHTML = `<div class="panel">Chyba načítání statistik: ${error.message}</div>`;
    return;
  }

  let list = stats || [];

  // V rámci týmu uvidí všichni spoluhráči celý svůj tým (superadmin vidí všechny)
  if (profile.role !== 'superadmin' && profile.team_id && list.some((p) => 'team_id' in p)) {
    list = list.filter((p) => p.team_id === profile.team_id);
  }

  // Seřadit podle kanadských bodů (góly + asistence), pak podle gólů
  list.sort((a, b) => {
    const ptsA = (a.goals || 0) + (a.assists || 0);
    const ptsB = (b.goals || 0) + (b.assists || 0);
    if (ptsB !== ptsA) return ptsB - ptsA;
    return (b.goals || 0) - (a.goals || 0);
  });

  const primary = profile.teams?.primary_color || '#38bdf8';
  const secondary = profile.teams?.secondary_color || '#0f172a';
  const teamTitle = profile.teams?.name ? ` • ${profile.teams.name}` : '';

  if (list.length === 0) {
    container.innerHTML = `
      <h2 style="margin-top:0;">Hráčské kartičky & Síň slávy${teamTitle}</h2>
      <div class="panel"><p class="meta">V týmu zatím nejsou žádní hráči nebo statistiky.</p></div>
    `;
    return;
  }

  container.innerHTML = `
    <h2 style="margin-top:0;">Hráčské kartičky & Síň slávy${teamTitle}</h2>
    <div class="cards-grid">
      ${list.map((p, idx) => {
    const pts = (p.goals || 0) + (p.assists || 0);
    const ovr = Math.min(99, 60 + pts * 2 + (p.saves_blocks || 0));
    const fallbackImg = ACTION_IMAGES[idx % ACTION_IMAGES.length];
    const imgSrc = p.avatar_url || fallbackImg;
    const safeName = p.nickname || p.first_name || 'Hráč';
    const svgFallback = getHockeyAvatarSvg(p.jersey_number, primary, secondary).replace(/"/g, '"');

    return `
          <div class="player-card">
            <div class="card-top">
              <span class="card-ovr">${ovr}</span>
              <span class="card-num">#${p.jersey_number ?? '?'}</span>
            </div>
            <div class="card-avatar">
              <img
                src="${imgSrc}"
                alt="${safeName}"
                loading="lazy"
                style="width:100%;height:100%;object-fit:cover;border-radius:12px;"
                onerror="this.parentElement.innerHTML='${svgFallback}'"
              />
            </div>
            <div class="card-name">${safeName}</div>
            <div class="card-sub">${p.first_name} ${p.last_name || ''} • MVP: ${p.mvp_awards || 0}</div>
            <div class="card-stats">
              <div><strong>${p.goals || 0}</strong><span>Góly</span></div>
              <div><strong>${p.assists || 0}</strong><span>Asist.</span></div>
              <div><strong>${p.saves_blocks || 0}</strong><span>Bloky</span></div>
            </div>
          </div>
        `;
  }).join('')}
    </div>

    <div class="panel table-scroll" style="margin-top:18px;">
      <h3 style="margin-top:0;">Týmová tabulka statistik</h3>
      <table>
        <thead>
          <tr><th>#</th><th>Hráč</th><th>B</th><th>G</th><th>A</th><th>Bloky</th></tr>
        </thead>
        <tbody>
          ${list.map((p) => {
    const pts = (p.goals || 0) + (p.assists || 0);
    return `
              <tr>
                <td><strong>${p.jersey_number ?? '?'}</strong></td>
                <td>${p.nickname || p.first_name} ${p.last_name || ''}</td>
                <td><strong>${pts}</strong></td>
                <td>${p.goals || 0}</td>
                <td>${p.assists || 0}</td>
                <td>${p.saves_blocks || 0}</td>
              </tr>
            `;
  }).join('')}
        </tbody>
      </table>
    </div>
  `;
}