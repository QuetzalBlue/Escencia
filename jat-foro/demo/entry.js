// Punto de entrada de la demo estática: la app real + API simulada + accesos rápidos.
import './bootstrap-global.js';
import './storage.js';
import '../public/js/app.js';
import { DEMO_ADMIN, DEMO_CODES, DEMO_PASSWORD, DEMO_STUDENTS } from '../scripts/demo-content.js';

const QUICK = [
  { email: DEMO_STUDENTS[0][1], label: 'Entrar como estudiante', who: DEMO_STUDENTS[0][2] },
  { email: DEMO_ADMIN.email, label: 'Entrar como equipo JAT', who: 'panel de códigos y moderación' },
];

function quickCard() {
  const card = document.createElement('div');
  card.className = 'demo-quick alert alert-info d-block mb-4';
  card.innerHTML = `
    <p class="fw-semibold text-body mb-2">Explora la demo sin registrarte</p>
    <div class="d-flex flex-wrap gap-2 mb-2">
      ${QUICK.map((q, i) => `<button type="button" class="btn ${i ? 'btn-dark' : 'btn-primary'} flex-fill" data-demo-login="${q.email}">${q.label}</button>`).join('')}
    </div>
    <p class="demo-quick-hint small mb-0">También puedes probar el registro con el código <code>${DEMO_CODES[0][0]}</code>.
    Las cuentas demo usan la contraseña <code>${DEMO_PASSWORD}</code>.</p>`;
  return card;
}

const waitFor = (sel, ms = 3000) =>
  new Promise((resolve) => {
    const t0 = performance.now();
    (function tick() {
      const el = document.querySelector(sel);
      if (el || performance.now() - t0 > ms) return resolve(el);
      requestAnimationFrame(tick);
    })();
  });

async function quickLogin(email) {
  if (!document.querySelector('#login-form')) location.hash = '#/entrar';
  const form = await waitFor('#login-form');
  if (!form) return;
  form.elements.email.value = email;
  form.elements.password.value = DEMO_PASSWORD;
  form.querySelector('[type=submit]').click(); // requestSubmit no existe en iOS 15
}

// La pantalla de acceso se vuelve a dibujar en cada ruta: se agrega la tarjeta cuando aparece.
const main = document.getElementById('main');
new MutationObserver(() => {
  const tabs = main.querySelector('.auth-card .auth-tabs');
  if (tabs && !main.querySelector('.demo-quick')) tabs.after(quickCard());
}).observe(main, { childList: true, subtree: true });

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-demo-login]');
  if (btn) quickLogin(btn.dataset.demoLogin);
});
