// Llena el foro con datos de ejemplo para verlo funcionando (solo para pruebas locales).
// Uso: npm run seed:demo        (no hace nada si ya hay publicaciones)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { hashPassword } from '../src/auth.js';
import { config } from '../src/config.js';
import { openDb } from '../src/db.js';
import { saveImage } from '../src/images.js';

const PASSWORD = process.env.JAT_DEMO_PASSWORD || 'demo-jat-2027';
const uploadsDir = path.join(config.dataDir, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });
const db = openDb(path.join(config.dataDir, 'foro.db'));

if (db.prepare('SELECT COUNT(*) AS n FROM posts').get().n > 0) {
  console.log('El foro ya tiene publicaciones; no se agregaron datos demo.');
  process.exit(0);
}

// Ilustraciones abstractas con la paleta JAT (sustituyen a fotos reales en la demo).
const PALETTES = [
  ['#7B4CA7', '#77BFE4', '#F1EAFB'],
  ['#0D2637', '#77BFE4', '#D7F1FE'],
  ['#77BFE4', '#7B4CA7', '#EEF7FF'],
  ['#512775', '#ADE1FE', '#F8F4FF'],
  ['#10698D', '#C8B4E0', '#EAF8FF'],
];
function illustration(seed, w = 1200, h = 800) {
  const rnd = (() => {
    let s = seed * 9301 + 49297;
    return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  })();
  const [a, b, c] = PALETTES[seed % PALETTES.length];
  let shapes = '';
  for (let i = 0; i < 7; i++) {
    const r = 60 + rnd() * 220;
    shapes += `<circle cx="${rnd() * w}" cy="${rnd() * h}" r="${r}" fill="${[a, b, c][i % 3]}" opacity="${0.25 + rnd() * 0.5}"/>`;
  }
  for (let i = 0; i < 3; i++) {
    const x = rnd() * w * 0.8, y = rnd() * h * 0.8;
    shapes += `<rect x="${x}" y="${y}" width="${120 + rnd() * 260}" height="${40 + rnd() * 90}" rx="40" fill="#FFFFFF" opacity="${0.35 + rnd() * 0.4}" transform="rotate(${-20 + rnd() * 40} ${x} ${y})"/>`;
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${b}" stop-opacity=".55"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>${shapes}</svg>`);
}

async function images(seed, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const jpg = await sharp(illustration(seed * 7 + i, i % 2 ? 900 : 1200, i % 2 ? 1100 : 800)).jpeg({ quality: 85 }).toBuffer();
    out.push(await saveImage(jpg, uploadsDir));
  }
  return out;
}

const hash = await hashPassword(PASSWORD);
const insertUser = db.prepare(
  'INSERT INTO users (email, password_hash, name, level, school, city, bio, role, access_code_id) VALUES (@email, @hash, @name, @level, @school, @city, @bio, @role, @code)',
);
const admin = Number(
  insertUser.run({ email: 'equipo@demo.jat', hash, name: 'Equipo Jóvenes Atiempo', level: 'equipo', school: 'Jóvenes Atiempo', city: 'Monterrey', bio: 'Acompañamos a jóvenes que generan impacto en su comunidad.', role: 'admin', code: null }).lastInsertRowid,
);

const insertCode = db.prepare('INSERT INTO access_codes (code, label, max_uses, uses, expires_at, active, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)');
const demoCode = Number(insertCode.run('DEMO-2027', 'Demostración', null, 0, null, 1, admin).lastInsertRowid);
const prepaCode = Number(insertCode.run('PREPA9-3B', 'Prepa 9 · Grupo 3B', 30, 0, new Date(Date.now() + 60 * 864e5).toISOString(), 1, admin).lastInsertRowid);
insertCode.run('VOLUNTARIOS-2026', 'Feria de voluntariado 2026', 50, 50, null, 0, admin);

const students = [
  ['valeria@demo.jat', 'Valeria Gómez', 'prepa', 'Prepa 9 UANL', 'San Nicolás', 'Me encanta la agricultura urbana y enseñar lo que aprendo.', prepaCode],
  ['diego@demo.jat', 'Diego Hernández', 'universidad', 'UANL · FIME', 'Monterrey', 'Ingeniería civil. Ciudades más caminables para todos.', demoCode],
  ['sofia@demo.jat', 'Sofía Martínez', 'prepa', 'CBTIS 128', 'Guadalupe', '', prepaCode],
  ['mateo@demo.jat', 'Mateo Rodríguez', 'universidad', 'Tec de Monterrey', 'Monterrey', 'Emprendedor social. Cofundador de Raíz.', demoCode],
  ['ximena@demo.jat', 'Ximena López', 'prepa', 'Prepa 15', 'Apodaca', 'Voluntaria y fan de los fanzines.', demoCode],
  ['emiliano@demo.jat', 'Emiliano Torres', 'universidad', 'UDEM', 'San Pedro', 'Programo cosas útiles para mi colonia.', demoCode],
];
const ids = {};
for (const [email, name, level, school, city, bio, code] of students) {
  ids[email.split('@')[0]] = Number(insertUser.run({ email, hash, name, level, school, city, bio, role: 'student', code }).lastInsertRowid);
  db.prepare('UPDATE access_codes SET uses = uses + 1 WHERE id = ?').run(code);
}

