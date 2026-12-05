import { bindPostActions, postCard } from '../components/post.js';
import { api } from '../lib/api.js';
import { $, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { LEVELS, avatar, errorAlert, formatDate, withBusy } from '../lib/ui.js';

export async function profileView(main, { params, me }) {
  const id = Number(params[0]);
  mount(main, html`<div class="container page"><div class="detail-layout"><div class="skeleton"></div></div></div>`);
  let data;
  try {
    data = await api(`/users/${id}`);
  } catch (err) {
    mount(main, html`<div class="container page"><div class="detail-layout"><div class="card empty"><h1>Perfil no disponible</h1><p class="muted">${err.message}</p><a class="btn btn-primary" href="#/">Ir al foro</a></div></div></div>`);
    return;
  }
  const u = data.user;
  const isSelf = u.id === me.id;
  document.title = `${u.name} · Jóvenes Atiempo`;

  mount(
    main,
    html`<div class="container page">
      <div class="detail-layout">
        <section class="card profile-card" aria-labelledby="profile-name">
          <div class="profile-cover"></div>
          <div class="profile-main">
            <div class="profile-row">
              ${avatar(u, 'lg', { link: false })}
              ${isSelf ? html`<a class="btn btn-outline btn-sm" href="#/perfil">${icon('edit')}Editar perfil</a>` : ''}
            </div>
            <h1 class="profile-name" id="profile-name">${u.name}</h1>
            <div class="profile-meta">
              ${u.role === 'admin' ? html`<span class="badge badge-team">Equipo JAT</span>` : ''}
              ${u.suspended ? html`<span class="badge badge-danger">Cuenta suspendida</span>` : ''}
              ${u.school ? html`<span>${icon('school')}${u.school}${u.level !== 'equipo' ? ` · ${LEVELS[u.level]}` : ''}</span>` : ''}
              ${u.city ? html`<span>${icon('pin')}${u.city}</span>` : ''}
              <span>${icon('calendar')}Desde ${formatDate(u.createdAt)}</span>
            </div>
            ${u.bio ? html`<p class="profile-bio">${u.bio}</p>` : isSelf ? html`<p class="profile-bio muted">Agrega una descripción para que otros sepan qué te mueve. <a href="#/perfil">Editar perfil</a></p>` : ''}
            <div class="stats">
              <div class="stat"><strong>${data.stats.posts}</strong><span>publicaciones</span></div>
              <div class="stat"><strong>${data.stats.reactions}</strong><span>personas inspiradas</span></div>
            </div>
          </div>
        </section>
        <h2>${isSelf ? 'Tus publicaciones' : 'Publicaciones'}</h2>
        <div class="feed-list" id="user-posts"></div>
        <div class="load-more" id="load-more"></div>
      </div>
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
        html`<div class="card empty"><img src="/brand/jat-isotipo.svg" alt=""><h2>${isSelf ? 'Aún no publicas nada' : 'Sin publicaciones todavía'}</h2>
        ${isSelf ? html`<a class="btn btn-primary" href="#/publicar">${icon('plus')}Crear mi primera publicación</a>` : ''}</div>`,
      );
    else mount(list, cards);
    mount(more, nextCursor ? html`<button class="btn btn-outline" type="button">Ver más</button>` : '');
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
