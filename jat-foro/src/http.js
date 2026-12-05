// Utilidades HTTP: errores con mensaje para el usuario y validación de entradas.

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new HttpError(400, msg, details);
export const notFound = (msg = 'No encontramos lo que buscas.') => new HttpError(404, msg);
export const forbidden = (msg = 'No tienes permiso para hacer esto.') => new HttpError(403, msg);

/** Texto obligatorio u opcional, recortado y con límites de longitud. */
export function text(value, { field, min = 0, max = 1000, required = true }) {
  const v = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
  if (!v && required) throw badRequest(`${field} es obligatorio.`);
  if (v && v.length < min) throw badRequest(`${field} debe tener al menos ${min} caracteres.`);
  if (v.length > max) throw badRequest(`${field} debe tener máximo ${max} caracteres.`);
  return v;
}

export function oneOf(value, options, field) {
  if (!options.includes(value)) throw badRequest(`${field} no es válido.`);
  return value;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function email(value) {
  const v = text(value, { field: 'El correo', max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(v)) throw badRequest('Escribe un correo válido.');
  return v;
}

export function url(value, field = 'El enlace') {
  const v = text(value, { field, max: 500, required: false });
  if (!v) return '';
  let parsed;
  try {
    parsed = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    throw badRequest(`${field} no es una dirección válida.`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) {
    throw badRequest(`${field} no es una dirección válida.`);
  }
  return parsed.toString();
}

export function intId(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw notFound();
  return n;
}

/** Limitador de intentos en memoria (ventana fija por clave). */
export function rateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }, windowMs);
  timer.unref();
  return (req, _res, next) => {
    if (!max) return next();
    const key = `${req.ip}|${req.path}`;
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) return next(new HttpError(429, message || 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'));
    next();
  };
}
