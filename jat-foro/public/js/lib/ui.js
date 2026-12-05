import { $, esc, html, mount, raw } from './html.js';
import { icon } from './icons.js';

export const CATEGORIES = [
  { id: 'proyecto', label: 'Proyecto', hint: 'Algo que creaste o construyes con tu equipo' },
  { id: 'emprendimiento', label: 'Emprendimiento', hint: 'Tu negocio, producto o idea con propósito' },
  { id: 'voluntariado', label: 'Voluntariado', hint: 'Acciones donde donas tu tiempo' },
  { id: 'vacante', label: 'Vacante', hint: 'Prácticas, empleos o lugares para voluntarios' },
  { id: 'social', label: 'Impacto social', hint: 'El cambio que generas en tu comunidad' },
];
export const catById = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export const LEVELS = { prepa: 'Preparatoria', universidad: 'Universidad', equipo: 'Equipo JAT' };

export const RULES = [
  'Respeto ante todo: nada de acoso, burlas, ni discriminación.',
  'Comparte lo real: proyectos y experiencias tuyas o de tu equipo, dando crédito a quien corresponde.',
  'Cuida tu privacidad y la de otros: no publiques teléfonos, direcciones ni fotos de menores sin permiso.',
  'Sin spam ni ventas engañosas.',
  'Las vacantes deben ser reales y con contacto institucional.',
  'Si algo no está bien, repórtalo: el equipo de Jóvenes Atiempo lo revisa.',
];

export function catBadge(id) {
  const c = catById[id];
  if (!c) return '';
  return html`<span class="badge rounded-pill cat-badge cat-${c.id}">${icon(c.id)}${c.label}</span>`;
}

const rtf = new Intl.RelativeTimeFormat('es-MX', { numeric: 'auto' });
export function timeAgo(iso) {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return 'justo ahora';
  const units = [
    ['minute', 60],
    ['hour', 3600],
    ['day', 86400],
    ['week', 604800],
  ];
  for (let i = units.length - 1; i >= 0; i--) {
    const [unit, secs] = units[i];
    if (abs >= secs) {
      if (unit === 'week' && abs > 4 * 604800) break;
      return rtf.format(Math.round(diff / secs), unit);
    }
  }
  return formatDate(iso);
}

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

export function avatar(user, size = '', { link = true } = {}) {
  const inner = user?.avatar ? html`<img src="${user.avatar}" alt="" loading="lazy">` : initials(user?.name);
  const cls = `avatar ${size ? `avatar-${size}` : ''}`;
  if (link && user?.id) return html`<a class="${cls}" href="#/u/${user.id}" aria-label="Perfil de ${user.name}">${inner}</a>`;
  return html`<span class="${cls}" aria-hidden="true">${inner}</span>`;
}

export function userMeta(u) {
  return [u.school, LEVELS[u.level]].filter(Boolean).join(' · ');
}

// Bootstrap (menús, ventanas y avisos) se carga antes que la app: /vendor/bootstrap.bundle.min.js
const bs = () => window.bootstrap;

// ---------- Avisos ----------
export function toast(message, { type = 'success', timeout = 3500 } = {}) {
  const el = document.createElement('div');
  el.className = `toast align-items-center border-0 ${type === 'error' ? 'text-bg-danger' : ''}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.setAttribute('aria-atomic', 'true');
  mount(
    el,
    html`<div class="d-flex"><div class="toast-body d-flex align-items-center gap-2">${icon(type === 'error' ? 'x' : 'check')}<span>${message}</span></div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Cerrar aviso"></button></div>`,
  );
  $('#toasts').append(el);
  el.addEventListener('hidden.bs.toast', () => el.remove());
  bs().Toast.getOrCreateInstance(el, { delay: timeout }).show();
}

export function errorAlert(message) {
  return html`<div class="alert alert-danger" role="alert">${icon('x')}<span>${message}</span></div>`;
}

// ---------- Ventanas (modales de Bootstrap) ----------
let dialogSeq = 0;

/**
 * Abre una ventana. `body(id)` recibe el id del título para aria-labelledby.
 * Al cerrarse se destruye y se devuelve el foco a donde estaba.
 */
function openDialog(body, { size = '', className = '', onHidden } = {}) {
  const titleId = `dlg-title-${++dialogSeq}`;
  const el = document.createElement('div');
  el.className = `modal fade ${className}`;
  el.tabIndex = -1;
  el.setAttribute('aria-labelledby', titleId);
  mount(el, html`<div class="modal-dialog modal-dialog-centered ${size}"><div class="modal-content">${body(titleId)}</div></div>`);
  document.body.append(el);
  const opener = document.activeElement;
  const modal = new (bs().Modal)(el);
  // Bootstrap ignora hide() mientras la ventana todavía se está abriendo: si alguien
  // responde muy rápido, se cierra en cuanto termina de abrir (no se pierde el clic).
  let shown = false;
  el.addEventListener('shown.bs.modal', () => (shown = true), { once: true });
  const close = () => (shown ? modal.hide() : el.addEventListener('shown.bs.modal', () => modal.hide(), { once: true }));
  el.addEventListener('click', (e) => {
    if (!shown && e.target.closest('[data-bs-dismiss="modal"]')) close();
  });
  el.addEventListener(
    'hidden.bs.modal',
    () => {
      modal.dispose();
      el.remove();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      onHidden?.();
    },
    { once: true },
  );
  modal.show();
  return { el, close };
}

