import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import sharp from 'sharp';
import { client, createCode, loginAdmin, postForm, registerStudent, startServer, testJpeg } from './helpers.js';

let srv;
let admin;
before(async () => {
  srv = await startServer();
  admin = await loginAdmin(srv.base);
});
after(() => srv.close());

describe('Códigos de acceso', () => {
  test('sin código válido no hay registro', async () => {
    const { r: sinCodigo } = await registerStudent(srv.base, '');
    assert.equal(sinCodigo.status, 400);
    const { r: inventado } = await registerStudent(srv.base, 'NO-EXISTE-123');
    assert.equal(inventado.status, 400);
    assert.match(inventado.data.error, /no es válido/);
  });

  test('el código no distingue mayúsculas y cuenta los registros', async () => {
    const code = await createCode(admin, { label: 'Prepa Norte' });
    const check = await client(srv.base).post('/api/auth/check-code', { body: { code: `  ${code.code.toLowerCase()} ` } });
    assert.equal(check.status, 200);
    assert.equal(check.data.label, 'Prepa Norte');
    const { r } = await registerStudent(srv.base, code.code.toLowerCase());
    assert.equal(r.status, 201);
    assert.equal(r.data.user.role, 'student');
    const { data } = await admin.get('/api/admin/codes');
    assert.equal(data.codes.find((c) => c.id === code.id).uses, 1);
  });

  test('respeta el límite de registros', async () => {
    const code = await createCode(admin, { maxUses: 2 });
    assert.equal((await registerStudent(srv.base, code.code)).r.status, 201);
    assert.equal((await registerStudent(srv.base, code.code)).r.status, 201);
    const tercero = await registerStudent(srv.base, code.code);
    assert.equal(tercero.r.status, 400);
    assert.match(tercero.r.data.error, /límite/);
  });

  test('un código desactivado o vencido ya no sirve', async () => {
    const code = await createCode(admin);
    await admin.patch(`/api/admin/codes/${code.id}`, { body: { active: false } });
    assert.equal((await registerStudent(srv.base, code.code)).r.status, 400);

    const vencido = await createCode(admin);
    srv.db.prepare("UPDATE access_codes SET expires_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(vencido.id);
    const r = (await registerStudent(srv.base, vencido.code)).r;
    assert.equal(r.status, 400);
    assert.match(r.data.error, /venció/);
  });

  test('códigos personalizados: formato y duplicados', async () => {
    const ok = await admin.post('/api/admin/codes', { body: { label: 'Feria', code: 'feria-2027' } });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.code.code, 'FERIA-2027');
    assert.equal((await admin.post('/api/admin/codes', { body: { label: 'Otra', code: 'FERIA-2027' } })).status, 409);
    assert.equal((await admin.post('/api/admin/codes', { body: { label: 'Mal', code: 'a b!' } })).status, 400);
    const pasado = await admin.post('/api/admin/codes', { body: { label: 'Pasado', expiresAt: '2020-01-01' } });
    assert.equal(pasado.status, 400);
  });

  test('validaciones del registro', async () => {
    const code = await createCode(admin);
    assert.equal((await registerStudent(srv.base, code.code, { acceptRules: false })).r.status, 400);
    assert.equal((await registerStudent(srv.base, code.code, { password: 'corta' })).r.status, 400);
    assert.equal((await registerStudent(srv.base, code.code, { level: 'secundaria' })).r.status, 400);
    assert.equal((await registerStudent(srv.base, code.code, { email: 'no-es-correo' })).r.status, 400);
    const { body } = await registerStudent(srv.base, code.code);
    const dup = await registerStudent(srv.base, code.code, { email: body.email.toUpperCase() });
    assert.equal(dup.r.status, 409);
    // Un registro fallido no consume el código.
    const { data } = await admin.get('/api/admin/codes');
    assert.equal(data.codes.find((c) => c.id === code.id).uses, 1);
  });
});

