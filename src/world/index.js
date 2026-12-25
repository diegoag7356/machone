// Fábrica de escenarios con caché y parámetros de calidad.
import { createJapan } from './japan.js';
import { createNYC } from './nyc.js';
import { createCanyon } from './canyon.js';
import { createStorm } from './storm.js';

export const WORLD_META = {
  japon: { name: 'Japón', subtitle: 'Monte Fuji · Tokio', desc: 'Atardecer sobre la bahía, Tokio y el Fuji.' },
  nyc: { name: 'Nueva York', subtitle: 'Manhattan · One WTC', desc: 'Vuela entre rascacielos, puentes y el Hudson.' },
  'nyc-noche': { name: 'Nueva York de noche', subtitle: 'Manhattan iluminado', desc: 'La ciudad que nunca duerme, vista desde el aire.' },
  canon: { name: 'Cañón Rojo', subtitle: 'Carrera entre rocas', desc: 'Paredes de roca, río y puertas de carrera.' },
  tormenta: { name: 'Tormenta', subtitle: 'Nubes y rayos', desc: 'Combate entre cumulonimbos y rayos.' },
};

const cache = new Map();

/** Calidad visual según el nivel (alta | media | baja). */
export function qualityParams(tier) {
  if (tier === 'alta') return { tier, terrainSeg: 140, cityScale: 1, cloudCount: 48, oceanSeg: 72, shadows: true, bloom: true, pixelRatio: 1.5, foliage: 1, quality: 2 };
  if (tier === 'media') return { tier, terrainSeg: 104, cityScale: 0.7, cloudCount: 34, oceanSeg: 56, shadows: true, bloom: true, pixelRatio: 1.25, foliage: 0.6, quality: 1 };
  return { tier, terrainSeg: 64, cityScale: 0.34, cloudCount: 12, oceanSeg: 24, shadows: false, bloom: false, pixelRatio: 0.85, foliage: 0.3, quality: 0 };
}

export function getWorld(key, q) {
  const m = /^(japon|nyc|nyc-noche|canon|tormenta)$/.exec(key) ? key : 'japon';
  const cacheKey = `${m}:${q.tier}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  let world;
  if (m === 'japon') world = createJapan(q);
  else if (m === 'nyc') world = createNYC(q, false);
  else if (m === 'nyc-noche') world = createNYC(q, true);
  else if (m === 'canon') world = createCanyon(q);
  else world = createStorm(q);
  cache.set(cacheKey, world);
  return world;
}

export function clearWorldCache() {
  cache.clear();
}
