import { api } from '../lib/api.js';
import { $, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { CATEGORIES, catBadge, errorAlert, rulesDialog, withBusy } from '../lib/ui.js';

/**
 * Pantalla pública: iniciar sesión o registrarse con un código de acceso.
 * mode: 'login' | 'register'; code: código que venga en el enlace de invitación.
 */
export function landingView(main, { mode = 'login', code = '', onAuth }) {
  document.title = mode === 'register' ? 'Crear cuenta · Jóvenes Atiempo' : 'Entrar · Jóvenes Atiempo';
  mount(
    main,
    html`<div class="landing container-fluid">
      <div class="row min-vh-100">
        <section class="landing-hero col-lg-6 d-flex align-items-center px-4 py-4 p-lg-5" aria-labelledby="hero-title">
          <img class="deco" src="/brand/jat-isotipo-claro.svg" alt="">
          <div class="hero-inner position-relative mx-auto">
            <img class="logo d-block mb-4 mb-lg-5" src="/brand/jat-logo-claro.svg" alt="Jóvenes Atiempo" width="300" height="44">
            <span class="eyebrow mb-2">Foro de la comunidad</span>
            <h1 id="hero-title" class="mb-3">Comparte el impacto que generas en <em>tu comunidad</em></h1>
            <p class="mb-4">Un espacio para estudiantes de preparatoria y universidad: muestra tus proyectos, emprendimientos y voluntariados, encuentra vacantes y conecta con jóvenes que también están transformando su entorno.</p>
            <ul class="landing-cats list-unstyled d-flex flex-wrap gap-2 mb-0" aria-label="Temas del foro">${CATEGORIES.map((c) => html`<li>${catBadge(c.id)}</li>`)}</ul>
          </div>
        </section>
        <section class="col-lg-6 d-flex align-items-center justify-content-center px-3 py-3 py-sm-4 p-lg-5">
          <div class="card auth-card shadow border-0 rounded-4 w-100">
            <div class="card-body p-3 p-sm-4 p-md-5">
              <nav class="nav nav-fill auth-tabs mb-3 mb-sm-4" aria-label="Acceso">
                <a class="nav-link" href="#/entrar" aria-current="${mode === 'login' ? 'page' : 'false'}">Entrar</a>
                <a class="nav-link" href="#/registro${code ? `/${encodeURIComponent(code)}` : ''}" aria-current="${mode === 'register' ? 'page' : 'false'}">Tengo un código</a>
              </nav>
              <div id="auth-panel"></div>
            </div>
          </div>
        </section>
      </div>
    </div>`,
  );
  const panel = $('#auth-panel', main);
  if (mode === 'login') renderLogin(panel, onAuth);
  else renderCodeStep(panel, code, onAuth);
}

function renderLogin(panel, onAuth) {
  mount(
    panel,
    html`<h2 class="h4">Hola de nuevo</h2>
    <p class="text-body-secondary">Entra con el correo con el que te registraste.</p>
    <form id="login-form" novalidate>
      <div id="login-error"></div>
      <div class="mb-3">
        <label class="form-label" for="login-email">Correo</label>
        <input class="form-control" id="login-email" name="email" type="email" autocomplete="email" required>
      </div>
      <div class="mb-4">
        <label class="form-label" for="login-password">Contraseña</label>
        <input class="form-control" id="login-password" name="password" type="password" autocomplete="current-password" required>
      </div>
      <button class="btn btn-primary btn-lg w-100 mb-3" type="submit">Entrar</button>
      <p class="small text-body-secondary mb-0">¿Aún no tienes cuenta? Pide un código de acceso a tu escuela o a tu coordinador de Jóvenes Atiempo y <a href="#/registro">regístrate aquí</a>.</p>
    </form>`,
  );
  const form = $('#login-form', panel);
  form.elements.email.focus({ preventScroll: true });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]');
    const err = $('#login-error', panel);
    mount(err, '');
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    if (!email || !password) return mount(err, errorAlert('Escribe tu correo y tu contraseña.'));
    try {
      const { user } = await withBusy(btn, 'Entrando…', () => api('/auth/login', { method: 'POST', body: { email, password } }));
      onAuth(user);
    } catch (ex) {
      mount(err, errorAlert(ex.message));
      form.elements.password.select();
    }
  });
}

function renderCodeStep(panel, prefill, onAuth) {
  mount(
    panel,
    html`<div class="steps mb-3" aria-hidden="true"><span class="on"></span><span></span></div>
    <h2 class="h4">Únete al foro</h2>
    <p class="text-body-secondary">El acceso es por invitación. Escribe el código que te compartió tu escuela o tu coordinador.</p>
    <form id="code-form" novalidate>
      <div id="code-error"></div>
      <div class="mb-4">
        <label class="form-label" for="code">Código de acceso</label>
        <input class="form-control form-control-lg form-control-code" id="code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="JAT-XXXX-XXXX" value="${prefill}" required>
      </div>
      <button class="btn btn-primary btn-lg w-100" type="submit">Continuar</button>
    </form>`,
  );
  const form = $('#code-form', panel);
  const input = form.elements.code;
  input.focus({ preventScroll: true });
  const submit = async () => {
    const err = $('#code-error', panel);
    mount(err, '');
    const code = input.value.trim();
    if (!code) return mount(err, errorAlert('Escribe tu código de acceso.'));
    try {
      const res = await withBusy(form.querySelector('[type=submit]'), 'Verificando…', () =>
        api('/auth/check-code', { method: 'POST', body: { code } }),
      );
      renderRegister(panel, res, onAuth);
    } catch (ex) {
      mount(err, errorAlert(ex.message));
      input.select();
    }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submit();
  });
  if (prefill) submit();
}

