import { api } from '../lib/api.js';
import { $, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { avatar, errorAlert, toast, withBusy } from '../lib/ui.js';

export function settingsView(main, { me, setMe, logout }) {
  document.title = 'Editar perfil · Jóvenes Atiempo';
  const levelOption = (value, label) =>
    html`<div class="choice"><input class="btn-check" type="radio" name="level" id="pl-${value}" value="${value}" ${me.level === value ? html`checked` : ''}><label class="btn btn-outline-secondary" for="pl-${value}">${label}</label></div>`;

  const field = (id, label, input, extra = '') => html`<div class="mb-3"><label class="form-label" for="${id}">${label}</label>${input}${extra}</div>`;
  mount(
    main,
    html`<div class="container page">
      <div class="row justify-content-center"><div class="col-lg-8 d-grid gap-4">
        <div>
          <a class="back-link" href="#/u/${me.id}">${icon('arrowLeft')}Ver mi perfil</a>
          <section class="card shadow-sm" aria-labelledby="s-photo"><div class="card-body p-4">
            <h1 class="h3 mb-3" id="s-photo">Editar perfil</h1>
            <div class="d-flex align-items-center gap-4">
              <span id="avatar-holder">${avatar(me, 'lg', { link: false })}</span>
              <div>
                <label class="btn btn-outline-secondary btn-sm" for="avatar-input">${icon('camera')}Cambiar foto</label>
                <input class="visually-hidden" type="file" id="avatar-input" accept="image/*">
                <p class="form-text mb-0">Una foto cuadrada se ve mejor.</p>
              </div>
            </div>
          </div></section>
        </div>
        <section class="card shadow-sm" aria-labelledby="s-data"><div class="card-body p-4">
          <h2 class="h5 mb-3" id="s-data">Tus datos</h2>
          <form id="profile-form" novalidate>
            <div id="profile-error"></div>
            ${field('p-name', 'Nombre completo', html`<input class="form-control" id="p-name" name="name" maxlength="80" value="${me.name}" required>`)}
            ${me.level === 'equipo'
              ? ''
              : html`<fieldset class="mb-3"><legend class="form-label fs-6">Nivel</legend><div class="segmented">${levelOption('prepa', 'Preparatoria')}${levelOption('universidad', 'Universidad')}</div></fieldset>`}
            <div class="row g-3 mb-3">
              <div class="col-md-7"><label class="form-label" for="p-school">Escuela</label><input class="form-control" id="p-school" name="school" maxlength="120" value="${me.school}" required></div>
              <div class="col-md-5"><label class="form-label" for="p-city">Ciudad <span class="optional">(opcional)</span></label><input class="form-control" id="p-city" name="city" maxlength="80" value="${me.city}"></div>
            </div>
            ${field('p-bio', html`Sobre ti <span class="optional">(opcional)</span>`, html`<textarea class="form-control" id="p-bio" name="bio" maxlength="400" rows="3" placeholder="¿Qué causas te mueven? ¿En qué proyectos participas?">${me.bio}</textarea>`)}
            <div class="mb-4"><span class="form-label d-block">Correo</span><span class="text-body-secondary">${me.email}</span></div>
            <div class="text-end"><button class="btn btn-primary" type="submit">Guardar cambios</button></div>
          </form>
        </div></section>
        <section class="card shadow-sm" aria-labelledby="s-pass"><div class="card-body p-4">
          <h2 class="h5 mb-3" id="s-pass">Contraseña</h2>
          <form id="password-form" novalidate>
            <div id="password-error"></div>
            ${field('pw-current', 'Contraseña actual', html`<input class="form-control" id="pw-current" name="current" type="password" autocomplete="current-password" required>`)}
            ${field('pw-next', 'Nueva contraseña', html`<input class="form-control" id="pw-next" name="next" type="password" autocomplete="new-password" minlength="8" required aria-describedby="pw-next-hint">`, html`<div class="form-text" id="pw-next-hint">Mínimo 8 caracteres. Se cerrará tu sesión en otros dispositivos.</div>`)}
            <div class="text-end"><button class="btn btn-outline-secondary" type="submit">Cambiar contraseña</button></div>
          </form>
        </div></section>
        <section class="card shadow-sm" aria-labelledby="s-session"><div class="card-body p-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div><h2 class="h5 mb-1" id="s-session">Sesión</h2><p class="small text-body-secondary mb-0">Sal del foro en este dispositivo.</p></div>
          <button class="btn btn-outline-danger" type="button" id="logout-btn">${icon('logout')}Cerrar sesión</button>
        </div></section>
      </div></div>
    </div>`,
  );

  $('#avatar-input', main).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const data = new FormData();
    data.append('avatar', file, file.name);
    try {
      const { user } = await api('/me/avatar', { method: 'POST', form: data });
      setMe(user);
      mount($('#avatar-holder', main), avatar(user, 'lg', { link: false }));
      toast('Foto actualizada.');
    } catch (err) {
      toast(err.message, { type: 'error' });
    }
  });

  const pf = $('#profile-form', main);
  pf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = pf.elements;
    const body = { name: f.name.value, school: f.school.value, city: f.city.value, bio: f.bio.value };
    if (f.level) body.level = f.level.value;
    try {
      const { user } = await withBusy(pf.querySelector('[type=submit]'), 'Guardando…', () => api('/me', { method: 'PATCH', body }));
      setMe(user);
      mount($('#profile-error', main), '');
      toast('Perfil actualizado.');
    } catch (err) {
      mount($('#profile-error', main), errorAlert(err.message));
    }
  });

  const pw = $('#password-form', main);
  pw.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = pw.elements;
    try {
      await withBusy(pw.querySelector('[type=submit]'), 'Guardando…', () =>
        api('/me/password', { method: 'POST', body: { current: f.current.value, next: f.next.value } }),
      );
      pw.reset();
      mount($('#password-error', main), '');
      toast('Contraseña actualizada.');
    } catch (err) {
      mount($('#password-error', main), errorAlert(err.message));
    }
  });

  $('#logout-btn', main).addEventListener('click', logout);
}
