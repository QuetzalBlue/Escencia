import { api } from '../lib/api.js';
import { $, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { avatar, errorAlert, toast, withBusy } from '../lib/ui.js';

export function settingsView(main, { me, setMe, logout }) {
  document.title = 'Editar perfil · Jóvenes Atiempo';
  const levelOption = (value, label) =>
    html`<label><input type="radio" name="level" value="${value}" ${me.level === value ? html`checked` : ''}><span>${label}</span></label>`;

  mount(
    main,
    html`<div class="container page">
      <div class="settings-grid">
        <a class="back-link" href="#/u/${me.id}">${icon('arrowLeft')}Ver mi perfil</a>
        <section class="card card-pad" aria-labelledby="s-photo">
          <h1 id="s-photo">Editar perfil</h1>
          <div class="avatar-edit">
            <span id="avatar-holder">${avatar(me, 'lg', { link: false })}</span>
            <div>
              <label class="btn btn-outline btn-sm" for="avatar-input">${icon('camera')}Cambiar foto</label>
              <input class="sr-only" type="file" id="avatar-input" accept="image/*">
              <p class="hint muted">Una foto cuadrada se ve mejor.</p>
            </div>
          </div>
        </section>
        <section class="card card-pad" aria-labelledby="s-data">
          <h2 id="s-data">Tus datos</h2>
          <form class="form" id="profile-form" novalidate>
            <div id="profile-error"></div>
            <div class="field"><label for="p-name">Nombre completo</label><input class="input" id="p-name" name="name" maxlength="80" value="${me.name}" required></div>
            ${me.level === 'equipo'
              ? ''
              : html`<fieldset class="field"><legend class="label">Nivel</legend><div class="segmented">${levelOption('prepa', 'Preparatoria')}${levelOption('universidad', 'Universidad')}</div></fieldset>`}
            <div class="field"><label for="p-school">Escuela</label><input class="input" id="p-school" name="school" maxlength="120" value="${me.school}" required></div>
            <div class="field"><label for="p-city">Ciudad <span class="optional">(opcional)</span></label><input class="input" id="p-city" name="city" maxlength="80" value="${me.city}"></div>
            <div class="field">
              <label for="p-bio">Sobre ti <span class="optional">(opcional)</span></label>
              <textarea class="textarea" id="p-bio" name="bio" maxlength="400" rows="3" placeholder="¿Qué causas te mueven? ¿En qué proyectos participas?">${me.bio}</textarea>
            </div>
            <div class="field"><span class="label">Correo</span><span class="muted">${me.email}</span></div>
            <div class="form-actions"><button class="btn btn-primary" type="submit">Guardar cambios</button></div>
          </form>
        </section>
        <section class="card card-pad" aria-labelledby="s-pass">
          <h2 id="s-pass">Contraseña</h2>
          <form class="form" id="password-form" novalidate>
            <div id="password-error"></div>
            <div class="field"><label for="pw-current">Contraseña actual</label><input class="input" id="pw-current" name="current" type="password" autocomplete="current-password" required></div>
            <div class="field"><label for="pw-next">Nueva contraseña</label><input class="input" id="pw-next" name="next" type="password" autocomplete="new-password" minlength="8" required><span class="hint">Mínimo 8 caracteres. Se cerrará tu sesión en otros dispositivos.</span></div>
            <div class="form-actions"><button class="btn btn-outline" type="submit">Cambiar contraseña</button></div>
          </form>
        </section>
        <section class="card card-pad">
          <h2>Sesión</h2>
          <button class="btn btn-outline" type="button" id="logout-btn">${icon('logout')}Cerrar sesión</button>
        </section>
      </div>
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
