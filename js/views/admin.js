import { supabase } from '../supabaseClient.js';
import { czechAccountToIban } from '../utils/spayd.js';
import { getJerseyIconSvg } from '../utils/avatarSvg.js';

function formatPlayerFull(p) {
  if (!p) return 'Hráč';
  const first = (p.first_name || '').trim();
  const last = (p.last_name || '').trim();
  const nick = (p.nickname || '').trim();
  if (nick) return `${first} "${nick}" ${last}`.trim();
  return `${first} ${last}`.trim() || 'Hráč';
}

function buildSelfProfileHtml(profile) {
  const avatarSrc = profile.avatar_url || '';
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  return `
    <div class="panel">
      <h3 style="margin-top:0;">👤 Můj profil</h3>
      <form id="self-profile-form">
        <div class="row-2">
          <div>
            <label>Jméno</label>
            <input id="sp-first" required value="${(profile.first_name || '').replace(/"/g, '&quot;')}" />
          </div>
          <div>
            <label>Příjmení</label>
            <input id="sp-last" value="${(profile.last_name || '').replace(/"/g, '&quot;')}" />
          </div>
        </div>
        <div class="row-2">
          <div>
            <label>Přezdívka</label>
            <input id="sp-nick" value="${(profile.nickname || '').replace(/"/g, '&quot;')}" placeholder="Např. Mates" />
          </div>
          <div>
            <label>Číslo dresu</label>
            <input id="sp-num" type="number" min="0" max="99" value="${profile.jersey_number ?? ''}" placeholder="0–99" />
          </div>
        </div>

        <label>Profilová fotka (na kartičku)</label>
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <div id="sp-avatar-preview" style="width:64px;height:64px;border-radius:14px;overflow:hidden;border:1px solid var(--border);background:var(--surface-2);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            ${avatarSrc
      ? `<img src="${avatarSrc}" alt="Profilovka" style="width:100%;height:100%;object-fit:cover;object-position:center;" />`
      : `<span class="meta" style="font-size:0.75rem;">Bez fotky</span>`}
          </div>
          <div style="flex:1;min-width:180px;">
            <input id="sp-avatar-file" type="file" accept="image/*" style="padding:8px;" />
            <small class="meta" style="display:block;margin-top:4px;">Max. 3 MB (JPG, PNG, WebP)</small>
          </div>
        </div>

        <button class="btn btn-ok btn-block" style="margin-top:14px;" type="submit" id="sp-save-btn">
          Uložit můj profil
        </button>
      </form>
    </div>

    <div class="panel">
      <h3 style="margin-top:0;">🔑 Změna hesla</h3>
      <form id="self-password-form">
        <div class="row-2">
          <div>
            <label>Nové heslo</label>
            <input id="sp-new-pass" type="password" minlength="6" required placeholder="Alespoň 6 znaků" />
          </div>
          <div>
            <label>Nové heslo znovu</label>
            <input id="sp-new-pass-2" type="password" minlength="6" required placeholder="Zopakuj nové heslo" />
          </div>
        </div>
        <button class="btn btn-block" style="margin-top:12px;" type="submit">Změnit heslo</button>
      </form>
    </div>

    ${!isStandalone ? `
      <div class="panel">
        <h3 style="margin-top:0;">📲 Aplikace na plochu mobilu</h3>
        <p class="meta" id="sp-install-hint" style="margin-top:0;">Přidej si aplikaci jako ikonu na plochu, ať ji máš hned po ruce.</p>
        <button type="button" class="btn btn-ghost btn-block" id="sp-install-btn">
          Přidat apku na plochu
        </button>
      </div>
    ` : ''}
  `;
}

