// Servidor para las pruebas de navegador: base de datos temporal y una cuenta de admin conocida.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, ensureAdmin } from '../../src/app.js';

export const ADMIN = { email: 'admin-e2e@jat.test', password: 'admin-e2e-pass' };

const port = Number(process.argv[2]) || 4317;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jat-e2e-'));
const { app, db } = createApp({ dataDir, limits: { auth: 0 } });
await ensureAdmin(db, { ...ADMIN, name: 'Equipo E2E' });
const server = app.listen(port, '127.0.0.1', () => console.log(`e2e en http://127.0.0.1:${port}`));

const cleanup = () => {
  server.close();
  db.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
  process.exit(0);
};
process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
