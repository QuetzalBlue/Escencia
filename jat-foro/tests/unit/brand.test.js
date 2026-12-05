// Verifica la marca: colores oficiales en los tokens (scss/_tokens.scss), contraste WCAG AA de las
// combinaciones que usa la interfaz y que el tema Bootstrap compilado (public/css/jat.css) esté al día.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { esc, html, raw } from '../../public/js/lib/html.js';
import { CSS_OUT, compileTheme } from '../../scripts/build-css.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tokens = fs.readFileSync(path.join(root, 'scss/_tokens.scss'), 'utf8');

const vars = {};
for (const m of tokens.matchAll(/^\$([\w-]+):\s*([^;]+);/gm)) vars[m[1]] = m[2].trim();
function resolve(name, depth = 0) {
  const v = vars[name];
  assert.ok(v, `falta la variable $${name}`);
  const ref = v.match(/^\$([\w-]+)$/);
  return ref && depth < 10 ? resolve(ref[1], depth + 1) : v;
}
function luminance(hex) {
  const n = hex === '#FFFFFF' ? [255, 255, 255] : hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16));
  const [r, g, b] = n.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test('los colores oficiales de JAT están en los tokens', () => {
  assert.equal(resolve('jat-navy'), '#0D2637');
  assert.equal(resolve('jat-purple'), '#7B4CA7');
  assert.equal(resolve('jat-blue'), '#77BFE4');
  assert.equal(resolve('jat-navy-900'), '#0D2637');
  assert.equal(resolve('jat-purple-600'), '#7B4CA7');
  assert.equal(resolve('jat-blue-300'), '#77BFE4');
  assert.match(vars['jat-gradient'], /\$jat-purple.*\$jat-blue/, 'degradado morado → azul cielo');
});

test('las escalas mantienen contraste predecible por paso', () => {
  for (const color of ['navy', 'purple', 'blue']) {
    for (const step of [600, 700, 800, 900, 950]) {
      assert.ok(ratio(resolve(`jat-${color}-${step}`), '#FFFFFF') >= 4.5, `${color}-${step} como texto sobre blanco`);
    }
    for (const step of [50, 100, 200, 300]) {
      assert.ok(ratio(resolve(`jat-${color}-${step}`), '#0D2637') >= 4.5, `${color}-${step} como fondo de texto navy`);
    }
  }
});

// [texto, fondo, mínimo]  4.5 = texto normal, 3 = componentes de interfaz y bordes de campos
const PAIRS = [
  ['color-text', 'color-surface', 4.5],
  ['color-text', 'color-bg', 4.5],
  ['color-text-muted', 'color-surface', 4.5],
  ['color-text-muted', 'color-bg', 4.5],
  ['color-text-muted', 'color-surface-muted', 4.5],
  ['color-heading', 'color-surface', 4.5],
  ['color-on-accent', 'color-accent', 4.5],
  ['color-on-accent', 'color-accent-hover', 4.5],
  ['color-on-accent', 'color-accent-active', 4.5],
  ['color-on-accent-soft', 'color-accent-soft', 4.5],
  ['color-on-accent-2', 'color-accent-2', 4.5],
  ['color-on-accent-2', 'color-accent-2-hover', 4.5],
  ['color-on-accent-2-soft', 'color-accent-2-soft', 4.5],
  ['color-link', 'color-surface', 4.5],
  ['color-link', 'color-bg', 4.5],
  ['color-link-hover', 'color-surface', 4.5],
  ['color-accent', 'color-surface', 4.5],
  ['color-inverse-text', 'color-inverse-bg', 4.5],
  ['color-inverse-muted', 'color-inverse-bg', 4.5],
  ['color-inverse-accent', 'color-inverse-bg', 4.5],
  ['color-danger', 'color-surface', 4.5],
  ['color-danger', 'color-danger-soft', 4.5],
  ['color-on-danger', 'color-danger', 4.5],
  ['color-success', 'color-success-soft', 4.5],
  ['color-on-warning-soft', 'color-warning-soft', 4.5],
  ['cat-proyecto-fg', 'cat-proyecto-bg', 4.5],
  ['cat-emprendimiento-fg', 'cat-emprendimiento-bg', 4.5],
  ['cat-voluntariado-fg', 'cat-voluntariado-bg', 4.5],
  ['cat-vacante-fg', 'cat-vacante-bg', 4.5],
  ['cat-social-fg', 'cat-social-bg', 4.5],
  ['color-border-strong', 'color-surface', 3],
  ['color-focus', 'color-surface', 3],
  ['color-focus', 'color-bg', 3],
];

