# Foro Jóvenes Atiempo

Foro cerrado para estudiantes de preparatoria y universidad. Aquí comparten sus proyectos, emprendimientos, voluntariados, vacantes y el impacto social que generan en su comunidad, con texto, fotos e imágenes.

- **Acceso por invitación:** solo se registra quien tiene un código vigente creado por el equipo.
- **Filtros por tema:** Proyecto · Emprendimiento · Voluntariado · Vacante · Impacto social, más un buscador.
- **Comunidad:** reacciones ("Me inspira"), comentarios y perfiles.
- **Moderación:** reportes, ocultar contenido, suspender cuentas y restablecer contraseñas.
- **Diseño:** Bootstrap 5.3 con la identidad visual de Jóvenes Atiempo (JAT): colores, Poppins y un logo generado en código.

Stack: Node.js 20+ · Express · SQLite (archivo local) · Bootstrap 5.3 (tema propio en Sass) · JavaScript sin frameworks. No depende de servicios externos: Bootstrap y las fuentes se sirven desde el mismo servidor.

---

## Arranque rápido

```bash
cd jat-foro
npm install
npm run seed:demo   # opcional: datos de ejemplo
npm start           # http://localhost:3000
```

Cuentas demo (solo para pruebas locales; contraseña `demo-jat-2027`):

| Rol | Correo |
|---|---|
| Equipo (admin) | `equipo@demo.jat` |
| Estudiante | `valeria@demo.jat` |

Para probar el registro usa el código `DEMO-2027` o el enlace `http://localhost:3000/#/registro/DEMO-2027`.

## Demo sin servidor (para compartir con un enlace)

```bash
npm run build:demo   # genera dist-demo/
```

`dist-demo/` es una página estática que se puede subir a cualquier hosting estático (GitHub Pages, Netlify…):

- **Misma interfaz:** usa la del foro real, con una API simulada en el navegador (`demo/mock-api.js`). Tiene los mismos endpoints, validaciones y mensajes que el servidor.
- **Datos de ejemplo:** son los mismos de `npm run seed:demo` (`scripts/demo-content.js`). Viven solo en la pestaña y se borran al recargar.
- **Accesos rápidos:** botones "Entrar como estudiante" y "Entrar como equipo JAT", y un aviso fijo de que es una demo.
- **Hecha para celular:** los botones miden al menos 44 px y los accesos rápidos se ven sin desplazarse, aun en un iPhone SE. También se puede agregar a la pantalla de inicio con su ícono.
- **Para mostrar, no para operar:** no hay servidor ni base de datos, así que nadie más ve lo que publicas ahí. Para usar el foro de verdad, sigue "Puesta en producción".

### Publicarla en GitHub Pages

La demo vive en la rama `gh-pages` y queda en `https://<organización>.github.io/<repo>/`.

1. En GitHub: **Settings → Pages → Build and deployment**. Elige "Deploy from a branch", rama `gh-pages`, carpeta `/ (root)`.
2. Para actualizarla después de cambiar el foro:

   ```bash
   npm run build:pages   # = build:demo con la dirección pública, para la vista previa al compartir el link
   cd dist-demo && git init -q && git checkout -q -b gh-pages && git add -A \
     && git commit -qm "Demo" && git push -f "$(git -C .. remote get-url origin)" gh-pages
   ```

En una organización con plan gratuito, GitHub Pages solo funciona si el repositorio es público.
Si publicas en otra dirección, cambia `--base-url` en el script `build:pages` de `package.json`.

## Puesta en producción

1. Usa un servidor con **disco persistente** (Render, Railway, Fly.io o un VPS). La base de datos y las fotos viven en `JAT_DATA_DIR`.
2. Configura estas variables de entorno:

   | Variable | Ejemplo | Para qué |
   |---|---|---|
   | `NODE_ENV` | `production` | Cookies solo por HTTPS y cabecera HSTS |
   | `PORT` | `3000` | Puerto |
   | `JAT_DATA_DIR` | `/var/data/jat` | Carpeta de la base de datos y las fotos |
   | `TRUST_PROXY` | `1` | Si hay un proxy o balanceador delante (casi siempre) |
   | `JAT_ADMIN_EMAIL` / `JAT_ADMIN_PASSWORD` | — | Crea la primera cuenta de admin al arrancar |
   | `AUTH_RATE_LIMIT` | `20` | Intentos de login/registro por IP cada 15 min |

