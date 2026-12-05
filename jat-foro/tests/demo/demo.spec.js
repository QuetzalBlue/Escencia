// Recorrido de la demo estática: la interfaz real con la API simulada en el navegador.
// Cada prueba abre la página de cero, así que los datos demo empiezan limpios.
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

// Navegar sin recargar: recargar la página reinicia la demo.
const go = (page, hash) => page.evaluate((h) => (location.hash = h), hash);

async function quickLogin(page, label) {
  await page.getByRole('button', { name: label }).click();
  await expect(page.locator('.feed-hero')).toBeVisible();
}

async function logout(page) {
  await page.locator('summary[aria-label="Menú de tu cuenta"]').click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.locator('#login-form')).toBeVisible();
}

const photo = () =>
  sharp({ create: { width: 1200, height: 800, channels: 3, background: '#77BFE4' } })
    .composite([{ input: Buffer.from('<svg width="1200" height="800"><circle cx="600" cy="400" r="300" fill="#7B4CA7"/></svg>') }])
    .jpeg()
    .toBuffer();

test('la portada explica la demo y ofrece accesos rápidos', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page).toHaveURL(/#\/entrar$/);
  await expect(page.getByRole('note')).toContainText('se borra al recargar');
  await expect(page.locator('.demo-quick')).toContainText('DEMO-2027');
  await expect(page.locator('img.logo')).toHaveJSProperty('complete', true);
  expect(await page.locator('img.logo').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.fonts.check('600 16px Poppins'))).toBe(true);
  expect(errors).toEqual([]);
});

test('estudiante: filtra, reacciona, comenta, publica con foto y reporta', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await quickLogin(page, 'Entrar como estudiante');
  await expect(page.getByRole('heading', { name: /Hola, Valeria/ })).toBeVisible();
  await expect(page.locator('.post-card')).toHaveCount(9);

  await page.locator('.chip[data-cat="vacante"]').click();
  await expect(page.locator('.post-card')).toHaveCount(2);
  await page.locator('.chip[data-cat=""]').click();
  await expect(page.locator('.chip[data-cat=""]')).toHaveAttribute('aria-current', 'true');
  await page.getByLabel('Buscar publicaciones').fill('banquetas');
  await expect(page.locator('.post-card')).toHaveCount(1);
  await page.getByLabel('Buscar publicaciones').fill('');
  await expect(page.locator('.post-card')).toHaveCount(9);

  // Detalle con comentarios sembrados
  await page.locator('.post-card', { hasText: 'Huerto vertical' }).getByRole('link', { name: /Huerto vertical/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Huerto vertical/ })).toBeVisible();
  await expect(page.locator('.comment')).toHaveCount(2);
  const react = page.getByRole('button', { name: /Me inspira/ });
  const before = Number((await react.innerText()).match(/\d+/)[0]);
  await react.click();
  await expect(react).toHaveAttribute('aria-pressed', /true|false/);
  await expect(react).not.toContainText(String(before));
  await page.getByLabel('Escribe un comentario').fill('¡Lo replicamos en mi prepa! <b>gracias</b>');
  await page.getByRole('button', { name: 'Comentar', exact: true }).click();
  await expect(page.locator('.comment')).toHaveCount(3);
  await expect(page.locator('.comment').last()).toContainText('<b>gracias</b>');

  // Publicar con foto (se re-codifica en el navegador)
  await go(page, '#/publicar');
  await page.getByRole('radio', { name: /Proyecto/ }).check();
  await page.getByLabel('Título').fill('Composta comunitaria en el parque');
  await page.getByLabel('Descripción').fill('Instalamos tres composteros con ayuda de los vecinos y ya separamos 80 kg de residuos.');
  await page.locator('#c-images').setInputFiles({ name: 'composta.jpg', mimeType: 'image/jpeg', buffer: await photo() });
  await expect(page.locator('.preview')).toHaveCount(1);
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Composta comunitaria en el parque' })).toBeVisible();
  const img = page.locator('.post-detail .images img').first();
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBe(1200);

  // Reportar otra publicación (y no dos veces)
  await go(page, '#/p/5');
  await expect(page.getByRole('heading', { level: 1, name: /banquetas/ })).toBeVisible();
  for (const expected of ['revisará tu reporte', 'Ya reportaste esto']) {
    await page.locator('.post-detail summary[aria-label="Más opciones"]').click();
    await page.getByRole('button', { name: 'Reportar' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Spam o publicidad engañosa').check();
    await dialog.getByRole('button', { name: 'Enviar reporte' }).click();
    await expect(page.locator('#toasts')).toContainText(expected);
  }

  // Mi perfil muestra la nueva publicación
  await go(page, '#/u/2');
  await expect(page.locator('.post-card')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('equipo: crea un código, modera un reporte y restablece una contraseña', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await quickLogin(page, 'Entrar como equipo JAT');
  await go(page, '#/admin');
  await expect(page.locator('.kpis')).toBeVisible();

  await go(page, '#/admin/codigos');
  await page.getByLabel('¿Para quién es?').fill('Prepa 22 · Grupo 5A');
  await page.getByLabel('Límite de registros').fill('25');
  await page.getByRole('button', { name: 'Crear código' }).click();
  const row = page.locator('[data-code-id]').first();
  await expect(row).toContainText('Prepa 22 · Grupo 5A');
  await expect(row).toContainText('0 registros de 25');
  const code = await row.locator('.code-text').innerText();
  expect(code).toMatch(/^JAT-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

  await go(page, '#/admin/reportes');
  const rep = page.locator('[data-report-id]', { hasText: 'Raíz' });
  await expect(rep).toContainText('publicidad');
  await rep.getByRole('button', { name: 'Ocultar contenido' }).click();
  await expect(rep).toHaveCount(0);

  await go(page, '#/admin/usuarios');
  await page.getByLabel('Buscar estudiantes').fill('diego');
  const user = page.locator('[data-user-id]', { hasText: 'diego@demo.jat' });
  await user.getByRole('button', { name: 'Restablecer contraseña' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restablecer' }).click();
  const temp = await page.getByRole('dialog').locator('.code-text').innerText();
  expect(temp).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  await page.getByRole('dialog').getByRole('button', { name: 'Listo' }).click();

  // Diego entra con la contraseña temporal; la publicación oculta ya no está en el feed.
  await logout(page);
  await page.getByLabel('Correo').fill('diego@demo.jat');
  await page.getByLabel('Contraseña').fill(temp);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Hola, Diego/ })).toBeVisible();
  await expect(page.locator('.post-card', { hasText: 'Raíz' })).toHaveCount(0);
  await expect(page.locator('.post-card')).toHaveCount(8);
  expect(errors).toEqual([]);
});

test('registro con el código DEMO-2027 y foto de perfil', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Tengo un código' }).click();
  await page.getByLabel('Código de acceso').fill('NO-EXISTE');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('alert')).toContainText('no es válido');
  await page.getByLabel('Código de acceso').fill('demo-2027');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('.code-ok')).toContainText('DEMO-2027');
  await page.getByLabel('Nombre completo').fill('Renata Salas');
  await page.getByRole('radio', { name: 'Universidad' }).check();
  await page.getByLabel('Escuela').fill('UANL · FACDYC');
  await page.getByLabel('Correo').fill('renata@ejemplo.mx');
  await page.getByLabel('Contraseña').fill('clave-demo-1');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page.getByRole('heading', { name: /Hola, Renata/ })).toBeVisible();

  await go(page, '#/perfil');
  await page.locator('#avatar-input').setInputFiles({ name: 'yo.jpg', mimeType: 'image/jpeg', buffer: await photo() });
  await expect(page.locator('#toasts')).toContainText('Foto actualizada');
  const av = page.locator('#avatar-holder img');
  await expect.poll(() => av.evaluate((el) => el.complete && el.naturalWidth)).toBe(320);
  expect(errors).toEqual([]);
});

