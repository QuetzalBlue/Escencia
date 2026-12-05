// API simulada para la demo estática (npm run build:demo).
// Reemplaza a public/js/lib/api.js: mismos endpoints, mismas respuestas y mismos mensajes que el
// servidor, pero con los datos en la memoria de la pestaña. Se borra todo al recargar.
import { codeProblem, codeView, generateCode, normalizeCode, validateCodeFormat } from '../src/codes.js';
import { HttpError, badRequest, email as emailField, forbidden, intId, notFound, oneOf, text, url } from '../src/http.js';
import {
  DEMO_ADMIN,
  DEMO_CODES,
  DEMO_COMMENTS,
  DEMO_PASSWORD,
  DEMO_POSTS,
  DEMO_REPORTS,
  DEMO_STUDENTS,
  demoImageSize,
  demoReacts,
  illustration,
} from '../scripts/demo-content.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);

const CATEGORIES = ['proyecto', 'emprendimiento', 'voluntariado', 'vacante', 'social'];
const LEVELS = ['prepa', 'universidad'];
const PAGE_SIZE = 12;
const MAX_IMAGES = 4;
const MAX_IMAGE_MB = 10;

// ---------- Datos en memoria ----------
const db = { users: [], codes: [], posts: [], comments: [], reactions: new Set(), reports: [] };
const seq = { users: 0, codes: 0, posts: 0, comments: 0, reports: 0 };
const nextId = (table) => ++seq[table];
const nowIso = () => new Date().toISOString();
const ago = (hours) => new Date(Date.now() - hours * 3600e3).toISOString();
let sessionUserId = null;

const byId = (table, id) => db[table].find((r) => r.id === id);
const userById = (id) => byId('users', id);
const reactionKey = (postId, userId) => `${postId}:${userId}`;
const reactionCount = (postId) => [...db.reactions].filter((k) => k.startsWith(`${postId}:`)).length;

function seed() {
  const ids = {};
  const addUser = (u) => {
    const row = { id: nextId('users'), status: 'active', bio: '', city: '', avatar: null, created_at: ago(24 * 90), ...u };
    db.users.push(row);
    return row.id;
  };
  const { key: _k, ...admin } = DEMO_ADMIN;
  ids.admin = addUser({ ...admin, password: DEMO_PASSWORD, role: 'admin', access_code_id: null });

  const codeIds = {};
  for (const [code, label, maxUses, uses, days, active] of DEMO_CODES) {
    const id = nextId('codes');
    codeIds[code] = id;
    db.codes.push({
      id,
      code,
      label,
      max_uses: maxUses,
      uses,
      expires_at: days == null ? null : new Date(Date.now() + days * 864e5).toISOString(),
      active: active ? 1 : 0,
      created_by: ids.admin,
      created_at: ago(24 * 90),
    });
  }
  for (const [key, email, name, level, school, city, bio, code] of DEMO_STUDENTS) {
    ids[key] = addUser({ email, name, level, school, city, bio, password: DEMO_PASSWORD, role: 'student', access_code_id: codeIds[code] });
    byId('codes', codeIds[code]).uses += 1;
  }

  const postIds = [];
  DEMO_POSTS.forEach(([who, category, title, body, community, link, nImages, hoursAgo], k) => {
    const images = Array.from({ length: nImages }, (_, i) => {
      const [w, h] = demoImageSize(i);
      const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(illustration((k + 1) * 7 + i, w, h))}`;
      return { url: src, small: src, width: w, height: h };
    });
    const id = nextId('posts');
    postIds.push(id);
    db.posts.push({ id, user_id: ids[who], category, title, body, community, link: link ? `https://${link}/` : '', status: 'visible', images, created_at: ago(hoursAgo) });
    DEMO_STUDENTS.forEach(([key], i) => demoReacts(k, i) && db.reactions.add(reactionKey(id, ids[key])));
  });
  DEMO_COMMENTS.forEach(([k, who, body], i) => {
    db.comments.push({ id: nextId('comments'), post_id: postIds[k], user_id: ids[who], body, status: 'visible', created_at: ago(DEMO_POSTS[k][7] - 1 - i) });
  });
  for (const [k, who, reason] of DEMO_REPORTS) {
    db.reports.push({ id: nextId('reports'), post_id: postIds[k], comment_id: null, reporter_id: ids[who], reason, status: 'open', created_at: ago(5) });
  }
}
seed();

// ---------- Vistas (mismas formas que el servidor) ----------
function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, level: u.level, school: u.school, city: u.city, bio: u.bio, avatar: u.avatar, role: u.role, createdAt: u.created_at };
}
const selfUser = (u) => ({ ...publicUser(u), email: u.email, status: u.status });

