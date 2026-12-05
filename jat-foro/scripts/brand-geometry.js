// Geometría del isotipo JAT: tres óvalos entrelazados en forma de infinito.
// Se genera en código para que el logo sea reproducible y nítido en cualquier tamaño.

export const BRAND = {
  navy: '#0D2637',
  purple: '#7B4CA7',
  blue: '#77BFE4',
};

const DEFAULTS = {
  rx: 20, // radio horizontal de cada óvalo (antes de rotar)
  ry: 14, // radio vertical
  spacing: 22, // distancia entre centros
  tilt: 38, // grados de inclinación (alterna ±)
  stroke: 6.2, // grosor del trazo
  gap: 2.4, // separación visual en los cruces (entrelazado)
  cutRadius: 2.6, // tamaño de la zona de cruce, en múltiplos del trazo
  padding: 4,
};

function ellipsePoint(e, t) {
  const c = Math.cos(e.rot), s = Math.sin(e.rot);
  const x = e.rx * Math.cos(t), y = e.ry * Math.sin(t);
  return [e.cx + x * c - y * s, e.cy + x * s + y * c];
}

// ¿El punto p está dentro de la elipse e? (valor < 1 => dentro)
function ellipseValue(e, [px, py]) {
  const c = Math.cos(-e.rot), s = Math.sin(-e.rot);
  const dx = px - e.cx, dy = py - e.cy;
  const x = dx * c - dy * s, y = dx * s + dy * c;
  return (x * x) / (e.rx * e.rx) + (y * y) / (e.ry * e.ry);
}

// Intersecciones de dos elipses: busca cambios de signo a lo largo de A y refina por bisección.
function intersections(a, b) {
  const N = 2000, pts = [];
  const f = (t) => ellipseValue(b, ellipsePoint(a, t)) - 1;
  let prevT = 0, prevV = f(0);
  for (let i = 1; i <= N; i++) {
    const t = (i / N) * Math.PI * 2, v = f(t);
    if (Math.sign(v) !== Math.sign(prevV)) {
      let lo = prevT, hi = t;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        if (Math.sign(f(mid)) === Math.sign(prevV)) lo = mid; else hi = mid;
      }
      pts.push(ellipsePoint(a, (lo + hi) / 2));
    }
    prevT = t; prevV = v;
  }
  return pts;
}

const r = (n) => Math.round(n * 100) / 100;

/**
 * Devuelve el SVG del isotipo.
 * @param {object} opts
 * @param {string[]} [opts.colors] colores de los tres óvalos (izq → der)
 * @param {object} [opts.geometry] sobrescribe la geometría por defecto
 * @param {string} [opts.idPrefix] prefijo para ids internos (evita choques al incrustar varios SVG)
 */
export function iconSvg({ colors = [BRAND.navy, BRAND.purple, BRAND.blue], geometry = {}, idPrefix = 'jat', title = 'Jóvenes Atiempo' } = {}) {
  const g = { ...DEFAULTS, ...geometry };
  const rot = (g.tilt * Math.PI) / 180;
  const ellipses = [-1, 0, 1].map((k, i) => ({
    cx: k * g.spacing,
    cy: 0,
    rx: g.rx,
    ry: g.ry,
    rot: i % 2 === 0 ? -rot : rot,
    color: colors[i],
  }));

  // Caja contenedora real (muestreando el contorno)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const e of ellipses) {
    for (let i = 0; i < 360; i++) {
      const [x, y] = ellipsePoint(e, (i / 360) * Math.PI * 2);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  const pad = g.stroke / 2 + g.padding;
  const vb = [minX - pad, minY - pad, maxX - minX + 2 * pad, maxY - minY + 2 * pad];
  // Normaliza a origen 0,0
  const ox = -vb[0], oy = -vb[1];
  for (const e of ellipses) { e.cx += ox; e.cy += oy; }

  // Cruces entre óvalos vecinos: en el cruce de arriba pasa por encima el de la izquierda,
  // en el de abajo el de la derecha => quedan eslabonados, como una cadena infinita.
  const unders = ellipses.map(() => []); // por elipse: [{over, at}]
  for (let i = 0; i < ellipses.length - 1; i++) {
    const a = ellipses[i], b = ellipses[i + 1];
    const pts = intersections(a, b).sort((p, q) => p[1] - q[1]);
    const top = pts[0], bottom = pts[pts.length - 1];
    unders[i + 1].push({ over: i, at: top });
    unders[i].push({ over: i + 1, at: bottom });
  }

  const ell = (e, extra = '') =>
    `<ellipse cx="${r(e.cx)}" cy="${r(e.cy)}" rx="${e.rx}" ry="${e.ry}" transform="rotate(${r((e.rot * 180) / Math.PI)} ${r(e.cx)} ${r(e.cy)})" ${extra}/>`;

  const defs = [];
  const body = [];
  const cut = g.stroke * g.cutRadius; // radio de la zona del cruce
  ellipses.forEach((e, i) => {
    let maskAttr = '';
    if (unders[i].length) {
      const id = `${idPrefix}-m${i}`;
      const holes = unders[i]
        .map(({ over, at }, k) => {
          const cid = `${id}-c${k}`;
          defs.push(`<clipPath id="${cid}"><circle cx="${r(at[0])}" cy="${r(at[1])}" r="${r(cut)}"/></clipPath>`);
          return `<g clip-path="url(#${cid})">${ell(ellipses[over], `fill="none" stroke="#000" stroke-width="${r(g.stroke + 2 * g.gap)}"`)}</g>`;
        })
        .join('');
      defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${r(vb[2])}" height="${r(vb[3])}"><rect width="100%" height="100%" fill="#fff"/>${holes}</mask>`);
      maskAttr = `mask="url(#${id})"`;
    }
    body.push(`<g ${maskAttr}>${ell(e, `fill="none" stroke="${e.color}" stroke-width="${g.stroke}"`)}</g>`);
  });

  return {
    width: r(vb[2]),
    height: r(vb[3]),
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r(vb[2])} ${r(vb[3])}" width="${r(vb[2])}" height="${r(vb[3])}" role="img" aria-label="${title}"><title>${title}</title><defs>${defs.join('')}</defs>${body.join('')}</svg>`,
    inner: `<defs>${defs.join('')}</defs>${body.join('')}`,
  };
}
