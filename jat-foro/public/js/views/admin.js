import { api } from '../lib/api.js';
import { $, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { LEVELS, confirmDialog, copyText, errorAlert, formatDate, initials, secretDialog, timeAgo, toast, withBusy } from '../lib/ui.js';

const TABS = [
  ['', 'Resumen', 'chart'],
  ['codigos', 'Códigos de acceso', 'key'],
  ['usuarios', 'Estudiantes', 'users'],
  ['reportes', 'Reportes', 'flag'],
];

export async function adminView(main, { params, me }) {
  const tab = params[0] || '';
  document.title = 'Panel del equipo · Jóvenes Atiempo';
  mount(
    main,
    html`<div class="container page">
      <div class="mb-3"><span class="eyebrow eyebrow-dark">Equipo Jóvenes Atiempo</span><h1 class="mb-0">Panel de administración</h1></div>
      <nav class="nav admin-tabs mb-4" aria-label="Secciones del panel">
        ${TABS.map(([slug, label, ic]) => html`<a class="nav-link" href="#/admin${slug ? `/${slug}` : ''}" aria-current="${tab === slug ? 'page' : 'false'}">${icon(ic)}${label}${slug === 'reportes' ? html`<span class="badge rounded-pill text-bg-danger" id="reports-badge" hidden></span>` : ''}</a>`)}
      </nav>
      <div id="admin-content"><div class="skeleton"></div></div>
    </div>`,
  );
  const content = $('#admin-content', main);
  api('/admin/overview')
    .then((o) => {
      const b = $('#reports-badge', main);
      if (b && o.openReports) {
        b.textContent = o.openReports;
        b.hidden = false;
      }
    })
    .catch(() => {});
  try {
    if (tab === 'codigos') await codesTab(content);
    else if (tab === 'usuarios') await usersTab(content, me);
    else if (tab === 'reportes') await reportsTab(content);
    else await overviewTab(content);
  } catch (err) {
    mount(content, errorAlert(err.message));
  }
}

async function overviewTab(el) {
  const o = await api('/admin/overview');
  mount(
    el,
    html`<div class="row row-cols-2 row-cols-md-3 g-3 mb-4 kpis">
      ${[
        [o.users, 'estudiantes activos'],
        [o.posts, 'publicaciones'],
        [o.activeCodes, 'códigos vigentes'],
        [o.openReports, 'reportes por revisar'],
        [o.suspended, 'cuentas suspendidas'],
        [o.hiddenPosts, 'publicaciones ocultas'],
      ].map(([n, label]) => html`<div class="col"><div class="card shadow-sm h-100 kpi"><div class="card-body"><strong>${n}</strong><span>${label}</span></div></div></div>`)}
    </div>
    <div class="card shadow-sm"><div class="card-body p-4">
      <h2 class="h5">¿Cómo funciona el acceso?</h2>
      <ol class="rules mb-0">
        <li>Crea un <a href="#/admin/codigos">código de acceso</a> por escuela, grupo o evento. Puedes limitar cuántas personas lo usan y hasta qué fecha.</li>
        <li>Comparte el código o el enlace de invitación (ya trae el código incluido).</li>
        <li>Cada estudiante crea su perfil con ese código. En <a href="#/admin/usuarios">Estudiantes</a> ves qué código usó cada quien.</li>
        <li>Desactiva un código para cerrar el registro, o suspende una cuenta para quitarle el acceso al instante.</li>
      </ol>
    </div></div>`,
  );
}

function codeStatus(c) {
  if (!c.active) return html`<span class="badge rounded-pill text-bg-light border">Desactivado</span>`;
  if (c.expiresAt && new Date(c.expiresAt) <= new Date()) return html`<span class="badge rounded-pill text-bg-danger">Vencido</span>`;
  if (c.maxUses != null && c.uses >= c.maxUses) return html`<span class="badge rounded-pill text-bg-danger">Agotado</span>`;
  return html`<span class="badge rounded-pill text-bg-success">Vigente</span>`;
}

function codeRow(c) {
  const pct = c.maxUses ? Math.min(100, Math.round((c.uses / c.maxUses) * 100)) : 0;
  return html`<div class="card shadow-sm" data-code-id="${c.id}" data-code="${c.code}"><div class="card-body d-flex flex-column flex-md-row gap-3 align-items-md-center">
    <div class="flex-grow-1 min-w-0">
      <div class="row-title"><span class="code-text">${c.code}</span>${codeStatus(c)}</div>
      <div class="row-sub">${c.label} · ${c.uses} ${c.uses === 1 ? 'registro' : 'registros'}${c.maxUses ? ` de ${c.maxUses}` : ' (sin límite)'}${c.expiresAt ? ` · vence ${formatDate(c.expiresAt)}` : ''}</div>
      ${c.maxUses ? html`<div class="progress usage mt-2" role="progressbar" aria-label="Registros usados" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" data-pct="${pct}"></div></div>` : ''}
    </div>
    <div class="d-flex flex-wrap gap-2">
      <button type="button" class="btn btn-outline-secondary btn-sm" data-act="copy-code">${icon('copy')}Copiar código</button>
      ${c.usable ? html`<button type="button" class="btn btn-info btn-sm" data-act="copy-link">${icon('link')}Copiar invitación</button>` : ''}
      <button type="button" class="btn btn-link btn-sm" data-act="toggle" data-active="${String(c.active)}">${c.active ? 'Desactivar' : 'Activar'}</button>
    </div>
  </div></div>`;
}

const inviteLink = (code) => `${location.origin}/#/registro/${encodeURIComponent(code)}`;

async function codesTab(el) {
  const { codes } = await api('/admin/codes');
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  mount(
    el,
    html`<div class="row g-4 align-items-start">
      <section class="col-lg-4" aria-labelledby="new-code"><div class="card shadow-sm"><div class="card-body p-4">
        <h2 class="h5 mb-3" id="new-code">Nuevo código</h2>
        <form id="code-form" novalidate>
          <div id="code-form-error"></div>
          <div class="mb-3"><label class="form-label" for="k-label">¿Para quién es?</label><input class="form-control" id="k-label" name="label" maxlength="80" placeholder="Ej. Prepa 9 · Grupo 3B" required></div>
          <div class="mb-3"><label class="form-label" for="k-code">Código <span class="optional">(opcional)</span></label><input class="form-control form-control-code" id="k-code" name="code" maxlength="32" placeholder="Se genera solo" autocapitalize="characters" spellcheck="false" aria-describedby="k-code-hint"><div class="form-text" id="k-code-hint">Letras, números y guiones. Ej. PREPA9-2027</div></div>
          <div class="mb-3"><label class="form-label" for="k-max">Límite de registros <span class="optional">(opcional)</span></label><input class="form-control" id="k-max" name="maxUses" type="number" min="1" inputmode="numeric" placeholder="Sin límite"></div>
          <div class="mb-4"><label class="form-label" for="k-exp">Vence el <span class="optional">(opcional)</span></label><input class="form-control" id="k-exp" name="expiresAt" type="date" min="${tomorrow}"></div>
          <button class="btn btn-primary w-100" type="submit">${icon('key')}Crear código</button>
        </form>
      </div></div></section>
      <section class="col-lg-8" aria-labelledby="codes-title">
        <h2 id="codes-title" class="visually-hidden">Códigos existentes</h2>
        <div class="d-grid gap-3" id="codes-list">${codes.length ? codes.map(codeRow) : html`<div class="card shadow-sm text-center empty"><div class="card-body py-5"><h2 class="h5">Aún no hay códigos</h2><p class="text-body-secondary mb-0">Crea el primero para invitar estudiantes.</p></div></div>`}</div>
      </section>
    </div>`,
  );
  const list = $('#codes-list', el);
  const paintBars = () => list.querySelectorAll('.progress-bar[data-pct]').forEach((b) => (b.style.width = `${b.dataset.pct}%`));
  paintBars();

  const form = $('#code-form', el);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form.elements;
    const err = $('#code-form-error', el);
    mount(err, '');
    if (f.label.value.trim().length < 2) {
      mount(err, errorAlert('Escribe para quién es el código (escuela, grupo o evento).'));
      return f.label.focus();
    }
    try {
      const { code } = await withBusy(form.querySelector('[type=submit]'), 'Creando…', () =>
        api('/admin/codes', {
          method: 'POST',
          body: { label: f.label.value, code: f.code.value, maxUses: f.maxUses.value, expiresAt: f.expiresAt.value },
        }),
      );
      form.reset();
      list.querySelector('.empty')?.remove();
      list.insertAdjacentHTML('afterbegin', codeRow(code).toString());
      paintBars();
      await copyText(code.code);
      toast(`Código ${code.code} creado y copiado.`);
    } catch (ex) {
      mount(err, errorAlert(ex.message));
    }
  });

  list.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const row = btn.closest('[data-code-id]');
    const { codeId, code } = row.dataset;
    try {
      if (btn.dataset.act === 'copy-code') {
        await copyText(code);
        toast('Código copiado.');
      } else if (btn.dataset.act === 'copy-link') {
        await copyText(inviteLink(code));
        toast('Enlace de invitación copiado. Ya trae el código incluido.');
      } else if (btn.dataset.act === 'toggle') {
        const active = btn.dataset.active !== 'true';
        if (!active && !(await confirmDialog({ title: `¿Desactivar ${code}?`, message: 'Nadie más podrá registrarse con este código. Las cuentas ya creadas siguen activas.', confirm: 'Desactivar' }))) return;
        const res = await api(`/admin/codes/${codeId}`, { method: 'PATCH', body: { active } });
        const current = list.querySelector(`[data-code-id="${codeId}"]`);
        if (current) current.outerHTML = codeRow(res.code).toString();
        paintBars();
        toast(active ? 'Código activado.' : 'Código desactivado.');
      }
    } catch (ex) {
      toast(ex.message, { type: 'error' });
    }
  });
}

