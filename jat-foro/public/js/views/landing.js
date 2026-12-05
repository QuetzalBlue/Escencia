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
    html`<div class="landing">
      <section class="landing-hero" aria-labelledby="hero-title">
        <img class="deco" src="/brand/jat-isotipo-claro.svg" alt="">
        <div class="landing-hero-inner">
          <img class="logo" src="/brand/jat-logo-claro.svg" alt="Jóvenes Atiempo" width="300" height="44">
          <span class="eyebrow">Foro de la comunidad</span>
          <h1 id="hero-title">Comparte el impacto que generas en <em>tu comunidad</em></h1>
          <p>Un espacio para estudiantes de preparatoria y universidad: muestra tus proyectos, emprendimientos y voluntariados, encuentra vacantes y conecta con jóvenes que también están transformando su entorno.</p>
          <ul class="landing-cats" aria-label="Temas del foro">${CATEGORIES.map((c) => html`<li>${catBadge(c.id)}</li>`)}</ul>
        </div>
      </section>
      <section class="landing-side">
        <div class="card auth-card">
          <nav class="tabs" aria-label="Acceso">
            <a href="#/entrar" aria-current="${mode === 'login' ? 'page' : 'false'}">Entrar</a>
            <a href="#/registro${code ? `/${encodeURIComponent(code)}` : ''}" aria-current="${mode === 'register' ? 'page' : 'false'}">Tengo un código</a>
          </nav>
          <div id="auth-panel"></div>
        </div>
      </section>
    </div>`,
  );
  const panel = $('#auth-panel', main);
  if (mode === 'login') renderLogin(panel, onAuth);
  else renderCodeStep(panel, code, onAuth);
}

function renderLogin(panel, onAuth) {
  mount(
    panel,
    html`<h2>Hola de nuevo</h2>
    <p class="muted">Entra con el correo con el que te registraste.</p>
    <form class="form" id="login-form" novalidate>
      <div id="login-error"></div>
      <div class="field">
        <label for="login-email">Correo</label>
        <input class="input" id="login-email" name="email" type="email" autocomplete="email" required>
      </div>
      <div class="field">
        <label for="login-password">Contraseña</label>
        <input class="input" id="login-password" name="password" type="password" autocomplete="current-password" required>
      </div>
      <button class="btn btn-primary btn-lg btn-block" type="submit">Entrar</button>
      <p class="muted">¿Aún no tienes cuenta? Pide un código de acceso a tu escuela o a tu coordinador de Jóvenes Atiempo y <a href="#/registro">regístrate aquí</a>.</p>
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
    html`<div class="steps" aria-hidden="true"><span class="on"></span><span></span></div>
    <h2>Únete al foro</h2>
    <p class="muted">El acceso es por invitación. Escribe el código que te compartió tu escuela o tu coordinador.</p>
    <form class="form" id="code-form" novalidate>
      <div id="code-error"></div>
      <div class="field">
        <label for="code">Código de acceso</label>
        <input class="input input-code" id="code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="JAT-XXXX-XXXX" value="${prefill}" required>
      </div>
      <button class="btn btn-primary btn-lg btn-block" type="submit">Continuar</button>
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
    html`<div class="steps" aria-hidden="true"><span class="on"></span><span class="on"></span></div>
    <h2>Crea tu perfil</h2>
    <div class="code-ok">${icon('check')}<span>Código <code>${codeInfo.code}</code>${codeInfo.label ? html` · ${codeInfo.label}` : ''}</span>
      <button type="button" class="btn btn-ghost btn-sm" id="change-code">Cambiar</button></div>
    <form class="form" id="register-form" novalidate>
      <div id="register-error"></div>
      <div class="field">
        <label for="r-name">Nombre completo</label>
        <input class="input" id="r-name" name="name" autocomplete="name" maxlength="80" required>
      </div>
      <fieldset class="field">
        <legend class="label">¿Qué estudias?</legend>
        <div class="segmented">
          <label><input type="radio" name="level" value="prepa" required><span>Preparatoria</span></label>
          <label><input type="radio" name="level" value="universidad"><span>Universidad</span></label>
        </div>
      </fieldset>
      <div class="field">
        <label for="r-school">Escuela</label>
        <input class="input" id="r-school" name="school" autocomplete="organization" maxlength="120" placeholder="Ej. CBTIS 128, UANL, Prepa 9…" required>
      </div>
      <div class="field">
        <label for="r-city">Ciudad <span class="optional">(opcional)</span></label>
        <input class="input" id="r-city" name="city" autocomplete="address-level2" maxlength="80">
      </div>
      <div class="field">
        <label for="r-email">Correo</label>
        <input class="input" id="r-email" name="email" type="email" autocomplete="email" required>
        <span class="hint">No se muestra en tu perfil.</span>
      </div>
      <div class="field">
        <label for="r-password">Contraseña</label>
        <input class="input" id="r-password" name="password" type="password" autocomplete="new-password" minlength="8" required aria-describedby="r-password-hint">
        <span class="hint" id="r-password-hint">Mínimo 8 caracteres.</span>
      </div>
      <label class="check"><input type="checkbox" name="acceptRules" required><span>Acepto las <a href="#" id="show-rules">normas de la comunidad</a>.</span></label>
      <button class="btn btn-primary btn-lg btn-block" type="submit">Crear mi cuenta</button>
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
