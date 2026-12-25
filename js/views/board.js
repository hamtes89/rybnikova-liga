import { supabase } from '../supabaseClient.js';

function formatPlayerFull(p) {
    if (!p) return 'Hráč';
    const first = (p.first_name || '').trim();
    const last = (p.last_name || '').trim();
    const nick = (p.nickname || '').trim();
    if (nick) return `${first} "${nick}" ${last}`.trim();
    return `${first} ${last}`.trim() || 'Hráč';
}

export async function renderBoard(container, profile, toast) {
    const scrollY = window.scrollY;
    container.innerHTML = '<div class="loader">Načítám nástěnku…</div>';

    const { data: posts, error } = await supabase
        .from('posts')
        .select('*, author:profiles!posts_author_id_fkey(id, first_name, last_name, nickname, jersey_number)')
        .order('pinned', { ascending: false })
        .order('created_at', { ascending: false });

    if (error) {
        container.innerHTML = `<div class="panel">Chyba načítání nástěnky: ${error.message}</div>`;
        return;
    }

    const canPin = profile.role === 'superadmin' || profile.role === 'captain';
    const list = posts || [];

    container.innerHTML = `
    <div class="panel">
      <h3 style="margin-top:0;">📌 Nástěnka týmu</h3>
      <form id="post-form">
        <textarea id="post-body" rows="3" placeholder="Napiš zprávu pro tým (sraz, změna ledu, info k platbám…)" required></textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:10px;flex-wrap:wrap;">
          ${canPin ? `
            <label style="display:inline-flex;align-items:center;gap:6px;margin:0;cursor:pointer;">
              <input type="checkbox" id="post-pin" style="width:auto;min-height:auto;" />
              <span>Připnout nahoru</span>
            </label>
          ` : '<span></span>'}
          <button type="submit" class="btn btn-ok btn-sm">Zveřejnit</button>
        </div>
      </form>
    </div>

    ${list.length === 0
            ? `<div class="panel"><p class="meta">Na nástěnce zatím žádné příspěvky nejsou.</p></div>`
            : list.map((post) => {
                const isMine = post.author_id === profile.id;
                const dateText = new Date(post.created_at).toLocaleString('cs-CZ', {
                    day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit'
                });
                return `
            <article class="panel" style="${post.pinned ? 'border-color:var(--ice);' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                <div>
                  ${post.pinned ? '<span class="pill pill-match" style="margin-bottom:6px;">📌 Připnuto</span><br>' : ''}
                  <strong>${formatPlayerFull(post.author)}</strong>
                  <span class="meta"> • ${dateText}</span>
                </div>
                <div style="display:flex;gap:6px;">
                  ${canPin ? `<button type="button" class="btn btn-ghost btn-xs btn-toggle-pin" data-id="${post.id}" data-pinned="${post.pinned}">${post.pinned ? 'Odepnout' : 'Připnout'}</button>` : ''}
                  ${(isMine || canPin) ? `<button type="button" class="btn btn-danger btn-xs btn-del-post" data-id="${post.id}">Smazat</button>` : ''}
                </div>
              </div>
              <p style="margin:10px 0 0;white-space:pre-wrap;">${post.body.replace(/</g, '<')}</p>
            </article>
          `;
            }).join('')
        }
  `;

    container.querySelector('#post-form').onsubmit = async (e) => {
        e.preventDefault();
        const body = container.querySelector('#post-body').value.trim();
        const pinned = Boolean(container.querySelector('#post-pin')?.checked);
        if (!body) return;

        const { error: insErr } = await supabase.from('posts').insert({
            team_id: profile.team_id,
            author_id: profile.id,
            body,
            pinned
        });
        if (insErr) toast(insErr.message, 'error');
        else {
            toast('Příspěvek zveřejněn.', 'ok');
            await renderBoard(container, profile, toast);
        }
    };

    container.querySelectorAll('.btn-toggle-pin').forEach((btn) => {
        btn.onclick = async () => {
            const next = btn.dataset.pinned !== 'true';
            const { error: uErr } = await supabase.from('posts').update({ pinned: next }).eq('id', btn.dataset.id);
            if (uErr) toast(uErr.message, 'error');
            else {
                toast(next ? 'Příspěvek připnut.' : 'Příspěvek odepnut.', 'ok');
                await renderBoard(container, profile, toast);
            }
        };
    });

    container.querySelectorAll('.btn-del-post').forEach((btn) => {
        btn.onclick = async () => {
            if (!confirm('Opravdu smazat příspěvek?')) return;
            const { error: dErr } = await supabase.from('posts').delete().eq('id', btn.dataset.id);
            if (dErr) toast(dErr.message, 'error');
            else {
                toast('Příspěvek smazán.', 'ok');
                await renderBoard(container, profile, toast);
            }
        };
    });

    requestAnimationFrame(() => window.scrollTo(0, scrollY));
}