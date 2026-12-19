import { supabase } from '../supabaseClient.js';
import { czechAccountToIban } from '../utils/spayd.js';
import { getJerseyIconSvg } from '../utils/avatarSvg.js';

export async function renderAdmin(container, profile, toast, reloadApp) {
    const isSuper = profile.role === 'superadmin';
    const isCaptain = profile.role === 'captain' || isSuper;
    const isOrg = profile.role === 'organizer' || isSuper;

    const { data: teams } = await supabase.from('teams').select('*').order('name', { ascending: true });
    const teamList = teams || [];

    let html = `
    <div class="panel">
      <h3 style="margin-top:0;">👕 Přiřadit se do týmu</h3>
      <p class="meta">Vyber svůj tým z nahraných týmů ligy a číslo dresu. Správce tě případně může později přeřadit.</p>
      <form id="join-team-form">
        <div class="row-2">
          <div>
            <label>Tým</label>
            <select id="join-team-id" required>
              <option value="">— vyber tým —</option>
              ${teamList.map((t) => `<option value="${t.id}" ${profile.team_id === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}
            </select>
          </div>
          <div>
            <label>Číslo dresu</label>
            <input id="join-jersey" type="number" min="0" max="99" value="${profile.jersey_number ?? ''}" placeholder="např. 10" />
          </div>
        </div>
        <button class="btn btn-ok btn-block" style="margin-top:12px;" type="submit">Uložit můj tým</button>
      </form>
      <div class="team-chip-list">
        ${teamList.map((t) => `<span class="team-chip">${getJerseyIconSvg('', t.primary_color, 26)} ${t.name}</span>`).join('')}
      </div>
    </div>
  `;

    if (isSuper) {
        html += `
      <div class="panel" style="border-color:var(--ice);">
        <h3 style="margin-top:0;">➕ Přidat nový tým do ligy (Super-Admin)</h3>
        <form id="create-team-form">
          <div class="row-2">
            <div>
              <label>Název týmu</label>
              <input id="team-name" required placeholder="Např. Ledoví Vlci" />
            </div>
            <div>
              <label>Barva dresu</label>
              <input id="team-color" type="color" value="#38bdf8" />
            </div>
          </div>
          <button class="btn btn-block" style="margin-top:12px;" type="submit">Přidat tým</button>
        </form>
      </div>
    `;
    }

    if (isCaptain || isOrg) {
        html += `
      <div class="panel">
        <h3 style="margin-top:0;">📅 Naplánovat akci (zápas nebo opakovaný trénink)</h3>
        <form id="create-event-form">
          <div class="row-2">
            <div>
              <label>Typ akce</label>
              <select id="ev-type">
                ${isCaptain ? '<option value="match">Nedělní zápas</option>' : ''}
                ${isOrg ? '<option value="training">Čtvrteční trénink (celá liga)</option>' : ''}
              </select>
            </div>
            <div><label>Název akce</label><input id="ev-title" required placeholder="Nedělní zápas / Čtvrteční trénink" /></div>
          </div>

          <div id="match-teams-fields" class="${isCaptain ? '' : 'hidden'} row-2">
            ${isSuper ? `
              <div>
                <label>Náš tým</label>
                <select id="ev-team-id">
                  ${teamList.map((t) => `<option value="${t.id}" ${profile.team_id === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}
                </select>
              </div>
            ` : ''}
            <div>
              <label>Soupeř (výběr z týmů ligy)</label>
              <select id="ev-opp-id">
                <option value="">— vyber soupeře —</option>
                ${teamList.map((t) => `<option value="${t.id}" data-name="${t.name}">${t.name}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="row-2">
            <div><label>Datum a čas první akce</label><input id="ev-date" type="datetime-local" required /></div>
            <div><label>Kapacita</label><input id="ev-cap" type="number" value="8" min="2" max="40" required /></div>
          </div>
          <div class="row-2">
            <div><label>Místo</label><input id="ev-loc" value="Rybník" required /></div>
            <div><label>Celková cena (Kč)</label><input id="ev-cost" type="number" value="0" min="0" /></div>
          </div>
          <div class="row-2">
            <div>
              <label>Opakování</label>
              <select id="ev-repeat">
                <option value="1">Pouze jednou</option>
                <option value="4">Každý týden (4×)</option>
                <option value="8">Každý týden (8×)</option>
                <option value="12">Každý týden (12×)</option>
              </select>
            </div>
          </div>
          <button class="btn btn-ok btn-block" style="margin-top:14px;" type="submit">Uložit akci</button>
        </form>
      </div>

      <div class="panel">
        <h3 style="margin-top:0;">🏦 Číslo účtu pro QR platby</h3>
        <form id="bank-form">
          ${isSuper ? `
            <label>Pro jakou kasu?</label>
            <select id="bank-scope">
              <option value="training">Tréninková kasa (čtvrtky)</option>
              <option value="team">Týmová kasa (${teamList.find((t) => t.id === profile.team_id)?.name || 'můj tým'})</option>
            </select>
          ` : ''}
          <label>Běžné české číslo účtu (např. 123456789/0800)</label>
          <input id="bank-acc" required placeholder="123456789/0800" />
          <button class="btn btn-block" style="margin-top:12px;" type="submit">Uložit číslo účtu</button>
        </form>
      </div>
    `;
    }

    if (isSuper) {
        html += `
      <div class="panel" style="border-color:var(--ice);">
        <h3 style="margin-top:0;">🛡 Super-Admin: Správa všech hráčů a přeřazování</h3>
        <div id="superadmin-users" class="loader">Načítám účty…</div>
      </div>
    `;
    }

    container.innerHTML = html;

    // Přiřazení hráče do existujícího týmu
    container.querySelector('#join-team-form').onsubmit = async (e) => {
        e.preventDefault();
        const teamId = container.querySelector('#join-team-id').value;
        const jersey = container.querySelector('#join-jersey').value;
        const { error } = await supabase.rpc('join_existing_team', {
            p_team_id: teamId,
            p_jersey_number: jersey ? Number(jersey) : null
        });
        if (error) toast(error.message, 'error');
        else {
            toast('Tým a číslo dresu uloženy!', 'ok');
            await reloadApp();
        }
    };

    // Superadmin přidání týmu
    const teamForm = container.querySelector('#create-team-form');
    if (teamForm) {
        teamForm.onsubmit = async (e) => {
            e.preventDefault();
            const name = container.querySelector('#team-name').value.trim();
            const color = container.querySelector('#team-color').value;
            const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-') + '-' + Math.random().toString(36).slice(2, 6);
            const { error } = await supabase.from('teams').insert({ name, slug, primary_color: color });
            if (error) toast(error.message, 'error');
            else {
                toast(`Tým „${name}“ přidán do ligy!`, 'ok');
                await renderAdmin(container, profile, toast, reloadApp);
            }
        };
    }

    // Formulář akce
    const evForm = container.querySelector('#create-event-form');
    if (evForm) {
        const typeSel = container.querySelector('#ev-type');
        const matchFields = container.querySelector('#match-teams-fields');
        typeSel.onchange = () => matchFields.classList.toggle('hidden', typeSel.value !== 'match');

        evForm.onsubmit = async (e) => {
            e.preventDefault();
            const type = typeSel.value;
            const count = Number(container.querySelector('#ev-repeat').value) || 1;
            const baseDate = new Date(container.querySelector('#ev-date').value);
            const selectedTeamId = isSuper ? container.querySelector('#ev-team-id')?.value : profile.team_id;
            const oppSel = container.querySelector('#ev-opp-id');
            const oppId = oppSel?.value || null;
            const oppName = oppSel?.selectedOptions[0]?.dataset?.name || null;

            if (type === 'match' && !selectedTeamId) {
                toast('Nejdřív si vyber svůj tým.', 'error');
                return;
            }

            const rows = [];
            for (let i = 0; i < count; i++) {
                const d = new Date(baseDate.getTime() + i * 7 * 24 * 60 * 60 * 1000);
                rows.push({
                    type,
                    team_id: type === 'match' ? selectedTeamId : null,
                    opponent_team_id: type === 'match' ? oppId : null,
                    opponent_name: type === 'match' ? oppName : null,
                    title: container.querySelector('#ev-title').value.trim(),
                    event_date: d.toISOString(),
                    capacity: Number(container.querySelector('#ev-cap').value),
                    location: container.querySelector('#ev-loc').value.trim(),
                    total_cost: Number(container.querySelector('#ev-cost').value) || 0,
                    created_by: profile.id
                });
            }

            const { error } = await supabase.from('events').insert(rows);
            if (error) toast(error.message, 'error');
            else {
                toast(`Vytvořeno akcí: ${count}`, 'ok');
                e.target.reset();
            }
        };
    }

    // Bankovní účet
    const bankForm = container.querySelector('#bank-form');
    if (bankForm) {
        bankForm.onsubmit = async (e) => {
            e.preventDefault();
            const acc = container.querySelector('#bank-acc').value.trim();
            const iban = czechAccountToIban(acc);
            if (!iban) {
                toast('Neplatný formát. Zadej např. 123456789/0800', 'error');
                return;
            }
            const scope = isSuper ? container.querySelector('#bank-scope').value : (profile.role === 'organizer' ? 'training' : 'team');
            if (scope === 'team' && !profile.team_id) {
                toast('Nejdřív se přiřaď do týmu.', 'error');
                return;
            }
            const { error } = scope === 'training'
                ? await supabase.from('organizer_bank_settings').upsert({ id: 1, account_number: acc, iban, updated_by: profile.id })
                : await supabase.from('team_bank_settings').upsert({ team_id: profile.team_id, account_number: acc, iban });
            if (error) toast(error.message, 'error');
            else toast('Číslo účtu uloženo.', 'ok');
        };
    }

    // Superadmin tabulka účtů
    if (isSuper) {
        const wrap = container.querySelector('#superadmin-users');
        const { data: users } = await supabase.from('profiles').select('*').order('last_name', { ascending: true });

        wrap.className = 'table-scroll';
        wrap.innerHTML = `
      <table>
        <thead><tr><th>Hráč</th><th>Tým</th><th>Role</th><th>Dres</th><th></th></tr></thead>
        <tbody>
          ${(users || []).map((u) => `
            <tr data-uid="${u.id}">
              <td><strong>${u.first_name} ${u.last_name || ''}</strong><br><small class="meta">${u.nickname || ''}</small></td>
              <td>
                <select class="sa-team">
                  <option value="">— bez týmu —</option>
                  ${teamList.map((t) => `<option value="${t.id}" ${u.team_id === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}
                </select>
              </td>
              <td>
                <select class="sa-role">
                  ${['player', 'captain', 'organizer', 'superadmin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}
                </select>
              </td>
              <td><input class="sa-num" type="number" min="0" max="99" value="${u.jersey_number ?? ''}" style="width:68px;" /></td>
              <td><button class="btn btn-sm btn-ok sa-save">Uložit</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

        wrap.querySelectorAll('.sa-save').forEach((btn) => {
            btn.onclick = async () => {
                const row = btn.closest('tr');
                const uid = row.dataset.uid;
                const { error } = await supabase.from('profiles').update({
                    team_id: row.querySelector('.sa-team').value || null,
                    role: row.querySelector('.sa-role').value,
                    jersey_number: row.querySelector('.sa-num').value ? Number(row.querySelector('.sa-num').value) : null
                }).eq('id', uid);
                if (error) toast(error.message, 'error');
                else toast('Účet aktualizován.', 'ok');
            };
        });
    }
}