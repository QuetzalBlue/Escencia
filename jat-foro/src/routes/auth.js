import { Router } from 'express';
import {
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
  requireUser,
  selfUser,
  sessionCookieOptions,
  SESSION_COOKIE,
} from '../auth.js';
import { findUsableCode } from '../codes.js';
import { HttpError, badRequest, email, oneOf, rateLimiter, text } from '../http.js';
import { removeFiles, saveAvatar, upload } from '../images.js';

export const LEVELS = ['prepa', 'universidad'];

function password(value, field = 'La contraseña') {
  const v = typeof value === 'string' ? value : '';
  if (v.length < 8) throw badRequest(`${field} debe tener al menos 8 caracteres.`);
  if (v.length > 200) throw badRequest(`${field} es demasiado larga.`);
  return v;
}

export function authRoutes({ db, uploadsDir, secureCookies, limits }) {
  const r = Router();
  const authLimiter = rateLimiter({ windowMs: 15 * 60 * 1000, max: limits.auth });

  const startSession = (res, userId) => {
    const { token, expires } = createSession(db, userId);
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(secureCookies, expires));
  };

  // Paso 1 del registro: verificar el código antes de pedir los demás datos.
  r.post('/auth/check-code', authLimiter, (req, res) => {
    const row = findUsableCode(db, req.body?.code);
    res.json({ ok: true, code: row.code, label: row.label });
  });

  r.post('/auth/register', authLimiter, async (req, res) => {
    const b = req.body ?? {};
    const data = {
      name: text(b.name, { field: 'Tu nombre', min: 2, max: 80 }),
      email: email(b.email),
      password: password(b.password),
      level: oneOf(b.level, LEVELS, 'El nivel de estudios'),
      school: text(b.school, { field: 'Tu escuela', min: 2, max: 120 }),
      city: text(b.city, { field: 'Tu ciudad', max: 80, required: false }),
    };
    if (b.acceptRules !== true) throw badRequest('Debes aceptar las normas de la comunidad.');
    const passwordHash = await hashPassword(data.password);

    // Todo en una transacción: el código se revisa y se consume de forma atómica.
    const register = db.transaction(() => {
      const code = findUsableCode(db, b.code);
      if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(data.email)) {
        throw new HttpError(409, 'Ya existe una cuenta con ese correo. Inicia sesión.');
      }
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO users (email, password_hash, name, level, school, city, access_code_id)
           VALUES (@email, @passwordHash, @name, @level, @school, @city, @codeId)`,
        )
        .run({ ...data, passwordHash, codeId: code.id });
      db.prepare('UPDATE access_codes SET uses = uses + 1 WHERE id = ?').run(code.id);
      return Number(lastInsertRowid);
    });
    const userId = register();
    startSession(res, userId);
    res.status(201).json({ user: selfUser(db.prepare('SELECT * FROM users WHERE id = ?').get(userId)) });
  });

  r.post('/auth/login', authLimiter, async (req, res) => {
    const b = req.body ?? {};
    const mail = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    const user = mail ? db.prepare('SELECT * FROM users WHERE email = ?').get(mail) : null;
    const ok = user && (await verifyPassword(String(b.password ?? ''), user.password_hash));
    if (!ok) throw new HttpError(401, 'Correo o contraseña incorrectos.');
    if (user.status !== 'active') {
      throw new HttpError(403, 'Tu cuenta está suspendida. Escribe al equipo de Jóvenes Atiempo si crees que es un error.');
    }
    startSession(res, user.id);
    res.json({ user: selfUser(user) });
  });

  r.post('/auth/logout', (req, res) => {
    destroySession(db, req.sessionToken);
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(secureCookies));
    res.json({ ok: true });
  });

  r.get('/me', (req, res) => {
    res.json({ user: req.user ? selfUser(req.user) : null });
  });

  r.patch('/me', requireUser, (req, res) => {
    const b = req.body ?? {};
    const u = req.user;
    const levels = u.level === 'equipo' ? [...LEVELS, 'equipo'] : LEVELS;
    const data = {
      name: b.name !== undefined ? text(b.name, { field: 'Tu nombre', min: 2, max: 80 }) : u.name,
      level: b.level !== undefined ? oneOf(b.level, levels, 'El nivel de estudios') : u.level,
      school: b.school !== undefined ? text(b.school, { field: 'Tu escuela', min: 2, max: 120 }) : u.school,
      city: b.city !== undefined ? text(b.city, { field: 'Tu ciudad', max: 80, required: false }) : u.city,
      bio: b.bio !== undefined ? text(b.bio, { field: 'Tu descripción', max: 400, required: false }) : u.bio,
    };
    db.prepare('UPDATE users SET name=@name, level=@level, school=@school, city=@city, bio=@bio WHERE id=@id').run({ ...data, id: u.id });
    res.json({ user: selfUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) });
  });

  r.post('/me/avatar', requireUser, upload.single('avatar'), async (req, res) => {
    if (!req.file) throw badRequest('Elige una imagen para tu foto de perfil.');
    const name = await saveAvatar(req.file.buffer, uploadsDir);
    const old = req.user.avatar;
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(name, req.user.id);
    if (old) await removeFiles(uploadsDir, [old]);
    res.json({ user: selfUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
  });

  r.post('/me/password', requireUser, authLimiter, async (req, res) => {
    const b = req.body ?? {};
    if (!(await verifyPassword(String(b.current ?? ''), req.user.password_hash))) {
      throw badRequest('Tu contraseña actual no es correcta.');
    }
    const next = password(b.next, 'La nueva contraseña');
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(next), req.user.id);
    // Cierra las demás sesiones abiertas.
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user.id);
    startSession(res, req.user.id);
    res.json({ ok: true });
  });

  return r;
}
