import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { createApp, ensureAdmin } from '../../src/app.js';

/** Levanta el foro en un puerto libre con una base de datos temporal. */
export async function startServer(opts = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jat-test-'));
  const { app, db } = createApp({ dataDir, limits: { auth: 0 }, ...opts });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  await ensureAdmin(db, { email: 'admin@jat.test', password: 'admin-pass-123', name: 'Admin JAT' });
  return {
    base,
    db,
    dataDir,
    async close() {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      db.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

/** Cliente HTTP con su propia cookie de sesión (como un navegador). */
export function client(base) {
  let cookie = '';
  async function req(method, p, { body, form, csrf = true } = {}) {
    const headers = {};
    if (csrf) headers['X-JAT-Request'] = '1';
    if (cookie) headers.cookie = cookie;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(base + p, { method, headers, body: payload });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      if (pair.slice(0, i) === 'jat_sid') cookie = pair.slice(i + 1) ? `jat_sid=${pair.slice(i + 1)}` : '';
    }
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data, headers: res.headers };
  }
  return {
    get: (p, o) => req('GET', p, o),
    post: (p, o) => req('POST', p, o),
    patch: (p, o) => req('PATCH', p, o),
    del: (p, o) => req('DELETE', p, o),
    get cookie() {
      return cookie;
    },
  };
}

export async function loginAdmin(base) {
  const c = client(base);
  const r = await c.post('/api/auth/login', { body: { email: 'admin@jat.test', password: 'admin-pass-123' } });
  if (r.status !== 200) throw new Error(`login admin falló: ${r.status}`);
  return c;
}

export async function createCode(admin, body = {}) {
  const r = await admin.post('/api/admin/codes', { body: { label: 'Grupo de prueba', ...body } });
  if (r.status !== 201) throw new Error(`crear código falló: ${JSON.stringify(r.data)}`);
  return r.data.code;
}

let n = 0;
export async function registerStudent(base, code, overrides = {}) {
  const c = client(base);
  n += 1;
  const body = {
    code,
    name: `Estudiante ${n}`,
    email: `estudiante${n}-${Date.now()}@test.mx`,
    password: 'clave-segura-1',
    level: 'prepa',
    school: 'Prepa de prueba',
    acceptRules: true,
    ...overrides,
  };
  const r = await c.post('/api/auth/register', { body });
  return { c, r, body };
}

/** JPEG de prueba; con gps=true incluye una ubicación en los metadatos EXIF. */
export async function testJpeg({ gps = false, width = 640, height = 480 } = {}) {
  let img = sharp({ create: { width, height, channels: 3, background: '#7B4CA7' } }).jpeg();
  if (gps) img = img.withExif({ IFD0: { Copyright: 'test' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '25/1 40/1 12/1', GPSLongitudeRef: 'W', GPSLongitude: '100/1 18/1 36/1' } });
  return img.toBuffer();
}

export function postForm(fields, images = []) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  images.forEach((buf, i) => form.append('images', new Blob([buf], { type: 'image/jpeg' }), `foto${i}.jpg`));
  return form;
}
