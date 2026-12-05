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
      <div class="compose">
        <a class="back-link" href="#/">${icon('arrowLeft')}Volver al foro</a>
        <div class="card card-pad">
          <h1>Crear publicación</h1>
          <p class="muted">Cuenta qué hiciste, a quién ayudó y cómo pueden sumarse otras personas.</p>
          <form class="form" id="compose-form" novalidate>
            <div id="compose-error"></div>
            <fieldset class="cat-picker">
              <legend>¿Sobre qué es?</legend>
              ${CATEGORIES.map(
                (c) => html`<label class="cat-option">
                  <input type="radio" name="category" value="${c.id}" ${preselect === c.id ? html`checked` : ''} required>
                  <span><span class="cat-icon cat-${c.id}">${icon(c.id)}</span><strong>${c.label}</strong><small>${c.hint}</small></span>
                </label>`,
              )}
            </fieldset>
            <div class="field">
              <label for="c-title">Título</label>
              <input class="input" id="c-title" name="title" maxlength="120" placeholder="Ej. Reforestamos el parque de mi colonia" required aria-describedby="c-title-count">
              <div class="counter" id="c-title-count" aria-live="polite">0/120</div>
            </div>
            <div class="field">
              <label for="c-body">Descripción</label>
              <textarea class="textarea" id="c-body" name="body" maxlength="5000" rows="6" placeholder="¿Qué hicieron? ¿A quién benefició? ¿Qué aprendiste? ¿Cómo pueden sumarse?" required aria-describedby="c-body-count"></textarea>
              <div class="counter" id="c-body-count">0/5000</div>
            </div>
            <div class="field">
              <label for="c-community">Comunidad o lugar <span class="optional">(opcional)</span></label>
              <input class="input" id="c-community" name="community" maxlength="120" placeholder="Ej. Colonia Centro, Monterrey">
            </div>
            <div class="field">
              <label for="c-link">Enlace <span class="optional">(opcional)</span></label>
              <input class="input" id="c-link" name="link" type="url" inputmode="url" maxlength="500" placeholder="Instagram, sitio web o formulario para sumarse">
            </div>
            <div class="field">
              <span class="label" id="img-label">Fotos e imágenes <span class="optional">(hasta ${MAX_IMAGES})</span></span>
              <label class="dropzone" id="dropzone">
                ${icon('image')}
                <span><strong>Elige fotos</strong> o arrástralas aquí</span>
                <span>JPG, PNG, WebP o HEIC · máx. ${MAX_MB} MB cada una</span>
                <input type="file" id="c-images" accept="image/*" multiple aria-labelledby="img-label">
              </label>
              <span class="hint">Quitamos la ubicación y otros datos ocultos de tus fotos al subirlas.</span>
              <div class="previews" id="previews"></div>
            </div>
            <div class="form-actions">
              <a class="btn btn-ghost" href="#/">Cancelar</a>
              <button class="btn btn-primary btn-lg" type="submit">${icon('check')}Publicar</button>
            </div>
          </form>
        </div>
      </div>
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
