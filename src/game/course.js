// Circuitos deterministas de puertas aéreas. La misma semilla da el mismo circuito.
import { mulberry32, clamp } from '../core/rng.js';
import { gatesFromVisorExport } from './visor-format.js';

/** Puertas de circuito creadas desde el JSON exportado por el visor (/visor). */
export function gatesFromVisor(data) {
  return gatesFromVisorExport(data);
}

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/**
 * Devuelve una lista de puertas { pos:[x,y,z], dir:[x,y,z] } para un mapa.
 * @param {string} mapKey japon | nyc | canon | tormenta | harpia
 * @param {number} count número de puertas
 * @param {number} seed semilla
 */
export function buildCourse(mapKey, count = 8, seed = 1) {
  const rnd = mulberry32(seed >>> 0);
  const phase = rnd() * Math.PI * 2;
  const phase2 = rnd() * Math.PI * 2;
  const pts = [];

  if (mapKey === 'canon') {
    // El cañón discurre a lo largo de Z; las puertas siguen su curva.
    const xc = (z) => 250 * Math.sin(z * 0.0016) + 110 * Math.sin(z * 0.0042 + 0.8);
    const n = count;
    for (let i = 0; i < n; i++) {
      const z = 2450 - i * (5200 / (n - 1));
      const x = xc(z) + Math.sin(i * 1.3 + phase) * 34;
      const y = 178 + Math.sin(i * 0.9 + phase2) * 26;
      pts.push([x, y, z]);
    }
    const gates = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[Math.min(i + 1, n - 1)];
      const prev = pts[Math.max(i - 1, 0)];
      const dir = i === n - 1 ? norm([p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]]) : norm([q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]]);
      gates.push({ pos: p, dir });
    }
    return gates;
  }

  // Recorrido libre con curvas suaves y corrección hacia el centro del mapa.
  const cfg = {
    japon: { start: [-200, 1150, 520], yaw: 0, step: 720, maxX: 1900, zMin: -3200, zMax: 780, baseY: 950, ampY: 230, turn: 0.5 },
    tormenta: { start: [-250, 1250, 780], yaw: 0, step: 700, maxX: 2000, zMin: -3300, zMax: 900, baseY: 1200, ampY: 260, turn: 0.55 },
    nyc: { start: [-900, 760, 3000], yaw: 0, step: 680, maxX: 950, zMin: -3300, zMax: 3050, baseY: 760, ampY: 170, turn: 0.48 },
    harpia: { start: [-120, 420, 520], yaw: 0, step: 520, maxX: 520, zMin: -620, zMax: 620, baseY: 420, ampY: 150, turn: 0.5 },
  }[mapKey] || { start: [0, 1100, 600], yaw: 0, step: 720, maxX: 1800, zMin: -3000, zMax: 800, baseY: 1000, ampY: 200, turn: 0.5 };

  let [x, y, z] = cfg.start;
  let heading = cfg.yaw;
  for (let i = 0; i < count; i++) {
    pts.push([x, y, z]);
    // Siguiente rumbo: oscilación suave + vuelta al centro si se aleja
    let turn = Math.sin(i * 0.85 + phase) * cfg.turn + Math.sin(i * 1.7 + phase2) * 0.16;
    if (x > cfg.maxX) turn -= 0.45;
    if (x < -cfg.maxX) turn += 0.45;
    if (z < cfg.zMin) turn += (x > 0 ? 1 : -1) * 0.7;
    // heading 0 = norte (-Z). Positivo gira a la derecha (+X).
    heading = clamp(heading + turn * 0.42, -1.25, 1.25);
    x += Math.sin(heading) * cfg.step;
    z -= Math.cos(heading) * cfg.step;
    if (z < cfg.zMin) {
      // media vuelta amplia
      heading = clamp(heading + (x > 0 ? -1 : 1) * 0.3, -1.25, 1.25);
      z += 160;
      x *= 0.55;
      if (z < cfg.zMin - 120) z = cfg.zMin - 120;
    }
    y = cfg.baseY + Math.sin(i * 0.8 + phase2) * cfg.ampY;
  }

  const gates = [];
  for (let i = 0; i < count; i++) {
    const p = pts[i];
    const prev = pts[Math.max(i - 1, 0)];
    const next = pts[Math.min(i + 1, count - 1)];
    const dir = i === count - 1 ? norm([p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]]) : norm([next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]]);
    gates.push({ pos: p, dir });
  }
  return gates;
}

/** Sube las puertas lo necesario para que el aro no quede enterrado (clearance = metros sobre el suelo). */
export function liftGates(gates, groundY, clearance = 60) {
  for (const g of gates) {
    const minY = groundY(g.pos[0], g.pos[2]) + clearance;
    if (g.pos[1] < minY) g.pos[1] = minY;
  }
  return gates;
}

/** Punto de salida en el aire justo antes de la primera puerta. */
export function courseStart(gates) {
  const g = gates[0];
  return {
    x: g.pos[0] - g.dir[0] * 150,
    y: g.pos[1] - g.dir[1] * 150,
    z: g.pos[2] - g.dir[2] * 150,
    yaw: Math.atan2(-g.dir[0], -g.dir[2]),
  };
}
