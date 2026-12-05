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
      <div class="page-head"><div><span class="eyebrow eyebrow-dark">Equipo Jóvenes Atiempo</span><h1>Panel de administración</h1></div></div>
      <nav class="admin-tabs" aria-label="Secciones del panel">
        ${TABS.map(([slug, label, ic]) => html`<a href="#/admin${slug ? `/${slug}` : ''}" aria-current="${tab === slug ? 'page' : 'false'}">${icon(ic)}${label}${slug === 'reportes' ? html`<span class="badge" id="reports-badge" hidden></span>` : ''}</a>`)}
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
    html`<div class="kpis">
      <div class="card kpi"><strong>${o.users}</strong><span>estudiantes activos</span></div>
      <div class="card kpi"><strong>${o.posts}</strong><span>publicaciones</span></div>
      <div class="card kpi"><strong>${o.activeCodes}</strong><span>códigos vigentes</span></div>
      <div class="card kpi"><strong>${o.openReports}</strong><span>reportes por revisar</span></div>
      <div class="card kpi"><strong>${o.suspended}</strong><span>cuentas suspendidas</span></div>
      <div class="card kpi"><strong>${o.hiddenPosts}</strong><span>publicaciones ocultas</span></div>
    </div>
    <div class="card card-pad">
      <h2>¿Cómo funciona el acceso?</h2>
      <ol class="rules">
        <li>Crea un <a href="#/admin/codigos">código de acceso</a> por escuela, grupo o evento. Puedes limitar cuántas personas lo usan y hasta qué fecha.</li>
        <li>Comparte el código o el enlace de invitación (ya trae el código incluido).</li>
        <li>Cada estudiante crea su perfil con ese código. En <a href="#/admin/usuarios">Estudiantes</a> ves qué código usó cada quien.</li>
        <li>Desactiva un código para cerrar el registro, o suspende una cuenta para quitarle el acceso al instante.</li>
      </ol>
    </div>`,
  );
}

function codeStatus(c) {
  if (!c.active) return html`<span class="badge">Desactivado</span>`;
  if (c.expiresAt && new Date(c.expiresAt) <= new Date()) return html`<span class="badge badge-danger">Vencido</span>`;
  if (c.maxUses != null && c.uses >= c.maxUses) return html`<span class="badge badge-danger">Agotado</span>`;
  return html`<span class="badge badge-success">Vigente</span>`;
}

function codeRow(c) {
  const pct = c.maxUses ? Math.min(100, Math.round((c.uses / c.maxUses) * 100)) : 0;
  return html`<div class="card row-card" data-code-id="${c.id}" data-code="${c.code}">
    <div class="grow">
      <div class="row-title"><span class="code-text">${c.code}</span>${codeStatus(c)}</div>
      <div class="row-sub">${c.label} · ${c.uses} ${c.uses === 1 ? 'registro' : 'registros'}${c.maxUses ? ` de ${c.maxUses}` : ' (sin límite)'}${c.expiresAt ? ` · vence ${formatDate(c.expiresAt)}` : ''}</div>
      ${c.maxUses ? html`<div class="usage" aria-hidden="true"><span class="usage-bar" data-pct="${pct}"></span></div>` : ''}
    </div>
    <div class="row-actions">
      <button type="button" class="btn btn-outline btn-sm" data-act="copy-code">${icon('copy')}Copiar código</button>
      ${c.usable ? html`<button type="button" class="btn btn-secondary btn-sm" data-act="copy-link">${icon('link')}Copiar invitación</button>` : ''}
      <button type="button" class="btn btn-ghost btn-sm" data-act="toggle" data-active="${String(c.active)}">${c.active ? 'Desactivar' : 'Activar'}</button>
    </div>
  </div>`;
}

const inviteLink = (code) => `${location.origin}/#/registro/${encodeURIComponent(code)}`;