function bindSelfProfileHandlers(container, profile, toast, reloadApp) {
  const profileForm = container.querySelector('#self-profile-form');
  const fileInput = container.querySelector('#sp-avatar-file');
  const preview = container.querySelector('#sp-avatar-preview');

  if (fileInput && preview) {
    fileInput.onchange = () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) {
        toast('Fotka je moc velká (max. 3 MB).', 'error');
        fileInput.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        preview.innerHTML = `<img src="${ev.target.result}" alt="Náhled" style="width:100%;height:100%;object-fit:cover;object-position:center;" />`;
      };
      reader.readAsDataURL(file);
    };
  }

  if (profileForm) {
    profileForm.onsubmit = async (e) => {
      e.preventDefault();
      const saveBtn = container.querySelector('#sp-save-btn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Ukládám…';

      try {
        let avatarUrl = profile.avatar_url || null;
        const file = fileInput?.files?.[0];

        if (file) {
          const { data: userData } = await supabase.auth.getUser();
          const uid = userData?.user?.id || profile.auth_user_id || profile.id;
          const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
          const filePath = `${uid}/avatar.${ext}`;

          const { error: upErr } = await supabase.storage
            .from('avatars')
            .upload(filePath, file, { upsert: true, contentType: file.type });

          if (upErr) throw upErr;

          const { data: pub } = supabase.storage.from('avatars').getPublicUrl(filePath);
          avatarUrl = `${pub.publicUrl}?t=${Date.now()}`;
        }

        const numRaw = container.querySelector('#sp-num').value;
        const { error: updErr } = await supabase
          .from('profiles')
          .update({
            first_name: container.querySelector('#sp-first').value.trim(),
            last_name: container.querySelector('#sp-last').value.trim(),
            nickname: container.querySelector('#sp-nick').value.trim() || null,
            jersey_number: numRaw !== '' ? Number(numRaw) : null,
            avatar_url: avatarUrl
          })
          .eq('id', profile.id);

        if (updErr) throw updErr;

        toast('Profil uložen!', 'ok');
        await reloadApp();
      } catch (err) {
        toast(err.message || 'Nepodařilo se uložit profil.', 'error');
        saveBtn.disabled = false;
        saveBtn.textContent = 'Uložit můj profil';
      }
    };
  }

  const passForm = container.querySelector('#self-password-form');
  if (passForm) {
    passForm.onsubmit = async (e) => {
      e.preventDefault();
      const p1 = container.querySelector('#sp-new-pass').value;
      const p2 = container.querySelector('#sp-new-pass-2').value;
      if (p1 !== p2) {
        toast('Hesla se neshodují.', 'error');
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: p1 });
      if (error) toast(error.message, 'error');
      else {
        toast('Heslo změněno!', 'ok');
        passForm.reset();
      }
    };
  }

  const installBtn = container.querySelector('#sp-install-btn');
  if (installBtn) {
    installBtn.onclick = async () => {
      const globalBannerBtn = document.getElementById('pwa-install-btn');
      if (globalBannerBtn && !globalBannerBtn.classList.contains('hidden')) {
        globalBannerBtn.click();
        return;
      }

      const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const hint = container.querySelector('#sp-install-hint');
      if (isIos) {
        if (hint) {
          hint.innerHTML = 'V Safari klepni na ikonu <strong>Sdílet</strong> (čtvereček se šipkou) → <strong>Přidat na plochu</strong>.';
        }
        toast('V Safari: Sdílet → Přidat na plochu', 'ok');
      } else {
        if (hint) {
          hint.innerHTML = 'V Chrome / prohlížeči otevři menu <strong>⋮</strong> (vpravo nahoře) → <strong>Přidat na plochu</strong> nebo <strong>Nainstalovat aplikaci</strong>.';
        }
        toast('Menu ⋮ → Přidat na plochu', 'ok');
      }
    };
  }
}

