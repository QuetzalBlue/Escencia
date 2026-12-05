// Contenido de ejemplo compartido por `npm run seed:demo` (servidor) y `npm run build:demo` (demo web).
// Sin dependencias de Node: también se empaqueta para el navegador.

export const DEMO_PASSWORD = 'demo-jat-2027';

export const DEMO_ADMIN = {
  key: 'admin',
  email: 'equipo@demo.jat',
  name: 'Equipo Jóvenes Atiempo',
  level: 'equipo',
  school: 'Jóvenes Atiempo',
  city: 'Monterrey',
  bio: 'Acompañamos a jóvenes que generan impacto en su comunidad.',
};

// [código, descripción, límite, usos previos, días para vencer (null = nunca), activo]
export const DEMO_CODES = [
  ['DEMO-2027', 'Demostración', null, 0, null, true],
  ['PREPA9-3B', 'Prepa 9 · Grupo 3B', 30, 0, 60, true],
  ['VOLUNTARIOS-2026', 'Feria de voluntariado 2026', 50, 50, null, false],
];

// [clave, correo, nombre, nivel, escuela, ciudad, bio, código con el que se registró]
export const DEMO_STUDENTS = [
  ['valeria', 'valeria@demo.jat', 'Valeria Gómez', 'prepa', 'Prepa 9 UANL', 'San Nicolás', 'Me encanta la agricultura urbana y enseñar lo que aprendo.', 'PREPA9-3B'],
  ['diego', 'diego@demo.jat', 'Diego Hernández', 'universidad', 'UANL · FIME', 'Monterrey', 'Ingeniería civil. Ciudades más caminables para todos.', 'DEMO-2027'],
  ['sofia', 'sofia@demo.jat', 'Sofía Martínez', 'prepa', 'CBTIS 128', 'Guadalupe', '', 'PREPA9-3B'],
  ['mateo', 'mateo@demo.jat', 'Mateo Rodríguez', 'universidad', 'Tec de Monterrey', 'Monterrey', 'Emprendedor social. Cofundador de Raíz.', 'DEMO-2027'],
  ['ximena', 'ximena@demo.jat', 'Ximena López', 'prepa', 'Prepa 15', 'Apodaca', 'Voluntaria y fan de los fanzines.', 'DEMO-2027'],
  ['emiliano', 'emiliano@demo.jat', 'Emiliano Torres', 'universidad', 'UDEM', 'San Pedro', 'Programo cosas útiles para mi colonia.', 'DEMO-2027'],
];

// [autor, categoría, título, texto, comunidad, enlace, número de imágenes, horas atrás]
export const DEMO_POSTS = [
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

// [índice de la publicación, autor, comentario]
export const DEMO_COMMENTS = [
  [0, 'diego', '¡Qué buena idea! ¿Cuánto tiempo les tomó armar la estructura?'],
  [0, 'valeria', 'Como dos semanas, trabajando en los recesos. ¡Te paso el manual!'],
  [1, 'ximena', 'Tengo como 20 libros que ya no uso, ¿dónde los llevo?'],
];

// Un reporte abierto para que el panel de moderación tenga algo que revisar.
// [índice de la publicación, quien reporta, motivo]
export const DEMO_REPORTS = [[2, 'sofia', 'Creo que es publicidad de una tienda, no un proyecto de la comunidad.']];

/** Qué estudiantes reaccionan a cada publicación (determinista). */
export const demoReacts = (postIndex, studentIndex) => (studentIndex + postIndex + 2) % 3 !== 0;

/** Tamaño de la imagen n de una publicación: alterna horizontal y vertical. */
export const demoImageSize = (n) => (n % 2 ? [900, 1100] : [1200, 800]);

// Ilustraciones abstractas con la paleta JAT (sustituyen a fotos reales en la demo).
const PALETTES = [
  ['#7B4CA7', '#77BFE4', '#F1EAFB'],
  ['#0D2637', '#77BFE4', '#D7F1FE'],
  ['#77BFE4', '#7B4CA7', '#EEF7FF'],
  ['#512775', '#ADE1FE', '#F8F4FF'],
  ['#10698D', '#C8B4E0', '#EAF8FF'],
];

/** SVG abstracto y determinista: la misma semilla siempre da la misma imagen. */
export function illustration(seed, w = 1200, h = 800) {
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const [a, b, c] = PALETTES[seed % PALETTES.length];
  const r1 = (n) => Math.round(n * 10) / 10;
  let shapes = '';
  for (let i = 0; i < 7; i++) {
    const r = 60 + rnd() * 220;
    shapes += `<circle cx="${r1(rnd() * w)}" cy="${r1(rnd() * h)}" r="${r1(r)}" fill="${[a, b, c][i % 3]}" opacity="${r1(0.25 + rnd() * 0.5)}"/>`;
  }
  for (let i = 0; i < 3; i++) {
    const x = r1(rnd() * w * 0.8);
    const y = r1(rnd() * h * 0.8);
    shapes += `<rect x="${x}" y="${y}" width="${r1(120 + rnd() * 260)}" height="${r1(40 + rnd() * 90)}" rx="40" fill="#FFFFFF" opacity="${r1(0.35 + rnd() * 0.4)}" transform="rotate(${r1(-20 + rnd() * 40)} ${x} ${y})"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${b}" stop-opacity=".55"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${shapes}</svg>`;
}