function userRow(u, me) {
  const self = u.id === me.id;
  return html`<div class="list-group-item py-3" data-user-id="${u.id}" data-name="${u.name}"><div class="d-flex flex-column flex-md-row gap-3 align-items-md-center">
    <div class="d-flex gap-3 flex-grow-1 min-w-0">
      <span class="avatar" aria-hidden="true">${initials(u.name)}</span>
      <div class="min-w-0">
        <div class="row-title"><a href="#/u/${u.id}">${u.name}</a>
          ${u.role === 'admin' ? html`<span class="badge rounded-pill badge-team">Admin</span>` : ''}
          ${u.status === 'suspended' ? html`<span class="badge rounded-pill text-bg-danger">Suspendida</span>` : ''}
        </div>
        <div class="row-sub">${u.email} · ${[u.school, LEVELS[u.level]].filter(Boolean).join(' · ')}</div>
        <div class="row-sub">${u.accessCode ? html`Código <span class="code-text">${u.accessCode}</span> · ` : ''}${u.posts} publicaciones · se unió ${timeAgo(u.createdAt)}</div>
      </div>
    </div>
    ${self
      ? html`<span class="badge rounded-pill text-bg-light border align-self-start align-self-md-center">Tu cuenta</span>`
      : html`<div class="d-flex flex-wrap gap-2">
          ${u.status === 'active'
            ? html`<button type="button" class="btn btn-outline-danger btn-sm" data-act="suspend">Suspender</button>`
            : html`<button type="button" class="btn btn-info btn-sm" data-act="activate">Reactivar</button>`}
          <button type="button" class="btn btn-outline-secondary btn-sm" data-act="reset">Restablecer contraseña</button>
          <button type="button" class="btn btn-link btn-sm" data-act="${u.role === 'admin' ? 'demote' : 'promote'}">${u.role === 'admin' ? 'Quitar admin' : 'Hacer admin'}</button>
        </div>`}
  </div></div>`;
}

