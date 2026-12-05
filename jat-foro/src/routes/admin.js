import { Router } from 'express';
import crypto from 'node:crypto';
import { destroyUserSessions, hashPassword, requireAdmin } from '../auth.js';
import { codeView, generateCode, normalizeCode, validateCodeFormat } from '../codes.js';
import { HttpError, badRequest, intId, notFound, oneOf, text } from '../http.js';

function optionalPositiveInt(value, field) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 100000) throw badRequest(`${field} debe ser un número entero mayor a 0.`);
  return n;
}

function optionalDate(value) {
  if (value === undefined || value === null || value === '') return null;
  // Acepta "AAAA-MM-DD" (vence al final de ese día, hora de México) o una fecha ISO completa.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T23:59:59-06:00`) : new Date(value);
  if (Number.isNaN(d.getTime())) throw badRequest('La fecha de vencimiento no es válida.');
  return d.toISOString();
}

export function adminRoutes({ db }) {
  const r = Router();
  r.use(requireAdmin);

  r.get('/overview', (_req, res) => {
    const one = (sql) => db.prepare(sql).get().n;
    res.json({
      users: one("SELECT COUNT(*) AS n FROM users WHERE status = 'active'"),
      suspended: one("SELECT COUNT(*) AS n FROM users WHERE status = 'suspended'"),
      posts: one("SELECT COUNT(*) AS n FROM posts WHERE status = 'visible'"),
      hiddenPosts: one("SELECT COUNT(*) AS n FROM posts WHERE status = 'hidden'"),
      openReports: one("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"),
      activeCodes: one(
        `SELECT COUNT(*) AS n FROM access_codes WHERE active = 1
         AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now'))
         AND (max_uses IS NULL OR uses < max_uses)`,
      ),
    });
  });

  // ---- Códigos de acceso ----
  r.get('/codes', (_req, res) => {
    res.json({ codes: db.prepare('SELECT * FROM access_codes ORDER BY id DESC').all().map(codeView) });
  });

  r.post('/codes', (req, res) => {
    const b = req.body ?? {};
    const label = text(b.label, { field: 'La descripción del código', min: 2, max: 80 });
    const maxUses = optionalPositiveInt(b.maxUses, 'El límite de registros');
    const expiresAt = optionalDate(b.expiresAt);
    if (expiresAt && new Date(expiresAt) <= new Date()) throw badRequest('La fecha de vencimiento debe ser en el futuro.');
    let code = normalizeCode(b.code);
    if (code) validateCodeFormat(code);
    else {
      do code = generateCode();
      while (db.prepare('SELECT 1 FROM access_codes WHERE code = ?').get(code));
    }
    if (db.prepare('SELECT 1 FROM access_codes WHERE code = ?').get(code)) {
      throw new HttpError(409, 'Ese código ya existe. Elige otro.');
    }
    const { lastInsertRowid } = db
      .prepare('INSERT INTO access_codes (code, label, max_uses, expires_at, created_by) VALUES (?, ?, ?, ?, ?)')
      .run(code, label, maxUses, expiresAt, req.user.id);
    res.status(201).json({ code: codeView(db.prepare('SELECT * FROM access_codes WHERE id = ?').get(lastInsertRowid)) });
  });

  r.patch('/codes/:id', (req, res) => {
    const id = intId(req.params.id);
    const row = db.prepare('SELECT * FROM access_codes WHERE id = ?').get(id);
    if (!row) throw notFound('Ese código no existe.');
    const b = req.body ?? {};
    const next = {
      active: b.active !== undefined ? (b.active ? 1 : 0) : row.active,
      label: b.label !== undefined ? text(b.label, { field: 'La descripción del código', min: 2, max: 80 }) : row.label,
      max_uses: b.maxUses !== undefined ? optionalPositiveInt(b.maxUses, 'El límite de registros') : row.max_uses,
      expires_at: b.expiresAt !== undefined ? optionalDate(b.expiresAt) : row.expires_at,
    };
    db.prepare('UPDATE access_codes SET active=@active, label=@label, max_uses=@max_uses, expires_at=@expires_at WHERE id=@id').run({ ...next, id });
    res.json({ code: codeView(db.prepare('SELECT * FROM access_codes WHERE id = ?').get(id)) });
  });

  // ---- Usuarios ----
  r.get('/users', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const params = { q: `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` };
    const rows = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.level, u.school, u.city, u.role, u.status, u.created_at, c.code AS access_code,
                (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts
         FROM users u LEFT JOIN access_codes c ON c.id = u.access_code_id
         ${q ? "WHERE u.name LIKE @q ESCAPE '\\' OR u.email LIKE @q ESCAPE '\\' OR u.school LIKE @q ESCAPE '\\' OR c.code LIKE @q ESCAPE '\\'" : ''}
         ORDER BY u.id DESC LIMIT 500`,
      )
      .all(q ? params : {});
    res.json({
      users: rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        level: u.level,
        school: u.school,
        city: u.city,
        role: u.role,
        status: u.status,
        accessCode: u.access_code,
        posts: u.posts,
        createdAt: u.created_at,
      })),
    });
  });

  r.patch('/users/:id', (req, res) => {
    const id = intId(req.params.id);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!u) throw notFound('Ese usuario no existe.');
    const b = req.body ?? {};
    if (id === req.user.id) throw badRequest('No puedes cambiar tu propia cuenta desde aquí.');
    const status = b.status !== undefined ? oneOf(b.status, ['active', 'suspended'], 'El estado') : u.status;
    const role = b.role !== undefined ? oneOf(b.role, ['student', 'admin'], 'El rol') : u.role;
    db.prepare('UPDATE users SET status = ?, role = ? WHERE id = ?').run(status, role, id);
    // Suspender cierra la sesión de inmediato.
    if (status === 'suspended') destroyUserSessions(db, id);
    res.json({ ok: true, status, role });
  });

  // Contraseña temporal para quien la olvidó: el equipo se la comparte en persona.
  r.post('/users/:id/reset-password', async (req, res) => {
    const id = intId(req.params.id);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!u) throw notFound('Ese usuario no existe.');
    if (id === req.user.id) throw badRequest('Cambia tu propia contraseña desde tu perfil.');
    const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
    const pick = () => Array.from(crypto.randomBytes(4), (b) => alphabet[b % alphabet.length]).join('');
    const password = `${pick()}-${pick()}-${pick()}`;
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(password), id);
    destroyUserSessions(db, id);
    res.json({ password });
  });

  // ---- Moderación ----
  r.get('/reports', (req, res) => {
    const status = req.query.status ? oneOf(req.query.status, ['open', 'resolved', 'dismissed'], 'El estado') : 'open';
    const rows = db
      .prepare(
        `SELECT r.*, ru.name AS reporter_name,
                COALESCE(p.id, cp.id) AS target_post_id,
                COALESCE(p.title, cp.title) AS post_title,
                COALESCE(p.status, c.status) AS target_status,
                c.body AS comment_body,
                COALESCE(pu.name, cu.name) AS author_name,
                COALESCE(pu.id, cu.id) AS author_id
         FROM reports r
         JOIN users ru ON ru.id = r.reporter_id
         LEFT JOIN posts p ON p.id = r.post_id
         LEFT JOIN users pu ON pu.id = p.user_id
         LEFT JOIN comments c ON c.id = r.comment_id
         LEFT JOIN posts cp ON cp.id = c.post_id
         LEFT JOIN users cu ON cu.id = c.user_id
         WHERE r.status = ? ORDER BY r.id DESC LIMIT 200`,
      )
      .all(status);
    res.json({
      reports: rows.map((x) => ({
        id: x.id,
        type: x.post_id ? 'post' : 'comment',
        reason: x.reason,
        status: x.status,
        createdAt: x.created_at,
        reporter: x.reporter_name,
        postId: x.target_post_id,
        postTitle: x.post_title,
        commentId: x.comment_id,
        commentBody: x.comment_body,
        targetStatus: x.target_status,
        author: { id: x.author_id, name: x.author_name },
      })),
    });
  });

  r.patch('/reports/:id', (req, res) => {
    const id = intId(req.params.id);
    const rep = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
    if (!rep) throw notFound('Ese reporte no existe.');
    const action = oneOf(req.body?.action, ['hide', 'dismiss'], 'La acción');
    db.transaction(() => {
      if (action === 'hide') {
        if (rep.post_id) db.prepare("UPDATE posts SET status = 'hidden' WHERE id = ?").run(rep.post_id);
        else db.prepare("UPDATE comments SET status = 'hidden' WHERE id = ?").run(rep.comment_id);
      }
      // Cierra todos los reportes abiertos sobre el mismo contenido.
      db.prepare(
        `UPDATE reports SET status = ?, resolved_by = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
         WHERE status = 'open' AND (id = ? OR (post_id IS NOT NULL AND post_id = ?) OR (comment_id IS NOT NULL AND comment_id = ?))`,
      ).run(action === 'hide' ? 'resolved' : 'dismissed', req.user.id, id, rep.post_id, rep.comment_id);
    })();
    res.json({ ok: true });
  });

  r.patch('/posts/:id', (req, res) => {
    const id = intId(req.params.id);
    const status = oneOf(req.body?.status, ['visible', 'hidden'], 'El estado');
    const { changes } = db.prepare('UPDATE posts SET status = ? WHERE id = ?').run(status, id);
    if (!changes) throw notFound('Esa publicación no existe.');
    res.json({ ok: true, status });
  });

  r.patch('/comments/:id', (req, res) => {
    const id = intId(req.params.id);
    const status = oneOf(req.body?.status, ['visible', 'hidden'], 'El estado');
    const { changes } = db.prepare('UPDATE comments SET status = ? WHERE id = ?').run(status, id);
    if (!changes) throw notFound('Ese comentario no existe.');
    res.json({ ok: true, status });
  });

  return r;
}