export async function renderAdmin(container, profile, toast, reloadApp) {
  const isSuper = profile.role === 'superadmin';
  const isCaptain = profile.role === 'captain' || isSuper;
  const isOrg = profile.role === 'organizer' || isSuper;

  const { data: teams } = await supabase.from('teams').select('*').order('name', { ascending: true });
  const teamList = teams || [];

  let html = buildSelfProfileHtml(profile);

  if (!isCaptain && !isOrg) {
    html += `
      <div class="panel">
        <h3 style="margin-top:0;">🏒 Týmová role</h3>
        <p class="meta" style="margin:0;">Tvoje role je <strong>Hráč</strong>${profile.teams?.name ? ` (${profile.teams.name})` : ''}.</p>
      </div>
    `;
    container.innerHTML = html;
    bindSelfProfileHandlers(container, profile, toast, reloadApp);
    return;
  }

  html += `
    <div class="panel">
      <h3>🏒 Založit tým</h3>
      <form id="create-team-form">
        <div class="row-2">
          <div><label>Název týmu</label><input id="team-name" required placeholder="Např. Ledoví Vlci" /></div>
          <div><label>Barva dresu</label><input id="team-color" type="color" value="#0ea5e9" /></div>
        </div>
        <button class="btn btn-block" style="margin-top:12px;" type="submit">Vytvořit tým</button>
      </form>
      <div class="team-chip-list">
        ${teamList.map((t) => `
          <span class="team-chip" style="display:inline-flex;align-items:center;gap:6px;">
            ${getJerseyIconSvg('', t.primary_color, 26)} ${t.name}
            ${isSuper ? `<button type="button" class="btn btn-danger btn-xs btn-del-team" data-tid="${t.id}" data-name="${t.name}" title="Smazat tým" style="padding:2px 6px;margin-left:2px;">×</button>` : ''}
          </span>
        `).join('')}
      </div>
    </div>

    <div class="panel">
      <h3>🎟 Pozvánka pro hráče do týmu</h3>
      <form id="invite-form">
        <div class="row-2">
          ${isSuper ? `
            <div>
              <label>Tým</label>
              <select id="inv-team">${teamList.map((t) => `<option value="${t.id}" ${profile.team_id === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}</select>
            </div>
          ` : ''}
          <div><label>Číslo dresu (volitelné)</label><input id="inv-num" type="number" min="0" max="99" placeholder="např. 17" /></div>
          <div><label>Poznámka</label><input id="inv-note" placeholder="Pro Pepu" /></div>
        </div>
        <button class="btn btn-ok btn-block" style="margin-top:12px;" type="submit">Vygenerovat pozvánkový odkaz</button>
      </form>
      <div id="invite-out" class="meta" style="margin-top:10px;word-break:break-all;"></div>
    </div>

    <div class="panel">
      <h3>➕ Ručně vytvořit hráče (i pro testování)</h3>
      <form id="manual-player-form">
        <div class="row-2">
          <div><label>Jméno</label><input id="mp-first" required placeholder="Petr" /></div>
          <div><label>Příjmení</label><input id="mp-last" placeholder="Svoboda" /></div>
        </div>
        <div class="row-2">
          <div><label>Přezdívka</label><input id="mp-nick" placeholder="Svoby" /></div>
          <div><label>Číslo dresu</label><input id="mp-num" type="number" min="0" max="99" placeholder="22" /></div>
          ${isSuper ? `
            <div>
              <label>Tým</label>
              <select id="mp-team">${teamList.map((t) => `<option value="${t.id}" ${profile.team_id === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}</select>
            </div>
          ` : ''}
        </div>
        <button class="btn btn-block" style="margin-top:12px;" type="submit">Přidat hráče do soupisky</button>
      </form>
    </div>

    <div class="panel">
      <h3>📅 Naplánovat akci (Zimák Mělník)</h3>
      <form id="create-event-form">
        <div class="row-2">
          <div>
            <label>Typ akce</label>
            <select id="ev-type">
              <option value="match">Zápas</option>
              <option value="training">Trénink</option>
            </select>
          </div>
          <div><label>Název akce</label><input id="ev-title" required placeholder="Nedělní zápas / Trénink" /></div>
        </div>
        <div id="match-teams-fields" class="row-2">
          ${isSuper ? `
            <div>
              <label>Náš tým</label>
              <select id="ev-team-id">${teamList.map((t) => `<option value="${t.id}" ${profile.team_id === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}</select>
            </div>
          ` : ''}
          <div>
            <label>Soupeř</label>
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
          <div><label>Celková cena (Kč)</label><input id="ev-cost" type="number" value="0" min="0" /></div>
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
      <h3>🏦 Číslo účtu pro QR platby</h3>
      <form id="bank-form">
        ${isSuper ? `
          <label>Pro jakou kasu?</label>
          <select id="bank-scope">
            <option value="training">Tréninková kasa</option>
            <option value="team">Týmová kasa</option>
          </select>
        ` : ''}
        <label>České číslo účtu (např. 123456789/0800)</label>
        <input id="bank-acc" required placeholder="123456789/0800" />
        <button class="btn btn-block" style="margin-top:12px;" type="submit">Uložit číslo účtu</button>
      </form>
    </div>
  `;

  if (!isSuper && profile.role === 'captain' && profile.team_id) {
    html += `
      <div class="panel">
        <h3>👥 Soupiska mého týmu</h3>
        <div id="captain-roster" class="loader">Načítám hráče…</div>
      </div>
    `;
  }

  if (isSuper) {
    html += `
      <div class="panel">
        <h3>🛡 Super-Admin: Správa všech hráčů a rolí</h3>
        <div id="superadmin-users" class="loader">Načítám účty…</div>
      </div>
    `;
  }

  container.innerHTML = html;
  bindSelfProfileHandlers(container, profile, toast, reloadApp);

  container.querySelector('#create-team-form').onsubmit = async (e) => {
    e.preventDefault();
    const name = container.querySelector('#team-name').value.trim();
    const color = container.querySelector('#team-color').value;
    const { error } = await supabase.rpc('create_team_as_captain', { p_name: name, p_primary_color: color });
    if (error) toast(error.message, 'error');
    else { toast(`Tým „${name}“ vytvořen!`, 'ok'); await reloadApp(); }
  };

  container.querySelectorAll('.btn-del-team').forEach((btn) => {
    btn.onclick = async () => {
      const tName = btn.dataset.name;
      if (!confirm(`Opravdu smazat tým „${tName}“?\n\nOdpojí hráče z týmu a smaže všechny zápasy a příspěvky tohoto týmu.`)) return;
      btn.disabled = true;
      const { error } = await supabase.rpc('admin_delete_team', { p_team_id: btn.dataset.tid });
      if (error) {
        btn.disabled = false;
        toast(error.message, 'error');
      } else {
        toast(`Tým „${tName}“ smazán.`, 'ok');
        await reloadApp();
      }
    };
  });

  container.querySelector('#invite-form').onsubmit = async (e) => {
    e.preventDefault();
    const teamId = isSuper ? container.querySelector('#inv-team').value : profile.team_id;
    const numVal = container.querySelector('#inv-num').value;
    const note = container.querySelector('#inv-note').value.trim();
    const { data: token, error } = await supabase.rpc('create_team_invite', {
      p_team_id: teamId, p_jersey_number: numVal ? Number(numVal) : null, p_note: note || null
    });
    if (error) toast(error.message, 'error');
    else {
      const url = `${location.origin}${location.pathname}#invite?token=${token}`;
      container.querySelector('#invite-out').innerHTML = `<div class="banner-ok" style="margin:8px 0 0;"><strong>Pozvánka:</strong><br><a href="${url}" style="color:var(--ice);">${url}</a></div>`;
    }
  };

  container.querySelector('#manual-player-form').onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await supabase.rpc('create_manual_player', {
      p_first_name: container.querySelector('#mp-first').value.trim(),
      p_last_name: container.querySelector('#mp-last').value.trim(),
      p_nickname: container.querySelector('#mp-nick').value.trim() || null,
      p_jersey_number: container.querySelector('#mp-num').value ? Number(container.querySelector('#mp-num').value) : null,
      p_team_id: isSuper ? container.querySelector('#mp-team').value : profile.team_id
    });
    if (error) toast(error.message, 'error');
    else {
      toast('Hráč přidán do soupisky!', 'ok');
      e.target.reset();
      if (isSuper) loadUsersTable();
      else if (profile.role === 'captain') loadCaptainRoster();
    }
  };

  const typeSel = container.querySelector('#ev-type');
  const matchFields = container.querySelector('#match-teams-fields');
  typeSel.onchange = () => matchFields.classList.toggle('hidden', typeSel.value !== 'match');

  container.querySelector('#create-event-form').onsubmit = async (e) => {
    e.preventDefault();
    const type = typeSel.value;
    const count = Number(container.querySelector('#ev-repeat').value) || 1;
    const baseDate = new Date(container.querySelector('#ev-date').value);
    const selectedTeamId = isSuper ? container.querySelector('#ev-team-id')?.value : profile.team_id;
    const oppSel = container.querySelector('#ev-opp-id');
    const oppId = oppSel?.value || null;
    const oppName = oppSel?.selectedOptions[0]?.dataset?.name || null;

    if (type === 'match' && !selectedTeamId) {
      toast('Vyber tým pro zápas.', 'error');
      return;
    }

    const rows = Array.from({ length: count }, (_, i) => ({
      type,
      team_id: type === 'match' ? selectedTeamId : null,
      opponent_team_id: type === 'match' ? oppId : null,
      opponent_name: type === 'match' ? oppName : null,
      title: container.querySelector('#ev-title').value.trim(),
      event_date: new Date(baseDate.getTime() + i * 7 * 24 * 60 * 60 * 1000).toISOString(),
      capacity: Number(container.querySelector('#ev-cap').value),
      location: 'Zimák Mělník',
      total_cost: Number(container.querySelector('#ev-cost').value) || 0,
      created_by: profile.id
    }));

    const { error } = await supabase.from('events').insert(rows);
    if (error) toast(error.message, 'error');
    else { toast(`Vytvořeno akcí: ${count}`, 'ok'); e.target.reset(); matchFields.classList.remove('hidden'); }
  };

  container.querySelector('#bank-form').onsubmit = async (e) => {
    e.preventDefault();
    const acc = container.querySelector('#bank-acc').value.trim();
    const iban = czechAccountToIban(acc);
    if (!iban) { toast('Zadej platné české číslo účtu (např. 123456789/0800)', 'error'); return; }
    const scope = isSuper ? container.querySelector('#bank-scope').value : (profile.role === 'organizer' ? 'training' : 'team');
    if (scope === 'team' && !profile.team_id) { toast('Nejdřív se přiřaď do týmu.', 'error'); return; }
    const { error } = scope === 'training'
      ? await supabase.from('organizer_bank_settings').upsert({ id: 1, account_number: acc, iban, updated_by: profile.id })
      : await supabase.from('team_bank_settings').upsert({ team_id: profile.team_id, account_number: acc, iban });
    if (error) toast(error.message, 'error');
    else toast('Číslo účtu uloženo.', 'ok');
  };

  async function copyPlayerInvite(uid, name) {
    const { data, error } = await supabase
      .from('profiles')
      .select('invite_token, auth_user_id')
      .eq('id', uid)
      .single();

    if (error) {
      toast(error.message, 'error');
      return;
    }
    if (data?.auth_user_id) {
      toast(`Hráč ${name} už má svůj účet napárovaný.`, 'ok');
      return;
    }
    if (!data?.invite_token) {
      toast('U hráče chybí invite_token (zkontroluj SQL skript v Supabase).', 'error');
      return;
    }

    const url = `${location.origin}${location.pathname}#invite?token=${data.invite_token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast(`Osobní pozvánka pro ${name} zkopírována!`, 'ok');
    } catch {
      prompt(`Zkopíruj pozvánku pro hráče ${name}:`, url);
    }
  }

  async function loadCaptainRoster() {
    const wrap = container.querySelector('#captain-roster');
    if (!wrap) return;
    const { data: members } = await supabase
      .from('profiles')
      .select('id, first_name, last_name, nickname, jersey_number, role, auth_user_id')
      .eq('team_id', profile.team_id)
      .order('last_name', { ascending: true });

    const list = members || [];
    if (!list.length) {
      wrap.className = '';
      wrap.innerHTML = '<p class="meta">V týmu zatím nejsou žádní hráči.</p>';
      return;
    }

    wrap.className = 'table-scroll';
    wrap.innerHTML = `
      <table>
        <thead><tr><th>#</th><th>Hráč</th><th>Role</th><th>Akce</th></tr></thead>
        <tbody>
          ${list.map((u) => {
      const isSelf = u.id === profile.id;
      const canRemove = !isSelf && u.role !== 'superadmin' && u.role !== 'captain';
      return `
              <tr data-uid="${u.id}" data-name="${formatPlayerFull(u)}">
                <td><strong>${u.jersey_number ?? '?'}</strong></td>
                <td>${formatPlayerFull(u)} ${u.auth_user_id ? '<span class="meta">✓</span>' : ''}</td>
                <td>${u.role}</td>
                <td style="white-space:nowrap;">
                  ${!u.auth_user_id ? `<button type="button" class="btn btn-ok btn-xs cap-invite">Pozvat</button>` : ''}
                  ${canRemove ? `
                    <button type="button" class="btn btn-warn btn-xs cap-remove">Odebrat</button>
                    <button type="button" class="btn btn-danger btn-xs cap-delete">Smazat</button>
                  ` : (!u.auth_user_id ? '' : '<span class="meta">—</span>')}
                </td>
              </tr>
            `;
    }).join('')}
        </tbody>
      </table>
    `;

    wrap.querySelectorAll('.cap-invite').forEach((btn) => {
      btn.onclick = () => {
        const row = btn.closest('tr');
        copyPlayerInvite(row.dataset.uid, row.dataset.name);
      };
    });

    wrap.querySelectorAll('.cap-remove').forEach((btn) => {
      btn.onclick = async () => {
        const row = btn.closest('tr');
        if (!confirm(`Odebrat hráče „${row.dataset.name}“ z týmu? (Jeho profil a staré statistiky zůstanou.)`)) return;
        const { error } = await supabase.rpc('admin_remove_from_team', { p_profile_id: row.dataset.uid });
        if (error) toast(error.message, 'error');
        else { toast('Hráč odebrán z týmu.', 'ok'); loadCaptainRoster(); }
      };
    });

    wrap.querySelectorAll('.cap-delete').forEach((btn) => {
      btn.onclick = async () => {
        const row = btn.closest('tr');
        if (!confirm(`Opravdu trvale smazat profil hráče „${row.dataset.name}“?`)) return;
        const { error } = await supabase.rpc('admin_delete_player', { p_profile_id: row.dataset.uid });
        if (error) toast(error.message, 'error');
        else { toast('Hráč smazán.', 'ok'); loadCaptainRoster(); }
      };
    });
  }

  async function loadUsersTable() {
    const wrap = container.querySelector('#superadmin-users');
    if (!wrap) return;
    const { data: users } = await supabase.from('profiles').select('*').order('last_name', { ascending: true });
    wrap.className = 'table-scroll';
    wrap.innerHTML = `
      <table>
        <thead><tr><th>Hráč</th><th>Tým</th><th>Role</th><th>Dres</th><th>Akce</th></tr></thead>
        <tbody>
          ${(users || []).map((u) => {
      const isSelf = u.id === profile.id;
      return `
              <tr data-uid="${u.id}" data-name="${formatPlayerFull(u)}">
                <td><strong>${formatPlayerFull(u)}</strong> ${u.auth_user_id ? '<span class="meta">✓</span>' : ''}</td>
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
                <td style="white-space:nowrap;">
                  <button type="button" class="btn btn-sm btn-ok sa-save">Uložit</button>
                  ${!u.auth_user_id ? `<button type="button" class="btn btn-xs sa-invite" title="Zkopírovat osobní pozvánku">Pozvat</button>` : ''}
                  ${u.team_id ? `<button type="button" class="btn btn-xs btn-warn sa-remove" title="Odebrat z týmu">Odebrat</button>` : ''}
                  ${!isSelf ? `<button type="button" class="btn btn-xs btn-danger sa-delete" title="Smazat profil">Smazat</button>` : ''}
                </td>
              </tr>
            `;
    }).join('')}
        </tbody>
      </table>
    `;

    wrap.querySelectorAll('.sa-invite').forEach((btn) => {
      btn.onclick = () => {
        const row = btn.closest('tr');
        copyPlayerInvite(row.dataset.uid, row.dataset.name);
      };
    });

    wrap.querySelectorAll('.sa-save').forEach((btn) => {
      btn.onclick = async () => {
        const row = btn.closest('tr');
        const { error } = await supabase.from('profiles').update({
          team_id: row.querySelector('.sa-team').value || null,
          role: row.querySelector('.sa-role').value,
          jersey_number: row.querySelector('.sa-num').value ? Number(row.querySelector('.sa-num').value) : null
        }).eq('id', row.dataset.uid);
        if (error) toast(error.message, 'error');
        else { toast('Účet aktualizován.', 'ok'); loadUsersTable(); }
      };
    });

    wrap.querySelectorAll('.sa-remove').forEach((btn) => {
      btn.onclick = async () => {
        const row = btn.closest('tr');
        if (!confirm(`Odebrat hráče „${row.dataset.name}“ z týmu? (Jeho profil a staré statistiky zůstanou.)`)) return;
        const { error } = await supabase.rpc('admin_remove_from_team', { p_profile_id: row.dataset.uid });
        if (error) toast(error.message, 'error');
        else { toast('Hráč odebrán z týmu.', 'ok'); loadUsersTable(); }
      };
    });

    wrap.querySelectorAll('.sa-delete').forEach((btn) => {
      btn.onclick = async () => {
        const row = btn.closest('tr');
        if (!confirm(`Opravdu trvale smazat profil hráče „${row.dataset.name}“?`)) return;
        const { error } = await supabase.rpc('admin_delete_player', { p_profile_id: row.dataset.uid });
        if (error) toast(error.message, 'error');
        else { toast('Hráč smazán.', 'ok'); loadUsersTable(); }
      };
    });
  }

  if (isSuper) loadUsersTable();
  else if (profile.role === 'captain' && profile.team_id) loadCaptainRoster();
}