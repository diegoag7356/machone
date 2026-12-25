// Formato del JSON que exporta el visor (/visor) y que puede leer el código de carrera.
// Un anillo guarda posición [x,y,z], rotación (cuaternión [x,y,z,w] y Euler XYZ en radianes)
// y radio. El sentido de vuelo de la puerta es el eje +Z local girado por esa rotación.
import * as THREE from 'three';

export const VISOR_VERSION = 1;
export const DEFAULT_RING_RADIUS = 28;

function toNumber(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function numArray(arr, len, fallback) {
  if (!Array.isArray(arr) || arr.length !== len) return null;
  const out = arr.map((v) => Number(v));
  return out.some((v) => !Number.isFinite(v)) ? null : out;
}

/** Cuaternión [x,y,z,w] a partir de un anillo (usa rot si existe; si no, euler XYZ). */
export function ringQuaternion(ring) {
  const q = new THREE.Quaternion();
  const rot = numArray(ring && ring.rot, 4);
  if (rot) {
    q.set(rot[0], rot[1], rot[2], rot[3]);
    if (Math.abs(q.lengthSq()) < 1e-6) q.identity();
    else q.normalize();
    return q;
  }
  const euler = numArray(ring && ring.euler, 3) || [0, 0, 0];
  q.setFromEuler(new THREE.Euler(euler[0], euler[1], euler[2], 'XYZ'));
  return q.normalize();
}

/** Dirección de vuelo (eje +Z local) de un anillo, normalizada, como [x,y,z]. */
export function ringDir(ring) {
  const q = ringQuaternion(ring);
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
  return [dir.x, dir.y, dir.z];
}

/** Construye el objeto JSON exportable con mundo, avión y anillos. */
export function buildVisorExport({ world, aircraftId, aircraft = {}, rings = [] } = {}) {
  const av = aircraft || {};
  const orient = av.orientacion || {};
  const anillos = [];
  for (let i = 0; i < (rings || []).length; i++) {
    const r = rings[i];
    const pos = numArray(r && r.pos, 3);
    if (!pos) continue;
    const q = ringQuaternion(r);
    const euler = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    anillos.push({
      id: anillos.length + 1,
      pos,
      rot: [q.x, q.y, q.z, q.w],
      euler: [euler.x, euler.y, euler.z],
      radio: Math.max(1, toNumber(r.radio, DEFAULT_RING_RADIUS)),
    });
  }
  const vuelo = {};
  for (const [k, v] of Object.entries(av.vuelo || {})) {
    if (typeof v === 'number' && Number.isFinite(v)) vuelo[k] = v;
  }
  return {
    version: VISOR_VERSION,
    world: String(world || 'japon'),
    avion: {
      id: String(aircraftId || av.id || 'halcon'),
      escala: toNumber(av.escala, 1),
      altura: toNumber(av.altura, 0),
      orientacion: {
        pitch: toNumber(orient.pitch, 0),
        yaw: toNumber(orient.yaw, 0),
        roll: toNumber(orient.roll, 0),
      },
      vuelo,
    },
    anillos,
  };
}

/**
 * Convierte el JSON del visor en puertas de circuito { pos:[x,y,z], dir:[x,y,z], radio }.
 * El resultado se puede pasar a liftGates() o usar en lugar de buildCourse().
 */
export function gatesFromVisorExport(data) {
  const rings = Array.isArray(data && data.anillos) ? data.anillos : [];
  const out = [];
  for (const r of rings) {
    const pos = numArray(r && r.pos, 3);
    if (!pos) continue;
    out.push({ pos, dir: ringDir(r), radio: Math.max(1, toNumber(r.radio, DEFAULT_RING_RADIUS)) });
  }
  return out;
}

/** Resumen corto para mostrar en pantalla. */
export function visorSummary(data) {
  const av = data.avion || {};
  return `${data.world} · ${av.id} · ${(data.anillos || []).length} anillo(s)`;
}
