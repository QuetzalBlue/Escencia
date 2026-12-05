import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import multer from 'multer';
import { csrfGuard, hashPassword, loadUser, requireUser } from './auth.js';
import { openDb } from './db.js';
import { HttpError } from './http.js';
import { multerErrorMessage } from './images.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { postRoutes } from './routes/posts.js';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const fontsDir = path.dirname(require.resolve('@fontsource/poppins/files/poppins-latin-400-normal.woff2'));
const bootstrapJs = require.resolve('bootstrap/dist/js/bootstrap.bundle.min.js');

/**
 * Crea la aplicación del foro.
 * @param {object} opts
 * @param {string} opts.dataDir carpeta para la base de datos y las imágenes subidas
 * @param {boolean} [opts.secureCookies] cookies solo por HTTPS (producción)
 * @param {boolean|number|string} [opts.trustProxy] detrás de un proxy (Render, Railway, Nginx…)
 * @param {{auth:number}} [opts.limits] intentos de login/registro por IP cada 15 min (0 = sin límite)
 */
export function createApp({ dataDir, secureCookies = false, trustProxy = false, limits = { auth: 20 } }) {
  const uploadsDir = path.join(dataDir, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  const db = openDb(path.join(dataDir, 'foro.db'));

  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          ...(secureCookies ? { upgradeInsecureRequests: [] } : {}),
        },
      },
      strictTransportSecurity: secureCookies,
      crossOriginEmbedderPolicy: false,
    }),
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(loadUser(db));

  // Archivos públicos: la app, la marca, las fuentes y el JavaScript de Bootstrap (menús, ventanas, avisos).
  app.use('/fonts', express.static(fontsDir, { maxAge: '365d', immutable: true }));
  app.get('/vendor/bootstrap.bundle.min.js', (_req, res) => res.sendFile(bootstrapJs, { maxAge: '1d' }));
  app.use(express.static(publicDir, { maxAge: '1h' }));

  // Las fotos solo las ven estudiantes con sesión iniciada (el foro es cerrado).
  app.use('/uploads', requireUser, express.static(uploadsDir, { maxAge: '30d', immutable: true, index: false }));

  const api = express.Router();
  api.use(csrfGuard);
  api.use(authRoutes({ db, uploadsDir, secureCookies, limits }));
  api.use(postRoutes({ db, uploadsDir }));
  api.use('/admin', adminRoutes({ db }));
  api.use((_req, _res, next) => next(new HttpError(404, 'Ruta no encontrada.')));
  app.use('/api', api);

  // Errores: siempre JSON con un mensaje claro para la persona usuaria.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    let status = err.status || 500;
    let message = err.message;
    if (err instanceof multer.MulterError) {
      status = 400;
      message = multerErrorMessage(err);
    } else if (err.type === 'entity.parse.failed') {
      status = 400;
      message = 'La solicitud no es válida.';
    } else if (err.type === 'entity.too.large') {
      status = 413;
      message = 'El texto es demasiado largo.';
    } else if (status >= 500) {
      console.error(err);
      message = 'Algo salió mal de nuestro lado. Inténtalo de nuevo en un momento.';
    }
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      return res.status(status).json({ error: message, details: err.details });
    }
    res.status(status).type('text').send(message);
  });

  return { app, db, uploadsDir };
}

/** Crea (o actualiza) una cuenta de administración. Usado por el script y por el arranque. */
export async function ensureAdmin(db, { email, password, name = 'Equipo Jóvenes Atiempo' }) {
  const mail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(mail);
  if (existing) {
    db.prepare("UPDATE users SET role = 'admin', status = 'active' WHERE id = ?").run(existing.id);
    return { id: existing.id, created: false };
  }
  if (!password || password.length < 8) throw new Error('La contraseña del administrador debe tener al menos 8 caracteres.');
  const { lastInsertRowid } = db
    .prepare("INSERT INTO users (email, password_hash, name, level, school, role) VALUES (?, ?, ?, 'equipo', 'Jóvenes Atiempo', 'admin')")
    .run(mail, await hashPassword(password), name);
  return { id: Number(lastInsertRowid), created: true };
}
