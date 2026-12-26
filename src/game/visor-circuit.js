// Circuitos propios creados con el visor (/visor): validación del JSON y configuración de carrera.
import { AIRCRAFT } from './aircraft.js';
import { gatesFromVisor } from './course.js';

export const VISOR_WORLDS = ['japon', 'nyc', 'nyc-noche', 'canon', 'tormenta', 'harpia'];
const WORLD_NAMES = {
  japon: 'Japón',
  nyc: 'Nueva York',
  'nyc-noche': 'Nueva York de noche',
  canon: 'Cañón Rojo',
  tormenta: 'Tormenta',
  harpia: 'Harpia Voronoi',
};

function isFiniteNumber(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

/**
 * Valida y normaliza un JSON exportado por el visor.
 * @param {string|object} input texto JSON o objeto ya parseado
 * @returns {{ok:true, circuit:object} | {ok:false, error:string}}
 */
export function parseVisorCircuit(input) {
  let data = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      return { ok: false, error: 'El archivo no es un JSON válido. Exporta de nuevo el circuito desde /visor.' };
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'El archivo no contiene un circuito del visor.' };
  }
  if (data.version !== 1) {
    return { ok: false, error: 'Formato no reconocido: se esperaba "version": 1 (exportado por /visor).' };
  }
  const world = typeof data.world === 'string' ? data.world.trim() : '';
  if (!VISOR_WORLDS.includes(world)) {
    return { ok: false, error: `Mundo desconocido en el JSON: "${world || '(vacío)'}". Usa: ${VISOR_WORLDS.join(', ')}.` };
  }
  const planeId = data.avion && typeof data.avion.id === 'string' ? data.avion.id.trim() : '';
  if (!AIRCRAFT.some((a) => a.id === planeId)) {
    return { ok: false, error: `Avión desconocido en el JSON: "${planeId || '(vacío)'}".` };
  }
  const rings = Array.isArray(data.anillos) ? data.anillos : [];
  if (!rings.length) {
    return { ok: false, error: 'El circuito no tiene anillos. Coloca al menos uno en /visor y vuelve a exportarlo.' };
  }
  if (rings.length > 64) {
    return { ok: false, error: 'El circuito tiene demasiados anillos (máximo 64).' };
  }
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    if (!r || typeof r !== 'object') {
      return { ok: false, error: `Anillo ${i + 1}: datos no válidos.` };
    }
    if (!Array.isArray(r.pos) || r.pos.length !== 3 || !r.pos.every(isFiniteNumber)) {
      return { ok: false, error: `Anillo ${i + 1}: la posición debe ser [x, y, z] con números.` };
    }
    const radio = r.radio ?? 28;
    if (!isFiniteNumber(radio) || radio < 1 || radio > 200) {
      return { ok: false, error: `Anillo ${i + 1}: el radio debe ser un número entre 1 y 200 m.` };
    }
  }
  const gates = gatesFromVisor(data);
  if (!gates.length) {
    return { ok: false, error: 'No se pudo leer ningún anillo del circuito.' };
  }
  const name = data.nombre ? String(data.nombre).trim().slice(0, 40) : `Circuito ${WORLD_NAMES[world] || world}`;
  const circuit = {
    id: `${world}-${planeId}-${rings.length}`,
    name: name || 'Circuito propio',
    worldKey: world,
    planeId,
    gates,
    ringCount: rings.length,
  };
  return { ok: true, circuit };
}

/** Configuración de carrera para un circuito del visor (mundo y avión salen del JSON). */
export function customRaceConfig(circuit, { skill = 0.55, racers = 3, seed } = {}) {
  return {
    mode: 'race',
    missionName: `Circuito · ${circuit.name}`,
    trackId: `visor:${circuit.id}`,
    mapKey: circuit.worldKey,
    planeId: circuit.planeId,
    seed: seed ?? Math.floor(Math.random() * 1e9),
    killGoal: Infinity,
    enemyCount: 0,
    enemies: 0,
    skill,
    groundTargets: 0,
    gates: circuit.gates.length,
    gateDefs: circuit.gates.map((g) => ({ pos: [...g.pos], dir: [...g.dir], radio: g.radio })),
    laps: 1,
    racers,
    timeLimit: Math.max(240, circuit.gates.length * 35),
    start: 'course',
    custom: true,
  };
}
