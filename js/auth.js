import { supabase } from './supabaseClient.js';

export async function getCurrentSession() {
    const { data: { session } } = await supabase.auth.getSession();
    return session;
}

export async function getCurrentProfile(userId) {
    const { data, error } = await supabase
        .from('profiles')
        .select('*, teams(name, primary_color, secondary_color)')
        .eq('id', userId)
        .single();
    if (error) throw error;
    return data;
}

export function renderAuthView(container, onSuccess, toast) {
    container.innerHTML = `
        <div class="panel" style="max-width:440px;margin:24px auto;">
            <h2 style="margin-top:0;">Vstup do arény 🏒</h2>
            <p class="meta">Přihlas se nebo si vytvoř hráčský účet pro rybníkovou ligu.</p>

            <div class="btn-group" style="grid-template-columns:1fr 1fr;margin-bottom:14px;">
                <button type="button" class="btn active-state" id="tab-login">Přihlášení</button>
                <button type="button" class="btn btn-ghost" id="tab-register">Registrace</button>
            </div>

            <form id="auth-form">
                <div id="register-fields" class="hidden">
                    <div class="row-2">
                        <div>
                            <label for="auth-first">Jméno</label>
                            <input id="auth-first" type="text" placeholder="Jan" />
                        </div>
                        <div>
                            <label for="auth-last">Příjmení</label>
                            <input id="auth-last" type="text" placeholder="Novák" />
                        </div>
                    </div>
                    <label for="auth-nick">Přezdívka (volitelné)</label>
                    <input id="auth-nick" type="text" placeholder="Jarda" />
                </div>

                <label for="auth-email">E-mail</label>
                <input id="auth-email" type="email" required placeholder="hrac@rybnik.cz" />

                <label for="auth-password">Heslo</label>
                <input id="auth-password" type="password" required minlength="6" placeholder="min. 6 znaků" />

                <button type="submit" class="btn btn-lg" id="auth-submit" style="margin-top:16px;">
                    Přihlásit se
                </button>
            </form>
        </div>
        `;

    let mode = 'login';
    const tabLogin = container.querySelector('#tab-login');
    const tabReg = container.querySelector('#tab-register');
    const regFields = container.querySelector('#register-fields');
    const submitBtn = container.querySelector('#auth-submit');

    const switchMode = (newMode) => {
        mode = newMode;
        tabLogin.className = mode === 'login' ? 'btn active-state' : 'btn btn-ghost';
        tabReg.className = mode === 'register' ? 'btn active-state' : 'btn btn-ghost';
        regFields.classList.toggle('hidden', mode === 'login');
        submitBtn.textContent = mode === 'login' ? 'Přihlásit se' : 'Vytvořit účet';
    };

    tabLogin.onclick = () => switchMode('login');
    tabReg.onclick = () => switchMode('register');

    container.querySelector('#auth-form').onsubmit = async (e) => {
        e.preventDefault();
        const email = container.querySelector('#auth-email').value.trim();
        const password = container.querySelector('#auth-password').value;

        submitBtn.disabled = true;
        try {
            if (mode === 'login') {
                const { error } = await supabase.auth.signInWithPassword({ email, password });
                if (error) throw error;
                toast('Přihlášení úspěšné!', 'ok');
            } else {
                const first_name = container.querySelector('#auth-first').value.trim() || 'Hráč';
                const last_name = container.querySelector('#auth-last').value.trim();
                const nickname = container.querySelector('#auth-nick').value.trim() || first_name;

                const { error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: { data: { first_name, last_name, nickname } }
                });
                if (error) throw error;
                toast('Účet vytvořen! Zkontroluj e-mail nebo se přihlas.', 'ok');
            }
            await onSuccess();
        } catch (err) {
            toast(err.message || 'Chyba přihlášení', 'error');
        } finally {
            submitBtn.disabled = false;
        }
    };
}