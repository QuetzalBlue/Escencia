import { bindPostActions, postCard } from '../components/post.js';
import { api } from '../lib/api.js';
import { $, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { LEVELS, avatar, errorAlert, formatDate, withBusy } from '../lib/ui.js';

export async function profileView(main, { params, me }) {
  const id = Number(params[0]);
  mount(main, html`<div class="container page"><div class="row justify-content-center"><div class="col-lg-8"><div class="skeleton"></div></div></div></div>`);
  let data;
  try {
    data = await api(`/users/${id}`);
  } catch (err) {
    mount(main, html`<div class="container page"><div class="row justify-content-center"><div class="col-lg-8"><div class="card shadow-sm text-center"><div class="card-body py-5"><h1 class="h4">Perfil no disponible</h1><p class="text-body-secondary">${err.message}</p><a class="btn btn-primary" href="#/">Ir al foro</a></div></div></div></div></div>`);
    return;
  }
  const u = data.user;
  const isSelf = u.id === me.id;
  document.title = `${u.name} · Jóvenes Atiempo`;

  mount(
    main,
    html`<div class="container page">
      <div class="row justify-content-center"><div class="col-lg-8">
        <section class="card shadow-sm overflow-hidden mb-4" aria-labelledby="profile-name">
          <div class="profile-cover"></div>
          <div class="card-body px-4 pt-0 pb-4">
            <div class="profile-row mb-3">
              ${avatar(u, 'lg', { link: false })}
              ${isSelf ? html`<a class="btn btn-outline-secondary btn-sm" href="#/perfil">${icon('edit')}Editar perfil</a>` : ''}
            </div>
            <h1 class="h3 mb-2" id="profile-name">${u.name}</h1>
            <div class="profile-meta mb-3">
              ${u.role === 'admin' ? html`<span class="badge rounded-pill badge-team">Equipo JAT</span>` : ''}
              ${u.suspended ? html`<span class="badge rounded-pill text-bg-danger">Cuenta suspendida</span>` : ''}
              ${u.school ? html`<span>${icon('school')}${u.school}${u.level !== 'equipo' ? ` · ${LEVELS[u.level]}` : ''}</span>` : ''}
              ${u.city ? html`<span>${icon('pin')}${u.city}</span>` : ''}
              <span>${icon('calendar')}Desde ${formatDate(u.createdAt)}</span>
            </div>
            ${u.bio ? html`<p class="profile-bio">${u.bio}</p>` : isSelf ? html`<p class="profile-bio text-body-secondary">Agrega una descripción para que otros sepan qué te mueve. <a href="#/perfil">Editar perfil</a></p>` : ''}
            <div class="d-flex gap-4 pt-3 border-top">
              <div class="stat"><strong>${data.stats.posts}</strong><span>publicaciones</span></div>
              <div class="stat"><strong>${data.stats.reactions}</strong><span>personas inspiradas</span></div>
            </div>
          </div>
        </section>
        <h2 class="h5 mb-3">${isSelf ? 'Tus publicaciones' : 'Publicaciones'}</h2>
        <div class="d-grid gap-4" id="user-posts"></div>
        <div class="text-center mt-4" id="load-more"></div>
      </div></div>
    </div>`,
  );

  const list = $('#user-posts', main);
  const more = $('#load-more', main);
  bindPostActions(list, me);

  const render = (posts, nextCursor, append) => {
    const cards = posts.map((p) => postCard(p, me));
    if (append) list.insertAdjacentHTML('beforeend', html`${cards}`.toString());
    else if (!cards.length)
      mount(
        list,
        html`<div class="card shadow-sm text-center"><div class="card-body py-5"><img src="/brand/jat-isotipo.svg" alt="" width="110" class="mb-3 opacity-75"><h2 class="h5">${isSelf ? 'Aún no publicas nada' : 'Sin publicaciones todavía'}</h2>
        ${isSelf ? html`<a class="btn btn-primary mt-2" href="#/publicar">${icon('plus')}Crear mi primera publicación</a>` : ''}</div></div>`,
      );
    else mount(list, cards);
    mount(more, nextCursor ? html`<button class="btn btn-outline-secondary" type="button">Ver más</button>` : '');
    more.querySelector('button')?.addEventListener('click', (e) =>
      withBusy(e.currentTarget, 'Cargando…', async () => {
        try {
          const next = await api(`/users/${id}?before=${nextCursor}`);
          render(next.posts, next.nextCursor, true);
        } catch (err) {
          mount(more, errorAlert(err.message));
        }
      }),
    );
  };
  render(data.posts, data.nextCursor, false);
}
