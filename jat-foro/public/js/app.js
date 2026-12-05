import { api, setUnauthorizedHandler } from './lib/api.js';
import { $, html, mount } from './lib/html.js';
import { icon } from './lib/icons.js';
import { avatar, closeDialog, toast } from './lib/ui.js';
import { adminView } from './views/admin.js';
import { composeView } from './views/compose.js';
import { feedView } from './views/feed.js';
import { landingView } from './views/landing.js';
import { postView } from './views/post.js';
import { profileView } from './views/profile.js';
import { settingsView } from './views/settings.js';

const state = { me: null, view: null, path: null };
const main = $('#main');
const topbar = $('#topbar');
const bottomnav = $('#bottomnav');

// [patrón, vista, acceso]  acceso: 'user' | 'guest' | 'admin'
const ROUTES = [
  [/^\/$/, 'feed', 'user'],
  [/^\/entrar$/, 'login', 'guest'],
  [/^\/registro(?:\/([^/]+))?$/, 'register', 'guest'],
  [/^\/publicar$/, 'compose', 'user'],
  [/^\/p\/(\d+)$/, 'post', 'user'],
  [/^\/u\/(\d+)$/, 'profile', 'user'],
  [/^\/perfil$/, 'settings', 'user'],
  [/^\/admin(?:\/(codigos|usuarios|reportes))?$/, 'admin', 'admin'],
];

function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = h.split('?');
  return { path: path || '/', query: new URLSearchParams(qs) };
}

