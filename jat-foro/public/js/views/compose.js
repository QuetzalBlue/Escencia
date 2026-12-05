import { api } from '../lib/api.js';
import { $, html, mount } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { CATEGORIES, errorAlert, toast, withBusy } from '../lib/ui.js';

const MAX_IMAGES = 4;
const MAX_MB = 10;

export function composeView(main, { query, navigate }) {
  document.title = 'Publicar · Jóvenes Atiempo';
  const preselect = query.get('cat') || '';
  const files = []; // { file, url }

  mount(
    main,
    html`<div class="container page">
      <div class="row justify-content-center"><div class="col-lg-8">
        <a class="back-link" href="#/">${icon('arrowLeft')}Volver al foro</a>
        <div class="card shadow-sm"><div class="card-body p-4 p-md-5">
          <h1 class="h2">Crear publicación</h1>
          <p class="text-body-secondary mb-4">Cuenta qué hiciste, a quién ayudó y cómo pueden sumarse otras personas.</p>
          <form id="compose-form" novalidate>
            <div id="compose-error"></div>
            <fieldset class="mb-4">
              <legend class="form-label fs-6">¿Sobre qué es?</legend>
              <div class="row row-cols-1 row-cols-sm-2 g-2">
                ${CATEGORIES.map(
                  (c) => html`<div class="col"><div class="choice">
                    <input class="btn-check" type="radio" name="category" id="cat-${c.id}" value="${c.id}" ${preselect === c.id ? html`checked` : ''} required>
                    <label class="cat-option" for="cat-${c.id}">
                      <span class="cat-icon cat-${c.id}">${icon(c.id)}</span>
                      <span><strong>${c.label}</strong><small>${c.hint}</small></span>
                    </label>
                  </div></div>`,
                )}
              </div>
            </fieldset>
            <div class="mb-3">
              <label class="form-label" for="c-title">Título</label>
              <input class="form-control" id="c-title" name="title" maxlength="120" placeholder="Ej. Reforestamos el parque de mi colonia" required aria-describedby="c-title-count">
              <div class="form-text text-end" id="c-title-count" aria-live="polite">0/120</div>
            </div>
            <div class="mb-3">
              <label class="form-label" for="c-body">Descripción</label>
              <textarea class="form-control" id="c-body" name="body" maxlength="5000" rows="6" placeholder="¿Qué hicieron? ¿A quién benefició? ¿Qué aprendiste? ¿Cómo pueden sumarse?" required aria-describedby="c-body-count"></textarea>
              <div class="form-text text-end" id="c-body-count">0/5000</div>
            </div>
            <div class="row g-3 mb-3">
              <div class="col-md-6">
                <label class="form-label" for="c-community">Comunidad o lugar <span class="optional">(opcional)</span></label>
                <input class="form-control" id="c-community" name="community" maxlength="120" placeholder="Ej. Colonia Centro, Monterrey">
              </div>
              <div class="col-md-6">
                <label class="form-label" for="c-link">Enlace <span class="optional">(opcional)</span></label>
                <input class="form-control" id="c-link" name="link" type="url" inputmode="url" maxlength="500" placeholder="Instagram, sitio web o formulario">
              </div>
            </div>
            <div class="mb-4">
              <span class="form-label d-block" id="img-label">Fotos e imágenes <span class="optional">(hasta ${MAX_IMAGES})</span></span>
              <label class="dropzone" id="dropzone">
                ${icon('image')}
                <span><strong>Elige fotos</strong> o arrástralas aquí</span>
                <span class="small">JPG, PNG, WebP o HEIC · máx. ${MAX_MB} MB cada una</span>
                <input type="file" id="c-images" accept="image/*" multiple aria-labelledby="img-label">
              </label>
              <div class="form-text">Quitamos la ubicación y otros datos ocultos de tus fotos al subirlas.</div>
              <div class="previews mt-2" id="previews"></div>
            </div>
            <div class="d-flex justify-content-end gap-2 pt-3 border-top">
              <a class="btn btn-outline-secondary" href="#/">Cancelar</a>
              <button class="btn btn-primary btn-lg" type="submit">${icon('check')}Publicar</button>
            </div>
          </form>
        </div></div>
      </div></div>
    </div>`,
  );

  const form = $('#compose-form', main);
  const previews = $('#previews', main);
  const drop = $('#dropzone', main);
  const fileInput = $('#c-images', main);
  const err = $('#compose-error', main);

  for (const [name, counter, max] of [['title', '#c-title-count', 120], ['body', '#c-body-count', 5000]]) {
    const el = form.elements[name];
    el.addEventListener('input', () => ($(counter, main).textContent = `${el.value.length}/${max}`));
  }

  function renderPreviews() {
    mount(
      previews,
      files.map(
        (f, i) => html`<div class="preview"><img src="${f.url}" alt="Foto ${i + 1} seleccionada">
          <button type="button" data-remove="${i}" aria-label="Quitar foto ${i + 1}">${icon('x')}</button></div>`,
      ),
    );
    drop.hidden = files.length >= MAX_IMAGES;
  }

  function addFiles(list) {
    for (const file of list) {
      if (!file.type.startsWith('image/')) {
        toast(`"${file.name}" no es una imagen.`, { type: 'error' });
        continue;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        toast(`"${file.name}" pesa más de ${MAX_MB} MB.`, { type: 'error' });
        continue;
      }
      if (files.length >= MAX_IMAGES) {
        toast(`Puedes subir hasta ${MAX_IMAGES} imágenes.`, { type: 'error' });
        break;
      }
      files.push({ file, url: URL.createObjectURL(file) });
    }
    renderPreviews();
  }

  fileInput.addEventListener('change', () => {
    addFiles(fileInput.files);
    fileInput.value = '';
  });
  previews.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove]');
    if (!btn) return;
    const [removed] = files.splice(Number(btn.dataset.remove), 1);
    URL.revokeObjectURL(removed.url);
    renderPreviews();
  });
  for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, (e) => (e.preventDefault(), drop.classList.add('drag')));
  for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, () => drop.classList.remove('drag'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    addFiles(e.dataTransfer.files);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    mount(err, '');
    const f = form.elements;
    const problem =
      (!f.category.value && ['Elige de qué trata tu publicación.', form.querySelector('[name=category]')]) ||
      (f.title.value.trim().length < 4 && ['El título debe tener al menos 4 caracteres.', f.title]) ||
      (f.body.value.trim().length < 10 && ['Cuéntanos un poco más: la descripción debe tener al menos 10 caracteres.', f.body]);
    if (problem) {
      mount(err, errorAlert(problem[0]));
      problem[1].focus();
      return;
    }
    const data = new FormData();
    for (const name of ['category', 'title', 'body', 'community', 'link']) data.append(name, f[name].value.trim());
    for (const { file } of files) data.append('images', file, file.name);
    try {
      const { post } = await withBusy(form.querySelector('[type=submit]'), 'Publicando…', () => api('/posts', { method: 'POST', form: data }));
      files.forEach((x) => URL.revokeObjectURL(x.url));
      toast('¡Listo! Tu publicación ya está en el foro.');
      navigate(`#/p/${post.id}`);
    } catch (ex) {
      mount(err, errorAlert(ex.message));
      err.scrollIntoView({ block: 'center' });
    }
  });
}
