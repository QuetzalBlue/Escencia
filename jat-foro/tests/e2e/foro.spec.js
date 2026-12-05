// Flujo completo en navegador: código → registro → publicar → filtrar → comentar → reportar → moderar.
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

const ADMIN = { email: 'admin-e2e@jat.test', password: 'admin-e2e-pass' };
test.describe.configure({ mode: 'serial' });

const state = {};
const stamp = `${Date.now().toString(36)}`;

/** Falla la prueba si la página registra errores de JavaScript. */
function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

async function login(page, email, password) {
  await page.goto('/#/entrar');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.locator('.feed-hero')).toBeVisible();
}

async function photo() {
  return sharp({ create: { width: 1200, height: 800, channels: 3, background: '#77BFE4' } })
    .composite([{ input: Buffer.from('<svg width="1200" height="800"><circle cx="600" cy="400" r="300" fill="#7B4CA7"/></svg>') }])
    .jpeg()
    .toBuffer();
}

test('el equipo crea un código de acceso', async ({ page }, info) => {
  const errors = watchErrors(page);
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/#/admin/codigos');
  await page.getByLabel('¿Para quién es?').fill(`Prepa E2E ${info.project.name}`);
  await page.getByLabel('Límite de registros').fill('5');
  await page.getByRole('button', { name: 'Crear código' }).click();
  const row = page.locator('[data-code-id]').first();
  await expect(row).toContainText(`Prepa E2E ${info.project.name}`);
  await expect(row).toContainText('0 registros de 5');
  state.code = await row.locator('.code-text').innerText();
  expect(state.code).toMatch(/^JAT-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  expect(errors).toEqual([]);
});

test('sin código válido no se puede registrar', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/#\/entrar$/);
  await page.getByRole('link', { name: 'Tengo un código' }).click();
  await page.getByLabel('Código de acceso').fill('NO-EXISTE-99');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('alert')).toContainText('no es válido');
  await expect(page.locator('#register-form')).toHaveCount(0);
});

