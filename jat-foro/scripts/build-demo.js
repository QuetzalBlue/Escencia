// Genera una versión estática de demostración del foro, sin servidor: la misma interfaz de public/
// con una API simulada en el navegador (demo/mock-api.js) y los datos de scripts/demo-content.js.
// Sirve para mostrar el foro con un enlace (página estática, GitHub Pages, etc.).
// Uso: npm run build:demo [carpeta]      (por defecto: dist-demo/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(root, 'dist-demo'));
const pub = (...p) => path.join(root, 'public', ...p);
const read = (p) => fs.readFileSync(p, 'utf8');
const appJsDir = `${path.sep}public${path.sep}js${path.sep}`;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'brand'), { recursive: true });

// 1) JavaScript: la app real en un solo archivo clásico (sin módulos), con la API simulada.
const demoPlugin = {
  name: 'jat-demo',
  setup(build) {
    build.onResolve({ filter: /^node:crypto$/ }, () => ({ path: path.join(root, 'demo', 'crypto-shim.js') }));
    build.onResolve({ filter: /\/lib\/api\.js$/ }, (args) =>
      args.importer.includes(appJsDir) ? { path: path.join(root, 'demo', 'mock-api.js') } : undefined,
    );
    // Rutas absolutas del servidor → relativas, para que funcione en cualquier carpeta.
    build.onLoad({ filter: /[\\/]public[\\/]js[\\/].*\.js$/ }, (args) => ({
      loader: 'js',
      contents: read(args.path)
        .replaceAll('"/brand/', '"brand/')
        .replaceAll("'/brand/", "'brand/")
        .replaceAll('${location.origin}/#', "${location.href.split('#')[0]}#"),
    }));
  },
};
await esbuild.build({
  entryPoints: [path.join(root, 'demo', 'entry.js')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  legalComments: 'none',
  define: { sessionStorage: 'window.__jatDemoSession' },
  plugins: [demoPlugin],
  outfile: path.join(out, 'app.js'),
  logLevel: 'warning',
});

// 2) CSS: tokens + componentes + estilos de la demo, con Poppins incrustada (sin peticiones de fuentes).
const fontsDir = path.join(root, 'node_modules', '@fontsource', 'poppins', 'files');
const css = [pub('css', 'tokens.css'), pub('css', 'app.css'), path.join(root, 'demo', 'demo.css')]
  .map(read)
  .join('\n')
  .replace(/url\('\/fonts\/([\w-]+\.woff2)'\)/g, (_, file) => {
    const b64 = fs.readFileSync(path.join(fontsDir, file)).toString('base64');
    return `url(data:font/woff2;base64,${b64})`;
  })
  .replaceAll("url('/brand/", "url('brand/");
if (/url\(['"]?\//.test(css)) throw new Error('Quedó una URL absoluta en el CSS de la demo.');
fs.writeFileSync(path.join(out, 'app.css'), css);

// 3) HTML: el mismo index.html, con rutas relativas y el aviso de demostración.
let html = read(pub('index.html'))
  .replace('<title>Jóvenes Atiempo · Foro</title>', '<title>Foro Jóvenes Atiempo · Demo</title>')
  .replace(', viewport-fit=cover', '')
  .replace(/^.*(apple-touch-icon|rel="manifest"|og:image|rel="preload").*\n/gm, '')
  .replace('href="/favicon.svg"', 'href="favicon.svg"')
  .replace(/<link rel="stylesheet" href="\/css\/tokens.css">\n\s*<link rel="stylesheet" href="\/css\/app.css">/, '<link rel="stylesheet" href="app.css">')
  .replace('<script type="module" src="/js/app.js"></script>', '<script src="app.js" defer></script>')
  .replace(
    '<header class="topbar"',
    `<div class="demo-banner" role="note"><strong>Demo</strong><span>Todo vive solo en esta pestaña y se borra al recargar. No uses datos ni contraseñas reales.</span></div>
  <header class="topbar"`,
  );
if (/(href|src)="\//.test(html)) throw new Error('Quedó una ruta absoluta en el HTML de la demo.');
fs.writeFileSync(path.join(out, 'index.html'), html);

// 4) Logo e isotipo. .nojekyll: GitHub Pages sirve los archivos tal cual, sin procesarlos.
fs.copyFileSync(pub('favicon.svg'), path.join(out, 'favicon.svg'));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
for (const f of fs.readdirSync(pub('brand')).filter((f) => f.endsWith('.svg'))) {
  fs.copyFileSync(pub('brand', f), path.join(out, 'brand', f));
}

const size = (f) => `${(fs.statSync(path.join(out, f)).size / 1024).toFixed(0)} KB`;
console.log(`✓ Demo estática en ${path.relative(process.cwd(), out) || '.'}  (app.js ${size('app.js')}, app.css ${size('app.css')})`);
