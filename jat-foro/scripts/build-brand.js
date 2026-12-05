// Genera todos los archivos de marca de Jóvenes Atiempo (JAT) a partir de código:
//   public/brand/jat-isotipo.svg         isotipo a color (fondos claros)
//   public/brand/jat-isotipo-claro.svg   isotipo para fondos oscuros (óvalo navy → blanco)
//   public/brand/jat-logo.svg            isotipo + wordmark "jóvenes atiempo" (fondos claros)
//   public/brand/jat-logo-claro.svg      versión para fondos oscuros
//   public/favicon.svg, public/brand/icon-*.png, public/brand/og.png
// El texto se convierte a trazos (Poppins) para que se vea igual en cualquier lugar.
// Uso: npm run build:brand
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { BRAND, iconSvg } from './brand-geometry.js';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'brand');
mkdirSync(outDir, { recursive: true });

const fontFile = (w) => require.resolve(`@fontsource/poppins/files/poppins-latin-${w}-normal.woff`);
const loadFont = (w) => {
  const buf = readFileSync(fontFile(w));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
};
const light = loadFont(300);
const bold = loadFont(700);

const r = (n) => Math.round(n * 100) / 100;

function textPath(font, text, x, baseline, size) {
  const p = font.getPath(text, x, baseline, size, { kerning: true });
  const bb = p.getBoundingBox();
  return { d: p.toPathData(2), bb, advance: font.getAdvanceWidth(text, size, { kerning: true }) };
}

function logoSvg({ dark = false } = {}) {
  const icon = iconSvg({
    colors: [dark ? '#FFFFFF' : BRAND.navy, BRAND.purple, BRAND.blue],
    idPrefix: dark ? 'jatd' : 'jatl',
  });
  const iconH = 64; // alto del isotipo dentro del logo
  const scale = iconH / icon.height;
  const iconW = icon.width * scale;
  const size = 40; // tamaño de letra del wordmark
  const gapX = 12;
  const baseline = iconH / 2 + size * 0.34; // centra ópticamente las minúsculas con el isotipo
  const x0 = iconW + gapX;
  const a = textPath(light, 'jóvenes', x0, baseline, size);
  const b = textPath(bold, 'atiempo', x0 + a.advance + size * 0.22, baseline, size);
  const width = r(b.bb.x2 + 4);
  const minY = Math.min(0, a.bb.y1, b.bb.y1) - 2;
  const maxY = Math.max(iconH, a.bb.y2, b.bb.y2) + 2;
  const height = r(maxY - minY);
  const gid = dark ? 'jat-grad-d' : 'jat-grad-l';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${r(minY)} ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Jóvenes Atiempo">
<title>Jóvenes Atiempo</title>
<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${r(b.bb.x1)}" y1="0" x2="${r(b.bb.x2)}" y2="0"><stop offset="0" stop-color="${BRAND.purple}"/><stop offset="1" stop-color="${BRAND.blue}"/></linearGradient></defs>
<g transform="scale(${r(scale * 1000) / 1000})">${icon.inner}</g>
<path d="${a.d}" fill="${dark ? '#FFFFFF' : BRAND.navy}"/>
<path d="${b.d}" fill="url(#${gid})"/>
</svg>
`;
}

const write = (name, content) => {
  writeFileSync(path.join(outDir, name), content);
  console.log('  ✓', path.relative(root, path.join(outDir, name)));
};

console.log('Generando marca JAT…');
write('jat-isotipo.svg', iconSvg({ idPrefix: 'jati' }).svg + '\n');
write('jat-isotipo-claro.svg', iconSvg({ colors: ['#FFFFFF', BRAND.purple, BRAND.blue], idPrefix: 'jatic' }).svg + '\n');
const logo = logoSvg();
const logoDark = logoSvg({ dark: true });
write('jat-logo.svg', logo);
write('jat-logo-claro.svg', logoDark);

// Favicon: isotipo sobre fondo blanco redondeado, para que se lea en pestañas oscuras.
const ic = iconSvg({ idPrefix: 'fav' });
const favSize = 64;
const s = (favSize * 0.86) / ic.width;
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${favSize} ${favSize}"><rect width="${favSize}" height="${favSize}" rx="14" fill="#FFFFFF"/><g transform="translate(${r((favSize - ic.width * s) / 2)} ${r((favSize - ic.height * s) / 2)}) scale(${r(s * 1000) / 1000})">${ic.inner}</g></svg>\n`;
writeFileSync(path.join(root, 'public', 'favicon.svg'), favicon);
console.log('  ✓ public/favicon.svg');

for (const px of [180, 192, 512]) {
  await sharp(Buffer.from(favicon), { density: 72 * (px / favSize) }).resize(px, px).png().toFile(path.join(outDir, `icon-${px}.png`));
  console.log(`  ✓ public/brand/icon-${px}.png`);
}

// Imagen para compartir en redes (1200×630): logo claro sobre navy con franja de degradado.
const regular = loadFont(400);
const [, vbY, vbW, vbH] = logoDark.match(/viewBox="([\d.-]+) ([\d.-]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
const ogScale = 820 / vbW;
const ogX = (1200 - vbW * ogScale) / 2;
const ogY = 250 - (vbH * ogScale) / 2 - vbY * ogScale;
const tagline = 'El foro de estudiantes que transforman su comunidad';
const tagSize = 34;
const tagW = regular.getAdvanceWidth(tagline, tagSize, { kerning: true });
const tag = regular.getPath(tagline, (1200 - tagW) / 2, 420, tagSize, { kerning: true }).toPathData(2);
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${BRAND.purple}"/><stop offset="1" stop-color="${BRAND.blue}"/></linearGradient></defs>
<rect width="1200" height="630" fill="${BRAND.navy}"/>
<rect y="606" width="1200" height="24" fill="url(#g)"/>
<g transform="translate(${r(ogX)} ${r(ogY)}) scale(${r(ogScale * 1000) / 1000})">${logoDark.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>.*?<\/title>/, '')}</g>
<path d="${tag}" fill="#E2EEF6"/>
</svg>`;
await sharp(Buffer.from(og)).png().toFile(path.join(outDir, 'og.png'));
console.log('  ✓ public/brand/og.png');
