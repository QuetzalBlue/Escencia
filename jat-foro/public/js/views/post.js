import { bindPostActions, postCard } from '../components/post.js';
import { api } from '../lib/api.js';
import { $, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { avatar, confirmDialog, errorAlert, reportDialog, timeAgo, toast, withBusy } from '../lib/ui.js';

function commentItem(c, me) {
  const own = c.author.id === me.id;
  const canReport = !own;
  return html`<li class="comment d-flex gap-3 py-3" data-comment="${c.id}">
    ${avatar(c.author, 'sm')}
    <div class="comment-body flex-grow-1 min-w-0">
      <div class="comment-head">
        <a href="#/u/${c.author.id}">${c.author.name}</a>
        ${c.author.role === 'admin' ? html`<span class="badge rounded-pill badge-team">Equipo JAT</span>` : ''}
        <time class="text-body-secondary" datetime="${c.createdAt}">${timeAgo(c.createdAt)}</time>
        ${c.status === 'hidden' ? html`<span class="badge rounded-pill text-bg-danger">Oculto</span>` : ''}
      </div>
      <p>${c.body}</p>
    </div>
    ${canReport || c.canDelete
      ? html`<div class="dropdown">
          <button type="button" class="btn btn-more btn-sm" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Opciones del comentario">${icon('dots')}</button>
          <ul class="dropdown-menu dropdown-menu-end shadow">
            ${canReport ? html`<li><button type="button" class="dropdown-item" data-c-action="report">${icon('flag')}Reportar comentario</button></li>` : ''}
            ${c.canDelete ? html`<li><button type="button" class="dropdown-item text-danger" data-c-action="delete">${icon('trash')}Eliminar comentario</button></li>` : ''}
          </ul>
        </div>`
      : ''}
  </li>`;
}

const notFound = (title, message) => html`<div class="container page"><div class="row justify-content-center"><div class="col-lg-8">
  <a class="back-link" href="#/">${icon('arrowLeft')}Volver al foro</a>
  <div class="card shadow-sm text-center"><div class="card-body py-5">
    <img src="/brand/jat-isotipo.svg" alt="" width="110" class="mb-3 opacity-75">
    <h1 class="h4">${title}</h1><p class="text-body-secondary">${message}</p><a class="btn btn-primary" href="#/">Ir al foro</a>
  </div></div>
</div></div></div>`;

export async function postView(main, { params, me, navigate }) {
  const id = params[0];
  mount(main, html`<div class="container page"><div class="row justify-content-center"><div class="col-lg-8"><div class="skeleton"></div></div></div></div>`);
  let data;
  try {
    data = await api(`/posts/${id}`);
  } catch (err) {
    mount(main, notFound(err.status === 404 ? 'Publicación no disponible' : 'No pudimos cargarla', err.message));
    return;
  }
  const { post } = data;
  let comments = data.comments;
  document.title = `${post.title} · Jóvenes Atiempo`;

  mount(
    main,
    html`<div class="container page">
      <div class="row justify-content-center"><div class="col-lg-8">
        <a class="back-link" href="${sessionStorage.getItem('jat:lastFeed') || '#/'}">${icon('arrowLeft')}Volver al foro</a>
        <div id="post-holder" class="mb-4">${postCard(post, me, { detail: true })}</div>
        <section class="card shadow-sm" aria-labelledby="comments-title"><div class="card-body p-md-4">
          <h2 class="h5" id="comments-title">Comentarios <span class="text-body-secondary fw-normal" id="comments-count">(${comments.length})</span></h2>
          <ul class="list-unstyled comment-list mb-0" id="comment-list">${comments.map((c) => commentItem(c, me))}</ul>
          ${comments.length ? '' : html`<p class="text-body-secondary" id="no-comments">Sé la primera persona en comentar. Una palabra de ánimo también cuenta.</p>`}
          ${post.status === 'visible'
            ? html`<form class="d-flex gap-3 pt-3 border-top" id="comment-form" novalidate>
                ${avatar(me, 'sm', { link: false })}
                <div class="flex-grow-1">
                  <label class="visually-hidden" for="comment-input">Escribe un comentario</label>
                  <textarea class="form-control mb-2" id="comment-input" name="body" rows="2" maxlength="2000" placeholder="Escribe un comentario…" required></textarea>
                  <div id="comment-error"></div>
                  <div class="d-flex justify-content-between align-items-center gap-2">
                    <span class="form-text m-0 d-none d-md-inline">Ctrl + Enter para enviar</span>
                    <button class="btn btn-primary btn-sm ms-auto" type="submit">Comentar</button>
                  </div>
                </div>
              </form>`
            : ''}
        </div></section>
      </div></div>
    </div>`,
  );

  bindPostActions($('#post-holder', main), me, { onDeleted: () => navigate('#/') });

  const list = $('#comment-list', main);
  const updateCount = () => {
    $('#comments-count', main).textContent = `(${comments.length})`;
    const count = main.querySelector('.comment-count');
    if (count) count.textContent = comments.length;
  };

  list.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-c-action]');
    if (!btn) return;
    const li = btn.closest('[data-comment]');
    const cid = Number(li.dataset.comment);
    try {
      if (btn.dataset.cAction === 'report') {
        const reason = await reportDialog('este comentario');
        if (!reason) return;
        await api('/reports', { method: 'POST', body: { commentId: cid, reason } });
        toast('Gracias. El equipo revisará tu reporte.');
      } else if (btn.dataset.cAction === 'delete') {
        if (!(await confirmDialog({ title: '¿Eliminar este comentario?', confirm: 'Eliminar', danger: true }))) return;
        await api(`/comments/${cid}`, { method: 'DELETE' });
        comments = comments.filter((c) => c.id !== cid);
        li.remove();
        updateCount();
        toast('Comentario eliminado.');
      }
    } catch (err) {
      toast(err.message, { type: 'error' });
    }
  });

  const form = $('#comment-form', main);
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#comment-error', main);
    mount(err, '');
    const body = form.elements.body.value.trim();
    if (!body) {
      form.elements.body.focus();
      return;
    }
    try {
      const { comment } = await withBusy(form.querySelector('[type=submit]'), 'Enviando…', () =>
        api(`/posts/${id}/comments`, { method: 'POST', body: { body } }),
      );
      comments.push(comment);
      list.insertAdjacentHTML('beforeend', commentItem(comment, me).toString());
      $('#no-comments', main)?.remove();
      form.reset();
      updateCount();
    } catch (ex) {
      mount(err, errorAlert(ex.message));
    }
  });
  form?.elements.body.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.querySelector('[type=submit]').click();
  });
}