async function usersTab(el, me) {
  mount(
    el,
    html`<form class="input-group search-box mb-3" role="search" id="user-search"><span class="input-group-text">${icon('search')}</span><label class="visually-hidden" for="u-q">Buscar estudiantes</label><input class="form-control" id="u-q" type="search" placeholder="Buscar por nombre, correo, escuela o código" autocomplete="off"></form>
    <div class="list-group shadow-sm" id="users-list"><div class="skeleton"></div></div>`,
  );
  const list = $('#users-list', el);
  let users = [];
  const load = async (q = '') => {
    const data = await api(`/admin/users?q=${encodeURIComponent(q)}`);
    users = data.users;
    mount(list, users.length ? users.map((u) => userRow(u, me)) : html`<div class="list-group-item text-center py-5"><h2 class="h5 mb-0">Sin resultados</h2></div>`);
  };
  await load();
  let t;
  $('#u-q', el).addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => load(e.target.value.trim()).catch((err) => toast(err.message, { type: 'error' })), 300);
  });
  $('#user-search', el).addEventListener('submit', (e) => e.preventDefault());

  list.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const row = btn.closest('[data-user-id]');
    const id = Number(row.dataset.userId);
    const name = row.dataset.name;
    const act = btn.dataset.act;
    if (act === 'reset') {
      const ok = await confirmDialog({ title: `¿Restablecer la contraseña de ${name}?`, message: 'Se generará una contraseña temporal y se cerrarán sus sesiones abiertas.', confirm: 'Restablecer' });
      if (!ok) return;
      try {
        const { password } = await api(`/admin/users/${id}/reset-password`, { method: 'POST' });
        secretDialog({ title: 'Contraseña temporal', message: `Compártela con ${name} en persona o por un medio privado. Podrá cambiarla en «Editar perfil».`, secret: password });
      } catch (ex) {
        toast(ex.message, { type: 'error' });
      }
      return;
    }
    const msgs = {
      suspend: [`¿Suspender a ${name}?`, 'Se cerrará su sesión, no podrá entrar y sus publicaciones dejarán de mostrarse. Puedes reactivarla después.', 'Suspender', { status: 'suspended' }, true],
      activate: [`¿Reactivar a ${name}?`, 'Podrá volver a entrar y sus publicaciones se mostrarán de nuevo.', 'Reactivar', { status: 'active' }, false],
      promote: [`¿Hacer admin a ${name}?`, 'Podrá crear códigos, suspender cuentas y moderar publicaciones.', 'Hacer admin', { role: 'admin' }, false],
      demote: [`¿Quitar permisos de admin a ${name}?`, '', 'Quitar admin', { role: 'student' }, true],
    };
    const [title, message, confirm, body, danger] = msgs[act];
    if (!(await confirmDialog({ title, message, confirm, danger }))) return;
    try {
      await api(`/admin/users/${id}`, { method: 'PATCH', body });
      const u = users.find((x) => x.id === id);
      if (u) Object.assign(u, body);
      // La lista pudo redibujarse mientras la ventana estaba abierta (búsqueda): se busca la fila actual.
      const current = list.querySelector(`[data-user-id="${id}"]`);
      if (u && current) current.outerHTML = userRow(u, me).toString();
      toast('Cambios guardados.');
    } catch (ex) {
      toast(ex.message, { type: 'error' });
    }
  });
}

