import { supabase } from './supabaseClient.js';
import { getCurrentSession, getCurrentProfile, renderAuthView } from './auth.js';
import { renderDashboard } from './views/dashboard.js';
import { renderFinances } from './views/finances.js';
import { renderStats } from './views/rosterStats.js';
import { renderAdmin } from './views/admin.js';
import { renderLiveScorer } from './views/liveScorer.js';
import { renderLiveTicker } from './views/liveTicker.js';

const appEl = document.getElementById('app');
const bottomNav = document.getElementById('bottom-nav');
const navAdmin = document.getElementById('nav-admin');
const logoutBtn = document.getElementById('btn-logout');
const connStatus = document.getElementById('connection-status');

let currentProfile = null;

function toast(message, type = 'info') {
    const wrap = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3500);
}

function updateOnlineIndicator() {
    if (navigator.onLine) {
        connStatus.textContent = 'Online';
        connStatus.className = 'status-online';
    } else {
        connStatus.textContent = 'Offline režim';
        connStatus.className = 'status-offline';
    }
}

window.addEventListener('online', updateOnlineIndicator);
window.addEventListener('offline', updateOnlineIndicator);

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => { });
}

async function route() {
    try {
        const hash = location.hash || '';

        // Veřejné / tokenové režimy (nevyžadují přihlášení)
        if (hash.startsWith('#scorer?')) {
            const params = new URLSearchParams(hash.split('?')[1]);
            bottomNav.classList.add('hidden');
            logoutBtn.classList.add('hidden');
            return await renderLiveScorer(appEl, params.get('event'), params.get('token'), toast);
        }

        if (hash.startsWith('#ticker?')) {
            const params = new URLSearchParams(hash.split('?')[1]);
            return await renderLiveTicker(appEl, params.get('event'));
        }

        const session = await getCurrentSession();
        if (!session) {
            bottomNav.classList.add('hidden');
            logoutBtn.classList.add('hidden');
            return renderAuthView(appEl, route, toast);
        }

        if (!currentProfile || currentProfile.id !== session.user.id) {
            currentProfile = await getCurrentProfile(session.user.id);
        }

        bottomNav.classList.remove('hidden');
        logoutBtn.classList.remove('hidden');
        navAdmin.classList.toggle('hidden', !['captain', 'organizer'].includes(currentProfile.role));

        const target = hash.replace('#', '') || 'dashboard';
        document.querySelectorAll('.nav-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.route === target);
        });

        if (target === 'finances') return await renderFinances(appEl, currentProfile, toast);
        if (target === 'stats') return await renderStats(appEl, currentProfile);
        if (target === 'admin') return await renderAdmin(appEl, currentProfile, toast);
        return await renderDashboard(appEl, currentProfile, toast);
    } catch (err) {
        console.error('Chyba při spuštění aplikace:', err);
        bottomNav.classList.add('hidden');
        appEl.innerHTML = `
            <div class="panel" style="max-width:480px;margin:24px auto;">
                <h2 style="margin-top:0;">Nepodařilo se načíst aplikaci</h2>
                <p class="meta">${err?.message || 'Neznámá chyba.'}</p>
                <button type="button" class="btn btn-block" id="btn-retry-route" style="margin-top:12px;">Zkusit znovu</button>
            </div>
        `;
        const retryBtn = appEl.querySelector('#btn-retry-route');
        if (retryBtn) retryBtn.onclick = route;
    }
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.onclick = () => {
        location.hash = `#${btn.dataset.route}`;
    };
});

document.getElementById('brand-home').onclick = () => {
    location.hash = '#dashboard';
};

logoutBtn.onclick = async () => {
    await supabase.auth.signOut();
    currentProfile = null;
    location.hash = '';
    route();
};

window.addEventListener('hashchange', route);
updateOnlineIndicator();
route();