3. Para crear más admins desde la terminal: `npm run create-admin -- correo@ejemplo.org "Nombre"`. También puedes hacerlo desde el panel con **Estudiantes → Hacer admin**.
4. **Respaldos:** copia periódicamente la carpeta `JAT_DATA_DIR` completa (`foro.db*` + `uploads/`).

## Cómo controlar el acceso

En **Panel → Códigos de acceso**:

- **Crear códigos:** uno por escuela, grupo o evento (por ejemplo `PREPA9-3B`), o deja que se genere solo (`JAT-XXXX-XXXX`, sin caracteres ambiguos).
- **Límites opcionales:** número máximo de registros y fecha de vencimiento.
- **Compartir:** copia el código o el **enlace de invitación**. El enlace ya trae el código, así que la persona solo llena su perfil.
- **Cerrar el registro:** desactiva el código. Las cuentas ya creadas siguen activas.

En **Panel → Estudiantes** ves qué código usó cada persona, y puedes:

- **Suspender una cuenta:** cierra su sesión al instante y oculta sus publicaciones.
- **Reactivarla.**
- **Hacer o quitar admin.**
- **Restablecer su contraseña:** genera una contraseña temporal para compartirla en privado.

## Moderación

- **Reportes:** cualquier estudiante puede reportar una publicación o un comentario.
- **Revisión:** en **Panel → Reportes** el equipo oculta el contenido o descarta el reporte.
- **Contenido oculto:** deja de verse en el foro. Solo lo ven su autor (con un aviso) y el equipo.
- **Moderar directamente:** el equipo también puede ocultar o eliminar cualquier publicación desde su menú (⋯).

## Privacidad (el foro incluye menores de edad)

- **Foro cerrado:** sin sesión no se ve nada, ni siquiera las fotos (`/uploads` requiere sesión).
- **Fotos limpias:** se re-codifican a WebP al subirlas. Se **eliminan los metadatos EXIF, incluida la ubicación GPS**, y se limitan a 1600 px.
- **Datos privados:** el correo nunca aparece en perfiles públicos.
- **Contraseñas:** se guardan con scrypt. Las sesiones usan cookies `HttpOnly` y `SameSite=Lax`, con protección CSRF y límite de intentos.
- **Política de seguridad del navegador:** la CSP solo permite scripts propios, sin scripts en línea.

---

## Marca Jóvenes Atiempo (JAT)

### Dónde vive

| Archivo | Qué contiene |
|---|---|
| `scss/_tokens.scss` | **Única fuente de verdad** de los colores: marca, escalas, degradados y colores semánticos |
| `scss/jat.scss` | Tema de Bootstrap 5.3 (colores, Poppins, bordes, botones) y los componentes propios del foro |
| `public/css/jat.css` | El tema ya compilado. Se regenera con `npm run build:css` después de cambiar `scss/` |
| `public/brand/` | Logo e isotipo (claro y oscuro), íconos e imagen para redes |
| `scripts/brand-geometry.js`, `scripts/build-brand.js` | Generan el logo en código. Se regeneran con `npm run build:brand` |

### Paleta

| Token | Color | En Bootstrap | Uso |
|---|---|---|---|
| `$jat-navy` | `#0D2637` | `dark`, texto | Texto principal y encabezados |
| `$jat-purple` | `#7B4CA7` | `primary` | Acento principal: botones, estados activos, foco |
| `$jat-blue` | `#77BFE4` | `info` | Acento secundario: fondos, chips, botón secundario, decoración |
| `$jat-gradient` | morado → azul cielo | | Degradado de marca (como el wordmark "atiempo") |

