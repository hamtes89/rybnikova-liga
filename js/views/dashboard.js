import { supabase } from '../supabaseClient.js';
import { downloadEventIcs } from '../utils/icsExport.js';

export async function renderDashboard(container, profile, toast) {
    container.innerHTML = '<div class="loader">Načítám zápasy a tréninky…</div>';

    const joinedName = sessionStorage.getItem('just_joined_team');
    if (joinedName) sessionStorage.removeItem('just_joined_team');

    const [{ data: events, error }, { data: allProfiles }] = await Promise.all([
        supabase
            .from('events')
            .select('*, rsvps(profile_id, status, waitlist_position)')
            .order('event_date', { ascending: true }),
        supabase
            .from('profiles')
            .select('id, team_id, first_name, last_name, nickname, jersey_number')
    ]);

    if (error) {
        container.innerHTML = `<div class="panel">Chyba načítání akcí: ${error.message}</div>`;
        return;
    }

    const profilesList = allProfiles || [];
    const isSuper = profile.role === 'superadmin';
    const visibleEvents = (events || []).filter(
        (ev) => isSuper || ev.type === 'training' || ev.team_id === profile.team_id
    );

    const canManageEvent = (ev) =>
        isSuper ||
        (profile.role === 'captain' && ev.type === 'match' && ev.team_id === profile.team_id) ||
        (profile.role === 'organizer' && ev.type === 'training');

    const canGenerateScorerLink = (ev) =>
        ev.type === 'match' && (isSuper || (profile.role === 'captain' && ev.team_id === profile.team_id));

    const statusOrder = { confirmed: 1, waitlisted: 2, unknown: 3, declined: 4 };
    const statusLabel = {
        confirmed: 'Přihlášen',
        waitlisted: 'Ve frontě',
        unknown: 'Nevím',
        declined: 'Nepřijde'
    };

    const buildAttendeeRows = (ev) => {
        const rsvps = ev.rsvps || [];
        const relevantPlayers = ev.type === 'match'
            ? profilesList.filter((p) => p.team_id === ev.team_id)
            : profilesList;

        const merged = relevantPlayers.map((p) => {
            const r = rsvps.find((x) => x.profile_id === p.id);
            return {
                player: p,
                status: r?.status || 'unknown',
                pos: r?.waitlist_position || null
            };
        });

        // Přidat i kohokoliv, kdo má RSVP záznam (např. po přeřazení)
        rsvps.forEach((r) => {
            if (!merged.some((m) => m.player.id === r.profile_id)) {
                const p = profilesList.find((x) => x.id === r.profile_id);
                if (p) merged.push({ player: p, status: r.status, pos: r.waitlist_position || null });
            }
        });

        merged.sort((a, b) => {
            const diff = (statusOrder[a.status] || 9) - (statusOrder[b.status] || 9);
            if (diff !== 0) return diff;
            if (a.status === 'waitlisted') return (a.pos || 999) - (b.pos || 999);
            return (a.player.last_name || a.player.first_name || '').localeCompare(
                b.player.last_name || b.player.first_name || '',
                'cs'
            );
        });

        if (!merged.length) return '<p class="meta">Zatím žádní hráči.</p>';

        return `
      <div class="attendee-list">
        ${merged.map(({ player, status, pos }) => `
          <div class="attendee-row">
            <span>
              <strong>#${player.jersey_number ?? '?'}</strong>
              ${player.nickname || player.first_name} ${player.last_name || ''}
            </span>
            <span class="att-badge att-${status}">
              ${status === 'waitlisted' && pos ? `Fronta #${pos}` : statusLabel[status]}
            </span>
          </div>
        `).join('')}
      </div>
    `;
    };

    const statusBanner = profile.teams?.name
        ? `<div class="banner-ok">✅ ${joinedName ? `Vítej! Úspěšně ses připojil do týmu ${joinedName}.` : `Jsi aktivní člen týmu ${profile.teams.name}`} ${profile.jersey_number ? `• Dres #${profile.jersey_number}` : ''}</div>`
        : `<div class="panel" style="border-color:var(--warn);">Zatím nejsi v žádném týmu. V záložce <strong>⚙️ Tým a správa</strong> si vyber svůj tým.</div>`;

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
                  ${ev.type === 'match' ? 'Zápas' : 'Trénink'}
                </span>
                <h3 style="margin:8px 0 4px;">${ev.title}${ev.opponent_name ? ` vs. ${ev.opponent_name}` : ''}</h3>
                <p class="meta">🗓 ${dateText} • 📍 Zimák Mělník • 💰 ${ev.total_cost || 0} Kč</p>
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
              ${canGenerateScorerLink(ev) ? `<button class="btn btn-sm btn-scorer-link" type="button">📝 Odkaz pro zapisovatelku</button>` : ''}
              ${canManageEvent(ev) ? `
                <button class="btn btn-warn btn-sm btn-edit" type="button">✏️ Upravit</button>
                <button class="btn btn-danger btn-sm btn-del" type="button">🗑 Smazat</button>
              ` : ''}
            </div>

            <div class="scorer-link-out meta" style="margin-top:8px;word-break:break-all;"></div>

            <details class="attendee-details" open>
              <summary>Docházka hráčů (seřazeno od přihlášených)</summary>
              ${buildAttendeeRows(ev)}
            </details>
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

        const scorerBtn = card.querySelector('.btn-scorer-link');
        if (scorerBtn) {
            scorerBtn.onclick = async () => {
                scorerBtn.disabled = true;
                const { data: token, error: tErr } = await supabase.rpc('create_scorer_token', {
                    p_event_id: eventId,
                    p_hours_valid: 6
                });
                scorerBtn.disabled = false;
                if (tErr) {
                    toast(tErr.message, 'error');
                    return;
                }
                const url = `${location.origin}${location.pathname}#scorer?event=${eventId}&token=${token}`;
                const out = card.querySelector('.scorer-link-out');
                out.innerHTML = `<strong>Odkaz pro zapisovatelku (platnost 6 h):</strong><br><a href="${url}" style="color:var(--ice);">${url}</a> <button type="button" class="btn btn-ghost btn-sm btn-copy-link" style="margin-left:6px;">Kopírovat</button>`;
                out.querySelector('.btn-copy-link').onclick = async () => {
                    await navigator.clipboard?.writeText(url);
                    toast('Odkaz zkopírován do schránky!', 'ok');
                };
                toast('Zapisovatelský odkaz vygenerován.', 'ok');
            };
        }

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
              <label>Celková cena (Kč)</label>
              <input id="e-cost" type="number" value="${ev.total_cost || 0}" min="0" />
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
                        location: 'Zimák Mělník',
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