function reportRow(r) {
  return html`<div class="card shadow-sm" data-report-id="${r.id}"><div class="card-body d-flex flex-column flex-md-row gap-3">
    <div class="flex-grow-1 min-w-0">
      <div class="row-title">${icon('flag')}${r.reason}</div>
      <div class="row-sub">${r.type === 'post' ? 'Publicación' : 'Comentario'} de ${r.author.name} · reportado por ${r.reporter} ${timeAgo(r.createdAt)}
        ${r.targetStatus === 'hidden' ? html` · <span class="badge rounded-pill text-bg-light border">Ya está oculto</span>` : ''}</div>
      <blockquote class="report-quote">${r.type === 'post' ? r.postTitle : html`“${r.commentBody}” <span class="text-body-secondary">en ${r.postTitle}</span>`}</blockquote>
    </div>
    <div class="d-flex flex-wrap gap-2 align-items-start">
      ${r.postId ? html`<a class="btn btn-outline-secondary btn-sm" href="#/p/${r.postId}">${icon('eye')}Ver</a>` : ''}
      ${r.status === 'open'
        ? html`<button type="button" class="btn btn-danger btn-sm" data-act="hide">${icon('eyeOff')}Ocultar contenido</button>
               <button type="button" class="btn btn-link btn-sm" data-act="dismiss">Descartar</button>`
        : html`<span class="badge rounded-pill text-bg-light border">${r.status === 'resolved' ? 'Contenido ocultado' : 'Descartado'}</span>`}
    </div>
  </div></div>`;
}

async function reportsTab(el) {
  mount(
    el,
    html`<nav class="filters mb-3" aria-label="Estado de los reportes" id="report-filter">
      <button class="btn chip rounded-pill" type="button" data-status="open" aria-pressed="true">Por revisar</button>
      <button class="btn chip rounded-pill" type="button" data-status="resolved" aria-pressed="false">Contenido ocultado</button>
      <button class="btn chip rounded-pill" type="button" data-status="dismissed" aria-pressed="false">Descartados</button>
    </nav>
    <div class="d-grid gap-3" id="reports-list"><div class="skeleton"></div></div>`,
  );
  const list = $('#reports-list', el);
  const load = async (status) => {
    const { reports } = await api(`/admin/reports?status=${status}`);
    mount(
      list,
      reports.length
        ? reports.map(reportRow)
        : html`<div class="card shadow-sm text-center"><div class="card-body py-5"><img src="/brand/jat-isotipo.svg" alt="" width="96" class="mb-3 opacity-75"><h2 class="h5">${status === 'open' ? 'Todo en orden' : 'Nada por aquí'}</h2><p class="text-body-secondary mb-0">${status === 'open' ? 'No hay reportes pendientes.' : ''}</p></div></div>`,
    );
  };
  await load('open');
  $('#report-filter', el).addEventListener('click', (e) => {
    const chip = e.target.closest('[data-status]');
    if (!chip) return;
    el.querySelectorAll('#report-filter .chip').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    load(chip.dataset.status).catch((err) => toast(err.message, { type: 'error' }));
  });
  list.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const row = btn.closest('[data-report-id]');
    try {
      await withBusy(btn, 'Guardando…', () => api(`/admin/reports/${row.dataset.reportId}`, { method: 'PATCH', body: { action: btn.dataset.act } }));
      row.remove();
      toast(btn.dataset.act === 'hide' ? 'Contenido ocultado y reporte cerrado.' : 'Reporte descartado.');
      if (!list.querySelector('[data-report-id]')) load('open');
    } catch (ex) {
      toast(ex.message, { type: 'error' });
    }
  });
}
