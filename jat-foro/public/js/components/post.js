import { api } from '../lib/api.js';
import { html, raw } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { avatar, catBadge, confirmDialog, copyText, lightbox, reportDialog, timeAgo, toast, userMeta } from '../lib/ui.js';

export function imagesGrid(images, { title, large = false, postId } = {}) {
  if (!images?.length) return '';
  const n = Math.min(images.length, 4);
  return html`<div class="images n${n}">
    ${images.slice(0, 4).map((img, i) => {
      const alt = `Imagen ${i + 1} de ${images.length}: ${title}`;
      const ratio = n === 1 ? raw(` width="${img.width}" height="${img.height}"`) : '';
      const pic = html`<img src="${large ? img.url : img.small}" alt="${alt}" loading="lazy" decoding="async"${ratio}>`;
      return large
        ? html`<button type="button" data-action="zoom" data-src="${img.url}" data-alt="${alt}" aria-label="Ampliar imagen ${i + 1}">${pic}</button>`
        : html`<a href="#/p/${postId}" tabindex="-1" aria-hidden="true">${pic}</a>`;
    })}
  </div>`;
}

function moreMenu(post, me) {
  const own = post.author.id === me.id;
  return html`<details class="menu">
    <summary class="btn btn-ghost btn-icon btn-sm" aria-label="Más opciones">${icon('dots')}</summary>
    <div class="menu-panel">
      <button type="button" data-action="share">${icon('link')}Copiar enlace</button>
      ${own ? '' : html`<button type="button" data-action="report">${icon('flag')}Reportar</button>`}
      ${me.role === 'admin' && !own
        ? html`<button type="button" data-action="toggle-hidden" data-status="${post.status}">${icon(post.status === 'hidden' ? 'eye' : 'eyeOff')}${post.status === 'hidden' ? 'Volver a mostrar' : 'Ocultar (moderación)'}</button>`
        : ''}
      ${post.canDelete ? html`<hr><button type="button" class="danger" data-action="delete">${icon('trash')}Eliminar publicación</button>` : ''}
    </div>
  </details>`;
}

/** Tarjeta para el feed (resumen) o para el detalle (completa). */
export function postCard(post, me, { detail = false } = {}) {
  const a = post.author;
  const Title = detail ? 'h1' : 'h2';
  return html`<article class="${detail ? 'card post-detail' : 'post-card'}" data-post="${post.id}" aria-labelledby="t-${post.id}">
    ${post.status === 'hidden' ? html`<div class="status-banner">${icon('eyeOff')}Oculta por moderación: solo la ven su autor y el equipo.</div>` : ''}
    <header class="post-head">
      ${avatar(a)}
      <div class="post-author">
        <a href="#/u/${a.id}">${a.name}</a>${a.role === 'admin' ? html` <span class="badge badge-team">Equipo JAT</span>` : ''}
        <div class="post-meta">${userMeta(a)} · <time datetime="${post.createdAt}">${timeAgo(post.createdAt)}</time></div>
      </div>
      ${catBadge(post.category)}
    </header>
    <${raw(Title)} class="post-title" id="t-${post.id}">${detail ? post.title : html`<a href="#/p/${post.id}">${post.title}</a>`}</${raw(Title)}>
    ${post.community ? html`<div class="post-place">${icon('pin')}${post.community}</div>` : ''}
    <p class="post-body">${post.body}</p>
    ${detail && post.link
      ? html`<a class="btn btn-secondary btn-sm post-link" href="${post.link}" target="_blank" rel="noopener noreferrer nofollow">${icon('external')}Visitar enlace<span class="sr-only"> (abre en otra pestaña)</span></a>`
      : ''}
    ${imagesGrid(post.images, { title: post.title, large: detail, postId: post.id })}
    <footer class="post-actions">
      <button type="button" class="action" data-action="react" aria-pressed="${String(post.reacted)}" aria-label="Me inspira (${post.reactions})">
        ${icon('spark')}<span class="react-count" aria-hidden="true">${post.reactions}</span><span aria-hidden="true">Me inspira</span>
      </button>
      ${detail
        ? html`<button type="button" class="action" data-action="comment">${icon('message')}<span class="comment-count">${post.comments}</span><span class="sr-only"> comentarios, escribir uno</span></button>`
        : html`<a class="action" href="#/p/${post.id}" aria-label="${post.comments} comentarios">${icon('message')}${post.comments}</a>`}
      <span class="spacer"></span>
      ${moreMenu(post, me)}
    </footer>
  </article>`;
}

/** Acciones de las tarjetas (delegación de eventos). */
export function bindPostActions(root, me, { onDeleted } = {}) {
  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || !root.contains(btn)) return;
    const card = btn.closest('[data-post]');
    const id = card?.dataset.post;
    const action = btn.dataset.action;
    const closeMenu = () => btn.closest('details')?.removeAttribute('open');
    try {
      if (action === 'react') {
        const r = await api(`/posts/${id}/reactions`, { method: 'POST' });
        btn.setAttribute('aria-pressed', String(r.reacted));
        btn.setAttribute('aria-label', `Me inspira (${r.reactions})`);
        btn.querySelector('.react-count').textContent = r.reactions;
        btn.classList.remove('pop');
        if (r.reacted) requestAnimationFrame(() => btn.classList.add('pop'));
      } else if (action === 'share') {
        closeMenu();
        await copyText(`${location.origin}/#/p/${id}`);
        toast('Enlace copiado. Solo lo pueden abrir miembros del foro.');
      } else if (action === 'report') {
        closeMenu();
        const reason = await reportDialog('esta publicación');
        if (!reason) return;
        await api('/reports', { method: 'POST', body: { postId: Number(id), reason } });
        toast('Gracias. El equipo revisará tu reporte.');
      } else if (action === 'toggle-hidden') {
        closeMenu();
        const status = btn.dataset.status === 'hidden' ? 'visible' : 'hidden';
        await api(`/admin/posts/${id}`, { method: 'PATCH', body: { status } });
        toast(status === 'hidden' ? 'Publicación oculta.' : 'Publicación visible de nuevo.');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      } else if (action === 'delete') {
        closeMenu();
        const ok = await confirmDialog({
          title: '¿Eliminar esta publicación?',
          message: 'Se borrarán también sus fotos y comentarios. Esta acción no se puede deshacer.',
          confirm: 'Eliminar',
          danger: true,
        });
        if (!ok) return;
        await api(`/posts/${id}`, { method: 'DELETE' });
        toast('Publicación eliminada.');
        if (onDeleted) onDeleted(id, card);
        else card.remove();
      } else if (action === 'comment') {
        const input = document.getElementById('comment-input');
        input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input?.focus({ preventScroll: true });
      } else if (action === 'zoom') {
        lightbox(btn.dataset.src, btn.dataset.alt);
      }
    } catch (err) {
      toast(err.message, { type: 'error' });
    }
  });
}
