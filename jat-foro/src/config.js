import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const production = env.NODE_ENV === 'production';

export const config = {
  port: Number(env.PORT) || 3000,
  dataDir: path.resolve(root, env.JAT_DATA_DIR || 'data'),
  // En producción las cookies viajan solo por HTTPS. Se puede forzar con COOKIE_SECURE=false para pruebas locales.
  secureCookies: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : production,
  trustProxy: env.TRUST_PROXY ? (/^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY) : false,
  limits: { auth: env.AUTH_RATE_LIMIT !== undefined ? Number(env.AUTH_RATE_LIMIT) : 20 },
  admin: env.JAT_ADMIN_EMAIL
    ? { email: env.JAT_ADMIN_EMAIL, password: env.JAT_ADMIN_PASSWORD, name: env.JAT_ADMIN_NAME || undefined }
    : null,
};
