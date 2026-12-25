// Crecimiento fractal: rayos (relámpagos), afluentes de ríos, raíces de roca y copas de árboles.
// Todo determinista con mulberry32 para que no cambie entre partidas.
import { mulberry32 } from '../core/rng.js';

/**
 * Árbol fractal plano: cada segmento puede abrir una rama lateral.
 * @returns {Array<{x0:number,y0:number,x1:number,y1:number,parent:number,depth:number,ancho:number}>}
 */
export function fractalTree({ x0 = 0, y0 = 0, angle = -Math.PI / 2, length = 1, profundidad = 4, abrir = 0.55, probRama = 0.6, seed = 1, jitter = 0.18, caida = 0.78 } = {}) {
  const rnd = mulberry32(seed);
  const out = [];
  const add = (x, y, a, len, parent, depth, ancho) => {
    const x1 = x + Math.cos(a) * len;
    const y1 = y + Math.sin(a) * len;
    const i = out.length;
    out.push({ x0: x, y0: y, x1, y1, parent, depth, ancho, caida });
    if (depth >= profundidad) return;
    const a1 = a + (rnd() - 0.5) * jitter * 2;
    add(x1, y1, a1, len * (0.7 + rnd() * 0.12), i, depth + 1, ancho * 0.72);
    if (rnd() < probRama) {
      const side = rnd() < 0.5 ? -1 : 1;
      const a2 = a + side * (abrir + rnd() * 0.3);
      add(x1, y1, a2, len * (0.48 + rnd() * 0.24), i, depth + 1, ancho * 0.5);
    }
  };
  add(x0, y0, angle, length, -1, 0, 1);
  return out;
}

/**
 * Recorre las hojas de un árbol fractal y devuelve la polilínea de cada rama (de la raíz a la hoja).
 * Útil para trazar ríos o rayos continuos sin levantar el lápiz.
 */
export function fractalPaths(tree) {
  return tree.filter((s) => s.depth === tree[tree.length - 1].depth || !tree.some((c) => c.parent === tree.indexOf(s))).map((leaf) => {
    const path = [];
    let cur = leaf;
    while (cur) {
      path.push({ x0: cur.x0, y0: cur.y0, x1: cur.x1, y1: cur.y1, ancho: cur.ancho, depth: cur.depth });
      cur = cur.parent >= 0 ? tree[cur.parent] : null;
    }
    return path.reverse();
  });
}

/** Puntos de un relámpago: de arriba (y=0) abajo (y=1) con zigzag y ramas opcionales. */
export function boltPoints(seed, n = 14, ramas = 1) {
  const rnd = mulberry32(seed);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const spread = Math.sin(t * Math.PI) * 0.75 + 0.25;
    pts.push({ x: (rnd() - 0.5) * 2 * spread, y: t });
  }
  const branches = [];
  for (let r = 0; r < ramas; r++) {
    let i = 2 + Math.floor(rnd() * Math.max(1, n - 5));
    const dir = rnd() < 0.5 ? -1 : 1;
    let x = pts[i].x;
    let y = pts[i].y;
    const len = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < len; k++) {
      x += dir * (0.18 + rnd() * 0.4);
      y += 0.28 + rnd() * 0.28;
      branches.push({ x, y });
    }
  }
  return { pts, branches };
}

/** Línea de árboles/arbustos para un bosque: devuelve posiciones con altura y tono. */
export function scatterTrees({ count = 60, radius = 400, center = [0, 0], height = 14, seed = 3, minDist = 8 } = {}) {
  const rnd = mulberry32(seed);
  const out = [];
  let tries = 0;
  while (out.length < count && tries < count * 30) {
    tries++;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * radius;
    const x = center[0] + Math.cos(a) * r;
    const z = center[1] + Math.sin(a) * r;
    if (minDist > 0 && out.some((o) => Math.hypot(o.x - x, o.z - z) < minDist)) continue;
    const h = height * (0.6 + rnd() * 0.8);
    out.push({ x, z, h, w: h * (0.5 + rnd() * 0.35), rot: rnd() * Math.PI * 2, tone: rnd() });
  }
  return out;
}