test('combinaciones de la interfaz cumplen WCAG AA', () => {
  const fails = [];
  for (const [fg, bg, min] of PAIRS) {
    const r = ratio(resolve(fg), resolve(bg));
    if (r < min) fails.push(`${fg} sobre ${bg}: ${r.toFixed(2)} < ${min}`);
  }
  assert.deepEqual(fails, []);
});

test('el azul cielo no se usa como texto sobre fondos claros', () => {
  assert.ok(ratio(resolve('jat-blue'), '#FFFFFF') < 4.5, 'premisa: azul cielo sobre blanco no pasa AA');
  for (const name of ['color-text', 'color-text-muted', 'color-link', 'color-accent', 'color-heading']) {
    assert.notEqual(resolve(name), '#77BFE4', `$${name} no puede ser azul cielo`);
  }
});

test('las plantillas escapan HTML (sin XSS)', () => {
  const evil = '<img src=x onerror="alert(1)">';
  const out = html`<p title="${evil}">${evil}</p>`.toString();
  assert.ok(!out.includes('<img'));
  assert.ok(out.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'));
  assert.equal(html`${raw('<b>ok</b>')}`.toString(), '<b>ok</b>');
  assert.equal(html`${['<a>', html`<i>${'&'}</i>`]}`.toString(), '&lt;a&gt;<i>&amp;</i>');
  assert.equal(esc(`"'`), '&quot;&#39;');
});

test('los archivos de marca existen', () => {
  for (const f of ['public/brand/jat-logo.svg', 'public/brand/jat-logo-claro.svg', 'public/brand/jat-isotipo.svg', 'public/favicon.svg', 'public/brand/og.png']) {
    assert.ok(fs.existsSync(path.join(root, f)), f);
  }
  const logo = fs.readFileSync(path.join(root, 'public/brand/jat-logo.svg'), 'utf8');
  for (const c of ['#0D2637', '#7B4CA7', '#77BFE4']) assert.ok(logo.includes(c), `el logo usa ${c}`);
});

test('las plantillas omiten booleanos (los atributos deben usar String())', () => {
  assert.equal(html`<b x="${true}">${false}${null}${undefined}</b>`.toString(), '<b x=""></b>');
  assert.equal(html`<b x="${String(true)}"></b>`.toString(), '<b x="true"></b>');
});

test('el tema Bootstrap usa la marca JAT y el CSS compilado está al día', () => {
  const built = fs.readFileSync(CSS_OUT, 'utf8');
  assert.equal(built, compileTheme(), 'public/css/jat.css no coincide con scss/: corre npm run build:css');
  const bsVar = (name) => built.match(new RegExp(`--bs-${name}:\\s*([^;}]+)`))?.[1].trim().toUpperCase();
  assert.equal(bsVar('primary'), '#7B4CA7', 'botones principales en morado JAT');
  assert.equal(bsVar('info'), '#77BFE4', 'azul cielo JAT');
  assert.equal(bsVar('dark'), '#0D2637', 'navy JAT');
  assert.equal(bsVar('body-color'), '#0D2637');
  assert.match(built, /--bs-font-sans-serif:\s*"Poppins"/);
  assert.ok(!built.includes('\uFEFF'), 'sin marca BOM en medio del archivo');
  assert.match(built, /\.btn-primary\{--bs-btn-color:\s*#FFFFFF/i, 'texto blanco sobre morado');
  assert.match(built, /\.btn-info\{--bs-btn-color:\s*#0D2637/i, 'texto navy sobre azul cielo');
  assert.doesNotMatch(built, /#0d6efd/i, 'no queda el azul por defecto de Bootstrap');
});
