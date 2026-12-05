import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError, forbidden } from './http.js';

const scrypt = promisify(crypto.scrypt);
const KEYLEN = 64;
export const SESSION_COOKIE = 'jat_sid';
const SESSION_DAYS = 30;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, KEYLEN);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, saltB64, hashB64] = String(stored).split('$');
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), userId, expires);
  return { token, expires };
}

export function destroySession(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
}

export function destroyUserSessions(db, userId) {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function sessionCookieOptions(secure, expires) {
  return { httpOnly: true, sameSite: 'lax', secure, path: '/', ...(expires ? { expires: new Date(expires) } : {}) };
}

/** Carga req.user a partir de la cookie de sesión (si es válida y la cuenta está activa). */
export function loadUser(db) {
  const stmt = db.prepare(`
    SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now') AND u.status = 'active'`);
  return (req, _res, next) => {
    req.sessionToken = readCookie(req, SESSION_COOKIE);
    req.user = req.sessionToken ? stmt.get(sha256(req.sessionToken)) || null : null;
    next();
  };
}

export function requireUser(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Inicia sesión para continuar.'));
  next();
}

export function requireAdmin(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Inicia sesión para continuar.'));
  if (req.user.role !== 'admin') return next(forbidden('Esta sección es solo para el equipo de Jóvenes Atiempo.'));
  next();
}

/**
 * Protección CSRF: toda petición que modifica datos debe traer la cabecera X-JAT-Request,
 * que un formulario de otro sitio no puede enviar. Se suma a las cookies SameSite=Lax.
 */
export function csrfGuard(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-jat-request') !== '1') return next(forbidden('Solicitud no permitida.'));
  next();
}

/** Datos públicos de un usuario (nunca exponer correo ni hash). */
export function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    level: u.level,
    school: u.school,
    city: u.city,
    bio: u.bio,
    avatar: u.avatar ? `/uploads/${u.avatar}` : null,
    role: u.role,
    createdAt: u.created_at,
  };
}

/** Datos de la cuenta propia. */
export function selfUser(u) {
  return { ...publicUser(u), email: u.email, status: u.status };
}
