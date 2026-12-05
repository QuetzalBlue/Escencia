import { bindPostActions, postCard } from '../components/post.js';
import { api } from '../lib/api.js';
import { $, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { avatar, confirmDialog, errorAlert, reportDialog, timeAgo, toast, withBusy } from '../lib/ui.js';

function commentItem(c, me) {
  const own = c.author.id === me.id;
  return html`<li class="comment" data-comment="${c.id}">
    ${avatar(c.author, 'sm')}
    <div class="comment-body">
      <div class="comment-head">
        <a href="#/u/${c.author.id}">${c.author.name}</a>
        ${c.author.role === 'admin' ? html`<span class="badge badge-team">Equipo JAT</span>` : ''}
        <time class="muted" datetime="${c.createdAt}">${timeAgo(c.createdAt)}</time>
        ${c.status === 'hidden' ? html`<span class="badge badge-danger">Oculto</span>` : ''}
      </div>
      <p>${c.body}</p>
    </div>
    <details class="menu">
      <summary class="btn btn-ghost btn-icon btn-sm" aria-label="Opciones del comentario">${icon('dots')}</summary>
      <div class="menu-panel">
        ${own ? '' : html`<button type="button" data-c-action="report">${icon('flag')}Reportar comentario</button>`}
        ${c.canDelete ? html`<button type="button" class="danger" data-c-action="delete">${icon('trash')}Eliminar comentario</button>` : ''}
      </div>
    </details>
  </li>`;
}

export async function postView(main, { params, me, navigate }) {
  const id = params[0];
  mount(main, html`<div class="container page"><div class="detail-layout"><div class="skeleton"></div></div></div>`);
  let data;
  try {
    data = await api(`/posts/${id}`);
  } catch (err) {
    mount(
      main,
      html`<div class="container page"><div class="detail-layout">
        <a class="back-link" href="#/">${icon('arrowLeft')}Volver al foro</a>
        <div class="card empty"><img src="/brand/jat-isotipo.svg" alt=""><h1>${err.status === 404 ? 'Publicación no disponible' : 'No pudimos cargarla'}</h1><p class="muted">${err.message}</p><a class="btn btn-primary" href="#/">Ir al foro</a></div>
      </div></div>`,
    );
    return;
  }
  const { post } = data;
  let comments = data.comments;
  document.title = `${post.title} · Jóvenes Atiempo`;

  mount(
    main,
    html`<div class="container page">
      <div class="detail-layout">
        <a class="back-link" href="${sessionStorage.getItem('jat:lastFeed') || '#/'}">${icon('arrowLeft')}Volver al foro</a>
        <div id="post-holder">${postCard(post, me, { detail: true })}</div>
        <section class="card card-pad comments" aria-labelledby="comments-title">
          <h2 id="comments-title">Comentarios <span class="muted" id="comments-count">(${comments.length})</span></h2>
          <ul class="list-reset" id="comment-list">${comments.map((c) => commentItem(c, me))}</ul>
          ${comments.length ? '' : html`<p class="muted" id="no-comments">Sé la primera persona en comentar. Una palabra de ánimo también cuenta.</p>`}
          ${post.status === 'visible'
            ? html`<form class="comment-form" id="comment-form" novalidate>
                ${avatar(me, 'sm', { link: false })}
                <div class="comment-form-fields">
                  <label class="sr-only" for="comment-input">Escribe un comentario</label>
                  <textarea class="textarea" id="comment-input" name="body" rows="2" maxlength="2000" placeholder="Escribe un comentario…" required></textarea>
                  <div id="comment-error"></div>
                  <button class="btn btn-primary btn-sm" type="submit">Comentar</button>
                </div>
              </form>`
            : ''}
        </section>
      </div>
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
    btn.closest('details')?.removeAttribute('open');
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
