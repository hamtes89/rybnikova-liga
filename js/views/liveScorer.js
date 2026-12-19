import { supabase } from '../supabaseClient.js';
import { enqueueEvent, flushQueue, loadQueue } from '../utils/offlineQueue.js';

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
    const roster = data.roster || [];

    const render = () => {
        const queuedCount = loadQueue().length;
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

      ${queuedCount > 0 ? `<div class="panel" style="border-color:var(--warn);">Offline fronta: <strong>${queuedCount}</strong> akcí čeká na signál. <button class="btn btn-sm btn-warn" id="btn-flush">Odeslat teď</button></div>` : ''}

      <div class="row-2" style="margin-bottom:12px;">
        <button class="btn btn-ghost btn-lg" id="btn-opp-shot">Střela soupeře</button>
        <button class="btn btn-danger btn-lg" id="btn-opp-goal">Gól soupeře</button>
      </div>

      <button class="btn btn-warn btn-lg" id="btn-undo" style="margin-bottom:14px;">
        ↩️ UNDO (Vrátit poslední akci)
      </button>

      <h3 style="margin:6px 0 10px;">Hráči na ledě (${roster.length})</h3>
      ${roster.map((p) => `
        <div class="scorer-player" data-pid="${p.id}">
          <div class="jersey-chip">#${p.jersey_number ?? '?'}</div>
          <div>
            <strong>${p.nickname || p.first_name} ${p.last_name || ''}</strong>
            <div class="scorer-actions">
              <button class="btn btn-ok btn-sm act-goal">Gól</button>
              <button class="btn btn-sm act-shot">Střela</button>
              <button class="btn btn-ghost btn-sm act-save">Blok</button>
            </div>
          </div>
        </div>
      `).join('')}

      <div id="assist-modal" class="modal-backdrop hidden"></div>
    `;

        const flushBtn = container.querySelector('#btn-flush');
        if (flushBtn) {
            flushBtn.onclick = async () => {
                const res = await flushQueue(supabase);
                toast(`Odesláno ${res.sent} akcí, zbývá ${res.remaining}.`, 'ok');
                refresh();
            };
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

        container.querySelectorAll('.scorer-player').forEach((row) => {
            const pid = row.dataset.pid;
            row.querySelector('.act-shot').onclick = () => sendEvent('shot', pid);
            row.querySelector('.act-save').onclick = () => sendEvent('save_block', pid);
            row.querySelector('.act-goal').onclick = () => openAssistModal(pid);
        });
    };

    async function refresh() {
        const { data: fresh } = await supabase.rpc('get_scorer_session', { p_token: token, p_event_id: eventId });
        if (fresh?.event) ev = fresh.event;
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
            if (type === 'goal') ev.home_score++;
            if (type === 'goal' || type === 'shot') ev.home_shots++;
            if (type === 'opp_goal') ev.away_score++;
            if (type === 'opp_goal' || type === 'opp_shot') ev.away_shots++;
            render();
            refresh();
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
          <p class="meta">1. asistence: <strong>${a1 ? '#' + (others.find(x => x.id === a1)?.jersey_number ?? '?') : '—'}</strong> • 2. asistence: <strong>${a2 ? '#' + (others.find(x => x.id === a2)?.jersey_number ?? '?') : '—'}</strong></p>
          <div class="assist-grid">
            ${others.map((p) => `
              <button class="btn ${p.id === a1 || p.id === a2 ? 'btn-ok' : 'btn-ghost'} pick-a" data-id="${p.id}">
                #${p.jersey_number ?? '?'}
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

            modal.querySelector('#btn-no-assist').onclick = () => {
                modal.classList.add('hidden');
                sendEvent('goal', scorerId, null, null);
            };
            modal.querySelector('#btn-save-goal').onclick = () => {
                modal.classList.add('hidden');
                sendEvent('goal', scorerId, a1, a2);
            };
        };

        paint();
    }

    render();
}