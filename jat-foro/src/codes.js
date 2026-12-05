import crypto from 'node:crypto';
import { badRequest } from './http.js';

// Sin caracteres ambiguos (0/O, 1/I/L) para que se puedan dictar o copiar a mano.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function normalizeCode(code) {
  return String(code ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-');
}

export function generateCode(prefix = 'JAT') {
  const pick = (n) => Array.from(crypto.randomBytes(n), (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `${prefix}-${pick(4)}-${pick(4)}`;
}

export function validateCodeFormat(code) {
  if (!/^[A-Z0-9][A-Z0-9-]{3,31}$/.test(code)) {
    throw badRequest('El código debe tener de 4 a 32 caracteres: letras, números y guiones.');
  }
  return code;
}

/** Motivo por el que un código no sirve, o null si se puede usar. */
export function codeProblem(row) {
  if (!row || !row.active) return 'Ese código no es válido. Revisa que esté bien escrito o pide uno nuevo a tu coordinador.';
  if (row.expires_at && new Date(row.expires_at) <= new Date()) return 'Ese código ya venció. Pide uno nuevo a tu coordinador.';
  if (row.max_uses != null && row.uses >= row.max_uses) return 'Ese código ya alcanzó su límite de registros. Pide uno nuevo a tu coordinador.';
  return null;
}

export function findUsableCode(db, rawCode) {
  const code = normalizeCode(rawCode);
  const row = code ? db.prepare('SELECT * FROM access_codes WHERE code = ?').get(code) : null;
  const problem = codeProblem(row);
  if (problem) throw badRequest(problem);
  return row;
}

export function codeView(row) {
  return {
    id: row.id,
    code: row.code,
    label: row.label,
    maxUses: row.max_uses,
    uses: row.uses,
    expiresAt: row.expires_at,
    active: !!row.active,
    createdAt: row.created_at,
    usable: !codeProblem(row),
  };
}
