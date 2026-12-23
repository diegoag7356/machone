// Helpers de inmersión (sin Three.js): vibración de cámara, superficies de control,
// vapor, humo por daño, tren de aterrizaje y rocío del mar. Todo determinista y probado.
import { clamp } from '../core/rng.js';

/**
 * Amplitud de la vibración de cámara.
 * @returns {{rot:number, trans:number}} radianes (rotación) y metros (posición)
 */
export function computeShake({ speedNorm = 0, ab = false, firing = false, hitFlash = 0, gLoad = 1, spray = 0, blast = 0 } = {}) {
  const speed = clamp(speedNorm, 0, 1.3);
  const g = Math.max(1, gLoad || 1);
  const pos = clamp(hitFlash, 0, 1) || 0;
  let rot = 0.0011 * speed * speed + (ab ? 0.0024 : 0) + (firing ? 0.003 : 0) + pos * 0.011;
  let trans = 0.015 * speed + (ab ? 0.06 : 0) + (firing ? 0.045 : 0) + pos * 0.32 + spray * 0.16;
  rot += (g - 1) * 0.0006;
  trans += (g - 1) * 0.012;
  // onda expansiva de una explosión cercana (0..1)
  const b = clamp(blast, 0, 1) || 0;
  rot += b * 0.0038;
  trans += b * 0.24;
  return { rot, trans };
}

/** Desplazamientos suaves (senos desfasados) para la vibración de cámara. */
export function shakeOffsets(rot, trans, t) {
  return {
    rx: rot * (Math.sin(t * 41.3) * 0.6 + Math.sin(t * 67.1) * 0.4),
    ry: rot * (Math.sin(t * 37.7 + 1.3) * 0.6 + Math.sin(t * 59.3) * 0.4),
    rz: rot * 0.5 * Math.sin(t * 29.1 + 0.7),
    x: trans * Math.sin(t * 47.9 + 2.1),
    y: trans * Math.sin(t * 53.3 + 0.4),
  };
}

/** Deflexión de las superficies de control (-1..1) a partir de la palanca. */
export function controlDeflection({ pitch = 0, roll = 0, yaw = 0, authority = 1 } = {}) {
  const a = clamp(authority, 0.1, 1);
  return {
    elevator: clamp((pitch || 0) * 0.42 * a, -0.45, 0.45),
    aileron: clamp(-(roll || 0) * 0.38 * a, -0.4, 0.4),
    rudder: clamp((yaw || 0) * 0.34 * a, -0.36, 0.36),
  };
}

/** Estela de vapor / condensación: 0..1 según velocidad, G, postquemador y pérdida. */
export function vaporIntensity({ speed = 0, maxSpeed = 220, gLoad = 1, ab = false, stalled = false } = {}) {
  const v = clamp(speed / Math.max(1, maxSpeed), 0, 1.3);
  const transonic = clamp((v - 0.7) / 0.24, 0, 1);
  const highG = clamp((Math.abs(gLoad) - 1.55) / 1.75, 0, 1);
  const stallMist = stalled ? 0.45 : 0;
  let x = Math.max(highG * (0.35 + 0.65 * v), transonic * 0.85, stallMist * (0.5 + 0.5 * v));
  if (ab) x = Math.max(x, 0.14 * v);
  return clamp(x, 0, 1);
}

/** Humo y fuego según la salud restante del avión. */
export function engineDamage(hp, maxHp) {
  const frac = clamp((hp || 0) / Math.max(1, maxHp || 1), 0, 1);
  return {
    smoke: clamp((0.5 - frac) / 0.5, 0, 1),
    fire: clamp((0.25 - frac) / 0.25, 0, 1),
  };
}

/** Curva suave de extensión del tren (0 arriba, 1 abajo). */
export function gearExtension(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Rocío/estela al pasar cerca del agua o del suelo. */
export function sprayIntensity({ altAbove = 999, speed = 0 } = {}) {
  if (altAbove > 42) return 0;
  return clamp(1 - altAbove / 42, 0, 1) * clamp(speed / 220, 0, 1);
}
