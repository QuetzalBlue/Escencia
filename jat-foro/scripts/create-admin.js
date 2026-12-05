// Crea una cuenta de administración (o convierte una existente en admin).
// Uso: npm run create-admin -- correo@ejemplo.com "Nombre Apellido"
// La contraseña se pide en la terminal (o se toma de JAT_ADMIN_PASSWORD).
import path from 'node:path';
import fs from 'node:fs';
import readline from 'node:readline';
import { openDb } from '../src/db.js';
import { ensureAdmin } from '../src/app.js';
import { config } from '../src/config.js';

const [email, name] = process.argv.slice(2);
if (!email || !email.includes('@')) {
  console.error('Uso: npm run create-admin -- correo@ejemplo.com "Nombre Apellido"');
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.includes(question)) rl.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

fs.mkdirSync(config.dataDir, { recursive: true });
const db = openDb(path.join(config.dataDir, 'foro.db'));
const exists = db.prepare('SELECT 1 FROM users WHERE email = ?').get(email.toLowerCase());
const password = exists ? null : process.env.JAT_ADMIN_PASSWORD || (await askHidden('Contraseña (mínimo 8 caracteres): '));
try {
  const { created } = await ensureAdmin(db, { email, password, name });
  console.log(created ? `✓ Cuenta de administración creada para ${email}` : `✓ ${email} ahora es administrador`);
} catch (err) {
  console.error(`✗ ${err.message}`);
  process.exitCode = 1;
} finally {
  db.close();
}
