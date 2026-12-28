import { supabase } from '../supabaseClient.js';

export async function renderInvite(container, token, toast, reloadApp) {
    if (!token) {
        container.innerHTML = `<div class="panel"><h2>Neplatná pozvánka</h2><p class="meta">V odkazu chybí kód pozvánky.</p></div>`;
        return;
    }

    container.innerHTML = `
    <div class="panel" style="max-width:440px;margin:24px auto;">
      <h2 style="margin-top:0;">🎟 Přijmout pozvánku do týmu</h2>
      <p class="meta">Založ si účet (nebo se přihlas ke stávajícímu) a tvůj profil hráče se s ním automaticky propojí.</p>

      <form id="invite-accept-form" style="margin-top:14px;">
        <label>E-mail</label>
        <input id="inv-email" type="email" required placeholder="hrac@email.cz" />

        <label>Heslo (min. 6 znaků)</label>
        <input id="inv-pass" type="password" required minlength="6" placeholder="••••••" />

        <div class="row-2" style="margin-top:16px;">
          <button type="submit" class="btn btn-ok" data-mode="signup">Vytvořit účet</button>
          <button type="submit" class="btn btn-ghost" data-mode="login">Už mám účet</button>
        </div>
      </form>
      <div id="inv-msg" class="meta" style="margin-top:12px;"></div>
    </div>
  `;

    let submitMode = 'signup';
    container.querySelectorAll('button[data-mode]').forEach((b) => {
        b.onclick = () => { submitMode = b.dataset.mode; };
    });

    container.querySelector('#invite-accept-form').onsubmit = async (e) => {
        e.preventDefault();
        const email = container.querySelector('#inv-email').value.trim();
        const password = container.querySelector('#inv-pass').value;
        const msgEl = container.querySelector('#inv-msg');
        msgEl.textContent = 'Zpracovávám…';

        try {
            if (submitMode === 'signup') {
                const redirectUrl = `${window.location.origin}${window.location.pathname}${window.location.hash}`;
                const { data, error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        emailRedirectTo: redirectUrl
                    }
                });
                if (error) throw error;

                if (!data.session) {
                    msgEl.innerHTML = '✅ Účet vytvořen! Potvrď e-mail ze schránky a pak tento odkaz otevři znovu přes <strong>Už mám účet</strong>.';
                    return;
                }
            } else {
                const { error } = await supabase.auth.signInWithPassword({ email, password });
                if (error) throw error;
            }

            const { error: claimErr } = await supabase.rpc('claim_player_invite', { p_token: token });
            if (claimErr) throw claimErr;

            toast('Účet úspěšně propojen s hráčským profilem!', 'ok');
            location.hash = '#dashboard';
            if (reloadApp) await reloadApp();
        } catch (err) {
            msgEl.innerHTML = `<span style="color:var(--danger);">${err.message || 'Chyba při přijetí pozvánky.'}</span>`;
        }
    };
}