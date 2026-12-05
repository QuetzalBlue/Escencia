// Genera una versión estática de demostración del foro, sin servidor: la misma interfaz de public/
// con una API simulada en el navegador (demo/mock-api.js) y los datos de scripts/demo-content.js.
// Sirve para mostrar el foro con un enlace (página estática, GitHub Pages, etc.).
// Uso: npm run build:demo [carpeta] [-- --base-url=https://…/]   (carpeta por defecto: dist-demo/)
// --base-url (o DEMO_BASE_URL): dirección pública final; activa la vista previa con imagen al compartir el link.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const out = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(root, 'dist-demo'));
const baseArg = args.find((a) => a.startsWith('--base-url='))?.slice('--base-url='.length) || process.env.DEMO_BASE_URL || '';
const baseUrl = baseArg && !baseArg.endsWith('/') ? `${baseArg}/` : baseArg;
if (baseUrl && !/^https:\/\/[^/]+\//.test(baseUrl)) throw new Error('--base-url debe ser una dirección https://…');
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
const [tokensCss, appCss, demoCss] = [pub('css', 'tokens.css'), pub('css', 'app.css'), path.join(root, 'demo', 'demo.css')].map(read);
// Solo se incrustan los pesos de Poppins que algún componente usa (cada uno pesa ~10 KB).
const usedWeight = (w) => {
  const token = tokensCss.match(new RegExp(`(--weight-[\\w-]+):\\s*${w};`))?.[1];
  return (token && (appCss + demoCss).includes(`var(${token})`)) || new RegExp(`font-weight:\\s*${w}\\b`).test(appCss + demoCss);
};
const css = [tokensCss.replace(/^@font-face \{[^}]*font-weight: (\d+);[^}]*\}\n/gm, (face, w) => (usedWeight(w) ? face : '')), appCss, demoCss]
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
  .replace(/^.*(og:image|rel="preload").*\n/gm, '')
  .replace('href="/favicon.svg"', 'href="favicon.svg"')
  .replace('href="/brand/icon-180.png"', 'href="brand/icon-180.png"')
  .replace('href="/manifest.webmanifest"', 'href="manifest.webmanifest"')
  .replace(
    '<meta name="theme-color" content="#0D2637">',
    `<meta name="theme-color" content="#0D2637">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Foro JAT">`,
  )
  .replace(
    '<meta property="og:description"',
    baseUrl
      ? `<meta property="og:url" content="${baseUrl}">
  <meta property="og:image" content="${baseUrl}brand/og.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta property="og:description"`
      : '<meta property="og:description"',
  )
  .replace(/<link rel="stylesheet" href="\/css\/tokens.css">\n\s*<link rel="stylesheet" href="\/css\/app.css">/, '<link rel="stylesheet" href="app.css">')
  .replace('<script type="module" src="/js/app.js"></script>', '<script src="app.js" defer></script>')
  .replace(
    '<header class="topbar"',
    `<div class="demo-banner" role="note"><strong>Demo</strong><span class="demo-long">Todo vive solo en esta pestaña y se borra al recargar. No uses datos ni contraseñas reales.</span><span class="demo-short">Se borra al recargar. No uses datos reales.</span></div>
  <header class="topbar"`,
  );
if (/(href|src)="\//.test(html)) throw new Error('Quedó una ruta absoluta en el HTML de la demo.');
fs.writeFileSync(path.join(out, 'index.html'), html);

// 4) Logo e isotipo. .nojekyll: GitHub Pages sirve los archivos tal cual, sin procesarlos.
fs.copyFileSync(pub('favicon.svg'), path.join(out, 'favicon.svg'));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
for (const f of fs.readdirSync(pub('brand')).filter((f) => /\.(svg|png)$/.test(f))) {
  fs.copyFileSync(pub('brand', f), path.join(out, 'brand', f));
}

// 5) Para "Agregar a pantalla de inicio" en el celular: el manifiesto con rutas relativas.
const manifest = JSON.parse(read(pub('manifest.webmanifest')));
Object.assign(manifest, { name: 'Foro Jóvenes Atiempo · Demo', short_name: 'Foro JAT', start_url: './', scope: './' });
manifest.icons = manifest.icons.map((i) => ({ ...i, src: i.src.replace(/^\//, '') }));
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');

const size = (f) => `${(fs.statSync(path.join(out, f)).size / 1024).toFixed(0)} KB`;
console.log(`✓ Demo estática en ${path.relative(process.cwd(), out) || '.'}  (app.js ${size('app.js')}, app.css ${size('app.css')})${baseUrl ? `  para ${baseUrl}` : ''}`);
