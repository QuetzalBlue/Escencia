// Sustituto de node:crypto en el navegador (solo lo que usa src/codes.js).
export default { randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)) };
