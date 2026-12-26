// Fábrica de escenarios con caché y parámetros de calidad.
// Fase 7: solo Japon viaja en el paquete inicial; el resto de escenarios se descargan al pedirlos.
import { createJapan } from './japan.js';
import { tuneWorldLook } from './look.js';
import { getSettings } from '../core/storage.js';

export const WORLD_META = {
  japon: { name: 'Japón', subtitle: 'Monte Fuji · Tokio', desc: 'Atardecer sobre la bahía, Tokio y el Fuji.' },
  nyc: { name: 'Nueva York', subtitle: 'Manhattan · One WTC', desc: 'Vuela entre rascacielos, puentes y el Hudson.' },
  'nyc-noche': { name: 'Nueva York de noche', subtitle: 'Manhattan iluminado', desc: 'La ciudad que nunca duerme, vista desde el aire.' },
  canon: { name: 'Cañón Rojo', subtitle: 'Carrera entre rocas', desc: 'Paredes de roca, río y puertas de carrera.' },
  tormenta: { name: 'Tormenta', subtitle: 'Nubes y rayos', desc: 'Combate entre cumulonimbos y rayos.' },
  harpia: { name: 'Harpia Voronoi', subtitle: 'Isla 513×513', desc: 'Isla real 513×513: arena, laderas verdes, roca y nieve, con picos más altos.' },
};

const cache = new Map();

/** Modo ahorro: el ajuste saverMode está activo y no hay calidad forzada por URL. */
function saverOn() {
  if (!getSettings().saverMode) return false;
  const search = typeof location !== 'undefined' ? location.search : '';
  const forced = new URLSearchParams(search).get('calidad');
  return !(forced === 'alta' || forced === 'media' || forced === 'baja');
}

/** Calidad visual según el nivel (alta | media | baja | ahorro). */
export function qualityParams(tier) {
  if (tier === 'alta') return { tier, terrainSeg: 140, cityScale: 1, cloudCount: 48, oceanSeg: 72, shadows: true, bloom: true, pixelRatio: 1.5, foliage: 1, quality: 2 };
  if (tier === 'media') return { tier, terrainSeg: 104, cityScale: 0.7, cloudCount: 34, oceanSeg: 56, shadows: true, bloom: true, pixelRatio: 1.25, foliage: 0.6, quality: 1 };
  // Modo ahorro (para iPhone viejo): parte de la calidad baja y aprieta más; el tier sigue siendo 'baja'
  // para que el render y la sesión usen todas las rutas ligeras (sin bloom, sombras, cáusticas ni espejos).
  if (saverOn()) {
    return { tier: 'baja', ahorro: true, terrainSeg: 32, cityScale: 0.18, cloudCount: 3, oceanSeg: 12, shadows: false, bloom: false, pixelRatio: 0.65, foliage: 0.08, quality: 0 };
  }
  return { tier, terrainSeg: 56, cityScale: 0.3, cloudCount: 8, oceanSeg: 24, shadows: false, bloom: false, pixelRatio: 0.85, foliage: 0.25, quality: 0 };
}

const loaders = {
  nyc: () => import('./nyc.js').then((mod) => (q) => mod.createNYC(q, false)),
  'nyc-noche': () => import('./nyc.js').then((mod) => (q) => mod.createNYC(q, true)),
  canon: () => import('./canyon.js').then((mod) => (q) => mod.createCanyon(q)),
  tormenta: () => import('./storm.js').then((mod) => (q) => mod.createStorm(q)),
  harpia: () => import('./harpia.js').then((mod) => (q) => mod.createHarpia(q, mod.getHarpiaBytes())),
};
const creators = new Map();

function normKey(key) {
  return /^(japon|nyc|nyc-noche|canon|tormenta|harpia)$/.test(key) ? key : 'japon';
}

export async function preloadWorlds() {
  try {
    const mod = await import('./harpia.js');
    await mod.loadHarpiaBytes();
  } catch (e) {
    console.warn('[harpia]', e?.message || e);
  }
}

export function getWorld(key, q) {
  const m = normKey(key);
  const cacheKey = `${m}:${q.tier}${q.ahorro ? '-a' : ''}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  if (!creators.has(m)) throw new Error(`mundo no cargado: ${m}`);
  const world = creators.get(m)(q);
  tuneWorldLook(world, q);
  cache.set(cacheKey, world);
  return world;
}

/** Igual que getWorld pero descarga el escenario si hace falta (Japon ya va en el paquete inicial). */
export async function getWorldAsync(key, q) {
  const m = normKey(key);
  const cacheKey = `${m}:${q.tier}${q.ahorro ? '-a' : ''}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  if (!creators.has(m)) {
    if (m === 'japon') creators.set(m, createJapan);
    else if (m === 'harpia') {
      await moduleHarpiaLoaded();
      const mod = await import('./harpia.js');
      creators.set(m, (qq) => mod.createHarpia(qq, harpiaBytesCache || mod.getHarpiaBytes()));
    } else creators.set(m, await loaders[m]());
  }
  return getWorld(m, q);
}

let harpiaBytesCache = null;
export function getHarpiaBytes() {
  return harpiaBytesCache;
}

async function moduleHarpiaLoaded() {
  try {
    const mod = await import('./harpia.js');
    await mod.loadHarpiaBytes();
    harpiaBytesCache = mod.getHarpiaBytes();
  } catch (e) { console.warn('[harpia]', e?.message || e); }
}

export function clearWorldCache() {
  cache.clear();
}
