import { supabase } from '../supabaseClient.js';
import { downloadMatchResultPng } from '../utils/shareCanvas.js';
import { getJerseyIconSvg } from '../utils/avatarSvg.js';

function renderOutlinedJerseySvg(number, fillColor = '#ffffff', size = 40) {
  const numText = (number !== null && number !== undefined && number !== '') ? number : '#';
  const normalized = fillColor.trim().toLowerCase();
  const isLight = ['#fff', '#ffffff', '#f8fafc', '#f1f5f9', 'white'].includes(normalized);
  const textColor = isLight ? '#0f172a' : '#ffffff';

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
      <path
        d="M20 10 L10 18 L4 30 L14 34 L18 26 L18 54 L46 54 L46 26 L50 34 L60 30 L54 18 L44 10 L38 14 C34 17 30 17 26 14 Z"
        fill="${fillColor}"
        stroke="#000000"
        stroke-width="3"
        stroke-linejoin="round"
      />
      <text
        x="32"
        y="40"
        text-anchor="middle"
        font-size="18"
        font-weight="900"
        font-family="Plus Jakarta Sans, sans-serif"
        fill="${textColor}"
      >${numText}</text>
    </svg>
  `;
}

export async function renderLiveTicker(container, eventId) {
  container.innerHTML = '<div class="loader">Připojuji živý přenos…</div>';

  const loadAndRender = async () => {
    const [{ data: ev }, { data: logs }, { data: rsvps }] = await Promise.all([
      supabase
        .from('events')
        .select('*, teams(name, primary_color, secondary_color)')
        .eq('id', eventId)
        .single(),
      supabase
        .from('match_events')
        .select('*, profiles:player_id(nickname, first_name, jersey_number)')
        .eq('event_id', eventId)
        .eq('is_undone', false)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('rsvps')
        .select('profiles:profile_id(id, nickname, first_name, jersey_number)')
        .eq('event_id', eventId)
        .eq('status', 'confirmed')
    ]);

    if (!ev) {
      container.innerHTML = '<div class="panel">Zápas nenalezen.</div>';
      return;
    }

    const teamName = ev.teams?.name || 'Tým';
    const jerseyColor = ev.teams?.primary_color || '#ffffff';

    const roster = (rsvps || []).map((r) => r.profiles).filter(Boolean);
    const totalPenalties = (logs || []).filter((l) => l.event_type === 'penalty').length;

    const labels = {
      goal: '🚨 GÓL',
      shot: '🏒 Střela',
      penalty: '⏱ Trest',
      opp_shot: 'Střela soupeře',
      opp_goal: '🔴 Gól soupeře'
    };

    container.innerHTML = `
      <div class="scorer-shell">
        <div class="scoreboard-compact">
          <div class="sc-side">
            <span class="sc-team">${teamName}</span>
            <span class="sc-num">${ev.home_score ?? 0}</span>
            <span class="sc-shots">Stř.: ${ev.home_shots ?? 0}</span>
          </div>
          <div class="sc-sep">:</div>
          <div class="sc-side">
            <span class="sc-team">${ev.opponent_name || 'SOUPEŘ'}</span>
            <span class="sc-num away">${ev.away_score ?? 0}</span>
            <span class="sc-shots">Stř.: ${ev.away_shots ?? 0}</span>
          </div>
        </div>

        <div style="text-align:center;font-size:0.82rem;color:var(--muted);margin-bottom:8px;">
          ${ev.is_finished ? '✅ Konečný výsledek' : '🔴 ŽIVÝ PŘENOS (pouze ke čtení)'} • Tresty: <strong>${totalPenalties}</strong>
        </div>

        ${roster.length > 0 ? `
          <div class="rink-board" style="pointer-events:none;">
            <svg class="rink-svg" viewBox="0 0 600 320" preserveAspectRatio="none" aria-hidden="true">
              <rect x="4" y="4" width="592" height="312" rx="64" ry="64" fill="none" stroke="rgba(56,189,248,0.45)" stroke-width="4" />
              <line x1="300" y1="6" x2="300" y2="314" stroke="rgba(244,63,94,0.45)" stroke-width="4" stroke-dasharray="10 8" />
              <line x1="200" y1="6" x2="200" y2="314" stroke="rgba(56,189,248,0.4)" stroke-width="4" />
              <line x1="400" y1="6" x2="400" y2="314" stroke="rgba(56,189,248,0.4)" stroke-width="4" />
              <circle cx="300" cy="160" r="42" fill="none" stroke="rgba(56,189,248,0.35)" stroke-width="3" />
              <circle cx="300" cy="160" r="6" fill="rgba(56,189,248,0.6)" />
              <circle cx="110" cy="84" r="30" fill="none" stroke="rgba(244,63,94,0.3)" stroke-width="2.5" />
              <circle cx="110" cy="236" r="30" fill="none" stroke="rgba(244,63,94,0.3)" stroke-width="2.5" />
              <circle cx="490" cy="84" r="30" fill="none" stroke="rgba(244,63,94,0.3)" stroke-width="2.5" />
              <circle cx="490" cy="236" r="30" fill="none" stroke="rgba(244,63,94,0.3)" stroke-width="2.5" />
              <path d="M24 134 A26 26 0 0 1 24 186 Z" fill="rgba(56,189,248,0.18)" stroke="rgba(56,189,248,0.5)" stroke-width="2" />
              <path d="M576 134 A26 26 0 0 0 576 186 Z" fill="rgba(56,189,248,0.18)" stroke="rgba(56,189,248,0.5)" stroke-width="2" />
            </svg>
            <div class="rink-players">
              ${roster.map((p) => `
                <div class="jersey-card" style="cursor:default;">
                  ${renderOutlinedJerseySvg(p.jersey_number, jerseyColor, 40)}
                  <strong>${p.nickname || p.first_name}</strong>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <button class="btn btn-block" id="btn-share-png" style="margin:10px 0 14px;">
          📸 Stáhnout výsledek jako obrázek (PNG)
        </button>

        <div class="panel">
          <h3 style="margin-top:0;">Průběh zápasu</h3>
          ${(logs || []).length === 0 ? '<p class="meta">Zatím žádné události.</p>' : logs.map((l) => `
            <div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;">
              <span>
                <strong>${labels[l.event_type] || l.event_type}</strong>
                ${l.profiles
        ? `– #${l.profiles.jersey_number ?? '?'} ${l.profiles.nickname || l.profiles.first_name}`
        : (l.event_type === 'goal' ? '– za tresty soupeře' : '')}
              </span>
              <small class="meta">${new Date(l.created_at).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}</small>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    container.querySelector('#btn-share-png').onclick = () => downloadMatchResultPng(ev);
  };

  await loadAndRender();

  supabase
    .channel(`ticker-${eventId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'events', filter: `id=eq.${eventId}` }, loadAndRender)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'match_events', filter: `event_id=eq.${eventId}` }, loadAndRender)
    .subscribe();
}