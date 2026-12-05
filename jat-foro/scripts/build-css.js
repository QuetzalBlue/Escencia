// Compila el tema: Bootstrap 5.3 con la marca JAT (scss/jat.scss) → public/css/jat.css.
// Uso: npm run build:css         (el CSS compilado se versiona: el servidor no necesita Sass)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CSS_OUT = path.join(root, 'public', 'css', 'jat.css');

/** Devuelve el CSS compilado (sin escribirlo). */
export function compileTheme() {
  const { css } = sass.compile(path.join(root, 'scss', 'jat.scss'), {
    loadPaths: [path.join(root, 'node_modules')],
    style: 'compressed',
    // Bootstrap 5.3 todavía usa @import y funciones globales de Sass: se callan esos avisos.
    quietDeps: true,
    silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'],
  });
  // Sass antepone una marca BOM cuando hay caracteres no ASCII: delante del comentario rompería la primera regla.
  return `/*! Foro Jóvenes Atiempo · Bootstrap 5.3 (MIT) con la marca JAT · generado por npm run build:css */\n${css.replace(/^\uFEFF/, "")}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const css = compileTheme();
  fs.writeFileSync(CSS_OUT, css);
  console.log(`✓ ${path.relative(process.cwd(), CSS_OUT)}  (${(css.length / 1024).toFixed(0)} KB)`);
}
