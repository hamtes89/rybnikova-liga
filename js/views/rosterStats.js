import { supabase } from '../supabaseClient.js';
import { getHockeyAvatarSvg } from '../utils/avatarSvg.js';

export async function renderStats(container, profile) {
    container.innerHTML = '<div class="loader">Načítám hráčské kartičky…</div>';

    const { data: stats } = await supabase
        .from('v_player_stats')
        .select('*')
        .order('goals', { ascending: false });

    const list = stats || [];
    const primary = profile.teams?.primary_color || '#38bdf8';
    const secondary = profile.teams?.secondary_color || '#0f172a';

    container.innerHTML = `
    <h2 style="margin-top:0;">Hráčské kartičky &amp; Síň slávy</h2>
    <div class="cards-grid">
      ${list.map((p) => {
        const pts = (p.goals || 0) + (p.assists || 0);
        const ovr = Math.min(99, 60 + pts * 2 + (p.saves_blocks || 0));
        const avatar = p.avatar_url
            ? `<img src="${p.avatar_url}" alt="${p.nickname || p.first_name}" loading="lazy" />`
            : getHockeyAvatarSvg(p.jersey_number, primary, secondary);
        return `
          <div class="player-card">
            <div class="card-top">
              <span class="card-ovr">${ovr}</span>
              <span class="card-num">#${p.jersey_number ?? '?'}</span>
            </div>
            <div class="card-avatar">${avatar}</div>
            <div class="card-name">${p.nickname || p.first_name}</div>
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
  `;
}