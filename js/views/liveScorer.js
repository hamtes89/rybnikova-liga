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
  let selectedId = null;

  const getPlayerLabel = (pid) => {
    const p = roster.find((x) => x.id === pid);
    return p ? `#${p.jersey_number ?? '?'} ${p.nickname || p.first_name}` : '—';
  };

  const renderSummary = () => {
    const rows = roster.map((p) => {
      const goals = logs.filter((l) => !l.is_undone && l.event_type === 'goal' && l.player_id === p.id).length;
      const assists = logs.filter((l) => !l.is_undone && l.event_type === 'goal' && (l.assist1_id === p.id || l.assist2_id === p.id)).length;
      const shots = logs.filter((l) => !l.is_undone && (l.event_type === 'goal' || l.event_type === 'shot') && l.player_id === p.id).length;
      const penalties = logs.filter((l) => !l.is_undone && l.event_type === 'penalty' && l.player_id === p.id).length;
      return { p, goals, assists, shots, penalties };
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
          <thead><tr><th>Hráč</th><th>G</th><th>A</th><th>Stř.</th><th>Trest</th></tr></thead>
          <tbody>
            ${rows.map(({ p, goals, assists, shots, penalties }) => `
              <tr>
                <td><span class="team-badge-inline">${getJerseyIconSvg(p.jersey_number, teamColor, 26)} ${p.nickname || p.first_name}</span></td>
                <td><strong>${goals}</strong></td>
                <td>${assists}</td>
                <td>${shots}</td>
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
    const totalPenalties = logs.filter((l) => !l.is_undone && l.event_type === 'penalty').length;

    container.innerHTML = `
      <div class="scorer-shell">
        <div class="scoreboard-compact">
          <div class="sc-side">
            <span class="sc-team">MY</span>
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

        ${queuedCount > 0 ? `<div class="panel" style="padding:8px 12px;margin:0;border-color:var(--warn);font-size:0.84rem;display:flex;justify-content:space-between;align-items:center;">Offline fronta: <strong>${queuedCount}</strong> <button class="btn btn-xs btn-warn" id="btn-flush">Odeslat</button></div>` : ''}

        ${roster.length === 0 ? '<div class="panel"><p class="meta">Zatím nikdo nepotvrdil účast.</p></div>' : `
          <div class="rink-board">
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
                <button type="button" class="jersey-card ${p.id === selectedId ? 'selected' : ''}" data-pid="${p.id}">
                  ${getJerseyIconSvg(p.jersey_number, teamColor, 40)}
                  <strong>${p.nickname || p.first_name}</strong>
                </button>
              `).join('')}
            </div>
          </div>
        `}

        <div class="scorer-actions-box">
          <p class="scorer-selected-label">
            ${selectedPlayer
        ? `Vybrán: #${selectedPlayer.jersey_number ?? '?'} ${selectedPlayer.nickname || selectedPlayer.first_name}`
        : '👆 Ťukni na dres hráče na ledě'}
            <span class="meta" style="margin-left:8px;">(Tresty: ${totalPenalties})</span>
          </p>

          <div class="scorer-grid-2x2">
            <button class="btn btn-ok" id="act-goal" ${selectedPlayer ? '' : 'disabled'}>🚨 Gól</button>
            <button class="btn" id="act-shot" ${selectedPlayer ? '' : 'disabled'}>🏒 Střela</button>
            <button class="btn btn-ok" id="act-pen-goal" title="Gól pro nás za tresty soupeře">🎯 Gól za tresty</button>
            <button class="btn btn-warn" id="act-penalty" ${selectedPlayer ? '' : 'disabled'}>⏱ Trest</button>
          </div>

          <div class="scorer-utility-row">
            <button class="btn btn-ghost" id="btn-opp-shot">Střela soupeře</button>
            <button class="btn btn-danger" id="btn-opp-goal">Gól soupeře</button>
            <button class="btn btn-ghost" id="btn-undo" title="Vrátit poslední akci">↩️</button>
          </div>

          <button class="btn btn-ghost" id="btn-copy-live" style="width:100%;margin-top:6px;">👁️ Kopírovat odkaz pro diváky</button>
          <button class="btn btn-ghost scorer-finish-btn" id="btn-finish">🏁 Ukončit a uložit zápas</button>
        </div>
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
      container.querySelector('#act-penalty').onclick = async () => {
        const nextPenaltyCount = logs.filter((l) => !l.is_undone && l.event_type === 'penalty').length + 1;
        const isEvenPenalty = nextPenaltyCount % 2 === 0;
        await sendEvent('penalty', selectedPlayer.id, null, null, isEvenPenalty);
        if (isEvenPenalty) {
          await sendEvent('opp_goal', null, null, null, false, `${nextPenaltyCount}. trest – přidán gól soupeři!`);
        }
      };
    }

    // Gól pro nás za tresty soupeře (bez konkrétního střelce)
    container.querySelector('#act-pen-goal').onclick = () => {
      sendEvent('goal', null, null, null, false, 'Gól za tresty soupeře připsán!');
    };

    container.querySelector('#btn-opp-shot').onclick = () => sendEvent('opp_shot');
    container.querySelector('#btn-opp-goal').onclick = () => sendEvent('opp_goal');

    container.querySelector('#btn-copy-live').onclick = async () => {
      const liveUrl = `${window.location.origin}${window.location.pathname}#ticker?event=${eventId}`;
      try {
        await navigator.clipboard.writeText(liveUrl);
        toast('Odkaz pro diváky zkopírován!', 'ok');
      } catch {
        prompt('Zkopíruj odkaz pro diváky:', liveUrl);
      }
    };

    container.querySelector('#btn-undo').onclick = async () => {
      const { data: undone, error: uErr } = await supabase.rpc('undo_last_match_event_with_token', {
        p_token: token, p_event_id: eventId
      });
      if (uErr) toast(uErr.message, 'error');
      else toast(undone ? 'Poslední akce vrácena.' : 'Není co vrátit.', 'ok');
      selectedId = null;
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

  async function refresh() {
    const { data: fresh } = await supabase.rpc('get_scorer_session', { p_token: token, p_event_id: eventId });
    if (fresh?.event) ev = fresh.event;
    if (fresh?.logs) logs = fresh.logs;
    render();
  }

  async function sendEvent(type, playerId = null, assist1 = null, assist2 = null, silent = false, customMsg = 'Zapsáno!') {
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
      if (!silent) toast(customMsg, 'ok');
      selectedId = null;
      await refresh();
    } catch {
      const count = enqueueEvent(payload);
      toast(`Bez signálu – uloženo offline (${count} ve frontě).`, 'error');
      selectedId = null;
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