describe('Sesiones y seguridad', () => {
  test('login, logout y contraseña incorrecta', async () => {
    const code = await createCode(admin);
    const { body } = await registerStudent(srv.base, code.code);
    const c = client(srv.base);
    assert.equal((await c.post('/api/auth/login', { body: { email: body.email, password: 'otra-clave' } })).status, 401);
    const ok = await c.post('/api/auth/login', { body: { email: body.email.toUpperCase(), password: body.password } });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.user.email, body.email);
    assert.equal(ok.data.user.password_hash, undefined);
    assert.equal((await c.get('/api/me')).data.user.email, body.email);
    await c.post('/api/auth/logout');
    assert.equal((await c.get('/api/me')).data.user, null);
  });

  test('la cookie de sesión es HttpOnly y SameSite', async () => {
    const r = await client(srv.base).post('/api/auth/login', { body: { email: 'admin@jat.test', password: 'admin-pass-123' } });
    const cookie = r.headers.getSetCookie().find((c) => c.startsWith('jat_sid='));
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
  });

  test('sin la cabecera anti-CSRF no se modifica nada', async () => {
    const code = await createCode(admin);
    const { c } = await registerStudent(srv.base, code.code);
    const r = await c.post('/api/posts', { form: postForm({ category: 'proyecto', title: 'Intento', body: 'Sin cabecera anti CSRF' }), csrf: false });
    assert.equal(r.status, 403);
  });

  test('suspender a alguien lo saca de inmediato y no puede volver a entrar', async () => {
    const code = await createCode(admin);
    const { c, r, body } = await registerStudent(srv.base, code.code);
    assert.equal((await c.get('/api/posts')).status, 200);
    assert.equal((await admin.patch(`/api/admin/users/${r.data.user.id}`, { body: { status: 'suspended' } })).status, 200);
    assert.equal((await c.get('/api/posts')).status, 401);
    const again = await client(srv.base).post('/api/auth/login', { body: { email: body.email, password: body.password } });
    assert.equal(again.status, 403);
    await admin.patch(`/api/admin/users/${r.data.user.id}`, { body: { status: 'active' } });
    assert.equal((await client(srv.base).post('/api/auth/login', { body: { email: body.email, password: body.password } })).status, 200);
  });

  test('el equipo restablece una contraseña olvidada', async () => {
    const code = await createCode(admin);
    const { c, r, body } = await registerStudent(srv.base, code.code);
    assert.equal((await c.post(`/api/admin/users/${r.data.user.id}/reset-password`)).status, 403);
    const reset = await admin.post(`/api/admin/users/${r.data.user.id}/reset-password`);
    assert.equal(reset.status, 200);
    assert.match(reset.data.password, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    assert.equal((await c.get('/api/posts')).status, 401, 'se cierran sus sesiones');
    const fresh = client(srv.base);
    assert.equal((await fresh.post('/api/auth/login', { body: { email: body.email, password: body.password } })).status, 401);
    assert.equal((await fresh.post('/api/auth/login', { body: { email: body.email, password: reset.data.password } })).status, 200);
  });

  test('un admin no puede suspenderse a sí mismo', async () => {
    const me = (await admin.get('/api/me')).data.user;
    assert.equal((await admin.patch(`/api/admin/users/${me.id}`, { body: { status: 'suspended' } })).status, 400);
  });

  test('estudiantes no entran al panel de administración', async () => {
    const code = await createCode(admin);
    const { c } = await registerStudent(srv.base, code.code);
    for (const p of ['/api/admin/overview', '/api/admin/codes', '/api/admin/users', '/api/admin/reports']) {
      assert.equal((await c.get(p)).status, 403, p);
    }
    assert.equal((await c.post('/api/admin/codes', { body: { label: 'hack' } })).status, 403);
  });

  test('sin sesión no se ve nada del foro', async () => {
    const anon = client(srv.base);
    assert.equal((await anon.get('/api/posts')).status, 401);
    assert.equal((await anon.get('/api/posts/1')).status, 401);
    assert.equal((await anon.get('/api/users/1')).status, 401);
  });

  test('cabeceras de seguridad (CSP sin scripts en línea)', async () => {
    const r = await fetch(`${srv.base}/`);
    const csp = r.headers.get('content-security-policy');
    assert.match(csp, /script-src 'self'/);
    assert.doesNotMatch(csp, /unsafe-inline/);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  });

  test('límite de intentos de inicio de sesión', async () => {
    const limited = await startServer({ limits: { auth: 3 } });
    try {
      const c = client(limited.base);
      const tries = [];
      for (let i = 0; i < 4; i++) tries.push((await c.post('/api/auth/login', { body: { email: 'x@y.mx', password: 'nope-nope' } })).status);
      assert.deepEqual(tries, [401, 401, 401, 429]);
    } finally {
      await limited.close();
    }
  });
});