export function navigate(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

function setMe(user) {
  state.me = user;
  renderChrome();
}

async function logout() {
  try {
    await api('/auth/logout', { method: 'POST' });
  } catch {
    /* sin conexión: igual se limpia la sesión local */
  }
  state.me = null;
  sessionStorage.removeItem('jat:lastFeed');
  navigate('#/entrar');
  toast('Cerraste sesión. ¡Hasta pronto!');
}

function onAuth(user, { welcome = false } = {}) {
  state.me = user;
  const next = sessionStorage.getItem('jat:next');
  sessionStorage.removeItem('jat:next');
  navigate(next && next !== '#/entrar' ? next : '#/');
  toast(welcome ? `¡Te damos la bienvenida, ${user.name.split(' ')[0]}! Ya eres parte del foro.` : `Hola, ${user.name.split(' ')[0]}.`);
}

function renderChrome() {
  const me = state.me;
  const { path } = parseHash();
  const isLanding = !me;
  topbar.hidden = isLanding;
  bottomnav.hidden = isLanding;
  document.body.classList.toggle('has-bottomnav', !isLanding);
  if (isLanding) return;
  const cur = (test) => (test ? 'page' : 'false');
  mount(
    topbar,
    html`<div class="container topbar-inner">
      <a class="brand-link" href="#/" aria-label="Jóvenes Atiempo, ir al inicio"><img src="/brand/jat-logo.svg" alt="Jóvenes Atiempo" width="240" height="34"></a>
      <nav class="topnav" aria-label="Principal">
        <a href="#/" aria-current="${cur(path === '/')}">${icon('home')}Inicio</a>
        ${me.role === 'admin' ? html`<a href="#/admin" aria-current="${cur(path.startsWith('/admin'))}">${icon('shield')}Panel</a>` : ''}
      </nav>
      <div class="topbar-actions">
        <a class="btn btn-primary btn-sm btn-publish" href="#/publicar">${icon('plus')}Publicar</a>
        <details class="menu" id="user-menu">
          <summary aria-label="Menú de tu cuenta">${avatar(me, 'sm', { link: false })}</summary>
          <div class="menu-panel">
            <div class="menu-head"><strong>${me.name}</strong><span class="muted">${me.email}</span></div>
            <a href="#/u/${me.id}">${icon('user')}Mi perfil</a>
            <a href="#/perfil">${icon('edit')}Editar perfil</a>
            ${me.role === 'admin' ? html`<a href="#/admin">${icon('shield')}Panel del equipo</a>` : ''}
            <hr>
            <button type="button" data-logout>${icon('logout')}Cerrar sesión</button>
          </div>
        </details>
      </div>
    </div>`,
  );
  mount(
    bottomnav,
    html`<a href="#/" aria-current="${cur(path === '/')}">${icon('home')}Inicio</a>
      <a class="bn-publish" href="#/publicar" aria-current="${cur(path === '/publicar')}">${icon('plus')}Publicar</a>
      <a href="#/u/${me.id}" aria-current="${cur(path === `/u/${me.id}` || path === '/perfil')}">${icon('user')}Perfil</a>
      ${me.role === 'admin' ? html`<a href="#/admin" aria-current="${cur(path.startsWith('/admin'))}">${icon('shield')}Panel</a>` : ''}`,
  );
}

async function route() {
  closeDialog();
  $$details().forEach((d) => d.removeAttribute('open'));
  const { path, query } = parseHash();
  const match = ROUTES.map(([re, name, access]) => ({ m: path.match(re), name, access })).find((r) => r.m);
  if (!match) return navigate('#/');
  const { m, name, access } = match;
  const me = state.me;

  if (access !== 'guest' && !me) {
    sessionStorage.setItem('jat:next', location.hash || '#/');
    return navigate('#/entrar');
  }
  if (access === 'guest' && me) return navigate('#/');
  if (access === 'admin' && me.role !== 'admin') {
    toast('Esa sección es solo para el equipo de Jóvenes Atiempo.', { type: 'error' });
    return navigate('#/');
  }

  // Mismo feed con otro filtro: actualizar sin re-dibujar toda la pantalla.
  if (name === 'feed') sessionStorage.setItem('jat:lastFeed', location.hash || '#/');
  if (state.path === path && state.view?.update) {
    renderChrome();
    return state.view.update(query);
  }

  const samePage = state.path === path;
  state.path = path;
  state.view = null;
  renderChrome();
  const ctx = { params: m.slice(1), query, me, navigate, setMe, logout, onAuth };
  const views = {
    feed: () => feedView(main, ctx),
    login: () => landingView(main, { mode: 'login', onAuth }),
    register: () => landingView(main, { mode: 'register', code: m[1] ? decodeURIComponent(m[1]) : '', onAuth }),
    compose: () => composeView(main, ctx),
    post: () => postView(main, ctx),
    profile: () => profileView(main, ctx),
    settings: () => settingsView(main, ctx),
    admin: () => adminView(main, ctx),
  };
  if (!samePage) window.scrollTo(0, 0);
  const view = await views[name]();
  if (state.path === path) state.view = view || null;
  if (!samePage) main.focus({ preventScroll: true });
}

const $$details = () => [...document.querySelectorAll('details.menu[open]')];

// Cierra menús al hacer clic fuera o con Escape.
document.addEventListener('click', (e) => {
  for (const d of $$details()) if (!d.contains(e.target)) d.removeAttribute('open');
  if (e.target.closest('[data-logout]')) logout();
  if (e.target.closest('.menu-panel a')) e.target.closest('details')?.removeAttribute('open');
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const d of $$details()) {
    d.removeAttribute('open');
    d.querySelector('summary')?.focus();
  }
});

setUnauthorizedHandler(() => {
  if (!state.me) return;
  state.me = null;
  toast('Tu sesión terminó. Vuelve a entrar.', { type: 'error' });
  sessionStorage.setItem('jat:next', location.hash || '#/');
  navigate('#/entrar');
});

window.addEventListener('hashchange', route);

// El enlace "Saltar al contenido" no debe cambiar la ruta.
$('#skip').addEventListener('click', (e) => {
  e.preventDefault();
  main.focus();
});

(async function boot() {
  try {
    const { user } = await api('/me');
    state.me = user;
  } catch {
    state.me = null;
  }
  route();
})();
