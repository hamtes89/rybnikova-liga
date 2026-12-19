import { supabase } from '../supabaseClient.js';
import { downloadMatchResultPng } from '../utils/shareCanvas.js';

export async function renderLiveTicker(container, eventId) {
    container.innerHTML = '<div class="loader">Připojuji živý přenos…</div>';

    const loadAndRender = async () => {
        const { data: ev } = await supabase.from('events').select('*').eq('id', eventId).single();
        const { data: logs } = await supabase
            .from('match_events')
            .select('*, profiles:player_id(nickname, first_name, jersey_number)')
            .eq('event_id', eventId)
            .eq('is_undone', false)
            .order('created_at', { ascending: false })
            .limit(20);

        if (!ev) {
            container.innerHTML = '<div class="panel">Zápas nenalezen.</div>';
            return;
        }

        const labels = {
            goal: '🚨 GÓL',
            shot: '🏒 Střela',
            save_block: '🧤 Zákrok / Blok',
            opp_shot: 'Střela soupeře',
            opp_goal: '🔴 Gól soupeře'
        };

        container.innerHTML = `
      <div class="scoreboard">
        <div>
          <div class="meta">MY</div>
          <div class="score-num">${ev.home_score}</div>
          <div class="score-shots">Střely: ${ev.home_shots}</div>
        </div>
        <div style="font-size:1.8rem;color:var(--muted);">:</div>
        <div>
          <div class="meta">${ev.opponent_name || 'SOUPEŘ'}</div>
          <div class="score-num" style="color:var(--danger);">${ev.away_score}</div>
          <div class="score-shots">Střely: ${ev.away_shots}</div>
        </div>
      </div>

      <button class="btn btn-block" id="btn-share-png" style="margin-bottom:14px;">
        📸 Stáhnout výsledek jako obrázek (PNG)
      </button>

      <div class="panel">
        <h3 style="margin-top:0;">Průběh zápasu</h3>
        ${(logs || []).length === 0 ? '<p class="meta">Zatím žádné události.</p>' : logs.map((l) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;">
            <span><strong>${labels[l.event_type] || l.event_type}</strong> ${l.profiles ? `– #${l.profiles.jersey_number ?? '?'} ${l.profiles.nickname || l.profiles.first_name}` : ''}</span>
            <small class="meta">${new Date(l.created_at).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}</small>
          </div>
        `).join('')}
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