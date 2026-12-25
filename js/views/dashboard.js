import { supabase } from '../supabaseClient.js';
import { downloadEventIcs } from '../utils/icsExport.js';

const openEventIds = new Set();
let showPastEvents = false;

const PLAYER_ICON_SVG = `<img src="./assets/icon-player.png" alt="" width="16" height="16" style="object-fit:contain;flex-shrink:0;" />`;

function formatPlayerShort(p) {
  if (!p) return 'Hráč';
  const nick = (p.nickname || '').trim();
  const last = (p.last_name || '').trim();
  const first = (p.first_name || '').trim();
  return nick || last || first || 'Hráč';
}

export async function renderDashboard(container, profile, toast, keepPosition = false) {
  const savedScrollY = keepPosition ? window.scrollY : null;
  if (!keepPosition) {
    container.innerHTML = '<div class="loader">Načítám zápasy a tréninky…</div>';
  }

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

  const nowMs = Date.now();
  const upcomingEvents = visibleEvents.filter((ev) => new Date(ev.event_date).getTime() >= nowMs - 2 * 3600 * 1000 && !ev.is_finished);
  const pastEvents = visibleEvents.filter((ev) => !upcomingEvents.includes(ev)).reverse();

  const canManageEvent = (ev) =>
    isSuper ||
    (profile.role === 'captain' && ev.type === 'match' && ev.team_id === profile.team_id) ||
    (profile.role === 'organizer' && ev.type === 'training');

  const statusOrder = { confirmed: 1, waitlisted: 2, unknown: 3, declined: 4 };
  const statusLabel = { confirmed: 'Přihlášen', waitlisted: 'Ve frontě', unknown: 'Nevím', declined: 'Nepřijde' };

  const myBadgeMap = {
    confirmed: { text: 'JDEŠ', cls: 'att-confirmed' },
    waitlisted: { text: 'FRONTA', cls: 'att-waitlisted' },
    unknown: { text: 'NEVÍŠ', cls: 'att-waitlisted' },
    declined: { text: 'NEJDEŠ', cls: 'att-declined' }
  };

  const buildAttendeeRows = (ev) => {
    const rsvps = ev.rsvps || [];
    const canSet = canManageEvent(ev);
    const relevantPlayers = ev.type === 'match'
      ? profilesList.filter((p) => p.team_id === ev.team_id)
      : profilesList;

    const merged = relevantPlayers.map((p) => {
      const r = rsvps.find((x) => x.profile_id === p.id);
      return { player: p, status: r?.status || 'unknown', pos: r?.waitlist_position || null };
    });

    merged.sort((a, b) => {
      const diff = (statusOrder[a.status] || 9) - (statusOrder[b.status] || 9);
      if (diff !== 0) return diff;
      if (a.status === 'waitlisted') return (a.pos || 999) - (b.pos || 999);
      return formatPlayerShort(a.player).localeCompare(formatPlayerShort(b.player), 'cs');
    });

    if (!merged.length) return '<p class="meta">Zatím žádní hráči v týmu.</p>';

    return `
      <div class="attendee-list">
        ${merged.map(({ player, status, pos }) => `
          <div class="attendee-row">
            <span><strong>#${player.jersey_number ?? '?'}</strong> ${formatPlayerShort(player)}</span>
            <div class="att-controls">
              <span class="att-badge att-${status}">${status === 'waitlisted' && pos ? `Fronta #${pos}` : statusLabel[status]}</span>
              ${canSet ? `
                <button type="button" class="btn btn-ok btn-xs admin-rsvp" data-pid="${player.id}" data-status="confirmed">Ano</button>
                <button type="button" class="btn btn-danger btn-xs admin-rsvp" data-pid="${player.id}" data-status="declined">Ne</button>
              ` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  };

  const renderEventBubble = (ev, isPast = false) => {
    const rsvps = ev.rsvps || [];
    const confirmed = rsvps.filter((r) => r.status === 'confirmed').length;
    const myStatus = rsvps.find((r) => r.profile_id === profile.id)?.status || 'unknown';
    const myBadge = myBadgeMap[myStatus] || myBadgeMap.unknown;
    const isLow = !isPast && ev.type === 'match' && confirmed < 7;
    const isOpen = openEventIds.has(ev.id);
    const dateText = new Date(ev.event_date).toLocaleString('cs-CZ', {
      weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    return `
      <details class="match-bubble ${isLow ? 'alert-low' : ''}" data-event-id="${ev.id}" ${isOpen ? 'open' : ''}>
        <summary class="match-bubble-head">
          <div style="min-width:0;">
            <div class="match-bubble-time">
              <span>${dateText}</span>
              <span class="att-badge ${myBadge.cls}">${myBadge.text}</span>
            </div>
            <div class="match-bubble-title">${ev.title}${ev.opponent_name ? ` vs. ${ev.opponent_name}` : ''}</div>
          </div>
          <span class="match-bubble-count" title="Přihlášeno hráčů">
            ${PLAYER_ICON_SVG}
            ${confirmed}/${ev.capacity}
          </span>
        </summary>

        <div class="match-bubble-body">
          <p class="meta" style="margin-top:10px;">
            <span class="pill ${ev.type === 'match' ? 'pill-match' : 'pill-training'}">${ev.type === 'match' ? 'Zápas' : 'Trénink'}</span>
            • 📍 Zimák Mělník • 💰 ${ev.total_cost || 0} Kč
          </p>

          ${isLow ? `<div class="pill pill-warn" style="margin-bottom:8px;">⚠️ Chybí hráči (${confirmed}/7)</div>` : ''}

          <div class="btn-group">
            <button class="btn btn-ok rsvp-btn ${myStatus === 'confirmed' || myStatus === 'waitlisted' ? 'active-state' : ''}" data-status="confirmed">Ano</button>
            <button class="btn btn-ghost rsvp-btn ${myStatus === 'unknown' ? 'active-state' : ''}" data-status="unknown">Nevím</button>
            <button class="btn btn-danger rsvp-btn ${myStatus === 'declined' ? 'active-state' : ''}" data-status="declined">Ne</button>
          </div>

          <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
            <button class="btn btn-ok btn-sm btn-wa" type="button">💬 WhatsApp</button>
            <button class="btn btn-ghost btn-sm btn-ics" type="button">📲 .ics</button>
            ${ev.type === 'match' ? `<button class="btn btn-ghost btn-sm btn-ticker" type="button">📺 Live Ticker</button>` : ''}
            ${canManageEvent(ev) && ev.type === 'match' ? `<button class="btn btn-sm btn-scorer-link" type="button">📝 Zapisovatelka</button>` : ''}
            ${canManageEvent(ev) ? `
              <button class="btn btn-warn btn-sm btn-edit" type="button">✏️ Upravit</button>
              ${canManageEvent(ev) && (ev.total_cost || 0) > 0 ? `<button class="btn btn-ok btn-sm btn-charge" type="button">💰 Rozpočítat (${ev.total_cost} Kč)</button>` : ''}
              <button class="btn btn-danger btn-sm btn-del" type="button">🗑 Smazat</button>
            ` : ''}
          </div>

          <div class="scorer-link-out meta" style="margin-top:10px;word-break:break-all;"></div>

          <div style="margin-top:14px;">
            <strong style="font-size:0.9rem;color:var(--muted);">Docházka hráčů (${confirmed} přihlášeno)</strong>
            <div style="margin-top:8px;">${buildAttendeeRows(ev)}</div>
          </div>
        </div>
      </details>
    `;
  };

  const statusBanner = profile.teams?.name
    ? `<div class="banner-ok">✅ ${profile.teams.name}${profile.jersey_number ? ` • Dres #${profile.jersey_number}` : ''} • Role: <strong>${profile.role}</strong></div>`
    : `<div class="panel" style="border-color:var(--warn);">Zatím nejsi v žádném týmu. Požádej kapitána o pozvánku nebo si jako správce založ tým v záložce <strong>Správa</strong>.</div>`;

  const upcomingHtml = upcomingEvents.length === 0
    ? `<div class="panel empty-state">
         <img src="./assets/empty-ice.png" alt="Prázdný led" onerror="this.remove()" />
         <h3 style="margin-bottom:4px;">Na ledě je zatím prázdno</h3>
         <p class="meta">Žádné nadcházející zápasy. Přidej je v záložce <strong>Správa</strong>.</p>
       </div>`
    : upcomingEvents.map((ev) => renderEventBubble(ev, false)).join('');

  const pastToggleHtml = pastEvents.length > 0
    ? `
      <div style="margin-top:16px;text-align:center;">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-toggle-past">
          ${showPastEvents ? 'Skrýt minulé akce' : `Ukázat minulé akce (${pastEvents.length})`}
        </button>
      </div>
      ${showPastEvents ? `<div style="margin-top:12px;">${pastEvents.map((ev) => renderEventBubble(ev, true)).join('')}</div>` : ''}
    `
    : '';

  container.innerHTML = statusBanner + upcomingHtml + pastToggleHtml + `<div id="edit-modal" class="modal-backdrop hidden"></div>`;

  const pastBtn = container.querySelector('#btn-toggle-past');
  if (pastBtn) {
    pastBtn.onclick = () => {
      showPastEvents = !showPastEvents;
      renderDashboard(container, profile, toast, true);
    };
  }

  container.querySelectorAll('.match-bubble').forEach((detailsEl) => {
    const eventId = detailsEl.dataset.eventId;
    const ev = visibleEvents.find((x) => x.id === eventId);

    detailsEl.addEventListener('toggle', () => {
      if (detailsEl.open) openEventIds.add(eventId);
      else openEventIds.delete(eventId);
    });

    detailsEl.querySelectorAll('.rsvp-btn').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        const { error: rpcErr } = await supabase.rpc('rsvp_for_event', {
          p_event_id: eventId, p_desired_status: btn.dataset.status
        });
        if (rpcErr) toast(rpcErr.message, 'error');
        else toast('Docházka uložena.', 'ok');
        await renderDashboard(container, profile, toast, true);
      };
    });

    detailsEl.querySelectorAll('.admin-rsvp').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        const { error: aErr } = await supabase.rpc('admin_set_rsvp', {
          p_event_id: eventId, p_profile_id: btn.dataset.pid, p_status: btn.dataset.status
        });
        if (aErr) toast(aErr.message, 'error');
        else toast('Docházka hráče upravena.', 'ok');
        await renderDashboard(container, profile, toast, true);
      };
    });

    const waBtn = detailsEl.querySelector('.btn-wa');
    if (waBtn) {
      waBtn.onclick = () => {
        const confirmed = (ev.rsvps || []).filter((r) => r.status === 'confirmed').length;
        const dt = new Date(ev.event_date).toLocaleString('cs-CZ', {
          weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        const text = `🏒 ${ev.title}${ev.opponent_name ? ` vs. ${ev.opponent_name}` : ''}\n🗓 ${dt} • Zimák Mělník\n👥 Potvrzeno: ${confirmed}/${ev.capacity}\n\nPotvrď účast tady: ${location.origin}${location.pathname}#dashboard`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      };
    }

    detailsEl.querySelector('.btn-ics').onclick = () => downloadEventIcs(ev);
    const tickerBtn = detailsEl.querySelector('.btn-ticker');
    if (tickerBtn) tickerBtn.onclick = () => { location.hash = `#ticker?event=${eventId}`; };

    const scorerBtn = detailsEl.querySelector('.btn-scorer-link');
    if (scorerBtn) {
      scorerBtn.onclick = async () => {
        scorerBtn.disabled = true;
        const { data: token, error: tErr } = await supabase.rpc('create_scorer_token', {
          p_event_id: eventId, p_hours_valid: 6
        });
        scorerBtn.disabled = false;
        if (tErr) {
          toast(tErr.message, 'error');
          return;
        }
        const url = `${location.origin}${location.pathname}#scorer?event=${eventId}&token=${token}`;
        const out = detailsEl.querySelector('.scorer-link-out');
        out.innerHTML = `<div class="banner-ok" style="margin:8px 0 0;"><strong>Odkaz pro zapisovatelku:</strong><br><a href="${url}" style="color:var(--ice);">${url}</a><br><button type="button" class="btn btn-sm btn-copy-link" style="margin-top:8px;">Kopírovat odkaz</button></div>`;
        out.querySelector('.btn-copy-link').onclick = async () => {
          await navigator.clipboard?.writeText(url);
          toast('Odkaz zkopírován!', 'ok');
        };
      };
    }

    const delBtn = detailsEl.querySelector('.btn-del');
    if (delBtn) {
      delBtn.onclick = async () => {
        if (!confirm(`Opravdu smazat akci „${ev.title}“?`)) return;
        const { error: delErr } = await supabase.from('events').delete().eq('id', eventId);
        if (delErr) toast(delErr.message, 'error');
        else {
          openEventIds.delete(eventId);
          toast('Akce smazána.', 'ok');
          await renderDashboard(container, profile, toast, true);
        }
      };
    }

    const editBtn = detailsEl.querySelector('.btn-edit');
    if (editBtn) {
      editBtn.onclick = () => {
        const modal = container.querySelector('#edit-modal');
        const dt = new Date(ev.event_date);
        const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        modal.innerHTML = `
          <div class="modal-box">
            <h3 style="margin-top:0;">Upravit akci</h3>
            <form id="edit-ev-form">
              <label>Název</label><input id="e-title" value="${ev.title}" required />
              <div class="row-2">
                <div><label>Datum a čas</label><input id="e-date" type="datetime-local" value="${localIso}" required /></div>
                <div><label>Kapacita</label><input id="e-cap" type="number" value="${ev.capacity}" min="2" max="40" required /></div>
              </div>
              <label>Celková cena (Kč)</label><input id="e-cost" type="number" value="${ev.total_cost || 0}" min="0" />
              <div class="row-2" style="margin-top:16px;">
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
            toast('Akce upravena.', 'ok');
            await renderDashboard(container, profile, toast, true);
          }
        };
      };
    }
  });

  if (savedScrollY !== null) {
    requestAnimationFrame(() => window.scrollTo(0, savedScrollY));
  }
}