function renderRegister(panel, codeInfo, onAuth) {
  mount(
    panel,
    html`<div class="steps mb-3" aria-hidden="true"><span class="on"></span><span class="on"></span></div>
    <h2 class="h4">Crea tu perfil</h2>
    <div class="alert alert-success code-ok py-2 align-items-center">${icon('check')}<span class="flex-grow-1">Código <code class="code-text text-success-emphasis">${codeInfo.code}</code>${codeInfo.label ? html` · ${codeInfo.label}` : ''}</span>
      <button type="button" class="btn btn-link btn-sm p-0 fw-semibold" id="change-code">Cambiar</button></div>
    <form id="register-form" novalidate>
      <div id="register-error"></div>
      <div class="mb-3">
        <label class="form-label" for="r-name">Nombre completo</label>
        <input class="form-control" id="r-name" name="name" autocomplete="name" maxlength="80" required>
      </div>
      <fieldset class="mb-3">
        <legend class="form-label fs-6">¿Qué estudias?</legend>
        <div class="segmented">
          <div class="choice"><input class="btn-check" type="radio" name="level" id="lv-prepa" value="prepa" required><label class="btn btn-outline-secondary" for="lv-prepa">Preparatoria</label></div>
          <div class="choice"><input class="btn-check" type="radio" name="level" id="lv-uni" value="universidad"><label class="btn btn-outline-secondary" for="lv-uni">Universidad</label></div>
        </div>
      </fieldset>
      <div class="mb-3">
        <label class="form-label" for="r-school">Escuela</label>
        <input class="form-control" id="r-school" name="school" autocomplete="organization" maxlength="120" placeholder="Ej. CBTIS 128, UANL, Prepa 9…" required>
      </div>
      <div class="mb-3">
        <label class="form-label" for="r-city">Ciudad <span class="optional">(opcional)</span></label>
        <input class="form-control" id="r-city" name="city" autocomplete="address-level2" maxlength="80">
      </div>
      <div class="mb-3">
        <label class="form-label" for="r-email">Correo</label>
        <input class="form-control" id="r-email" name="email" type="email" autocomplete="email" required aria-describedby="r-email-hint">
        <div class="form-text" id="r-email-hint">No se muestra en tu perfil.</div>
      </div>
      <div class="mb-3">
        <label class="form-label" for="r-password">Contraseña</label>
        <input class="form-control" id="r-password" name="password" type="password" autocomplete="new-password" minlength="8" required aria-describedby="r-password-hint">
        <div class="form-text" id="r-password-hint">Mínimo 8 caracteres.</div>
      </div>
      <div class="form-check mb-4">
        <input class="form-check-input" type="checkbox" name="acceptRules" id="r-rules" required>
        <label class="form-check-label" for="r-rules">Acepto las <a href="#" id="show-rules">normas de la comunidad</a>.</label>
      </div>
      <button class="btn btn-primary btn-lg w-100" type="submit">Crear mi cuenta</button>
    </form>`,
  );
  const form = $('#register-form', panel);
  form.elements.name.focus();
  $('#change-code', panel).addEventListener('click', () => renderCodeStep(panel, '', onAuth));
  $('#show-rules', panel).addEventListener('click', (e) => {
    e.preventDefault();
    rulesDialog();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#register-error', panel);
    mount(err, '');
    const f = form.elements;
    const data = {
      code: codeInfo.code,
      name: f.name.value.trim(),
      level: f.level.value,
      school: f.school.value.trim(),
      city: f.city.value.trim(),
      email: f.email.value.trim(),
      password: f.password.value,
      acceptRules: f.acceptRules.checked,
    };
    const problem =
      (data.name.length < 2 && ['Escribe tu nombre.', f.name]) ||
      (!data.level && ['Elige si estudias preparatoria o universidad.', f.level[0]]) ||
      (data.school.length < 2 && ['Escribe el nombre de tu escuela.', f.school]) ||
      (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email) && ['Escribe un correo válido.', f.email]) ||
      (data.password.length < 8 && ['Tu contraseña debe tener al menos 8 caracteres.', f.password]) ||
      (!data.acceptRules && ['Debes aceptar las normas de la comunidad.', f.acceptRules]);
    if (problem) {
      mount(err, errorAlert(problem[0]));
      problem[1].focus();
      return;
    }
    try {
      const { user } = await withBusy(form.querySelector('[type=submit]'), 'Creando cuenta…', () =>
        api('/auth/register', { method: 'POST', body: data }),
      );
      onAuth(user, { welcome: true });
    } catch (ex) {
      mount(err, errorAlert(ex.message));
      err.scrollIntoView({ block: 'center' });
    }
  });
}
