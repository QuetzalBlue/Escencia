// En un iframe aislado sessionStorage puede no existir o lanzar error: se usa memoria en su lugar.
// El build reemplaza `sessionStorage` por `window.__jatDemoSession` en el código de la app.
function safeStorage() {
  try {
    const s = window.sessionStorage;
    s.setItem('__jat_test', '1');
    s.removeItem('__jat_test');
    return s;
  } catch {
    const m = new Map();
    return {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k),
    };
  }
}
window.__jatDemoSession = safeStorage();
