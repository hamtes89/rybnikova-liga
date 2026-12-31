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

  // Skrýt odebrané/neaktivní hráče (pokud view vrací sloupec is_active)
  if (list.some((p) => 'is_active' in p)) {
    list = list.filter((p) => p.is_active !== false);
  }

  // Filtrovat podle týmu (i pro superadmina skryje hráče odebrané ze sestavy s prázdným team_id)
  if (list.some((p) => 'team_id' in p)) {
    list = list.filter((p) =>
      profile.role === 'superadmin'
        ? Boolean(p.team_id)
        : p.team_id === profile.team_id
    );
  }

  // Seřadit: nejdřív hráči s vlastní fotkou, pak podle kanadských bodů a gólů
  list.sort((a, b) => {
    const hasPhotoA = Boolean(a.avatar_url && a.avatar_url.trim());
    const hasPhotoB = Boolean(b.avatar_url && b.avatar_url.trim());
    if (hasPhotoA !== hasPhotoB) {
      return hasPhotoA ? -1 : 1;
    }

    const ptsA = (a.goals || 0) + (a.assists || 0);
    const ptsB = (b.goals || 0) + (b.assists || 0);
    if (ptsB !== ptsA) return ptsB - ptsA;
    return (b.goals || 0) - (a.goals || 0);
  });

  const primary = profile.teams?.primary_color || '#38bdf8';
  const secondary = profile.teams?.secondary_color || '#0f172a';
  const teamTitle = profile.teams?.name ? ` • ${profile.teams.name}` : '';

  const formatFullName = (p) => {
    const first = (p.first_name || '').trim();
    const nick = (p.nickname || '').trim();
    const last = (p.last_name || '').trim();
    if (nick) {
      return [first, `"${nick}"`, last].filter(Boolean).join(' ');
    }
    return [first, last].filter(Boolean).join(' ') || 'Hráč';
  };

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
    const jerseyLabel = (p.jersey_number !== null && p.jersey_number !== undefined && p.jersey_number !== '')
      ? `#${p.jersey_number}`
      : '#';
    const fallbackImg = ACTION_IMAGES[idx % ACTION_IMAGES.length];
    const imgSrc = p.avatar_url || fallbackImg;
    const safeName = p.nickname || p.first_name || 'Hráč';
    const svgFallback = getHockeyAvatarSvg(p.jersey_number, primary, secondary)
      .replace(/"/g, '&quot;')
      .replace(/'/g, "\\'");

    return `
          <div class="player-card">
            <div class="card-top" style="justify-content:flex-end;">
              <span class="card-num">${jerseyLabel}</span>
            </div>
            <div class="card-avatar">
              <img
                src="${imgSrc}"
                alt="${safeName}"
                loading="lazy"
                onerror="this.parentElement.innerHTML='${svgFallback}'"
              />
            </div>
            <div class="card-name">${safeName}</div>
            <div class="card-sub">${p.first_name || ''} ${p.last_name || ''} • MVP: ${p.mvp_awards || 0}</div>
            <div class="card-stats">
              <div><strong>${p.goals || 0}</strong><span>Góly</span></div>
              <div><strong>${p.assists || 0}</strong><span>Asist.</span></div>
              <div><strong>${pts}</strong><span>Body</span></div>
            </div>
          </div>
        `;
  }).join('')}
    </div>

    <div class="panel table-scroll" style="margin-top:18px;">
      <h3 style="margin-top:0;">Týmová tabulka statistik</h3>
      <table>
        <thead>
          <tr><th>#</th><th>Hráč</th><th>B</th><th>G</th><th>A</th></tr>
        </thead>
        <tbody>
          ${list.map((p) => {
    const pts = (p.goals || 0) + (p.assists || 0);
    const jerseyLabel = (p.jersey_number !== null && p.jersey_number !== undefined && p.jersey_number !== '')
      ? p.jersey_number
      : '#';
    return `
              <tr>
                <td><strong>${jerseyLabel}</strong></td>
                <td>${formatFullName(p)}</td>
                <td><strong>${pts}</strong></td>
                <td>${p.goals || 0}</td>
                <td>${p.assists || 0}</td>
              </tr>
            `;
  }).join('')}
        </tbody>
      </table>
    </div>
  `;

  const preview = document.getElementById('card-preview');
  const previewSlot = document.getElementById('card-preview-slot');

  if (preview && !preview.dataset.bound) {
    preview.dataset.bound = '1';
    const closeBtn = preview.querySelector('.card-preview-close');
    const backdrop = preview.querySelector('.card-preview-backdrop');

    function openCardPreview(cardEl) {
      const clone = cardEl.cloneNode(true);
      clone.removeAttribute('id');
      previewSlot.innerHTML = '';
      previewSlot.appendChild(clone);
      preview.classList.remove('hidden');
      preview.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }

    function closeCardPreview() {
      preview.classList.add('hidden');
      preview.setAttribute('aria-hidden', 'true');
      previewSlot.innerHTML = '';
      document.body.style.overflow = '';
    }

    document.addEventListener('click', (e) => {
      const card = e.target.closest('.player-card');
      if (!card || card.closest('#card-preview')) return;
      if (e.target.closest('button, a')) return;
      openCardPreview(card);
    });

    closeBtn.addEventListener('click', closeCardPreview);
    backdrop.addEventListener('click', closeCardPreview);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !preview.classList.contains('hidden')) {
        closeCardPreview();
      }
    });
  }
}