/** Cierra cualquier ventana abierta (al cambiar de pantalla). */
export function closeDialog() {
  for (const el of document.querySelectorAll('.modal.show')) bs()?.Modal.getInstance(el)?.hide();
}

const header = (titleId, title) => html`<div class="modal-header pb-0">
  <h2 class="modal-title" id="${titleId}">${title}</h2>
  <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
</div>`;

/** Confirmación accesible. Devuelve true/false. */
export function confirmDialog({ title, message, confirm = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    let ok = false;
    const { el, close } = openDialog(
      (id) => html`${header(id, title)}
        ${message ? html`<div class="modal-body"><p class="mb-0 text-body-secondary">${message}</p></div>` : ''}
        <div class="modal-footer">
          <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancelar</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${confirm}</button>
        </div>`,
      { onHidden: () => resolve(ok) },
    );
    el.querySelector('[data-ok]').addEventListener('click', () => {
      ok = true;
      close();
    });
  });
}

const REPORT_REASONS = ['Contenido inapropiado u ofensivo', 'Acoso o bullying', 'Spam o publicidad engañosa', 'Información falsa', 'Expone datos personales'];

/** Pide el motivo de un reporte. Devuelve el texto o null. */
export function reportDialog(what = 'esta publicación') {
  return new Promise((resolve) => {
    let reason = null;
    const { el, close } = openDialog(
      (id) => html`<form id="report-form" novalidate>
        ${header(id, html`Reportar ${what}`)}
        <div class="modal-body">
          <p class="text-body-secondary">Tu reporte es anónimo para la otra persona. El equipo de Jóvenes Atiempo lo revisará.</p>
          <fieldset>
            <legend class="visually-hidden">Motivo</legend>
            ${REPORT_REASONS.map(
              (r, i) => html`<div class="form-check"><input class="form-check-input" type="radio" name="reason" id="rr-${i}" value="${r}" ${raw(i === 0 ? 'checked' : '')}><label class="form-check-label" for="rr-${i}">${r}</label></div>`,
            )}
            <div class="form-check"><input class="form-check-input" type="radio" name="reason" id="rr-otro" value="otro"><label class="form-check-label" for="rr-otro">Otro motivo</label></div>
            <textarea class="form-control mt-2" name="other" rows="2" maxlength="300" placeholder="Cuéntanos qué pasa" aria-label="Otro motivo" hidden></textarea>
          </fieldset>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancelar</button>
          <button type="submit" class="btn btn-primary">Enviar reporte</button>
        </div>
      </form>`,
      { onHidden: () => resolve(reason) },
    );
    const form = $('#report-form', el);
    form.addEventListener('change', () => {
      const other = form.elements.other;
      other.hidden = form.elements.reason.value !== 'otro';
      other.classList.remove('is-invalid');
      if (!other.hidden) other.focus();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = form.elements.reason.value === 'otro' ? form.elements.other.value.trim() : form.elements.reason.value;
      if (!value) {
        form.elements.other.classList.add('is-invalid');
        form.elements.other.focus();
        return;
      }
      reason = value;
      close();
    });
  });
}

/** Muestra un dato para copiar (p. ej. una contraseña temporal). */
export function secretDialog({ title, message, secret }) {
  const { el } = openDialog(
    (id) => html`${header(id, title)}
      <div class="modal-body">
        <p>${message}</p>
        <div class="secret"><code class="code-text text-body">${secret}</code>
          <button type="button" class="btn btn-outline-secondary btn-sm" data-copy>${icon('copy')}Copiar</button></div>
      </div>
      <div class="modal-footer"><button type="button" class="btn btn-primary" data-bs-dismiss="modal">Listo</button></div>`,
  );
  el.querySelector('[data-copy]').addEventListener('click', async () => {
    await copyText(secret);
    toast('Copiado.');
  });
}

export function rulesDialog() {
  openDialog(
    (id) => html`${header(id, 'Normas de la comunidad')}
      <div class="modal-body"><ol class="rules mb-0">${RULES.map((r) => html`<li>${r}</li>`)}</ol></div>
      <div class="modal-footer"><button type="button" class="btn btn-primary" data-bs-dismiss="modal">Entendido</button></div>`,
  );
}

export function lightbox(src, alt) {
  openDialog(
    (id) => html`<h2 class="visually-hidden" id="${id}">${alt}</h2>
      <button type="button" class="btn-close btn-close-white btn-close-light" data-bs-dismiss="modal" aria-label="Cerrar imagen"></button>
      <img src="${src}" alt="${alt}" class="mt-4">`,
    { size: 'modal-xl', className: 'lightbox' },
  );
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'visually-hidden';
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/** Estado de carga en un botón mientras se ejecuta una promesa. */
export async function withBusy(btn, label, fn) {
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = `<span class="spinner-border spinner-border-sm" aria-hidden="true"></span>${esc(label)}`;
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.innerHTML = original;
  }
}
