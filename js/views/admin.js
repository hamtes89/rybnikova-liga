import { supabase } from '../supabaseClient.js';
import { czechAccountToIban } from '../utils/spayd.js';

export async function renderAdmin(container, profile, toast, reloadApp) {
    const isSuper = profile.role === 'superadmin';
    const isCaptain = profile.role === 'captain' || isSuper;
    const isOrg = profile.role === 'organizer' || isSuper;

    let html = `
    <div class="panel">
      <h3 style="margin-top:0;">🏒 Založit nový tým (staneš se kapitánem)</h3>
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
        <button class="btn btn-ok btn-block" style="margin-top:12px;" type="submit">Založit tým</button>
      </form>
    </div>
  `;

    if (profile.team_id && isCaptain) {
        html += `
      <div class="panel">
        <h3 style="margin-top:0;">🎟 Pozvat hráče do týmu (${profile.teams?.name || 'můj tým'})</h3>
        <form id="invite-form">
          <div class="row-2">
            <div><label>Číslo dresu (volitelné)</label><input id="inv-num" type="number" min="0" max="99" placeholder="např. 17" /></div>
            <div><label>Poznámka / jméno</label><input id="inv-note" placeholder="Pro Pepu" /></div>
          </div>
          <button class="btn btn-block" style="margin-top:12px;" type="submit">Vygenerovat pozvánkový odkaz</button>
        </form>
        <div id="invite-out" class="meta" style="margin-top:10px;word-break:break-all;"></div>
      </div>
    `;
    }

    if (isCaptain || isOrg) {
        html += `
      <div class="panel">
        <h3 style="margin-top:0;">📅 Vytvořit akci (včetně opakování každý týden)</h3>
        <form id="create-event-form">
          <div class="row-2">
            <div>
              <label>Typ akce</label>
              <select id="ev-type">
                ${isCaptain ? '<option value="match">Nedělní zápas (můj tým)</option>' : ''}
                ${isOrg ? '<option value="training">Čtvrteční trénink (celá liga)</option>' : ''}
              </select>
            </div>
            <div><label>Název akce</label><input id="ev-title" required placeholder="Čtvrteční trénink / Zápas" /></div>
          </div>
          <label>Soupeř (u zápasu)</label>
          <input id="ev-opp" placeholder="Bobři" />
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
          <button class="btn btn-ok btn-block" style="margin-top:14px;" type="submit">Uložit akci / sérii akcí</button>
        </form>
      </div>

      <div class="panel">
        <h3 style="margin-top:0;">🏦 Číslo účtu pro QR platby</h3>
        <form id="bank-form">
          <label>Běžné české číslo účtu (např. 123456789/0800 nebo 19-2000145399/0800)</label>
          <input id="bank-acc" required placeholder="123456789/0800" />
          <button class="btn btn-block" style="margin-top:12px;" type="submit">Uložit číslo účtu</button>
        </form>
      </div>
    `;
    }

    if (isSuper) {
        html += `
      <div class="panel" style="border-color:var(--ice);">
        <h3 style="margin-top:0;">🛡 Super-Admin: Správa všech účtů a rolí</h3>
        <div id="superadmin-users" class="loader">Načítám účty…</div>
      </div>
    `;
    }

    container.innerHTML = html;

    container.querySelector('#create-team-form').onsubmit = async (e) => {
        e.preventDefault();
        const name = container.querySelector('#team-name').value.trim();
        const color = container.querySelector('#team-color').value;
        const { error } = await supabase.rpc('create_team_as_captain', {
            p_name: name, p_primary_color: color
        });
        if (error) toast(error.message, 'error');
        else {
            toast(`Tým „${name}“ vytvořen! Jsi jeho kapitán.`, 'ok');
            await reloadApp();
        }
    };

    const invForm = container.querySelector('#invite-form');
    if (invForm) {
        invForm.onsubmit = async (e) => {
            e.preventDefault();
            const numVal = container.querySelector('#inv-num').value;
            const note = container.querySelector('#inv-note').value.trim();
            const { data: token, error } = await supabase.rpc('create_team_invite', {
                p_team_id: profile.team_id,
                p_jersey_number: numVal ? Number(numVal) : null,
                p_note: note || null
            });
            if (error) toast(error.message, 'error');
            else {
                const url = `${location.origin}${location.pathname}#invite?token=${token}`;
                container.querySelector('#invite-out').innerHTML = `<strong>Pošli hráči tento odkaz:</strong><br><a href="${url}" style="color:var(--ice);">${url}</a>`;
                toast('Pozvánka vytvořena!', 'ok');
            }
        };
    }

    const evForm = container.querySelector('#create-event-form');
    if (evForm) {
        evForm.onsubmit = async (e) => {
            e.preventDefault();
            const type = container.querySelector('#ev-type').value;
            const count = Number(container.querySelector('#ev-repeat').value) || 1;
            const baseDate = new Date(container.querySelector('#ev-date').value);
            const rows = [];

            for (let i = 0; i < count; i++) {
                const d = new Date(baseDate.getTime() + i * 7 * 24 * 60 * 60 * 1000);
                rows.push({
                    type,
                    team_id: type === 'match' ? profile.team_id : null,
                    title: container.querySelector('#ev-title').value.trim(),
                    opponent_name: type === 'match' ? (container.querySelector('#ev-opp').value.trim() || null) : null,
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
            const { error } = profile.role === 'organizer'
                ? await supabase.from('organizer_bank_settings').upsert({ id: 1, account_number: acc, iban, updated_by: profile.id })
                : await supabase.from('team_bank_settings').upsert({ team_id: profile.team_id, account_number: acc, iban });
            if (error) toast(error.message, 'error');
            else toast('Číslo účtu uloženo (QR platba připravena).', 'ok');
        };
    }

    if (isSuper) {
        const wrap = container.querySelector('#superadmin-users');
        const [{ data: users }, { data: teams }] = await Promise.all([
            supabase.from('profiles').select('*').order('last_name', { ascending: true }),
            supabase.from('teams').select('*').order('name', { ascending: true })
        ]);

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
                  ${(teams || []).map((t) => `<option value="${t.id}" ${u.team_id === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}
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