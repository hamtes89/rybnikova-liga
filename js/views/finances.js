import { supabase } from '../supabaseClient.js';
import { buildSpaydString, czechAccountToIban } from '../utils/spayd.js';

function formatPlayerFull(p) {
  if (!p) return 'Hráč';
  const first = (p.first_name || '').trim();
  const last = (p.last_name || '').trim();
  const nick = (p.nickname || '').trim();
  if (nick) return `${first} "${nick}" ${last}`.trim();
  return `${first} ${last}`.trim() || 'Hráč';
}

export async function renderFinances(container, profile, toast, keepPosition = false) {
  const savedScrollY = keepPosition ? window.scrollY : null;
  if (!keepPosition) {
    container.innerHTML = '<div class="loader">Načítám finance…</div>';
  }

  const isSuper = profile.role === 'superadmin';
  const canManage = isSuper || profile.role === 'captain';

  const [{ data: entries }, { data: myProfileRow }, { data: bankRow }] = await Promise.all([
    supabase
      .from('ledger_entries')
      .select('*')
      .eq('profile_id', profile.id)
      .eq('is_paid', false)
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('balance')
      .eq('id', profile.id)
      .single(),
    profile.team_id
      ? supabase
        .from('team_bank_settings')
        .select('iban')
        .eq('team_id', profile.team_id)
        .maybeSingle()
      : Promise.resolve({ data: null })
  ]);

  let currentTeamIban = bankRow?.iban || '';

  const matchBalance = Number(myProfileRow?.balance || 0);
  const ledgerTeamDebt = (entries || [])
    .filter((e) => e.type !== 'training')
    .reduce((s, e) => s + Number(e.amount), 0);
  const teamDebt = matchBalance + ledgerTeamDebt;
  const trainingDebt = (entries || [])
    .filter((e) => e.type === 'training')
    .reduce((s, e) => s + Number(e.amount), 0);

  let manageBalances = [];
  if (canManage) {
    let query = supabase
      .from('profiles')
      .select('id, first_name, last_name, nickname, jersey_number, team_id, balance')
      .order('last_name', { ascending: true });

    if (!isSuper && profile.team_id) {
      query = query.eq('team_id', profile.team_id);
    }

    const [{ data: teamRows }, { data: allUnpaid }] = await Promise.all([
      query,
      supabase
        .from('ledger_entries')
        .select('profile_id, amount')
        .eq('is_paid', false)
    ]);

    const ledgerByProfile = {};
    (allUnpaid || []).forEach((le) => {
      ledgerByProfile[le.profile_id] = (ledgerByProfile[le.profile_id] || 0) + Number(le.amount || 0);
    });

    manageBalances = (teamRows || [])
      .map((u) => ({
        ...u,
        balance: Number(u.balance || 0) + Number(ledgerByProfile[u.id] || 0)
      }))
      .sort((a, b) => b.balance - a.balance);
  }

  container.innerHTML = `
    <div class="row-2">
      <div class="panel">
        <div class="meta">Týmová kasa (zápasy + pokuty)</div>
        <div style="font-size:1.8rem;font-weight:900;color:${teamDebt > 0 ? 'var(--warn)' : 'var(--ok)'};">${teamDebt.toFixed(0)} Kč</div>
        ${matchBalance > 0 ? `<div class="meta" style="margin-top:2px;">z toho zápasy: <strong>${matchBalance.toFixed(0)} Kč</strong></div>` : ''}
      </div>
      <div class="panel">
        <div class="meta">Tréninková kasa (čtvrtky)</div>
        <div style="font-size:1.8rem;font-weight:900;color:${trainingDebt > 0 ? 'var(--warn)' : 'var(--ok)'};">${trainingDebt.toFixed(0)} Kč</div>
      </div>
    </div>

    <div class="panel">
      <h3 style="margin-top:0;">📱 Rychlý QR kód pro platbu</h3>

      ${canManage && profile.team_id ? `
        <div style="margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid var(--border, #334155);">
          <label for="team-bank-input">Číslo účtu týmu (české nebo IBAN)</label>
          <div style="display:flex;gap:8px;margin-top:4px;">
            <input id="team-bank-input" type="text" value="${currentTeamIban}" placeholder="např. 123456-1234567890/0800" style="flex:1;" />
            <button type="button" class="btn btn-sm" id="btn-save-bank">Uložit účet</button>
          </div>
        </div>
      ` : ''}

      <div class="row-2">
        <div>
          <label for="qr-custom-amount">Částka v Kč (volitelné)</label>
          <input id="qr-custom-amount" type="number" min="0" step="1" placeholder="prázdné / 0 = doplní odesílatel" />
        </div>
        <div>
          <label for="qr-custom-msg">Poznámka (volitelné)</label>
          <input id="qr-custom-msg" type="text" maxlength="60" placeholder="např. Hokej" />
        </div>
      </div>
      <button type="button" class="btn btn-ok btn-block" id="btn-gen-qr" style="margin-top:10px;">
        Vygenerovat QR kód
      </button>
      <div id="qr-output-wrap" class="hidden" style="text-align:center;margin-top:14px;">
        <div id="qr-target" class="qr-box"></div>
        <p class="meta" id="qr-info"></p>
      </div>
    </div>

    ${canManage ? `
      <div class="panel">
        <h3 style="margin-top:0;">💰 Přehled zůstatků za zápasy ${isSuper ? '(všechny týmy)' : '(můj tým)'}</h3>
        ${manageBalances.length === 0 ? '<p class="meta">Zatím žádní hráči.</p>' : `
          <div class="table-scroll">
            <table>
              <thead><tr><th>#</th><th>Hráč</th><th>Zůstatek</th><th></th></tr></thead>
              <tbody>
                ${manageBalances.map((u) => {
    const bal = Number(u.balance || 0);
    return `
                    <tr>
                      <td><strong>${u.jersey_number ?? '?'}</strong></td>
                      <td>${formatPlayerFull(u)}</td>
                      <td style="color:${bal > 0 ? 'var(--warn)' : 'var(--ok)'};font-weight:800;">${bal.toFixed(0)} Kč</td>
                      <td style="white-space:nowrap;">
                        ${bal > 0
        ? `<button type="button" class="btn btn-ok btn-xs btn-reset-bal" data-uid="${u.id}" data-name="${formatPlayerFull(u)}">Vynulovat</button>`
        : '<span class="meta">OK</span>'}
                      </td>
                    </tr>
                  `;
  }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    ` : ''}

    <div class="panel">
      <h3 style="margin-top:0;">Nezaplacené položky</h3>
      ${(entries || []).length === 0 ? '<p class="meta">Nemáš žádné další neuhrazené položky.</p>' : `
        <div class="table-scroll">
          <table>
            <thead><tr><th>Položka</th><th>Typ</th><th>Částka</th></tr></thead>
            <tbody>
              ${entries.map((e) => `
                <tr>
                  <td>${e.description}</td>
                  <td>${e.type === 'training' ? 'Trénink' : e.type === 'fine' ? 'Pokuta' : 'Zápas'}</td>
                  <td><strong>${Number(e.amount).toFixed(0)} Kč</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>
  `;

  container.querySelectorAll('.btn-reset-bal').forEach((btn) => {
    btn.onclick = async () => {
      const name = btn.dataset.name;
      if (!confirm(`Opravdu vynulovat všechny dluhy u hráče ${name}?`)) return;
      btn.disabled = true;
      const { error } = await supabase.rpc('reset_player_balance', { p_profile_id: btn.dataset.uid });
      if (error) {
        btn.disabled = false;
        toast(error.message, 'error');
      } else {
        toast(`Zůstatek vynulován (${name}).`, 'ok');
        await renderFinances(container, profile, toast, true);
      }
    };
  });

  const saveBankBtn = container.querySelector('#btn-save-bank');
  if (saveBankBtn) {
    saveBankBtn.onclick = async () => {
      const raw = container.querySelector('#team-bank-input').value.trim();
      const iban = czechAccountToIban(raw);
      if (!iban) {
        toast('Neplatný formát čísla účtu (použij např. 123456-1234567890/0800 nebo IBAN).', 'error');
        return;
      }

      saveBankBtn.disabled = true;
      const { error } = await supabase
        .from('team_bank_settings')
        .upsert({ team_id: profile.team_id, iban }, { onConflict: 'team_id' });
      saveBankBtn.disabled = false;

      if (error) {
        toast(error.message, 'error');
      } else {
        currentTeamIban = iban;
        container.querySelector('#team-bank-input').value = iban;
        toast('Číslo účtu týmu uloženo.', 'ok');
      }
    };
  }

  const genQrBtn = container.querySelector('#btn-gen-qr');
  if (genQrBtn) {
    genQrBtn.onclick = () => {
      const iban = czechAccountToIban(currentTeamIban);
      if (!iban) {
        toast('Číslo účtu týmu ještě není nastaveno.', 'error');
        return;
      }

      const amount = Number(container.querySelector('#qr-custom-amount').value || 0);
      const message = container.querySelector('#qr-custom-msg').value.trim();
      const spayd = buildSpaydString({ iban, amount, message });

      const wrap = container.querySelector('#qr-output-wrap');
      const target = container.querySelector('#qr-target');
      target.innerHTML = '';
      wrap.classList.remove('hidden');

      container.querySelector('#qr-info').textContent =
        `Účet: ${iban} • Částka: ${amount > 0 ? `${amount.toFixed(0)} Kč` : 'doplní odesílatel'}${message ? ` • ${message}` : ''}`;

      if (window.QRCode) {
        new window.QRCode(target, { text: spayd, width: 210, height: 210 });
      } else {
        target.textContent = spayd;
      }
    };
  }

  if (savedScrollY !== null) {
    requestAnimationFrame(() => window.scrollTo(0, savedScrollY));
  }
}