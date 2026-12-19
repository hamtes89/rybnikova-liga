import { supabase } from '../supabaseClient.js';
import { downloadEventIcs } from '../utils/icsExport.js';

export async function renderDashboard(container, profile, toast) {
    container.innerHTML = '<div class="loader">Načítám zápasy a tréninky…</div>';

    const joinedName = sessionStorage.getItem('just_joined_team');
    if (joinedName) sessionStorage.removeItem('just_joined_team');

    const { data: events, error } = await supabase
        .from('events')
        .select('*, rsvps(profile_id, status, waitlist_position)')
        .order('event_date', { ascending: true });

    if (error) {
        container.innerHTML = `<div class="panel">Chyba načítání akcí: ${error.message}</div>`;
        return;
    }

    const isSuper = profile.role === 'superadmin';
    const visibleEvents = (events || []).filter(
        (ev) => isSuper || ev.type === 'training' || ev.team_id === profile.team_id
    );

    const canManageEvent = (ev) =>
        isSuper ||
        (profile.role === 'captain' && ev.type === 'match' && ev.team_id === profile.team_id) ||
        (profile.role === 'organizer' && ev.type === 'training');

    const statusBanner = profile.teams?.name
        ? `<div class="banner-ok">✅ ${joinedName ? `Vítej! Úspěšně ses připojil do týmu ${joinedName}.` : `Jsi aktivní člen týmu ${profile.teams.name}`} ${profile.jersey_number ? `• Dres #${profile.jersey_number}` : ''}</div>`
        : `<div class="panel" style="border-color:var(--warn);">Zatím nejsi v žádném týmu. V záložce <strong>⚙️ Tým a správa</strong> si můžeš založit vlastní tým nebo použij odkaz s pozvánkou od kapitána.</div>`;

    container.innerHTML = statusBanner + (visibleEvents.length === 0
        ? '<div class="panel">Zatím žádné akce. Přidej je v záložce <strong>Tým a správa</strong>.</div>'
        : visibleEvents.map((ev) => {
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
                <p class="meta">🗓 ${dateText} • 📍 ${ev.location} • 💰 ${ev.total_cost || 0} Kč</p>
              </div>
              <div style="text-align:right;">
                <strong>${confirmed} / ${ev.capacity}</strong>
                <div class="meta">${waitlisted > 0 ? `Fronta: ${waitlisted}` : 'Volno'}</div>
              </div>
            </div>

            ${isLow ? `<div class="pill pill-warn" style="margin-bottom:8px;">⚠️ Chybí hráči (${confirmed}/7)</div>` : ''}
            ${myStatus === 'waitlisted' ? `<div class="pill pill-warn" style="margin-bottom:8px;">Fronta #${myRsvp.waitlist_position}</div>` : ''}

            <div class="btn-group">
              <button class="btn btn-ok rsvp-btn ${myStatus === 'confirmed' || myStatus === 'waitlisted' ? 'active-state' : ''}" data-status="confirmed">Ano</button>
              <button class="btn btn-ghost rsvp-btn ${myStatus === 'unknown' ? 'active-state' : ''}" data-status="unknown">Nevím</button>
              <button class="btn btn-danger rsvp-btn ${myStatus === 'declined' ? 'active-state' : ''}" data-status="declined">Ne</button>
            </div>

            <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
              <button class="btn btn-ghost btn-sm btn-ics" type="button">📲 .ics</button>
              ${ev.type === 'match' ? `<button class="btn btn-ghost btn-sm btn-ticker" type="button">📺 Live Ticker</button>` : ''}
              ${canManageEvent(ev) ? `
                <button class="btn btn-warn btn-sm btn-edit" type="button">✏️ Upravit</button>
                <button class="btn btn-danger btn-sm btn-del" type="button">🗑 Smazat</button>
              ` : ''}
            </div>
          </article>
        `;
        }).join('')) + `<div id="edit-modal" class="modal-backdrop hidden"></div>`;

    container.querySelectorAll('.event-card').forEach((card) => {
        const eventId = card.dataset.eventId;
        const ev = visibleEvents.find((x) => x.id === eventId);

        card.querySelectorAll('.rsvp-btn').forEach((btn) => {
            btn.onclick = async () => {
                btn.disabled = true;
                const { error: rpcErr } = await supabase.rpc('rsvp_for_event', {
                    p_event_id: eventId, p_desired_status: btn.dataset.status
                });
                if (rpcErr) toast(rpcErr.message, 'error');
                else toast('Docházka uložena.', 'ok');
                await renderDashboard(container, profile, toast);
            };
        });

        card.querySelector('.btn-ics').onclick = () => downloadEventIcs(ev);
        const tickerBtn = card.querySelector('.btn-ticker');
        if (tickerBtn) tickerBtn.onclick = () => { location.hash = `#ticker?event=${eventId}`; };

        const delBtn = card.querySelector('.btn-del');
        if (delBtn) {
            delBtn.onclick = async () => {
                if (!confirm(`Opravdu smazat akci „${ev.title}“?`)) return;
                const { error: delErr } = await supabase.from('events').delete().eq('id', eventId);
                if (delErr) toast(delErr.message, 'error');
                else {
                    toast('Akce smazána.', 'ok');
                    await renderDashboard(container, profile, toast);
                }
            };
        }

        const editBtn = card.querySelector('.btn-edit');
        if (editBtn) {
            editBtn.onclick = () => {
                const modal = container.querySelector('#edit-modal');
                const dt = new Date(ev.event_date);
                const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

                modal.innerHTML = `
                    <div class="modal-box">
                        <h3 style="margin-top:0;">Upravit akci</h3>
                        <form id="edit-ev-form">
                            <label>Název</label>
                            <input id="e-title" value="${ev.title}" required />
                            <div class="row-2">
                                <div><label>Datum a čas</label><input id="e-date" type="datetime-local" value="${localIso}" required /></div>
                                <div><label>Kapacita</label><input id="e-cap" type="number" value="${ev.capacity}" min="2" max="40" required /></div>
                            </div>
                            <div class="row-2">
                                <div><label>Místo</label><input id="e-loc" value="${ev.location}" required /></div>
                                <div><label>Celková cena (Kč)</label><input id="e-cost" type="number" value="${ev.total_cost || 0}" min="0" /></div>
                            </div>
                            <div class="row-2" style="margin-top:14px;">
                                <button type="button" class="btn btn-ghost" id="e-cancel">Zrušit</button>
                                <button type="submit" class="btn btn-ok">Uložit změny</button>
                            </div>
                        </form>
                    </div>
                    `;
                modal.classList.remove('hidden');
                modal.querySelector('#e-cancel').onclick = () => modal.classList.add('hidden');
                modal.querySelector('#edit-ev-form').onsubmit = async (e) => {
                    e.preventDefault();
                    const { error: updErr } = await supabase.from('events').update({
                        title: modal.querySelector('#e-title').value.trim(),
                        event_date: new Date(modal.querySelector('#e-date').value).toISOString(),
                        capacity: Number(modal.querySelector('#e-cap').value),
                        location: modal.querySelector('#e-loc').value.trim(),
                        total_cost: Number(modal.querySelector('#e-cost').value) || 0
                    }).eq('id', eventId);
                    modal.classList.add('hidden');
                    if (updErr) toast(updErr.message, 'error');
                    else {
                        toast('Akce aktualizována.', 'ok');
                        await renderDashboard(container, profile, toast);
                    }
                };
            };
        }
    });
}