test('las pantallas principales no se desbordan a lo ancho', async ({ page }) => {
  await page.goto('/');
  await quickLogin(page, 'Entrar como equipo JAT');
  for (const hash of ['#/', '#/p/1', '#/publicar', '#/u/2', '#/perfil', '#/admin', '#/admin/codigos', '#/admin/usuarios', '#/admin/reportes']) {
    await go(page, hash);
    await page.waitForTimeout(500);
    const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(sw, `${hash} se desborda`).toBeLessThanOrEqual(cw);
  }
});

test('en celular: accesos a la vista, botones de 44 px e ícono para la pantalla de inicio', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'solo en el proyecto de celular');
  await page.setViewportSize({ width: 375, height: 667 }); // el celular más chico que seguimos (iPhone SE)
  await page.goto('/');
  const quick = page.getByRole('button', { name: 'Entrar como estudiante' });
  const box = await quick.boundingBox();
  expect(box.y + box.height, 'el acceso rápido se ve sin desplazarse').toBeLessThanOrEqual(667);
  expect(box.height).toBeGreaterThanOrEqual(44);

  // Ícono y manifiesto con rutas relativas: funcionan también dentro de /foro-jat/ en GitHub Pages.
  const manifestUrl = await page.locator('link[rel="manifest"]').evaluate((l) => l.href);
  const manifest = await (await page.request.get(manifestUrl)).json();
  expect(manifest.start_url).toBe('./');
  for (const icon of manifest.icons) expect((await page.request.get(new URL(icon.src, manifestUrl).href)).ok(), icon.src).toBe(true);
  const touchIcon = await page.locator('link[rel="apple-touch-icon"]').evaluate((l) => l.href);
  expect((await page.request.get(touchIcon)).ok()).toBe(true);

  await quickLogin(page, 'Entrar como estudiante');
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('.topbar a, .topbar summary, .chip, .bottomnav a, .post-card .action, .post-card .btn')]
      .map((el) => [el.getAttribute('aria-label') || el.textContent.trim(), el.getBoundingClientRect()])
      .filter(([, r]) => r.width > 0 && r.height < 44)
      .map(([name, r]) => `${name} (${Math.round(r.height)} px)`),
  );
  expect(small, 'botones más bajos que 44 px').toEqual([]);
});