function postView(p, viewer) {
  const a = userById(p.user_id);
  return {
    id: p.id,
    category: p.category,
    title: p.title,
    body: p.body,
    community: p.community,
    link: p.link,
    status: p.status,
    createdAt: p.created_at,
    author: { ...publicUser(a), bio: '', createdAt: null },
    authorSuspended: a.status !== 'active',
    images: p.images.map((img) => ({ ...img })),
    reactions: reactionCount(p.id),
    comments: db.comments.filter((c) => c.post_id === p.id && c.status === 'visible').length,
    reacted: db.reactions.has(reactionKey(p.id, viewer.id)),
    canDelete: viewer.role === 'admin' || viewer.id === p.user_id,
  };
}

function commentView(c, viewer) {
  const a = userById(c.user_id);
  return {
    id: c.id,
    body: c.body,
    status: c.status,
    createdAt: c.created_at,
    author: publicUser({ id: a.id, name: a.name, level: a.level, school: a.school, avatar: a.avatar, role: a.role }),
    canDelete: viewer.role === 'admin' || viewer.id === c.user_id,
  };
}

const visibleToAll = (p) => p.status === 'visible' && userById(p.user_id).status === 'active';

function queryPosts(viewer, { category, q, authorId, before, includeHidden = false }) {
  const needle = q ? q.toLocaleLowerCase('es') : '';
  const has = (s) => String(s || '').toLocaleLowerCase('es').includes(needle);
  const rows = db.posts
    .filter((p) => includeHidden || visibleToAll(p))
    .filter((p) => !category || p.category === category)
    .filter((p) => !authorId || p.user_id === authorId)
    .filter((p) => !before || p.id < before)
    .filter((p) => {
      if (!needle) return true;
      const a = userById(p.user_id);
      return has(p.title) || has(p.body) || has(p.community) || has(a.name) || has(a.school);
    })
    .sort((x, y) => y.id - x.id);
  const page = rows.slice(0, PAGE_SIZE);
  return { posts: page.map((p) => postView(p, viewer)), nextCursor: rows.length > PAGE_SIZE ? page[page.length - 1].id : null };
}

function categoryCounts() {
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  for (const p of db.posts) if (visibleToAll(p)) counts[p.category] += 1;
  return counts;
}

function loadPost(viewer, id) {
  const p = byId('posts', id);
  if (!p) throw notFound('Esta publicación no existe o fue eliminada.');
  if (!visibleToAll(p) && viewer.role !== 'admin' && viewer.id !== p.user_id) throw notFound('Esta publicación no existe o fue eliminada.');
  return p;
}

