import { bindPostActions, postCard } from '../components/post.js';
import { api } from '../lib/api.js';
import { $, $$, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { CATEGORIES, avatar, errorAlert, rulesDialog, userMeta, withBusy } from '../lib/ui.js';

const feedHash = (cat, q) => {
  const p = new URLSearchParams();
  if (cat) p.set('cat', cat);
  if (q) p.set('q', q);
  const s = p.toString();
  return `#/${s ? `?${s}` : ''}`;
};

export function feedView(main, { query, me }) {
  document.title = 'Foro · Jóvenes Atiempo';
  let cat = query.get('cat') || '';
  let q = query.get('q') || '';
  let cursor = null;
  let seq = 0;
  const firstName = me.name.split(' ')[0];

  mount(
    main,
    html`<div class="container page">
      <div class="row g-4">
        <div class="col-lg-8">
          <section class="card feed-hero rounded-4 mb-4" aria-labelledby="feed-title">
            <div class="card-body p-4 p-md-5">
              <h1 id="feed-title">Hola, ${firstName}. ¿Qué <em>impacto</em> generaste hoy?</h1>
              <p>Comparte tus proyectos, emprendimientos y voluntariados, o publica una vacante para que otros jóvenes se sumen.</p>
              <a class="btn btn-info" href="#/publicar">${icon('plus')}Crear publicación</a>
            </div>
          </section>
          <nav class="filters mb-3" aria-label="Filtrar por tema" id="filters">
            <a class="btn chip rounded-pill" href="${feedHash('', q)}" data-cat="">${icon('grid')}Todos</a>
            ${CATEGORIES.map(
              (c) => html`<a class="btn chip rounded-pill" href="${feedHash(c.id, q)}" data-cat="${c.id}">${icon(c.id)}${c.label}<span class="count" data-count="${c.id}"></span></a>`,
            )}
          </nav>
          <form class="input-group search-box mb-4" role="search" id="search-form">
            <span class="input-group-text">${icon('search')}</span>
            <label class="visually-hidden" for="search-input">Buscar publicaciones</label>
            <input class="form-control" id="search-input" type="search" name="q" placeholder="Buscar por tema, escuela o persona" value="${q}" autocomplete="off">
          </form>
          <div id="results-status" class="visually-hidden" role="status"></div>
          <div class="d-grid gap-4" id="feed-list" aria-busy="true">
            <div class="skeleton"></div><div class="skeleton"></div>
          </div>
          <div class="text-center mt-4" id="load-more"></div>
        </div>
        <aside class="col-lg-4" aria-label="Información">
          <div class="sidebar">
            <div class="card shadow-sm"><div class="card-body">
              <div class="d-flex align-items-center gap-3 mb-3">${avatar(me)}<div class="post-author"><a href="#/u/${me.id}">${me.name}</a><div class="post-meta">${userMeta(me)}</div></div></div>
              <a class="btn btn-primary w-100" href="#/publicar">${icon('plus')}Publicar</a>
            </div></div>
            <div class="card shadow-sm"><div class="card-body">
              <h2 class="h6">Sobre este foro</h2>
              <p class="small text-body-secondary">Es una comunidad cerrada de Jóvenes Atiempo: solo entran estudiantes con código de invitación, así que lo que compartes se queda aquí.</p>
              <button type="button" class="btn btn-outline-secondary btn-sm" id="rules-btn">Ver normas de la comunidad</button>
            </div></div>
            ${me.role === 'admin'
              ? html`<div class="card shadow-sm border-0 text-bg-dark"><div class="card-body">
                  <h2 class="h6 text-white">Equipo JAT</h2>
                  <p class="small text-inverse-muted">Administra códigos de acceso, usuarios y reportes.</p>
                  <a class="btn btn-info btn-sm" href="#/admin">${icon('shield')}Ir al panel</a>
                </div></div>`
              : ''}
          </div>
        </aside>
      </div>
    </div>`,
  );

  const list = $('#feed-list', main);
  const more = $('#load-more', main);
  const input = $('#search-input', main);
  $('#rules-btn', main).addEventListener('click', rulesDialog);

  bindPostActions(list, me, {
    onDeleted: (_id, card) => {
      card.remove();
      if (!list.querySelector('[data-post]')) renderEmpty();
    },
  });

  function syncChips() {
    for (const chip of $$('.chip', main)) {
      chip.setAttribute('aria-current', String(chip.dataset.cat === cat));
      chip.setAttribute('href', feedHash(chip.dataset.cat, q));
    }
  }

  function renderEmpty() {
    const filtered = cat || q;
    mount(
      list,
      html`<div class="card shadow-sm text-center"><div class="card-body py-5">
        <img src="/brand/jat-isotipo.svg" alt="" width="110" class="mb-3 opacity-75">
        <h2 class="h5">${filtered ? 'No encontramos publicaciones con ese filtro' : 'Aún no hay publicaciones'}</h2>
        <p class="text-body-secondary">${filtered ? 'Prueba con otro tema o con otras palabras.' : 'Sé la primera persona en compartir el impacto que generas.'}</p>
        ${filtered ? html`<a class="btn btn-outline-secondary" href="#/">Ver todas</a>` : html`<a class="btn btn-primary" href="#/publicar">${icon('plus')}Crear publicación</a>`}
      </div></div>`,
    );
  }

  async function load({ append = false } = {}) {
    const my = ++seq;
    const params = new URLSearchParams();
    if (cat) params.set('category', cat);
    if (q) params.set('q', q);
    if (append && cursor) params.set('before', cursor);
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await api(`/posts?${params}`);
      if (my !== seq) return; // llegó otra búsqueda más reciente
      cursor = data.nextCursor;
      if (data.counts) {
        for (const [k, n] of Object.entries(data.counts)) {
          const el = main.querySelector(`[data-count="${k}"]`);
          if (el) el.textContent = n || '';
        }
      }
      const cards = data.posts.map((p) => postCard(p, me));
      if (append) list.insertAdjacentHTML('beforeend', html`${cards}`.toString());
      else if (!cards.length) renderEmpty();
      else mount(list, cards);
      $('#results-status', main).textContent = append ? '' : `${data.posts.length}${cursor ? ' o más' : ''} publicaciones`;
      mount(more, cursor ? html`<button class="btn btn-outline-secondary" type="button" id="more-btn">Ver más publicaciones</button>` : '');
      $('#more-btn', more)?.addEventListener('click', (e) => withBusy(e.currentTarget, 'Cargando…', () => load({ append: true })));
    } catch (err) {
      if (my === seq) mount(list, errorAlert(err.message));
    } finally {
      if (my === seq) list.setAttribute('aria-busy', 'false');
    }
  }

  // Búsqueda en vivo (sin recargar la vista ni perder el foco).
  let timer;
  const applySearch = () => {
    const next = input.value.trim();
    if (next === q) return;
    q = next;
    history.replaceState(null, '', feedHash(cat, q));
    syncChips();
    load();
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(applySearch, 350);
  });
  $('#search-form', main).addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(timer);
    applySearch();
  });

  syncChips();
  load();

  // Cuando cambia solo el filtro (clic en un chip o atrás/adelante), se actualiza en el lugar.
  return {
    update(nextQuery) {
      cat = nextQuery.get('cat') || '';
      q = nextQuery.get('q') || '';
      if (input.value.trim() !== q) input.value = q;
      syncChips();
      load();
    },
  };
}
