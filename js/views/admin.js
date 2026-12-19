import { supabase } from '../supabaseClient.js';

export async function renderAdmin(container, profile, toast) {
    const isCaptain = profile.role === 'captain';
    const isOrg = profile.role === 'organizer';

    if (!isCaptain && !isOrg) {
        container.innerHTML = '<div class="panel">Tato sekce je jen pro kapitána nebo organizátora.</div>';
        return;
    }

    container.innerHTML = `
    <div class="panel">
      <h3 style="margin-top:0;">Vytvořit ${isCaptain ? 'nedělní zápas' : 'čtvrteční trénink'}</h3>
      <form id="create-event-form">
        <label>Název akce</label>
        <input id="ev-title" required placeholder="${isCaptain ? 'Zápas vs. Bobři' : 'Čtvrteční trénink'}" />
        ${isCaptain ? `<label>Soupeř</label><input id="ev-opp" required placeholder="Bobři" />` : ''}
        <div class="row-2">
          <div>
            <label>Datum a čas</label>
            <input id="ev-date" type="datetime-local" required />
          </div>
          <div>
            <label>Kapacita</label>
            <input id="ev-cap" type="number" value="${isCaptain ? 8 : 16}" min="2" max="40" required />
          </div>
        </div>
        <div class="row-2">
          <div>
            <label>Místo</label>
            <input id="ev-loc" value="Rybník" required />
          </div>
          <div>
            <label>Celková cena (Kč)</label>
            <input id="ev-cost" type="number" value="0" min="0" />
          </div>
        </div>
        <button class="btn btn-ok btn-block" style="margin-top:14px;" type="submit">Uložit akci</button>
      </form>
    </div>

    <div class="panel">
      <h3 style="margin-top:0;">Skrytý bankovní účet pro QR platby</h3>
      <form id="bank-form">
        <label>IBAN (bez mezer, např. CZ6508000000192000145399)</label>
        <input id="bank-iban" required placeholder="CZ..." />
        <button class="btn btn-block" style="margin-top:12px;" type="submit">Uložit IBAN</button>
      </form>
    </div>

    ${isCaptain ? `
      <div class="panel">
        <h3 style="margin-top:0;">Odkaz pro zapisovatelku</h3>
        <p class="meta">Vygeneruje jednorázový zabezpečený odkaz na nejbližší zápas (platnost 6 hodin).</p>
        <button class="btn btn-warn btn-block" id="btn-gen-token">Vygenerovat zapisovatelský odkaz</button>
        <div id="token-output" class="meta" style="margin-top:10px;word-break:break-all;"></div>
      </div>
    ` : ''}
  `;

    container.querySelector('#create-event-form').onsubmit = async (e) => {
        e.preventDefault();
        const payload = {
            type: isCaptain ? 'match' : 'training',
            team_id: isCaptain ? profile.team_id : null,
            title: container.querySelector('#ev-title').value.trim(),
            opponent_name: isCaptain ? container.querySelector('#ev-opp').value.trim() : null,
            event_date: new Date(container.querySelector('#ev-date').value).toISOString(),
            capacity: Number(container.querySelector('#ev-cap').value),
            location: container.querySelector('#ev-loc').value.trim(),
            total_cost: Number(container.querySelector('#ev-cost').value) || 0,
            created_by: profile.id
        };
        const { error } = await supabase.from('events').insert(payload);
        if (error) toast(error.message, 'error');
        else {
            toast('Akce vytvořena!', 'ok');
            e.target.reset();
        }
    };

    container.querySelector('#bank-form').onsubmit = async (e) => {
        e.preventDefault();
        const iban = container.querySelector('#bank-iban').value.replace(/\s+/g, '').toUpperCase();
        const { error } = isCaptain
            ? await supabase.from('team_bank_settings').upsert({ team_id: profile.team_id, iban })
            : await supabase.from('organizer_bank_settings').upsert({ id: 1, iban, updated_by: profile.id });
        if (error) toast(error.message, 'error');
        else toast('Skrytý IBAN uložen.', 'ok');
    };

    const genBtn = container.querySelector('#btn-gen-token');
    if (genBtn) {
        genBtn.onclick = async () => {
            const { data: ev } = await supabase
                .from('events')
                .select('id, title')
                .eq('type', 'match')
                .eq('team_id', profile.team_id)
                .order('event_date', { ascending: false })
                .limit(1)
                .single();

            if (!ev) {
                toast('Nejdřív vytvoř zápas.', 'error');
                return;
            }

            const { data: token, error } = await supabase.rpc('create_scorer_token', {
                p_event_id: ev.id,
                p_hours_valid: 6
            });

            if (error) toast(error.message, 'error');
            else {
                const url = `${location.origin}${location.pathname}#scorer?event=${ev.id}&token=${token}`;
                container.querySelector('#token-output').innerHTML = `<strong>${ev.title}:</strong><br><a href="${url}" style="color:var(--ice);">${url}</a>`;
                toast('Odkaz vygenerován!', 'ok');
            }
        };
    }
}