// ---------- Validaciones del servidor que no se exportan ----------
function password(value, field = 'La contraseña') {
  const v = typeof value === 'string' ? value : '';
  if (v.length < 8) throw badRequest(`${field} debe tener al menos 8 caracteres.`);
  if (v.length > 200) throw badRequest(`${field} es demasiado larga.`);
  return v;
}
function optionalPositiveInt(value, field) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 100000) throw badRequest(`${field} debe ser un número entero mayor a 0.`);
  return n;
}
function optionalDate(value) {
  if (value === undefined || value === null || value === '') return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T23:59:59-06:00`) : new Date(value);
  if (Number.isNaN(d.getTime())) throw badRequest('La fecha de vencimiento no es válida.');
  return d.toISOString();
}
function findUsableCode(raw) {
  const code = normalizeCode(raw);
  const row = code ? db.codes.find((c) => c.code === code) : null;
  const problem = codeProblem(row);
  if (problem) throw badRequest(problem);
  return row;
}
const formText = (form, name) => {
  const v = form?.get(name);
  return typeof v === 'string' ? v : undefined;
};

// ---------- Imágenes: se re-codifican en el navegador (como el servidor, sin metadatos EXIF/GPS) ----------
async function decodeImage(file) {
  if (!(file instanceof Blob) || !/^image\//.test(file.type) || file.type === 'image/svg+xml') {
    throw badRequest('Solo se permiten imágenes (JPG, PNG, WebP, GIF o HEIC).');
  }
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) throw badRequest(`Cada imagen debe pesar menos de ${MAX_IMAGE_MB} MB.`);
  try {
    return await createImageBitmap(file);
  } catch {
    throw badRequest('Uno de los archivos no es una imagen válida.');
  }
}
async function encode(bmp, { max, cover = 0, quality = 0.82 }) {
  let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height, w, h;
  if (cover) {
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2;
    sy = (sh - side) / 2;
    sw = sh = side;
    w = h = Math.min(cover, side);
  } else {
    const scale = Math.min(1, max / Math.max(sw, sh));
    w = Math.max(1, Math.round(sw * scale));
    h = Math.max(1, Math.round(sh * scale));
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  if (!blob) throw badRequest('No pudimos procesar la imagen. Prueba con otra.');
  return { url: URL.createObjectURL(blob), width: w, height: h };
}
const revoke = (u) => typeof u === 'string' && u.startsWith('blob:') && URL.revokeObjectURL(u);

// ---------- Rutas ----------
const routes = [];
const on = (method, pattern, access, handler) => routes.push({ method, re: new RegExp(`^${pattern}$`), access, handler });

on('GET', '/me', null, ({ user }) => ({ user: user ? selfUser(user) : null }));

on('POST', '/auth/check-code', null, ({ body }) => {
  const row = findUsableCode(body?.code);
  return { ok: true, code: row.code, label: row.label };
});

on('POST', '/auth/register', null, ({ body: b = {} }) => {
  const data = {
    name: text(b.name, { field: 'Tu nombre', min: 2, max: 80 }),
    email: emailField(b.email),
    password: password(b.password),
    level: oneOf(b.level, LEVELS, 'El nivel de estudios'),
    school: text(b.school, { field: 'Tu escuela', min: 2, max: 120 }),
    city: text(b.city, { field: 'Tu ciudad', max: 80, required: false }),
  };
  if (b.acceptRules !== true) throw badRequest('Debes aceptar las normas de la comunidad.');
  const code = findUsableCode(b.code);
  if (db.users.some((u) => u.email.toLowerCase() === data.email)) throw new HttpError(409, 'Ya existe una cuenta con ese correo. Inicia sesión.');
  const id = nextId('users');
  db.users.push({ id, ...data, bio: '', avatar: null, role: 'student', status: 'active', access_code_id: code.id, created_at: nowIso() });
  code.uses += 1;
  sessionUserId = id;
  return { user: selfUser(userById(id)) };
});

on('POST', '/auth/login', null, ({ body: b = {} }) => {
  const mail = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const user = mail ? db.users.find((u) => u.email.toLowerCase() === mail) : null;
  if (!user || user.password !== String(b.password ?? '')) throw new HttpError(401, 'Correo o contraseña incorrectos.');
  if (user.status !== 'active') throw new HttpError(403, 'Tu cuenta está suspendida. Escribe al equipo de Jóvenes Atiempo si crees que es un error.');
  sessionUserId = user.id;
  return { user: selfUser(user) };
});

on('POST', '/auth/logout', null, () => {
  sessionUserId = null;
  return { ok: true };
});

on('PATCH', '/me', 'user', ({ user: u, body: b = {} }) => {
  const levels = u.level === 'equipo' ? [...LEVELS, 'equipo'] : LEVELS;
  Object.assign(u, {
    name: b.name !== undefined ? text(b.name, { field: 'Tu nombre', min: 2, max: 80 }) : u.name,
    level: b.level !== undefined ? oneOf(b.level, levels, 'El nivel de estudios') : u.level,
    school: b.school !== undefined ? text(b.school, { field: 'Tu escuela', min: 2, max: 120 }) : u.school,
    city: b.city !== undefined ? text(b.city, { field: 'Tu ciudad', max: 80, required: false }) : u.city,
    bio: b.bio !== undefined ? text(b.bio, { field: 'Tu descripción', max: 400, required: false }) : u.bio,
  });
  return { user: selfUser(u) };
});

on('POST', '/me/avatar', 'user', async ({ user, form }) => {
  const file = form?.get('avatar');
  if (!(file instanceof Blob) || !file.size) throw badRequest('Elige una imagen para tu foto de perfil.');
  const { url: src } = await encode(await decodeImage(file), { cover: 320 });
  revoke(user.avatar);
  user.avatar = src;
  return { user: selfUser(user) };
});

on('POST', '/me/password', 'user', ({ user, body: b = {} }) => {
  if (user.password !== String(b.current ?? '')) throw badRequest('Tu contraseña actual no es correcta.');
  user.password = password(b.next, 'La nueva contraseña');
  return { ok: true };
});

on('GET', '/posts', 'user', ({ user, query }) => {
  const category = query.get('category') ? oneOf(query.get('category'), CATEGORIES, 'La categoría') : null;
  const q = (query.get('q') || '').trim().slice(0, 80);
  const before = query.get('before') ? intId(query.get('before')) : null;
  const result = queryPosts(user, { category, q, before });
  return before ? result : { ...result, counts: categoryCounts() };
});

on('GET', '/posts/(\\d+)', 'user', ({ user, params: [id] }) => {
  const p = loadPost(user, intId(id));
  const isAdmin = user.role === 'admin';
  const comments = db.comments
    .filter((c) => c.post_id === p.id && (isAdmin || (c.status === 'visible' && userById(c.user_id).status === 'active')))
    .sort((x, y) => x.id - y.id)
    .map((c) => commentView(c, user));
  return { post: postView(p, user), comments };
});

on('POST', '/posts', 'user', async ({ user, form }) => {
  const data = {
    category: oneOf(formText(form, 'category'), CATEGORIES, 'La categoría'),
    title: text(formText(form, 'title'), { field: 'El título', min: 4, max: 120 }),
    body: text(formText(form, 'body'), { field: 'La descripción', min: 10, max: 5000 }),
    community: text(formText(form, 'community'), { field: 'La comunidad', max: 120, required: false }),
    link: url(formText(form, 'link')),
  };
  const files = (form?.getAll('images') || []).filter((f) => f instanceof Blob && f.size);
  if (files.length > MAX_IMAGES) throw badRequest(`Puedes subir hasta ${MAX_IMAGES} imágenes.`);
  const images = [];
  try {
    for (const f of files) {
      const bmp = await decodeImage(f);
      const large = await encode(bmp, { max: 1600 });
      const small = await encode(bmp, { max: 720, quality: 0.78 });
      images.push({ url: large.url, small: small.url, width: large.width, height: large.height });
    }
  } catch (err) {
    images.forEach((i) => (revoke(i.url), revoke(i.small)));
    throw err;
  }
  const id = nextId('posts');
  db.posts.push({ id, user_id: user.id, ...data, status: 'visible', images, created_at: nowIso() });
  return { post: postView(byId('posts', id), user) };
});

function deletePost(p) {
  p.images.forEach((i) => (revoke(i.url), revoke(i.small)));
  const commentIds = new Set(db.comments.filter((c) => c.post_id === p.id).map((c) => c.id));
  db.posts = db.posts.filter((x) => x.id !== p.id);
  db.comments = db.comments.filter((c) => c.post_id !== p.id);
  for (const k of [...db.reactions]) if (k.startsWith(`${p.id}:`)) db.reactions.delete(k);
  db.reports = db.reports.filter((r) => r.post_id !== p.id && !commentIds.has(r.comment_id));
}

on('DELETE', '/posts/(\\d+)', 'user', ({ user, params: [id] }) => {
  const p = loadPost(user, intId(id));
  if (user.role !== 'admin' && p.user_id !== user.id) throw forbidden();
  deletePost(p);
  return { ok: true };
});

on('POST', '/posts/(\\d+)/reactions', 'user', ({ user, params: [id] }) => {
  const p = loadPost(user, intId(id));
  const key = reactionKey(p.id, user.id);
  const reacted = !db.reactions.has(key);
  if (reacted) db.reactions.add(key);
  else db.reactions.delete(key);
  return { reacted, reactions: reactionCount(p.id) };
});

on('POST', '/posts/(\\d+)/comments', 'user', ({ user, params: [id], body }) => {
  const p = loadPost(user, intId(id));
  if (p.status !== 'visible') throw badRequest('No se puede comentar una publicación oculta.');
  const text_ = text(body?.body, { field: 'El comentario', min: 1, max: 2000 });
  const c = { id: nextId('comments'), post_id: p.id, user_id: user.id, body: text_, status: 'visible', created_at: nowIso() };
  db.comments.push(c);
  return { comment: commentView(c, user) };
});

on('DELETE', '/comments/(\\d+)', 'user', ({ user, params: [id] }) => {
  const c = byId('comments', intId(id));
  if (!c) throw notFound('Este comentario ya no existe.');
  if (user.role !== 'admin' && c.user_id !== user.id) throw forbidden();
  db.comments = db.comments.filter((x) => x.id !== c.id);
  db.reports = db.reports.filter((r) => r.comment_id !== c.id);
  return { ok: true };
});

on('POST', '/reports', 'user', ({ user, body: b = {} }) => {
  const reason = text(b.reason, { field: 'El motivo', min: 3, max: 300 });
  let postId = null;
  let commentId = null;
  if (b.postId) {
    postId = loadPost(user, intId(b.postId)).id;
  } else if (b.commentId) {
    const c = byId('comments', intId(b.commentId));
    if (!c) throw notFound('Este comentario ya no existe.');
    loadPost(user, c.post_id);
    commentId = c.id;
  } else {
    throw badRequest('Indica qué quieres reportar.');
  }
  const dup = db.reports.some((r) => r.status === 'open' && r.reporter_id === user.id && (postId ? r.post_id === postId : r.comment_id === commentId));
  if (dup) throw new HttpError(409, 'Ya reportaste esto. El equipo lo está revisando.');
  db.reports.push({ id: nextId('reports'), post_id: postId, comment_id: commentId, reporter_id: user.id, reason, status: 'open', created_at: nowIso() });
  return { ok: true };
});

on('GET', '/users/(\\d+)', 'user', ({ user, params: [rawId], query }) => {
  const id = intId(rawId);
  const u = userById(id);
  const isSelf = user.id === id;
  const isAdmin = user.role === 'admin';
  if (!u || (u.status !== 'active' && !isAdmin)) throw notFound('Este perfil no existe.');
  const before = query.get('before') ? intId(query.get('before')) : null;
  const result = queryPosts(user, { authorId: id, before, includeHidden: isSelf || isAdmin });
  const own = db.posts.filter((p) => p.user_id === id);
  const stats = {
    posts: own.filter((p) => p.status === 'visible').length,
    reactions: own.reduce((n, p) => n + reactionCount(p.id), 0),
  };
  return { user: { ...publicUser(u), suspended: u.status !== 'active' }, stats, ...result };
});

// ---- Panel del equipo ----
on('GET', '/admin/overview', 'admin', () => ({
  users: db.users.filter((u) => u.status === 'active').length,
  suspended: db.users.filter((u) => u.status === 'suspended').length,
  posts: db.posts.filter((p) => p.status === 'visible').length,
  hiddenPosts: db.posts.filter((p) => p.status === 'hidden').length,
  openReports: db.reports.filter((r) => r.status === 'open').length,
  activeCodes: db.codes.filter((c) => !codeProblem(c)).length,
}));

on('GET', '/admin/codes', 'admin', () => ({ codes: [...db.codes].sort((a, b) => b.id - a.id).map(codeView) }));

on('POST', '/admin/codes', 'admin', ({ user, body: b = {} }) => {
  const label = text(b.label, { field: 'La descripción del código', min: 2, max: 80 });
  const maxUses = optionalPositiveInt(b.maxUses, 'El límite de registros');
  const expiresAt = optionalDate(b.expiresAt);
  if (expiresAt && new Date(expiresAt) <= new Date()) throw badRequest('La fecha de vencimiento debe ser en el futuro.');
  let code = normalizeCode(b.code);
  const exists = (c) => db.codes.some((x) => x.code === c);
  if (code) validateCodeFormat(code);
  else {
    do code = generateCode();
    while (exists(code));
  }
  if (exists(code)) throw new HttpError(409, 'Ese código ya existe. Elige otro.');
  const row = { id: nextId('codes'), code, label, max_uses: maxUses, uses: 0, expires_at: expiresAt, active: 1, created_by: user.id, created_at: nowIso() };
  db.codes.push(row);
  return { code: codeView(row) };
});

on('PATCH', '/admin/codes/(\\d+)', 'admin', ({ params: [id], body: b = {} }) => {
  const row = byId('codes', intId(id));
  if (!row) throw notFound('Ese código no existe.');
  Object.assign(row, {
    active: b.active !== undefined ? (b.active ? 1 : 0) : row.active,
    label: b.label !== undefined ? text(b.label, { field: 'La descripción del código', min: 2, max: 80 }) : row.label,
    max_uses: b.maxUses !== undefined ? optionalPositiveInt(b.maxUses, 'El límite de registros') : row.max_uses,
    expires_at: b.expiresAt !== undefined ? optionalDate(b.expiresAt) : row.expires_at,
  });
  return { code: codeView(row) };
});

on('GET', '/admin/users', 'admin', ({ query }) => {
  const q = (query.get('q') || '').trim().slice(0, 80).toLocaleLowerCase('es');
  const codeOf = (u) => (u.access_code_id ? byId('codes', u.access_code_id)?.code ?? null : null);
  const users = db.users
    .filter((u) => !q || [u.name, u.email, u.school, codeOf(u)].some((s) => String(s || '').toLocaleLowerCase('es').includes(q)))
    .sort((a, b) => b.id - a.id)
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      level: u.level,
      school: u.school,
      city: u.city,
      role: u.role,
      status: u.status,
      accessCode: codeOf(u),
      posts: db.posts.filter((p) => p.user_id === u.id).length,
      createdAt: u.created_at,
    }));
  return { users };
});

on('PATCH', '/admin/users/(\\d+)', 'admin', ({ user: me, params: [rawId], body: b = {} }) => {
  const id = intId(rawId);
  const u = userById(id);
  if (!u) throw notFound('Ese usuario no existe.');
  if (id === me.id) throw badRequest('No puedes cambiar tu propia cuenta desde aquí.');
  u.status = b.status !== undefined ? oneOf(b.status, ['active', 'suspended'], 'El estado') : u.status;
  u.role = b.role !== undefined ? oneOf(b.role, ['student', 'admin'], 'El rol') : u.role;
  return { ok: true, status: u.status, role: u.role };
});

on('POST', '/admin/users/(\\d+)/reset-password', 'admin', ({ user: me, params: [rawId] }) => {
  const id = intId(rawId);
  const u = userById(id);
  if (!u) throw notFound('Ese usuario no existe.');
  if (id === me.id) throw badRequest('Cambia tu propia contraseña desde tu perfil.');
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const pick = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => alphabet[n % alphabet.length]).join('');
  u.password = `${pick()}-${pick()}-${pick()}`;
  return { password: u.password };
});

on('GET', '/admin/reports', 'admin', ({ query }) => {
  const status = query.get('status') ? oneOf(query.get('status'), ['open', 'resolved', 'dismissed'], 'El estado') : 'open';
  const reports = db.reports
    .filter((r) => r.status === status)
    .sort((a, b) => b.id - a.id)
    .map((r) => {
      const c = r.comment_id ? byId('comments', r.comment_id) : null;
      const p = byId('posts', r.post_id ?? c?.post_id);
      const author = userById(r.post_id ? p?.user_id : c?.user_id);
      return {
        id: r.id,
        type: r.post_id ? 'post' : 'comment',
        reason: r.reason,
        status: r.status,
        createdAt: r.created_at,
        reporter: userById(r.reporter_id)?.name,
        postId: p?.id ?? null,
        postTitle: p?.title ?? null,
        commentId: r.comment_id,
        commentBody: c?.body ?? null,
        targetStatus: r.post_id ? p?.status : c?.status,
        author: { id: author?.id ?? null, name: author?.name ?? null },
      };
    });
  return { reports };
});

on('PATCH', '/admin/reports/(\\d+)', 'admin', ({ user, params: [id], body }) => {
  const rep = byId('reports', intId(id));
  if (!rep) throw notFound('Ese reporte no existe.');
  const action = oneOf(body?.action, ['hide', 'dismiss'], 'La acción');
  if (action === 'hide') {
    const target = rep.post_id ? byId('posts', rep.post_id) : byId('comments', rep.comment_id);
    if (target) target.status = 'hidden';
  }
  for (const r of db.reports) {
    const same = r.id === rep.id || (rep.post_id && r.post_id === rep.post_id) || (rep.comment_id && r.comment_id === rep.comment_id);
    if (r.status === 'open' && same) Object.assign(r, { status: action === 'hide' ? 'resolved' : 'dismissed', resolved_by: user.id, resolved_at: nowIso() });
  }
  return { ok: true };
});

on('PATCH', '/admin/posts/(\\d+)', 'admin', ({ params: [id], body }) => {
  const status = oneOf(body?.status, ['visible', 'hidden'], 'El estado');
  const p = byId('posts', intId(id));
  if (!p) throw notFound('Esa publicación no existe.');
  p.status = status;
  return { ok: true, status };
});

on('PATCH', '/admin/comments/(\\d+)', 'admin', ({ params: [id], body }) => {
  const status = oneOf(body?.status, ['visible', 'hidden'], 'El estado');
  const c = byId('comments', intId(id));
  if (!c) throw notFound('Ese comentario no existe.');
  c.status = status;
  return { ok: true, status };
});

// ---------- Punto de entrada (misma firma que public/js/lib/api.js) ----------
const pause = () => new Promise((r) => setTimeout(r, 120 + Math.random() * 160));

async function dispatch(method, path, { body, form }) {
  const [pathname, qs = ''] = path.split('?');
  const user = sessionUserId ? userById(sessionUserId) : null;
  const viewer = user && user.status === 'active' ? user : null;
  if (user && !viewer) sessionUserId = null; // una cuenta suspendida pierde la sesión
  let methodMatched = false;
  for (const r of routes) {
    const m = pathname.match(r.re);
    if (!m) continue;
    if (r.method !== method) {
      methodMatched = true;
      continue;
    }
    if (r.access && !viewer) throw new HttpError(401, 'Inicia sesión para continuar.');
    if (r.access === 'admin' && viewer.role !== 'admin') throw forbidden('Esta sección es solo para el equipo de Jóvenes Atiempo.');
    return r.handler({ user: viewer, params: m.slice(1), query: new URLSearchParams(qs), body, form });
  }
  throw methodMatched ? new HttpError(405, 'Método no permitido.') : notFound();
}

export async function api(path, { method = 'GET', body, form } = {}) {
  await pause();
  try {
    const data = await dispatch(method, path, { body: body === undefined ? undefined : JSON.parse(JSON.stringify(body)), form });
    return JSON.parse(JSON.stringify(data));
  } catch (err) {
    if (!(err instanceof HttpError)) {
      console.error(err);
      throw new ApiError(500, 'Algo salió mal. Inténtalo de nuevo.');
    }
    if (err.status === 401 && onUnauthorized && !path.startsWith('/auth/')) onUnauthorized();
    throw new ApiError(err.status, err.message);
  }
}
