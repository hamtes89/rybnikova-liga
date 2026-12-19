import { supabase } from '../supabaseClient.js';
import { downloadEventIcs } from '../utils/icsExport.js';

export async function renderDashboard(container, profile, toast) {
    container.innerHTML = '<div class="loader">Načítám zápasy a tréninky…</div>';

    const { data: events, error } = await supabase
        .from('events')
        .select('*, rsvps(profile_id, status, waitlist_position)')
        .gte('event_date', new Date(Date.now() - 24 * 3600 * 1000).toISOString())
        .order('event_date', { ascending: true });

    if (error) {
        container.innerHTML = `<div class="panel">Chyba načítání akcí: ${error.message}</div>`;
        return;
    }

    // Filtrování uzavřených zápasů pouze pro vlastní tým (tréninky vidí všichni)
    const visibleEvents = (events || []).filter(
        (ev) => ev.type === 'training' || ev.team_id === profile.team_id
    );

    if (!visibleEvents.length) {
        container.innerHTML = `
      <div class="panel">
        <h2 style="margin-top:0;">Zatím žádné nadcházející akce</h2>
        <p class="meta">Kapitán nebo organizátor může přidat zápas či trénink v záložce <strong>Správa</strong>.</p>
      </div>`;
        return;
    }

    container.innerHTML = visibleEvents.map((ev) => {
        const rsvps = ev.rsvps || [];
        const confirmed = rsvps.filter((r) => r.status === 'confirmed').length;
        const waitlisted = rsvps.filter((r) => r.status === 'waitlisted').length;
        const myRsvp = rsvps.find((r) => r.profile_id === profile.id);
        const myStatus = myRsvp?.status || 'unknown';
        const isLow = ev.type === 'match' && confirmed < 7;
        const dateText = new Date(ev.event_date).toLocaleString('cs-CZ', {
            weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit'
        });

        return `
      <article class="event-card ${isLow ? 'alert-low' : ''}" data-event-id="${ev.id}">
        <div class="event-header">
          <div>
            <span class="pill ${ev.type === 'match' ? 'pill-match' : 'pill-training'}">
              ${ev.type === 'match' ? 'Nedělní zápas 4v4' : 'Čtvrteční trénink'}
            </span>
            <h3 style="margin:8px 0 4px;">${ev.title}</h3>
            <p class="meta">🗓 ${dateText} • 📍 ${ev.location}</p>
          </div>
          <div style="text-align:right;">
            <strong>${confirmed} / ${ev.capacity}</strong>
            <div class="meta">${waitlisted > 0 ? `Fronta: ${waitlisted}` : 'Volno'}</div>
          </div>
        </div>

        ${isLow ? `<div class="pill pill-warn" style="margin-bottom:8px;">⚠️ Chybí hráči (${confirmed}/7) – potvrď docházku!</div>` : ''}
        ${ev.late_cancel_flag ? `<div class="pill pill-danger" style="margin-bottom:8px;">Pozdní odhlášení (&lt; 2 h)</div>` : ''}
        ${myStatus === 'waitlisted' ? `<div class="pill pill-warn" style="margin-bottom:8px;">Jsi ve frontě na #${myRsvp.waitlist_position}. místě</div>` : ''}

        <div class="btn-group">
          <button class="btn btn-ok rsvp-btn ${myStatus === 'confirmed' || myStatus === 'waitlisted' ? 'active-state' : ''}" data-status="confirmed">
            Ano
          </button>
          <button class="btn btn-ghost rsvp-btn ${myStatus === 'unknown' ? 'active-state' : ''}" data-status="unknown">
            Nevím
          </button>
          <button class="btn btn-danger rsvp-btn ${myStatus === 'declined' ? 'active-state' : ''}" data-status="declined">
            Ne
          </button>
        </div>

        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button class="btn btn-ghost btn-sm btn-ics" type="button">📲 Do kalendáře (.ics)</button>
          ${ev.type === 'match' ? `<button class="btn btn-ghost btn-sm btn-ticker" type="button">📺 Live Ticker</button>` : ''}
        </div>
      </article>
    `;
    }).join('');

    // Akce tlačítek
    container.querySelectorAll('.event-card').forEach((card) => {
        const eventId = card.dataset.eventId;
        const ev = visibleEvents.find((x) => x.id === eventId);

        card.querySelectorAll('.rsvp-btn').forEach((btn) => {
            btn.onclick = async () => {
                const desired = btn.dataset.status;
                btn.disabled = true;
                const { data, error: rpcErr } = await supabase.rpc('rsvp_for_event', {
                    p_event_id: eventId,
                    p_desired_status: desired
                });
                if (rpcErr) {
                    toast(rpcErr.message, 'error');
                } else if (data?.status === 'waitlisted') {
                    toast(`Plno – jsi ve frontě (#${data.waitlist_position}).`, 'ok');
                } else if (data?.is_late_cancel) {
                    toast('Odhlášeno méně než 2 h předem – fronta se neposunula.', 'error');
                } else {
                    toast('Docházka uložena.', 'ok');
                }
                await renderDashboard(container, profile, toast);
            };
        });

        card.querySelector('.btn-ics').onclick = () => downloadEventIcs(ev);
        const tickerBtn = card.querySelector('.btn-ticker');
        if (tickerBtn) {
            tickerBtn.onclick = () => {
                location.hash = `#ticker?event=${eventId}`;
            };
        }
    });
}