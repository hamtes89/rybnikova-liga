import { supabase } from '../supabaseClient.js';
import { buildSpaydString } from '../utils/spayd.js';

export async function renderFinances(container, profile, toast) {
    container.innerHTML = '<div class="loader">Načítám finance…</div>';

    const { data: entries } = await supabase
        .from('ledger_entries')
        .select('*')
        .eq('profile_id', profile.id)
        .eq('is_paid', false)
        .order('created_at', { ascending: false });

    const teamDebt = (entries || []).filter((e) => e.type !== 'training').reduce((s, e) => s + Number(e.amount), 0);
    const trainingDebt = (entries || []).filter((e) => e.type === 'training').reduce((s, e) => s + Number(e.amount), 0);

    container.innerHTML = `
    <div class="row-2">
      <div class="panel">
        <div class="meta">Týmová kasa (zápasy + pokuty)</div>
        <div style="font-size:1.8rem;font-weight:900;color:${teamDebt > 0 ? 'var(--warn)' : 'var(--ok)'};">${teamDebt.toFixed(0)} Kč</div>
        ${teamDebt > 0 ? `<button class="btn btn-sm btn-block" id="qr-team" style="margin-top:8px;">QR platba</button>` : ''}
      </div>
      <div class="panel">
        <div class="meta">Tréninková kasa (čtvrtky)</div>
        <div style="font-size:1.8rem;font-weight:900;color:${trainingDebt > 0 ? 'var(--warn)' : 'var(--ok)'};">${trainingDebt.toFixed(0)} Kč</div>
        ${trainingDebt > 0 ? `<button class="btn btn-sm btn-block" id="qr-training" style="margin-top:8px;">QR platba</button>` : ''}
      </div>
    </div>

    <div id="qr-modal" class="panel hidden" style="text-align:center;">
      <h3 id="qr-title" style="margin-top:0;">QR Platba</h3>
      <div id="qr-target" class="qr-box"></div>
      <p class="meta" id="qr-info"></p>
    </div>

    <div class="panel">
      <h3 style="margin-top:0;">Nezaplacené položky</h3>
      ${(entries || []).length === 0 ? '<p class="meta">Nemáš žádné dluhy. Vše zaplaceno!</p>' : `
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

    const showQr = async (type, title) => {
        const { data, error } = await supabase.rpc('get_spayd_payment_data', { p_type: type });
        if (error || !data?.iban) {
            toast('Číslo účtu pro tuto kasu ještě nebylo nastaveno.', 'error');
            return;
        }
        const spayd = buildSpaydString(data);
        const modal = container.querySelector('#qr-modal');
        const target = container.querySelector('#qr-target');
        target.innerHTML = '';
        container.querySelector('#qr-title').textContent = title;
        container.querySelector('#qr-info').textContent = `Částka: ${Number(data.amount).toFixed(2)} Kč • Zpráva: ${data.message}`;
        modal.classList.remove('hidden');

        if (window.QRCode) {
            new window.QRCode(target, { text: spayd, width: 210, height: 210 });
        } else {
            target.textContent = spayd;
        }
    };

    const qrTeamBtn = container.querySelector('#qr-team');
    if (qrTeamBtn) qrTeamBtn.onclick = () => showQr('match', 'QR Platba – Týmová kasa');

    const qrTrBtn = container.querySelector('#qr-training');
    if (qrTrBtn) qrTrBtn.onclick = () => showQr('training', 'QR Platba – Tréninky');
}