Así, las clases de Bootstrap ya salen con la marca: `btn-primary` es morado, `btn-info` azul cielo, `text-bg-dark` navy.

**Escalas 50–950:** el mismo número de paso tiene la misma luminancia en los tres colores, así el contraste es predecible.

- Pasos **600 o más oscuros:** sirven como texto sobre blanco (≥ 6:1).
- Pasos **300 o más claros:** sirven como fondo con texto navy (≥ 7.6:1).
- Cada color de marca vive en el paso que le corresponde por luminancia: navy = 900, morado = 600, azul cielo = 300.

**Semánticos:** en componentes usa siempre los semánticos (`$color-text`, `$color-accent`, `$color-link`…) o las clases de Bootstrap, no los colores de marca directamente.

**Cambiar el diseño:** edita `scss/`, corre `npm run build:css` y versiona también `public/css/jat.css`. La prueba `npm test` avisa si el CSS compilado quedó desactualizado.

### Reglas de accesibilidad (WCAG AA, verificadas en `tests/unit/brand.test.js`)

- **Azul cielo sobre blanco: 2.0:1.** Nunca se usa como texto. Para enlaces se usa `$jat-blue-700` (8.4:1).
- **Botón principal:** morado con texto blanco (6.1:1).
- **Botón secundario (`btn-info`):** azul cielo con texto navy (7.7:1).
- **Bordes de campos:** `$jat-navy-500`, con contraste de al menos 3:1.
- **El degradado es decorativo** (franjas, bordes, portada del perfil, logo). Ningún color de texto pasa AA en todo su recorrido: el blanco falla en el extremo azul y el navy en el morado.

### Tipografía y logo

- **Fuente:** Poppins (geométrica), servida desde el propio servidor sin Google Fonts.
- **Pendiente de confirmar:** no había archivo de marca original, así que Poppins está **sin confirmar** como fuente oficial. Para cambiarla, edita `$font-family-sans-serif` y los `@font-face` en `scss/jat.scss`, corre `npm run build:css` y regenera el logo.
- **Logo:** se recreó en código a partir de la descripción de la marca:
  - Isotipo: tres óvalos entrelazados navy, morado y azul cielo.
  - Wordmark: "jóvenes" en Poppins 300 y "atiempo" en Poppins 700 con degradado.
- **Ajustar el logo:** cambia la geometría en `scripts/brand-geometry.js` y corre `npm run build:brand`.

## Pruebas

```bash
npm test            # API, reglas de acceso, privacidad de fotos, moderación, contraste WCAG, tema Bootstrap (34 pruebas)
npm run test:e2e    # flujo completo en Chromium, escritorio y móvil (18 pruebas)
npm run test:demo   # la demo estática: accesos rápidos, publicar, moderar, registro, celular (11 pruebas)
```

El flujo de navegador cubre todo el recorrido:

1. Crear código.
2. Rechazar un código inválido.
3. Registrarse con el enlace.
4. Publicar con foto.
5. Reaccionar y comentar.
6. Filtrar y buscar.
7. Reportar y moderar.
8. Suspender una cuenta.
9. Cerrar el código.
10. Restablecer una contraseña.

Si tu Chromium está en otra ruta: `PW_CHROMIUM_PATH=/ruta/chrome npm run test:e2e`.

## Estructura

```
jat-foro/
  src/              servidor (Express): app.js, db.js, auth.js, images.js, codes.js, routes/
  scss/             tema Bootstrap JAT: _tokens.scss (colores) y jat.scss (tema + componentes)
  public/           interfaz: index.html, css/jat.css (compilado), js/ (vistas), brand/
  scripts/          create-admin, seed-demo, build-brand, build-css, build-demo, demo-content (datos de ejemplo)
  demo/             API simulada y accesos rápidos de la demo estática
  tests/unit/       pruebas de API y marca (node:test)
  tests/e2e/        pruebas de navegador (Playwright)
  tests/demo/       pruebas de la demo estática
```