describe('Publicaciones', () => {
  let student;
  let other;
  before(async () => {
    const code = await createCode(admin, { label: 'Publicaciones' });
    student = (await registerStudent(srv.base, code.code, { name: 'Ana Pública' })).c;
    other = (await registerStudent(srv.base, code.code, { name: 'Beto Otro' })).c;
  });

  test('publicar con fotos: se re-codifican y pierden la ubicación GPS', async () => {
    const jpg = await testJpeg({ gps: true, width: 2400, height: 1600 });
    assert.ok((await sharp(jpg).metadata()).exif, 'la foto de prueba sí trae EXIF');
    const r = await student.post('/api/posts', {
      form: postForm({ category: 'proyecto', title: 'Huerto escolar', body: 'Sembramos un huerto con la comunidad', community: 'Col. Centro', link: 'huerto.mx' }, [jpg, await testJpeg()]),
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const post = r.data.post;
    assert.equal(post.images.length, 2);
    assert.equal(post.link, 'https://huerto.mx/');
    assert.equal(post.images[0].width, 1600); // se redujo de 2400 a 1600
    const img = await student.get(post.images[0].url);
    assert.equal(img.status, 200);
    const meta = await sharp(img.data).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.exif, undefined, 'no debe quedar EXIF/GPS');
    // Las fotos no son públicas.
    assert.equal((await client(srv.base).get(post.images[0].url)).status, 401);
  });

  test('rechaza archivos que no son imágenes y más de 4 fotos', async () => {
    const form = postForm({ category: 'proyecto', title: 'Archivo raro', body: 'Esto no es una imagen válida' });
    form.append('images', new Blob(['<svg onload="alert(1)"></svg>'], { type: 'image/svg+xml' }), 'x.svg');
    assert.equal((await student.post('/api/posts', { form })).status, 400);

    const fake = postForm({ category: 'proyecto', title: 'Archivo falso', body: 'Texto disfrazado de imagen' }, [Buffer.from('hola, no soy un jpg')]);
    assert.equal((await student.post('/api/posts', { form: fake })).status, 400);

    const jpg = await testJpeg({ width: 50, height: 50 });
    const many = await student.post('/api/posts', { form: postForm({ category: 'proyecto', title: 'Muchas fotos', body: 'Intento subir cinco fotos' }, [jpg, jpg, jpg, jpg, jpg]) });
    assert.equal(many.status, 400);
    assert.match(many.data.error, /hasta 4/);
  });

  test('valida categoría, título y enlace', async () => {
    const bad = (fields) => student.post('/api/posts', { form: postForm({ category: 'proyecto', title: 'Título válido', body: 'Descripción suficientemente larga', ...fields }) });
    assert.equal((await bad({ category: 'deportes' })).status, 400);
    assert.equal((await bad({ title: 'no' })).status, 400);
    assert.equal((await bad({ body: 'corto' })).status, 400);
    assert.equal((await bad({ link: 'javascript:alert(1)' })).status, 400);
  });

  test('filtra por categoría, busca y pagina', async () => {
    const cats = ['emprendimiento', 'voluntariado', 'vacante', 'social'];
    for (const [i, category] of cats.entries()) {
      const r = await other.post('/api/posts', { form: postForm({ category, title: `Filtro ${category}`, body: `Publicación número ${i} de ${category}` }) });
      assert.equal(r.status, 201);
    }
    const vol = await student.get('/api/posts?category=voluntariado');
    assert.ok(vol.data.posts.length >= 1);
    assert.ok(vol.data.posts.every((p) => p.category === 'voluntariado'));
    assert.ok(vol.data.counts.voluntariado >= 1);
    assert.equal((await student.get('/api/posts?category=deportes')).status, 400);

    const search = await student.get(`/api/posts?q=${encodeURIComponent('Filtro vac')}`);
    assert.deepEqual(search.data.posts.map((p) => p.category), ['vacante']);
    const byPerson = await student.get(`/api/posts?q=${encodeURIComponent('Beto')}`);
    assert.ok(byPerson.data.posts.length >= 4);
    // Los comodines de SQL se buscan literalmente.
    assert.equal((await student.get('/api/posts?q=%25')).data.posts.length, 0);

    for (let i = 0; i < 12; i++) await other.post('/api/posts', { form: postForm({ category: 'social', title: `Página ${i}`, body: 'Relleno para paginar el feed' }) });
    const page1 = await student.get('/api/posts');
    assert.equal(page1.data.posts.length, 12);
    assert.ok(page1.data.nextCursor);
    const page2 = await student.get(`/api/posts?before=${page1.data.nextCursor}`);
    const ids1 = new Set(page1.data.posts.map((p) => p.id));
    assert.ok(page2.data.posts.length > 0);
    assert.ok(page2.data.posts.every((p) => !ids1.has(p.id) && p.id < page1.data.nextCursor));
  });

  test('reacciones y comentarios', async () => {
    const { data } = await student.post('/api/posts', { form: postForm({ category: 'social', title: 'Para reaccionar', body: 'Dale me inspira a esto' }) });
    const id = data.post.id;
    const r1 = await other.post(`/api/posts/${id}/reactions`);
    assert.deepEqual(r1.data, { reacted: true, reactions: 1 });
    const r2 = await other.post(`/api/posts/${id}/reactions`);
    assert.deepEqual(r2.data, { reacted: false, reactions: 0 });
    const c = await other.post(`/api/posts/${id}/comments`, { body: { body: '¡Me encanta! <script>alert(1)</script>' } });
    assert.equal(c.status, 201);
    assert.equal(c.data.comment.body, '¡Me encanta! <script>alert(1)</script>'); // se guarda tal cual; la interfaz lo escapa
    assert.equal((await other.post(`/api/posts/${id}/comments`, { body: { body: '   ' } })).status, 400);
    const detail = await student.get(`/api/posts/${id}`);
    assert.equal(detail.data.comments.length, 1);
    assert.equal(detail.data.post.comments, 1);
    // Solo el autor (o el equipo) puede borrar el comentario.
    assert.equal((await student.del(`/api/comments/${c.data.comment.id}`)).status, 403);
    assert.equal((await other.del(`/api/comments/${c.data.comment.id}`)).status, 200);
  });

  test('solo el autor o el equipo pueden eliminar una publicación', async () => {
    const { data } = await student.post('/api/posts', { form: postForm({ category: 'proyecto', title: 'Es mía', body: 'Nadie más la puede borrar' }, [await testJpeg()]) });
    const id = data.post.id;
    const imgUrl = data.post.images[0].url;
    assert.equal((await other.del(`/api/posts/${id}`)).status, 403);
    assert.equal((await student.del(`/api/posts/${id}`)).status, 200);
    assert.equal((await student.get(`/api/posts/${id}`)).status, 404);
    assert.equal((await student.get(imgUrl)).status, 404, 'la foto también se borra');
    const { data: d2 } = await other.post('/api/posts', { form: postForm({ category: 'proyecto', title: 'Moderable', body: 'El equipo puede borrarla' }) });
    assert.equal((await admin.del(`/api/posts/${d2.post.id}`)).status, 200);
  });

  test('reportes y moderación', async () => {
    const { data } = await other.post('/api/posts', { form: postForm({ category: 'social', title: 'Contenido dudoso', body: 'Algo que alguien va a reportar' }) });
    const id = data.post.id;
    assert.equal((await student.post('/api/reports', { body: { postId: id, reason: 'Spam o publicidad engañosa' } })).status, 201);
    assert.equal((await student.post('/api/reports', { body: { postId: id, reason: 'Otra vez' } })).status, 409);
    const open = await admin.get('/api/admin/reports');
    const rep = open.data.reports.find((x) => x.postId === id);
    assert.ok(rep);
    assert.equal(rep.author.name, 'Beto Otro');
    assert.equal((await admin.patch(`/api/admin/reports/${rep.id}`, { body: { action: 'hide' } })).status, 200);

    // Oculta: fuera del feed y del detalle para otros, visible para su autor y el equipo.
    const feed = await student.get('/api/posts?q=Contenido%20dudoso');
    assert.equal(feed.data.posts.length, 0);
    assert.equal((await student.get(`/api/posts/${id}`)).status, 404);
    assert.equal((await other.get(`/api/posts/${id}`)).data.post.status, 'hidden');
    assert.equal((await admin.get(`/api/posts/${id}`)).status, 200);
    assert.equal((await other.post(`/api/posts/${id}/comments`, { body: { body: 'hola' } })).status, 400);
    assert.ok(!(await admin.get('/api/admin/reports')).data.reports.some((x) => x.id === rep.id));

    // Volver a mostrar.
    await admin.patch(`/api/admin/posts/${id}`, { body: { status: 'visible' } });
    assert.equal((await student.get(`/api/posts/${id}`)).status, 200);
  });

  test('las publicaciones de cuentas suspendidas no se muestran', async () => {
    const code = await createCode(admin);
    const { c, r } = await registerStudent(srv.base, code.code, { name: 'Cuenta Suspendible' });
    const { data } = await c.post('/api/posts', { form: postForm({ category: 'proyecto', title: 'Antes de suspender', body: 'Esta se debe ocultar' }) });
    await admin.patch(`/api/admin/users/${r.data.user.id}`, { body: { status: 'suspended' } });
    assert.equal((await student.get(`/api/posts/${data.post.id}`)).status, 404);
    assert.equal((await student.get(`/api/users/${r.data.user.id}`)).status, 404);
    assert.equal((await admin.get(`/api/users/${r.data.user.id}`)).data.user.suspended, true);
  });
});

describe('Perfil', () => {
  test('editar datos, foto y contraseña', async () => {
    const code = await createCode(admin);
    const { c, body } = await registerStudent(srv.base, code.code);
    const upd = await c.patch('/api/me', { body: { name: 'Nombre Nuevo', bio: 'Me gusta ayudar', level: 'universidad', school: 'UANL' } });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.user.level, 'universidad');
    assert.equal((await c.patch('/api/me', { body: { level: 'equipo' } })).status, 400, 'nadie se pone "equipo" solo');

    const form = new FormData();
    form.append('avatar', new Blob([await testJpeg({ gps: true })], { type: 'image/jpeg' }), 'yo.jpg');
    const av = await c.post('/api/me/avatar', { form });
    assert.equal(av.status, 200);
    const pic = await c.get(av.data.user.avatar);
    const meta = await sharp(pic.data).metadata();
    assert.deepEqual([meta.width, meta.height, meta.exif], [320, 320, undefined]);

    assert.equal((await c.post('/api/me/password', { body: { current: 'incorrecta', next: 'nueva-clave-9' } })).status, 400);
    assert.equal((await c.post('/api/me/password', { body: { current: body.password, next: 'nueva-clave-9' } })).status, 200);
    assert.equal((await c.get('/api/me')).data.user.name, 'Nombre Nuevo', 'la sesión actual sigue abierta');
    const login = await client(srv.base).post('/api/auth/login', { body: { email: body.email, password: 'nueva-clave-9' } });
    assert.equal(login.status, 200);
  });

  test('el perfil público no expone el correo', async () => {
    const code = await createCode(admin);
    const { c, r } = await registerStudent(srv.base, code.code);
    const prof = await c.get(`/api/users/${r.data.user.id}`);
    assert.equal(prof.status, 200);
    assert.equal(prof.data.user.email, undefined);
    assert.equal(JSON.stringify(prof.data).includes('@test.mx'), false);
  });
});
