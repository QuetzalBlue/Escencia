// Llena el foro con datos de ejemplo para verlo funcionando (solo para pruebas locales).
// Uso: npm run seed:demo        (no hace nada si ya hay publicaciones)
// El contenido vive en scripts/demo-content.js y es el mismo de la demo web (npm run build:demo).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { hashPassword } from '../src/auth.js';
import { config } from '../src/config.js';
import { openDb } from '../src/db.js';
import { saveImage } from '../src/images.js';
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
} from './demo-content.js';

const PASSWORD = process.env.JAT_DEMO_PASSWORD || DEMO_PASSWORD;
const uploadsDir = path.join(config.dataDir, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });
const db = openDb(path.join(config.dataDir, 'foro.db'));

if (db.prepare('SELECT COUNT(*) AS n FROM posts').get().n > 0) {
  console.log('El foro ya tiene publicaciones; no se agregaron datos demo.');
  process.exit(0);
}

async function images(postIndex, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const [w, h] = demoImageSize(i);
    const jpg = await sharp(Buffer.from(illustration((postIndex + 1) * 7 + i, w, h))).jpeg({ quality: 85 }).toBuffer();
    out.push(await saveImage(jpg, uploadsDir));
  }
  return out;
}

const hash = await hashPassword(PASSWORD);
const insertUser = db.prepare(
  'INSERT INTO users (email, password_hash, name, level, school, city, bio, role, access_code_id) VALUES (@email, @hash, @name, @level, @school, @city, @bio, @role, @code)',
);
const ids = {};
const { key: _adminKey, ...admin } = DEMO_ADMIN;
ids.admin = Number(insertUser.run({ ...admin, hash, role: 'admin', code: null }).lastInsertRowid);

const insertCode = db.prepare('INSERT INTO access_codes (code, label, max_uses, uses, expires_at, active, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)');
const codeIds = {};
for (const [code, label, maxUses, uses, days, active] of DEMO_CODES) {
  const expires = days == null ? null : new Date(Date.now() + days * 864e5).toISOString();
  codeIds[code] = Number(insertCode.run(code, label, maxUses, uses, expires, active ? 1 : 0, ids.admin).lastInsertRowid);
}

for (const [key, email, name, level, school, city, bio, code] of DEMO_STUDENTS) {
  ids[key] = Number(insertUser.run({ email, hash, name, level, school, city, bio, role: 'student', code: codeIds[code] }).lastInsertRowid);
  db.prepare('UPDATE access_codes SET uses = uses + 1 WHERE id = ?').run(codeIds[code]);
}

const insertPost = db.prepare("INSERT INTO posts (user_id, category, title, body, community, link, created_at) VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?))");
const insertImg = db.prepare('INSERT INTO post_images (post_id, file, width, height, position) VALUES (?, ?, ?, ?, ?)');
const react = db.prepare('INSERT OR IGNORE INTO reactions (post_id, user_id) VALUES (?, ?)');
const postIds = [];
for (const [k, [who, cat, title, body, community, link, nImages, hoursAgo]] of DEMO_POSTS.entries()) {
  const postId = Number(insertPost.run(ids[who], cat, title, body, community, link ? `https://${link}` : '', `-${hoursAgo} hours`).lastInsertRowid);
  postIds.push(postId);
  (await images(k, nImages)).forEach((img, i) => insertImg.run(postId, img.file, img.width, img.height, i));
  DEMO_STUDENTS.forEach(([key], i) => demoReacts(k, i) && react.run(postId, ids[key]));
}

const comment = db.prepare('INSERT INTO comments (post_id, user_id, body) VALUES (?, ?, ?)');
for (const [k, who, body] of DEMO_COMMENTS) comment.run(postIds[k], ids[who], body);
const report = db.prepare('INSERT INTO reports (post_id, reporter_id, reason) VALUES (?, ?, ?)');
for (const [k, who, reason] of DEMO_REPORTS) report.run(postIds[k], ids[who], reason);

console.log(`✓ Datos demo creados en ${config.dataDir}
  Equipo (admin): ${DEMO_ADMIN.email}
  Estudiante:     ${DEMO_STUDENTS[0][1]}
  Contraseña:     ${PASSWORD}
  Código para registrarse: ${DEMO_CODES[0][0]}
  (Son cuentas de prueba: no uses estos datos en producción.)`);
db.close();
