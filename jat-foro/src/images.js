import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import sharp from 'sharp';
import { badRequest } from './http.js';

export const MAX_IMAGES = 4;
export const MAX_IMAGE_MB = 10;
const ALLOWED = new Set(['jpeg', 'png', 'webp', 'gif', 'heif', 'avif', 'tiff']);

/** Multer en memoria: las imágenes se re-codifican antes de guardarse en disco. */
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_MB * 1024 * 1024, files: MAX_IMAGES, fields: 20 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\//.test(file.mimetype) || file.mimetype === 'image/svg+xml') {
      return cb(badRequest('Solo se permiten imágenes (JPG, PNG, WebP, GIF o HEIC).'));
    }
    cb(null, true);
  },
});

export function multerErrorMessage(err) {
  switch (err.code) {
    case 'LIMIT_FILE_SIZE':
      return `Cada imagen debe pesar menos de ${MAX_IMAGE_MB} MB.`;
    case 'LIMIT_FILE_COUNT':
    case 'LIMIT_UNEXPECTED_FILE':
      return `Puedes subir hasta ${MAX_IMAGES} imágenes.`;
    default:
      return 'No pudimos recibir el archivo. Inténtalo de nuevo.';
  }
}

async function inspect(buffer) {
  let meta;
  try {
    meta = await sharp(buffer, { limitInputPixels: 60_000_000 }).metadata();
  } catch {
    throw badRequest('Uno de los archivos no es una imagen válida.');
  }
  if (!ALLOWED.has(meta.format)) throw badRequest('Formato de imagen no permitido.');
}

/**
 * Re-codifica la imagen a WebP: corrige la orientación, limita el tamaño y
 * elimina los metadatos (incluida la ubicación GPS de las fotos del celular).
 * Guarda una versión grande y una miniatura.
 */
export async function saveImage(buffer, dir) {
  await inspect(buffer);
  const name = crypto.randomBytes(16).toString('hex');
  const base = sharp(buffer, { limitInputPixels: 60_000_000, animated: false }).rotate();
  const large = await base
    .clone()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(path.join(dir, `${name}.webp`));
  await base
    .clone()
    .resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(path.join(dir, `${name}-sm.webp`));
  return { file: name, width: large.width, height: large.height };
}

export async function saveAvatar(buffer, dir) {
  await inspect(buffer);
  const name = `av-${crypto.randomBytes(12).toString('hex')}.webp`;
  await sharp(buffer, { limitInputPixels: 60_000_000, animated: false })
    .rotate()
    .resize(320, 320, { fit: 'cover', position: 'attention' })
    .webp({ quality: 82 })
    .toFile(path.join(dir, name));
  return name;
}

export async function removeFiles(dir, files) {
  await Promise.all(files.map((f) => fs.rm(path.join(dir, path.basename(f)), { force: true })));
}

export const imageUrls = (img) => ({
  url: `/uploads/${img.file}.webp`,
  small: `/uploads/${img.file}-sm.webp`,
  width: img.width,
  height: img.height,
});
