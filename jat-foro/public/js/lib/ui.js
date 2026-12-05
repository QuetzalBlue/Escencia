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
  return html`<span class="cat-badge cat-${c.id}">${icon(c.id)}${c.label}</span>`;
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

// ---------- Avisos ----------
export function toast(message, { type = 'success', timeout = 3500 } = {}) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  mount(el, html`${icon(type === 'error' ? 'x' : 'check')}<span>${message}</span>`);
  box.append(el);
  setTimeout(() => el.remove(), timeout);
}

export function errorAlert(message) {
  return html`<div class="alert alert-error" role="alert">${icon('x')}<span>${message}</span></div>`;
}

// ---------- Diálogos ----------
function openDialog(content, { className = '' } = {}) {
  const dlg = $('#dialog');
  dlg.className = className;
  mount(dlg, content);
  dlg.showModal();
  return dlg;
}

export function closeDialog() {
  const dlg = $('#dialog');
  if (dlg.open) dlg.close();
}

/** Confirmación accesible. Devuelve true/false. */
export function confirmDialog({ title, message, confirm = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    const dlg = openDialog(html`
      <form method="dialog" class="dialog-body">
        <h2>${title}</h2>
        ${message ? html`<p>${message}</p>` : ''}
        <div class="dialog-actions">
          <button class="btn btn-ghost" value="cancel">Cancelar</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" value="ok">${confirm}</button>
        </div>
      </form>`);
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
  });
}

const REPORT_REASONS = ['Contenido inapropiado u ofensivo', 'Acoso o bullying', 'Spam o publicidad engañosa', 'Información falsa', 'Expone datos personales'];

/** Pide el motivo de un reporte. Devuelve el texto o null. */
export function reportDialog(what = 'esta publicación') {
  return new Promise((resolve) => {
    const dlg = openDialog(html`
      <form method="dialog" class="dialog-body" id="report-form">
        <h2>Reportar ${what}</h2>
        <p class="muted">Tu reporte es anónimo para la otra persona. El equipo de Jóvenes Atiempo lo revisará.</p>
        <fieldset class="form">
          <legend class="sr-only">Motivo</legend>
          ${REPORT_REASONS.map(
            (r, i) => html`<label class="check"><input type="radio" name="reason" value="${r}" ${raw(i === 0 ? 'checked' : '')}>${r}</label>`,
          )}
          <label class="check"><input type="radio" name="reason" value="otro">Otro motivo</label>
          <textarea class="textarea" name="other" rows="2" maxlength="300" placeholder="Cuéntanos qué pasa" aria-label="Otro motivo" hidden></textarea>
        </fieldset>
        <div class="dialog-actions">
          <button class="btn btn-ghost" value="cancel" formnovalidate>Cancelar</button>
          <button class="btn btn-primary" value="ok">Enviar reporte</button>
        </div>
      </form>`);
    const form = $('#report-form', dlg);
    form.addEventListener('change', () => {
      const other = form.elements.other;
      other.hidden = form.elements.reason.value !== 'otro';
      other.required = !other.hidden;
      if (!other.hidden) other.focus();
    });
    dlg.addEventListener(
      'close',
      () => {
        if (dlg.returnValue !== 'ok') return resolve(null);
        const reason = form.elements.reason.value === 'otro' ? form.elements.other.value.trim() : form.elements.reason.value;
        resolve(reason || null);
      },
      { once: true },
    );
  });
}

/** Muestra un dato para copiar (p. ej. una contraseña temporal). */
export function secretDialog({ title, message, secret }) {
  const dlg = openDialog(html`
    <form method="dialog" class="dialog-body">
      <h2>${title}</h2>
      <p>${message}</p>
      <div class="secret"><code class="code-text">${secret}</code>
        <button type="button" class="btn btn-secondary btn-sm" data-copy>${icon('copy')}Copiar</button></div>
      <div class="dialog-actions"><button class="btn btn-primary" value="ok">Listo</button></div>
    </form>`);
  dlg.querySelector('[data-copy]').addEventListener('click', async () => {
    await copyText(secret);
    toast('Copiado.');
  });
}

export function rulesDialog() {
  openDialog(html`
    <form method="dialog" class="dialog-body">
      <h2>Normas de la comunidad</h2>
      <ol class="rules">${RULES.map((r) => html`<li>${r}</li>`)}</ol>
      <div class="dialog-actions"><button class="btn btn-primary" value="ok">Entendido</button></div>
    </form>`);
}

export function lightbox(src, alt) {
  const dlg = openDialog(
    html`<img src="${src}" alt="${alt}"><form method="dialog"><button class="btn btn-icon btn-secondary" aria-label="Cerrar imagen">${icon('x')}</button></form>`,
    { className: 'lightbox' },
  );
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  }, { once: true });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'sr-only';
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
  btn.innerHTML = `<span class="spinner" aria-hidden="true"></span>${esc(label)}`;
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.innerHTML = original;
  }
}
