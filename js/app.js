import { supabase } from './supabaseClient.js';
import { getCurrentSession, getCurrentProfile, renderAuthView } from './auth.js';
import { renderDashboard } from './views/dashboard.js';
import { renderBoard } from './views/board.js';
import { renderFinances } from './views/finances.js';
import { renderStats } from './views/rosterStats.js';
import { renderAdmin } from './views/admin.js';
import { renderLiveScorer } from './views/liveScorer.js';
import { renderLiveTicker } from './views/liveTicker.js';

const appEl = document.getElementById('app');
const mainNav = document.getElementById('main-nav');
const logoutBtn = document.getElementById('btn-logout');
const themeBtn = document.getElementById('btn-theme');
const connStatus = document.getElementById('connection-status');

let currentProfile = null;

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('rybnik_theme', theme);
    themeBtn.textContent = theme === 'dark' ? '☀️ Světlý' : '🌙 Tmavý';
}

themeBtn.onclick = () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
};
applyTheme(localStorage.getItem('rybnik_theme') || 'dark');

function toast(message, type = 'info') {
    const wrap = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 4000);
}

function updateOnlineIndicator() {
    connStatus.textContent = navigator.onLine ? 'Online' : 'Offline režim';
    connStatus.className = navigator.onLine ? 'status-online' : 'status-offline';
}
window.addEventListener('online', updateOnlineIndicator);
window.addEventListener('offline', updateOnlineIndicator);

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => { });
}

async function route() {
    const hash = location.hash || '';

    if (hash.startsWith('#invite?')) {
        const params = new URLSearchParams(hash.split('?')[1]);
        const token = params.get('token');
        if (token) localStorage.setItem('pending_invite_token', token);
    }

    if (hash.startsWith('#scorer?')) {
        const params = new URLSearchParams(hash.split('?')[1]);
        mainNav.classList.add('hidden');
        logoutBtn.classList.add('hidden');
        return renderLiveScorer(appEl, params.get('event'), params.get('token'), toast);
    }

    if (hash.startsWith('#ticker?')) {
        const params = new URLSearchParams(hash.split('?')[1]);
        return renderLiveTicker(appEl, params.get('event'));
    }

    const session = await getCurrentSession();
    if (!session) {
        mainNav.classList.add('hidden');
        logoutBtn.classList.add('hidden');
        return renderAuthView(appEl, route, toast);
    }

    const pendingToken = localStorage.getItem('pending_invite_token');
    if (pendingToken) {
        localStorage.removeItem('pending_invite_token');
        const { data, error } = await supabase.rpc('accept_team_invite', { p_token: pendingToken });
        if (error) {
            toast(error.message, 'error');
        } else if (data?.team_name) {
            toast(`Jsi v týmu ${data.team_name}!`, 'ok');
            sessionStorage.setItem('just_joined_team', data.team_name);
        }
        currentProfile = null;
        if (location.hash.startsWith('#invite?')) location.hash = '#dashboard';
    }

    currentProfile = await getCurrentProfile(session.user.id);

    mainNav.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');

    const target = hash.replace('#', '').split('?')[0] || 'dashboard';
    document.querySelectorAll('.nav-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.route === target);
    });

    if (target === 'board') return renderBoard(appEl, currentProfile, toast);
    if (target === 'finances') return renderFinances(appEl, currentProfile, toast);
    if (target === 'stats') return renderStats(appEl, currentProfile);
    if (target === 'admin') return renderAdmin(appEl, currentProfile, toast, route);
    return renderDashboard(appEl, currentProfile, toast);
}

document.querySelectorAll('.nav-pill').forEach((btn) => {
    btn.onclick = () => { location.hash = `#${btn.dataset.route}`; };
});
document.getElementById('brand-home').onclick = () => { location.hash = '#dashboard'; };
logoutBtn.onclick = async () => {
    await supabase.auth.signOut();
    currentProfile = null;
    location.hash = '';
    route();
};

window.addEventListener('hashchange', route);
updateOnlineIndicator();
route();