async function codesTab(el) {
  const { codes } = await api('/admin/codes');
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  mount(
    el,
    html`<div class="admin-grid">
      <section class="card card-pad" aria-labelledby="new-code">
        <h2 id="new-code">Nuevo código</h2>
        <form class="form" id="code-form" novalidate>
          <div id="code-form-error"></div>
          <div class="field"><label for="k-label">¿Para quién es?</label><input class="input" id="k-label" name="label" maxlength="80" placeholder="Ej. Prepa 9 · Grupo 3B" required></div>
          <div class="field"><label for="k-code">Código <span class="optional">(opcional)</span></label><input class="input input-code" id="k-code" name="code" maxlength="32" placeholder="Se genera solo" autocapitalize="characters" spellcheck="false"><span class="hint">Letras, números y guiones. Ej. PREPA9-2027</span></div>
          <div class="field"><label for="k-max">Límite de registros <span class="optional">(opcional)</span></label><input class="input" id="k-max" name="maxUses" type="number" min="1" inputmode="numeric" placeholder="Sin límite"></div>
          <div class="field"><label for="k-exp">Vence el <span class="optional">(opcional)</span></label><input class="input" id="k-exp" name="expiresAt" type="date" min="${tomorrow}"></div>
          <button class="btn btn-primary btn-block" type="submit">${icon('key')}Crear código</button>
        </form>
      </section>
      <section aria-labelledby="codes-title">
        <h2 id="codes-title" class="sr-only">Códigos existentes</h2>
        <div class="list" id="codes-list">${codes.length ? codes.map(codeRow) : html`<div class="card empty"><h2>Aún no hay códigos</h2><p class="muted">Crea el primero para invitar estudiantes.</p></div>`}</div>
      </section>
    </div>`,
  );
  const list = $('#codes-list', el);
  const paintBars = () => list.querySelectorAll('.usage-bar').forEach((b) => (b.style.width = `${b.dataset.pct}%`));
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
        row.outerHTML = codeRow(res.code).toString();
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
  return html`<div class="card row-card" data-user-id="${u.id}" data-name="${u.name}">
    <span class="avatar" aria-hidden="true">${initials(u.name)}</span>
    <div class="grow">
      <div class="row-title"><a href="#/u/${u.id}">${u.name}</a>
        ${u.role === 'admin' ? html`<span class="badge badge-team">Admin</span>` : ''}
        ${u.status === 'suspended' ? html`<span class="badge badge-danger">Suspendida</span>` : ''}
      </div>
      <div class="row-sub">${u.email} · ${[u.school, LEVELS[u.level]].filter(Boolean).join(' · ')}</div>
      <div class="row-sub">${u.accessCode ? html`Código <span class="code-text">${u.accessCode}</span> · ` : ''}${u.posts} publicaciones · se unió ${timeAgo(u.createdAt)}</div>
    </div>
    ${self
      ? html`<span class="muted">Tu cuenta</span>`
      : html`<div class="row-actions">
          ${u.status === 'active'
            ? html`<button type="button" class="btn btn-outline btn-sm" data-act="suspend">Suspender</button>`
            : html`<button type="button" class="btn btn-secondary btn-sm" data-act="activate">Reactivar</button>`}
          <button type="button" class="btn btn-ghost btn-sm" data-act="reset">Restablecer contraseña</button>
          <button type="button" class="btn btn-ghost btn-sm" data-act="${u.role === 'admin' ? 'demote' : 'promote'}">${u.role === 'admin' ? 'Quitar admin' : 'Hacer admin'}</button>
        </div>`}
  </div>`;
}

async function usersTab(el, me) {
  mount(
    el,
    html`<form class="search" role="search" id="user-search">${icon('search')}<label class="sr-only" for="u-q">Buscar estudiantes</label><input class="input" id="u-q" type="search" placeholder="Buscar por nombre, correo, escuela o código" autocomplete="off"></form>
    <div class="list" id="users-list"><div class="skeleton"></div></div>`,
  );
  const list = $('#users-list', el);
  let users = [];
  const load = async (q = '') => {
    const data = await api(`/admin/users?q=${encodeURIComponent(q)}`);
    users = data.users;
    mount(list, users.length ? users.map((u) => userRow(u, me)) : html`<div class="card empty"><h2>Sin resultados</h2></div>`);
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
      Object.assign(u, body);
      row.outerHTML = userRow(u, me).toString();
      toast('Cambios guardados.');
    } catch (ex) {
      toast(ex.message, { type: 'error' });
    }
  });
}

function reportRow(r) {
  return html`<div class="card row-card" data-report-id="${r.id}">
    <div class="grow">
      <div class="row-title">${icon('flag')}${r.reason}</div>
      <div class="row-sub">${r.type === 'post' ? 'Publicación' : 'Comentario'} de ${r.author.name} · reportado por ${r.reporter} ${timeAgo(r.createdAt)}
        ${r.targetStatus === 'hidden' ? html` · <span class="badge">Ya está oculto</span>` : ''}</div>
      <blockquote class="report-quote">${r.type === 'post' ? r.postTitle : html`“${r.commentBody}” <span class="muted">en ${r.postTitle}</span>`}</blockquote>
    </div>
    <div class="row-actions">
      ${r.postId ? html`<a class="btn btn-outline btn-sm" href="#/p/${r.postId}">${icon('eye')}Ver</a>` : ''}
      ${r.status === 'open'
        ? html`<button type="button" class="btn btn-danger btn-sm" data-act="hide">${icon('eyeOff')}Ocultar contenido</button>
               <button type="button" class="btn btn-ghost btn-sm" data-act="dismiss">Descartar</button>`
        : html`<span class="badge">${r.status === 'resolved' ? 'Contenido ocultado' : 'Descartado'}</span>`}
    </div>
  </div>`;
}

async function reportsTab(el) {
  mount(
    el,
    html`<nav class="filters" aria-label="Estado de los reportes" id="report-filter">
      <button class="chip" type="button" data-status="open" aria-pressed="true">Por revisar</button>
      <button class="chip" type="button" data-status="resolved" aria-pressed="false">Contenido ocultado</button>
      <button class="chip" type="button" data-status="dismissed" aria-pressed="false">Descartados</button>
    </nav>
    <div class="list" id="reports-list"><div class="skeleton"></div></div>`,
  );
  const list = $('#reports-list', el);
  const load = async (status) => {
    const { reports } = await api(`/admin/reports?status=${status}`);
    mount(
      list,
      reports.length
        ? reports.map(reportRow)
        : html`<div class="card empty"><img src="/brand/jat-isotipo.svg" alt=""><h2>${status === 'open' ? 'Todo en orden' : 'Nada por aquí'}</h2><p class="muted">${status === 'open' ? 'No hay reportes pendientes.' : ''}</p></div>`,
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