const posts = [
  ['valeria', 'proyecto', 'Huerto vertical con botellas recicladas en la escuela', 'Con mi grupo convertimos 300 botellas de PET en un huerto vertical para la cafetería. Ya cosechamos cilantro, lechuga y jitomate cherry.\n\nAprendimos sobre riego por goteo y compostaje. Si tu escuela quiere replicarlo, les compartimos el manual que hicimos.', 'Prepa 9, San Nicolás', '', 3, 70],
  ['sofia', 'voluntariado', 'Jornada de lectura en la biblioteca del barrio', 'Cada sábado leemos cuentos con niñas y niños de la colonia. Empezamos 4 voluntarias y ahora somos 11. ¡Necesitamos más libros infantiles en buen estado!', 'Biblioteca Col. Las Fuentes, Guadalupe', '', 1, 60],
  ['mateo', 'emprendimiento', 'Lanzamos Raíz: jabones artesanales con ingredientes locales', 'Después de un año de pruebas lanzamos Raíz, jabones hechos con miel y plantas de productores de Santiago, N.L. El 10% de cada venta va a un fondo para becas de transporte.', 'Santiago, Nuevo León', 'instagram.com/raiz.jabones', 2, 48],
  ['admin', 'vacante', 'Prácticas profesionales en comunicación – Jóvenes Atiempo', 'Buscamos 2 estudiantes de universidad (comunicación, diseño o mercadotecnia) para apoyar en redes sociales y en la cobertura de proyectos del foro. 20 h por semana, horario flexible, con apoyo económico y constancia.', 'Monterrey (híbrido)', 'jovenesatiempo.org', 0, 36],
  ['diego', 'social', 'Mapeamos las banquetas inaccesibles de nuestra colonia', 'Recorrimos 42 calles y registramos rampas faltantes, postes a mitad de la banqueta y coladeras abiertas. Entregamos el mapa al municipio y ya arreglaron las primeras 6 rampas.', 'Col. Mitras Centro, Monterrey', '', 2, 30],
  ['emiliano', 'proyecto', 'App para reportar fugas de agua en la colonia', 'Hicimos una app web sencilla: tomas una foto de la fuga, se guarda la ubicación y el reporte llega a la junta de vecinos. En dos semanas recibimos 37 reportes.', 'San Pedro Garza García', '', 1, 22],
  ['ximena', 'voluntariado', 'Limpieza del río Santa Catarina: 120 kg de basura', 'Gracias a las 35 personas que llegaron el domingo. Separamos todo para reciclaje. La siguiente jornada es el 15 del próximo mes, ¡apúntate!', 'Río Santa Catarina, Monterrey', '', 4, 14],
  ['valeria', 'social', 'Taller de finanzas personales para adultos mayores', 'Junto con el DIF dimos un taller para usar la banca en línea de forma segura. Fue increíble ver a nuestras abuelitas mandando su primera transferencia.', 'DIF San Nicolás', '', 0, 8],
  ['ximena', 'vacante', 'Se buscan ilustradores para un fanzine sobre salud mental', 'Estamos armando un fanzine hecho por jóvenes para jóvenes sobre ansiedad y bienestar. Buscamos 3 personas que dibujen o hagan collage. Es voluntario y lo vamos a repartir en prepas.', 'Área metropolitana de Monterrey', '', 1, 3],
];
const insertPost = db.prepare("INSERT INTO posts (user_id, category, title, body, community, link, created_at) VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?))");
const insertImg = db.prepare('INSERT INTO post_images (post_id, file, width, height, position) VALUES (?, ?, ?, ?, ?)');
const everyone = Object.values(ids);
let seed = 1;
for (const [who, cat, title, body, community, link, nImages, hoursAgo] of posts) {
  const userId = who === 'admin' ? admin : ids[who];
  const postId = Number(insertPost.run(userId, cat, title, body, community, link ? `https://${link}` : '', `-${hoursAgo} hours`).lastInsertRowid);
  (await images(seed++, nImages)).forEach((img, i) => insertImg.run(postId, img.file, img.width, img.height, i));
  for (const uid of everyone.filter((_, i) => (i + seed) % 3 !== 0)) db.prepare('INSERT OR IGNORE INTO reactions (post_id, user_id) VALUES (?, ?)').run(postId, uid);
}

const firstPost = db.prepare('SELECT id FROM posts ORDER BY id LIMIT 1').get().id;
const comment = db.prepare('INSERT INTO comments (post_id, user_id, body) VALUES (?, ?, ?)');
comment.run(firstPost, ids.diego, '¡Qué buena idea! ¿Cuánto tiempo les tomó armar la estructura?');
comment.run(firstPost, ids.valeria, 'Como dos semanas, trabajando en los recesos. ¡Te paso el manual!');
comment.run(firstPost + 1, ids.ximena, 'Tengo como 20 libros que ya no uso, ¿dónde los llevo?');

console.log(`✓ Datos demo creados en ${config.dataDir}
  Equipo (admin): equipo@demo.jat
  Estudiante:     valeria@demo.jat
  Contraseña:     ${PASSWORD}
  Código para registrarse: DEMO-2027
  (Son cuentas de prueba: no uses estos datos en producción.)`);
db.close();