test('una estudiante se registra con el enlace de invitación', async ({ page }, info) => {
  const errors = watchErrors(page);
  state.email = `ana-${stamp}-${info.project.name}@test.mx`;
  // El enlace trae el código en minúsculas: debe funcionar igual.
  await page.goto(`/#/registro/${state.code.toLowerCase()}`);
  await expect(page.locator('.code-ok')).toContainText(state.code);

  // Validación del lado del cliente.
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page.getByRole('alert')).toContainText('Escribe tu nombre');

  await page.getByLabel('Nombre completo').fill('Ana Torres');
  await page.getByRole('radio', { name: 'Preparatoria' }).check();
  await page.getByLabel('Escuela').fill('Prepa 7 Puentes');
  await page.getByLabel('Ciudad').fill('Monterrey');
  await page.getByLabel('Correo').fill(state.email);
  await page.getByLabel('Contraseña').fill('clave-de-ana-1');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page.getByRole('heading', { name: /Hola, Ana/ })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Te damos la bienvenida' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('publica un voluntariado con foto, comenta y reacciona', async ({ page }) => {
  const errors = watchErrors(page);
  await login(page, state.email, 'clave-de-ana-1');
  await page.locator('.feed-hero').getByRole('link', { name: 'Crear publicación' }).click();
  await expect(page.getByRole('heading', { name: 'Crear publicación' })).toBeVisible();

  // Sin categoría ni título: mensaje claro.
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Elige de qué trata');

  state.title = `Limpieza del parque ${stamp}`;
  await page.getByRole('radio', { name: /Voluntariado/ }).check();
  await page.getByLabel('Título').fill(state.title);
  await page.getByLabel('Descripción').fill('Juntamos 40 bolsas de basura con 25 vecinas y vecinos. ¡La próxima es en un mes!');
  await page.getByLabel('Comunidad o lugar').fill('Parque Tolteca, Monterrey');
  await page.locator('#c-images').setInputFiles({ name: 'parque.jpg', mimeType: 'image/jpeg', buffer: await photo() });
  await expect(page.locator('.preview')).toHaveCount(1);
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();

  await expect(page.getByRole('heading', { level: 1, name: state.title })).toBeVisible();
  await expect(page).toHaveURL(/#\/p\/\d+$/);
  state.postUrl = new URL(page.url()).hash;
  const img = page.locator('.post-detail .images img').first();
  await expect(img).toBeVisible();
  expect(await img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  await expect(page.locator('.post-detail .cat-badge')).toHaveText('Voluntariado');

  // Reaccionar
  const react = page.getByRole('button', { name: /Me inspira/ });
  await react.click();
  await expect(react).toHaveAttribute('aria-pressed', 'true');
  await expect(react).toContainText('1');

  // Comentar (el texto con HTML se muestra como texto, no se ejecuta)
  await page.getByLabel('Escribe un comentario').fill('¡Qué buen trabajo! <b>gracias</b>');
  await page.getByRole('button', { name: 'Comentar', exact: true }).click();
  await expect(page.locator('.comment')).toContainText('¡Qué buen trabajo! <b>gracias</b>');
  await expect(page.locator('#comments-count')).toHaveText('(1)');
  expect(errors).toEqual([]);
});

test('el feed filtra por categoría y busca', async ({ page }) => {
  const errors = watchErrors(page);
  await login(page, state.email, 'clave-de-ana-1');
  const card = page.locator('.post-card', { hasText: state.title });
  await expect(card).toBeVisible();

  await page.locator('.chip[data-cat="voluntariado"]').click();
  await expect(page).toHaveURL(/cat=voluntariado/);
  await expect(page.locator('.chip[data-cat="voluntariado"]')).toHaveAttribute('aria-current', 'true');
  await expect(card).toBeVisible();

  await page.locator('.chip[data-cat="emprendimiento"]').click();
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'No encontramos publicaciones con ese filtro' })).toBeVisible();

  // Volver con el botón "atrás" del navegador restaura el filtro anterior.
  await page.goBack();
  await expect(page.locator('.chip[data-cat="voluntariado"]')).toHaveAttribute('aria-current', 'true');
  await expect(card).toBeVisible();

  await page.locator('.chip[data-cat=""]').click();
  // Esperar a que el filtro se aplique: el cambio de ruta reescribe el buscador.
  await expect(page.locator('.chip[data-cat=""]')).toHaveAttribute('aria-current', 'true');
  await page.getByLabel('Buscar publicaciones').fill(stamp);
  await expect(page.locator('.post-card')).toHaveCount(1);
  await page.getByLabel('Buscar publicaciones').fill('zzz-nada-coincide');
  await expect(page.locator('.post-card')).toHaveCount(0);

  // Abrir la publicación desde el feed
  await page.getByLabel('Buscar publicaciones').fill('');
  await page.locator('.post-card', { hasText: state.title }).getByRole('link', { name: state.title }).click();
  await expect(page.getByRole('heading', { level: 1, name: state.title })).toBeVisible();
  expect(errors).toEqual([]);
});

