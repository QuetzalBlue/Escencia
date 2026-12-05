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
  const isAdmin = me.role === 'admin';
  mount(
    topbar,
    html`<div class="container gap-2">
      <a class="navbar-brand me-auto me-md-4 py-0 d-flex align-items-center" href="#/" aria-label="Jóvenes Atiempo, ir al inicio"><img src="/brand/jat-logo.svg" alt="Jóvenes Atiempo" width="226" height="32"></a>
      <ul class="navbar-nav me-auto d-none d-md-flex gap-1" aria-label="Principal">
        <li class="nav-item"><a class="nav-link" href="#/" aria-current="${cur(path === '/')}">${icon('home')}Inicio</a></li>
        ${isAdmin ? html`<li class="nav-item"><a class="nav-link" href="#/admin" aria-current="${cur(path.startsWith('/admin'))}">${icon('shield')}Panel</a></li>` : ''}
      </ul>
      <a class="btn btn-primary btn-sm d-none d-md-inline-flex" href="#/publicar">${icon('plus')}Publicar</a>
      <div class="dropdown">
        <button class="user-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Menú de tu cuenta">${avatar(me, '', { link: false })}</button>
        <ul class="dropdown-menu dropdown-menu-end shadow">
          <li class="dropdown-header-user"><strong class="d-block text-body">${me.name}</strong><span class="small text-body-secondary">${me.email}</span></li>
          <li><hr class="dropdown-divider mt-0"></li>
          <li><a class="dropdown-item" href="#/u/${me.id}">${icon('user')}Mi perfil</a></li>
          <li><a class="dropdown-item" href="#/perfil">${icon('edit')}Editar perfil</a></li>
          ${isAdmin ? html`<li><a class="dropdown-item" href="#/admin">${icon('shield')}Panel del equipo</a></li>` : ''}
          <li><hr class="dropdown-divider"></li>
          <li><button type="button" class="dropdown-item" data-logout>${icon('logout')}Cerrar sesión</button></li>
        </ul>
      </div>
    </div>`,
  );
  mount(
    bottomnav,
    html`<a href="#/" aria-current="${cur(path === '/')}">${icon('home')}Inicio</a>
      <a class="bn-publish" href="#/publicar" aria-current="${cur(path === '/publicar')}">${icon('plus')}Publicar</a>
      <a href="#/u/${me.id}" aria-current="${cur(path === `/u/${me.id}` || path === '/perfil')}">${icon('user')}Perfil</a>
      ${isAdmin ? html`<a href="#/admin" aria-current="${cur(path.startsWith('/admin'))}">${icon('shield')}Panel</a>` : ''}`,
  );
}

async function route() {
  closeDialog();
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

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-logout]')) logout();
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
