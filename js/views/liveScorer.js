import { supabase } from '../supabaseClient.js';
import { enqueueEvent, flushQueue, loadQueue } from '../utils/offlineQueue.js';
import { getJerseyIconSvg } from '../utils/avatarSvg.js';

export async function renderLiveScorer(container, eventId, token, toast) {
  container.innerHTML = '<div class="loader">Ověřuji zapisovatelský token…</div>';

  const { data, error } = await supabase.rpc('get_scorer_session', {
    p_token: token,
    p_event_id: eventId
  });

  if (error || !data) {
    container.innerHTML = `<div class="panel"><h2>Přístup odepřen</h2><p class="meta">${error?.message || 'Neplatný nebo vypršelý token.'}</p></div>`;
    return;
  }

  let ev = data.event;
  let logs = data.logs || [];
  const teamColor = data.team_color || '#38bdf8';
  const roster = data.roster || [];
  let selectedId = roster[0]?.id || null;

  const getPlayerLabel = (pid) => {
    const p = roster.find((x) => x.id === pid);
    return p ? `#${p.jersey_number ?? '?'} ${p.nickname || p.first_name}` : '—';
  };

  const renderSummary = () => {
    const rows = roster.map((p) => {
      const goals = logs.filter((l) => l.event_type === 'goal' && l.player_id === p.id).length;
      const assists = logs.filter((l) => l.event_type === 'goal' && (l.assist1_id === p.id || l.assist2_id === p.id)).length;
      const shots = logs.filter((l) => (l.event_type === 'goal' || l.event_type === 'shot') && l.player_id === p.id).length;
      const blocks = logs.filter((l) => l.event_type === 'save_block' && l.player_id === p.id).length;
      const penalties = logs.filter((l) => l.event_type === 'penalty' && l.player_id === p.id).length;
      return { p, goals, assists, shots, blocks, penalties };
    });

    container.innerHTML = `
      <div class="scoreboard">
        <div>
          <div class="meta">MY</div>
          <div class="score-num">${ev.home_score ?? 0}</div>
          <div class="score-shots">Střely: ${ev.home_shots ?? 0}</div>
        </div>
        <div style="font-size:1.8rem;color:var(--muted);">:</div>
        <div>
          <div class="meta">${ev.opponent_name || 'SOUPEŘ'}</div>
          <div class="score-num" style="color:var(--danger);">${ev.away_score ?? 0}</div>
          <div class="score-shots">Střely: ${ev.away_shots ?? 0}</div>
        </div>
      </div>

      <div class="banner-ok">✅ Zápas ukončen a uložen – konečné statistiky</div>

      <div class="panel table-scroll">
        <table>
          <thead><tr><th>Hráč</th><th>G</th><th>A</th><th>Stř.</th><th>Blok</th><th>Trest</th></tr></thead>
          <tbody>
            ${rows.map(({ p, goals, assists, shots, blocks, penalties }) => `
              <tr>
                <td><span class="team-badge-inline">${getJerseyIconSvg(p.jersey_number, teamColor, 26)} ${p.nickname || p.first_name}</span></td>
                <td><strong>${goals}</strong></td>
                <td>${assists}</td>
                <td>${shots}</td>
                <td>${blocks}</td>
                <td>${penalties}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  };

  const render = () => {
    if (ev.is_finished) return renderSummary();

    const queuedCount = loadQueue().length;
    const selectedPlayer = roster.find((p) => p.id === selectedId);

    container.innerHTML = `
      <div class="scoreboard">
        <div>
          <div class="meta">MY</div>
          <div class="score-num">${ev.home_score ?? 0}</div>
          <div class="score-shots">Střely: ${ev.home_shots ?? 0}</div>
        </div>
        <div style="font-size:1.8rem;color:var(--muted);">:</div>
        <div>
          <div class="meta">${ev.opponent_name || 'SOUPEŘ'}</div>
          <div class="score-num" style="color:var(--danger);">${ev.away_score ?? 0}</div>
          <div class="score-shots">Střely: ${ev.away_shots ?? 0}</div>
        </div>
      </div>

      ${queuedCount > 0 ? `<div class="panel" style="border-color:var(--warn);">Offline fronta: <strong>${queuedCount}</strong> akcí. <button class="btn btn-sm btn-warn" id="btn-flush">Odeslat</button></div>` : ''}

      <div class="scorer-layout">
        <div class="panel">
          <h3 style="margin-top:0;">Na ledě (${roster.length}) – klikni na dres</h3>
          ${roster.length === 0 ? '<p class="meta">Zatím nikdo nepotvrdil účast.</p>' : `
            <div class="rink-board">
              <svg class="rink-svg" viewBox="0 0 600 360" preserveAspectRatio="none" aria-hidden="true">
                <!-- Mantinel -->
                <rect x="4" y="4" width="592" height="352" rx="72" ry="72" fill="none" stroke="rgba(56,189,248,0.45)" stroke-width="4" />
                <!-- Červená středová čára -->
                <line x1="300" y1="6" x2="300" y2="354" stroke="rgba(244,63,94,0.45)" stroke-width="4" stroke-dasharray="10 8" />
                <!-- Modré čáry -->
                <line x1="200" y1="6" x2="200" y2="354" stroke="rgba(56,189,248,0.4)" stroke-width="4" />
                <line x1="400" y1="6" x2="400" y2="354" stroke="rgba(56,189,248,0.4)" stroke-width="4" />
                <!-- Středový kruh -->
                <circle cx="300" cy="180" r="46" fill="none" stroke="rgba(56,189,248,0.35)" stroke-width="3" />
                <circle cx="300" cy="180" r="6" fill="rgba(56,189,248,0.6)" />
                <!-- Kruhy pro vhazování -->
                <circle cx="115" cy="95" r="34" fill="none" stroke="rgba(244,63,94,0.3)" stroke-width="2.5" />
                <circle cx="115" cy="265" r="34" fill="none" stroke="rgba(244,63,94,0.3)" stroke-width="2.5" />
                <circle cx="485" cy="95" r="34" fill="none" stroke="rgba(244,63,94,0.3)" stroke-width="2.5" />
                <circle cx="485" cy="265" r="34" fill="none" stroke="rgba(244,63,94,0.3)" stroke-width="2.5" />
                <!-- Brankoviště -->
                <path d="M26 154 A26 26 0 0 1 26 206 Z" fill="rgba(56,189,248,0.18)" stroke="rgba(56,189,248,0.5)" stroke-width="2" />
                <path d="M574 154 A26 26 0 0 0 574 206 Z" fill="rgba(56,189,248,0.18)" stroke="rgba(56,189,248,0.5)" stroke-width="2" />
              </svg>
              <div class="rink-players">
                ${roster.map((p) => `
                  <button type="button" class="jersey-card ${p.id === selectedId ? 'selected' : ''}" data-pid="${p.id}">
                    ${getJerseyIconSvg(p.jersey_number, teamColor, 58)}
                    <strong>${p.nickname || p.first_name}</strong>
                  </button>
                `).join('')}
              </div>
            </div>
          `}
        </div>

        <div class="panel scorer-panel">
          <h3 style="margin-top:0;">
            ${selectedPlayer ? `Akce: #${selectedPlayer.jersey_number ?? '?'} ${selectedPlayer.nickname || selectedPlayer.first_name}` : 'Vyber hráče'}
          </h3>
          <div style="display:grid;gap:8px;">
            <button class="btn btn-ok btn-lg" id="act-goal" ${selectedPlayer ? '' : 'disabled'}>🚨 Gól (+ střela)</button>
            <button class="btn btn-lg" id="act-shot" ${selectedPlayer ? '' : 'disabled'}>🏒 Střela</button>
            <button class="btn btn-ghost btn-lg" id="act-save" ${selectedPlayer ? '' : 'disabled'}>🧤 Zákrok / Blok</button>
            <button class="btn btn-warn btn-lg" id="act-penalty" ${selectedPlayer ? '' : 'disabled'}>⏱ Trest</button>
          </div>

          <hr style="border:0;border-top:1px solid var(--border);margin:14px 0;" />
          <div class="row-2">
            <button class="btn btn-ghost" id="btn-opp-shot">Střela soupeře</button>
            <button class="btn btn-danger" id="btn-opp-goal">Gól soupeře</button>
          </div>
          <button class="btn btn-ghost btn-block" id="btn-undo" style="margin-top:8px;">↩️ UNDO (Vrátit poslední)</button>
          <button class="btn btn-danger btn-block" id="btn-finish" style="margin-top:14px;">🏁 Ukončit a uložit zápas</button>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin-top:0;">Poslední události</h3>
        ${logs.length === 0 ? '<p class="meta">Zatím prázdné.</p>' : logs.slice(0, 8).map((l) => `
          <div style="padding:6px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;">
            <span><strong>${labelOf(l.event_type)}</strong> ${l.player_id ? `– ${getPlayerLabel(l.player_id)}` : ''}</span>
            <small class="meta">${new Date(l.created_at).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}</small>
          </div>
        `).join('')}
      </div>

      <div id="assist-modal" class="modal-backdrop hidden"></div>
    `;

    container.querySelectorAll('.jersey-card').forEach((card) => {
      card.onclick = () => {
        selectedId = card.dataset.pid;
        render();
      };
    });

    const flushBtn = container.querySelector('#btn-flush');
    if (flushBtn) {
      flushBtn.onclick = async () => {
        const res = await flushQueue(supabase);
        toast(`Odesláno ${res.sent} akcí.`, 'ok');
        refresh();
      };
    }

    if (selectedPlayer) {
      container.querySelector('#act-goal').onclick = () => openAssistModal(selectedPlayer.id);
      container.querySelector('#act-shot').onclick = () => sendEvent('shot', selectedPlayer.id);
      container.querySelector('#act-save').onclick = () => sendEvent('save_block', selectedPlayer.id);
      container.querySelector('#act-penalty').onclick = () => sendEvent('penalty', selectedPlayer.id);
    }

    container.querySelector('#btn-opp-shot').onclick = () => sendEvent('opp_shot');
    container.querySelector('#btn-opp-goal').onclick = () => sendEvent('opp_goal');

    container.querySelector('#btn-undo').onclick = async () => {
      const { data: undone, error: uErr } = await supabase.rpc('undo_last_match_event_with_token', {
        p_token: token, p_event_id: eventId
      });
      if (uErr) toast(uErr.message, 'error');
      else toast(undone ? 'Poslední akce vrácena.' : 'Není co vrátit.', 'ok');
      refresh();
    };

    container.querySelector('#btn-finish').onclick = async () => {
      if (!confirm('Opravdu ukončit zápas a zobrazit konečné statistiky?')) return;
      const { error: fErr } = await supabase.rpc('finish_match_with_token', {
        p_token: token, p_event_id: eventId
      });
      if (fErr) toast(fErr.message, 'error');
      else {
        ev.is_finished = true;
        toast('Zápas uložen!', 'ok');
        renderSummary();
      }
    };
  };

  function labelOf(t) {
    return { goal: '🚨 Gól', shot: '🏒 Střela', save_block: '🧤 Blok', penalty: '⏱ Trest', opp_shot: 'Střela soupeře', opp_goal: '🔴 Gól soupeře' }[t] || t;
  }

  async function refresh() {
    const { data: fresh } = await supabase.rpc('get_scorer_session', { p_token: token, p_event_id: eventId });
    if (fresh?.event) ev = fresh.event;
    if (fresh?.logs) logs = fresh.logs;
    render();
  }

  async function sendEvent(type, playerId = null, assist1 = null, assist2 = null) {
    const payload = {
      p_token: token,
      p_event_id: eventId,
      p_event_type: type,
      p_player_id: playerId,
      p_assist1_id: assist1,
      p_assist2_id: assist2,
      p_client_temp_id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    };

    try {
      const { error: sendErr } = await supabase.rpc('log_match_event_with_token', payload);
      if (sendErr) throw sendErr;
      toast('Zapsáno!', 'ok');
      await refresh();
    } catch {
      const count = enqueueEvent(payload);
      toast(`Bez signálu – uloženo offline (${count} ve frontě).`, 'error');
      render();
    }
  }

  function openAssistModal(scorerId) {
    const modal = container.querySelector('#assist-modal');
    const others = roster.filter((p) => p.id !== scorerId);
    let a1 = null;
    let a2 = null;

    const paint = () => {
      modal.innerHTML = `
        <div class="modal-box">
          <h3 style="margin-top:0;">Gól! Vyber asistence</h3>
          <p class="meta">1.: <strong>${a1 ? getPlayerLabel(a1) : '—'}</strong> • 2.: <strong>${a2 ? getPlayerLabel(a2) : '—'}</strong></p>
          <div class="assist-grid">
            ${others.map((p) => `
              <button class="btn ${p.id === a1 || p.id === a2 ? 'btn-ok' : 'btn-ghost'} pick-a" data-id="${p.id}">
                #${p.jersey_number ?? '?'} ${p.nickname || p.first_name}
              </button>
            `).join('')}
          </div>
          <div class="row-2">
            <button class="btn btn-ghost" id="btn-no-assist">Bez asistence</button>
            <button class="btn btn-ok" id="btn-save-goal">Uložit gól</button>
          </div>
        </div>
      `;
      modal.classList.remove('hidden');

      modal.querySelectorAll('.pick-a').forEach((b) => {
        b.onclick = () => {
          const id = b.dataset.id;
          if (!a1) a1 = id;
          else if (a1 === id) a1 = null;
          else if (!a2) a2 = id;
          else if (a2 === id) a2 = null;
          else a2 = id;
          paint();
        };
      });

      modal.querySelector('#btn-no-assist').onclick = () => { modal.classList.add('hidden'); sendEvent('goal', scorerId, null, null); };
      modal.querySelector('#btn-save-goal').onclick = () => { modal.classList.add('hidden'); sendEvent('goal', scorerId, a1, a2); };
    };
    paint();
  }

  render();
}