test('otra persona reporta y el equipo oculta la publicación', async ({ browser, page }, info) => {
  // Segunda estudiante con el mismo código
  const ctx2 = await browser.newContext({ ...info.project.use });
  const p2 = await ctx2.newPage();
  const errors = watchErrors(p2);
  state.email2 = `beto-${stamp}-${info.project.name}@test.mx`;
  await p2.goto(`/#/registro/${state.code}`);
  await p2.getByLabel('Nombre completo').fill('Beto Ruiz');
  await p2.getByRole('radio', { name: 'Universidad' }).check();
  await p2.getByLabel('Escuela').fill('UANL');
  await p2.getByLabel('Correo').fill(state.email2);
  await p2.getByLabel('Contraseña').fill('clave-de-beto-1');
  await p2.getByRole('checkbox').check();
  await p2.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(p2.locator('.feed-hero')).toBeVisible();

  await p2.goto(`/${state.postUrl}`);
  await p2.locator('.post-detail button[aria-label="Más opciones"]').click();
  await p2.getByRole('button', { name: 'Reportar' }).click();
  const dialog = p2.getByRole('dialog');
  await expect(dialog).toContainText('Reportar esta publicación');
  await dialog.getByLabel('Spam o publicidad engañosa').check();
  await dialog.getByRole('button', { name: 'Enviar reporte' }).click();
  await expect(p2.getByRole('status').filter({ hasText: 'revisará tu reporte' })).toBeVisible();

  // El equipo revisa
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/#/admin/reportes');
  const rep = page.locator('[data-report-id]', { hasText: state.title });
  await expect(rep).toContainText('Spam o publicidad engañosa');
  await expect(rep).toContainText('Ana Torres');
  await rep.getByRole('button', { name: 'Ocultar contenido' }).click();
  await expect(rep).toHaveCount(0);

  // Ya no la ve otra estudiante…
  await p2.goto(`/${state.postUrl}`);
  await p2.reload();
  await expect(p2.getByRole('heading', { name: 'Publicación no disponible' })).toBeVisible();
  // …pero su autora sí, con aviso.
  const p3 = await (await browser.newContext({ ...info.project.use })).newPage();
  await login(p3, state.email, 'clave-de-ana-1');
  await p3.goto(`/${state.postUrl}`);
  await expect(p3.locator('.status-banner')).toContainText('Oculta por moderación');
  await p3.context().close();
  expect(errors).toEqual([]);
  state.ctx2 = ctx2;
  state.p2 = p2;
});

test('el equipo suspende una cuenta y cierra el código', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/#/admin/usuarios');
  await page.getByLabel('Buscar estudiantes').fill(state.email2);
  const row = page.locator('[data-user-id]', { hasText: state.email2 });
  await expect(row).toContainText(state.code);
  await row.getByRole('button', { name: 'Suspender' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Suspender' }).click();
  await expect(row).toContainText('Suspendida');

  // La sesión de Beto se cierra en su siguiente acción.
  const p2 = state.p2;
  await p2.goto('/#/');
  await p2.reload();
  await expect(p2).toHaveURL(/#\/entrar$/);
  await p2.getByLabel('Correo').fill(state.email2);
  await p2.getByLabel('Contraseña').fill('clave-de-beto-1');
  await p2.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(p2.getByRole('alert')).toContainText('suspendida');
  await state.ctx2.close();

  // Desactivar el código: ya nadie más se registra con él.
  await page.goto('/#/admin/codigos');
  const code = page.locator('[data-code-id]', { hasText: state.code });
  await expect(code).toContainText('2 registros de 5');
  await code.getByRole('button', { name: 'Desactivar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Desactivar' }).click();
  await expect(code).toContainText('Desactivado');

  await page.getByRole('button', { name: 'Menú de tu cuenta' }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/#\/entrar$/);
  await page.goto(`/#/registro/${state.code}`);
  await expect(page.getByRole('alert')).toContainText('no es válido');
});

test('una estudiante no puede entrar al panel', async ({ page }) => {
  await login(page, state.email, 'clave-de-ana-1');
  await expect(page.getByRole('link', { name: 'Panel' })).toHaveCount(0);
  await page.goto('/#/admin/codigos');
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('alert').filter({ hasText: 'solo para el equipo' })).toBeVisible();
});

test('el equipo restablece una contraseña olvidada', async ({ page, browser }, info) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto('/#/admin/usuarios');
  await page.getByLabel('Buscar estudiantes').fill(state.email);
  const row = page.locator('[data-user-id]', { hasText: state.email });
  await row.getByRole('button', { name: 'Restablecer contraseña' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restablecer' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Contraseña temporal');
  const temp = await dialog.locator('.code-text').innerText();
  expect(temp).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  await dialog.getByRole('button', { name: 'Listo' }).click();

  const p2 = await (await browser.newContext({ ...info.project.use })).newPage();
  await login(p2, state.email, temp);
  await expect(p2.getByRole('heading', { name: /Hola, Ana/ })).toBeVisible();
  await p2.context().close();
});
