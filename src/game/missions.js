// Campaña de 12 misiones, configuraciones de duelos rápidos y carreras.
import { hashStr } from '../core/rng.js';

export const SKILLS = [
  { v: 0.35, l: 'Fácil', d: 'Bots lentos y con poca puntería. Ideal para coger el truco.' },
  { v: 0.55, l: 'Normal', d: 'Pelean, esquivan y disparan misiles de vez en cuando.' },
  { v: 0.78, l: 'Difícil', d: 'Giran fuerte, lanzan misiles a menudo y aciertan bastante.' },
  { v: 1.0, l: 'Élite', d: 'Lo dan todo: no te despistes o te derriban en dos pasadas.' },
];

export const QUICK_MAPS = ['japon', 'nyc', 'nyc-noche', 'tormenta', 'harpia'];

export const TRACKS = [
  { id: 'japon', name: 'Japón', map: 'japon', gates: 8, racers: 3, desc: 'Puertas sobre la bahía, Tokio y el Fuji. Salida en el aire.' },
  { id: 'nyc', name: 'Nueva York', map: 'nyc', gates: 8, racers: 3, desc: 'Circuito entre rascacielos, por encima de One WTC y los puentes.' },
  { id: 'nyc-noche', name: 'Nueva York de noche', map: 'nyc-noche', gates: 8, racers: 3, desc: 'El mismo skyline, pero con las luces encendidas. Precioso y traicionero.' },
  { id: 'canon', name: 'Cañón Rojo', map: 'canon', gates: 9, racers: 3, desc: 'Puertas dentro del cañón, entre paredes de roca y a ras del río. Ojo con las alas.' },
  { id: 'harpia', name: 'Harpia Voronoi', map: 'harpia', gates: 8, racers: 3, desc: 'Circuito sobre la isla de 100×100 con 257×257 alturas: arena, laderas verdes, roca y nieve.' },
];

export const TYPE_LABEL = {
  patrol: 'Patrulla',
  intercept: 'Interceptar',
  attack: 'Ataque',
  race: 'Carrera',
  duel: 'Duelo',
};

export const CAMPAIGN = [
  {
    id: 'm1', name: 'Primer despegue', map: 'japon', type: 'patrol', enemies: 2, skill: 0.35, enemyJet: 'grifo', timeLimit: 240,
    place: 'Bahía de Tokio · 18:40',
    brief: 'Catapulta, postquemador y a volar. Derriba a dos cazas de reconocimiento antes de que vuelvan a su base.',
  },
  {
    id: 'm2', name: 'Guardianes del Fuji', map: 'japon', type: 'intercept', enemies: 3, skill: 0.45, enemyJet: 'titan', timeLimit: 270,
    place: 'Monte Fuji · 17:55',
    brief: 'Tres pesados K-27 vienen de frente con el Fuji de fondo. Intercéptalos antes de que crucen la costa.',
  },
  {
    id: 'm3', name: 'Ataque a la base', map: 'japon', type: 'attack', enemies: 2, enemyJet: 'grifo', skill: 0.45, groundTargets: 4, timeLimit: 300,
    place: 'Afueras de Tokio · 16:20',
    brief: 'Destruye los cuatro blindados escondidos en la periferia de Tokio y encárgate de los dos cazas que los protegen. El cañón también rompe tanques.',
  },
  {
    id: 'm4', name: 'Carrera sobre Tokio', map: 'japon', type: 'race', gates: 8, racers: 3, skill: 0.5, timeLimit: 180,
    place: 'Cielo de Tokio · 18:10',
    brief: 'Ocho puertas, tres rivales y el Fuji mirando. Pasa todas las puertas en orden y llega primero.',
  },
  {
    id: 'm5', name: 'Defensa de Tokio', map: 'japon', type: 'intercept', enemies: 4, enemyJet: 'espectro', skill: 0.55, timeLimit: 300,
    place: 'Tokio · 19:05',
    brief: 'Cuatro K-57 Espectro quieren borrar Tokio del mapa. No les dejes llegar a la ciudad.',
  },
  {
    id: 'm6', name: 'Tormenta en el Pacífico', map: 'tormenta', type: 'intercept', enemies: 4, enemyJet: 'fantasma', skill: 0.6, timeLimit: 300,
    place: 'Pacífico · 03:15',
    brief: 'Vuelve a la catapulta entre rayos y nubes. Derriba a los cuatro furtivos que se esconden junto a la torre de nubes.',
  },
  {
    id: 'm7', name: 'Bienvenidos a Nueva York', map: 'nyc', type: 'patrol', enemies: 3, enemyJet: 'grifo', skill: 0.5, timeLimit: 270,
    place: 'Río Hudson · 11:30',
    brief: 'Nuevo destino: la Gran Manzana. Sube por el Hudson, pasa One WTC y limpia el cielo de tres intrusos.',
  },
  {
    id: 'm8', name: 'Ataque en el Hudson', map: 'nyc', type: 'attack', enemies: 2, enemyJet: 'titan', skill: 0.55, groundTargets: 4, timeLimit: 300,
    place: 'Brooklyn · 13:10',
    brief: 'Cuatro piezas de artillería están escondidas en Brooklyn. Revienta las cuatro y ocúpate de la escolta aérea.',
  },
  {
    id: 'm9', name: 'Luces de Manhattan', map: 'nyc-noche', type: 'intercept', enemies: 4, enemyJet: 'espectro', skill: 0.6, timeLimit: 300,
    place: 'Manhattan · 22:45',
    brief: 'La ciudad está preciosa de noche… y llena de cazas enemigos. Intercepta a los cuatro antes de que lleguen al centro.',
  },
  {
    id: 'm10', name: 'Carrera nocturna', map: 'nyc-noche', type: 'race', gates: 8, racers: 3, skill: 0.62, timeLimit: 190,
    place: 'Manhattan · 23:20',
    brief: 'Ocho puertas entre rascacielos iluminados. Cuidado con los edificios: aquí un choque cuesta tres segundos.',
  },
  {
    id: 'm11', name: 'El Cañón', map: 'canon', type: 'race', gates: 9, racers: 3, skill: 0.62, timeLimit: 180,
    place: 'Cañón Rojo · 15:00',
    brief: 'Nueve puertas encajadas entre paredes de roca roja. Vuela bajo, muy bajo, y no toques las alas.',
  },
  {
    id: 'm12', name: 'Duelo final', map: 'nyc-noche', type: 'duel', enemies: 4, killGoal: 5, enemyJet: 'espectro', skill: 0.8, timeLimit: 330,
    place: 'Cielo de Manhattan · 00:10',
    brief: 'El escuadrón Espectro al completo te espera sobre Manhattan. Consigue cinco derribos. Demuestra quién manda aquí.',
  },
];

export function getMission(id) {
  return CAMPAIGN.find((m) => m.id === id);
}

export function missionConfig(mission, planeId) {
  const isRace = mission.type === 'race';
  return {
    mode: isRace ? 'race' : mission.type === 'duel' ? 'duel' : 'campaign',
    missionId: mission.id,
    missionName: mission.name,
    mapKey: mission.map,
    planeId,
    seed: (isRace ? hashStr(mission.id) : hashStr(mission.id) ^ 0x51ed27) >>> 0,
    killGoal: isRace ? Infinity : mission.killGoal ?? mission.enemies,
    enemyCount: mission.enemies || 0,
    enemies: mission.enemies || 0,
    enemyJet: mission.enemyJet,
    skill: mission.skill ?? 0.55,
    groundTargets: mission.groundTargets || 0,
    gates: mission.gates || 0,
    laps: isRace ? 1 : 0,
    racers: mission.racers || 0,
    timeLimit: mission.timeLimit,
    start: isRace ? 'course' : 'carrier',
  };
}

export function quickConfig({ mapKey, skill, enemies, planeId, seed }) {
  return {
    mode: 'duel',
    missionName: 'Duelo rápido',
    mapKey,
    planeId,
    seed: seed ?? Math.floor(Math.random() * 1e9),
    killGoal: 8,
    enemyCount: enemies,
    enemies,
    skill,
    groundTargets: 0,
    gates: 0,
    laps: 0,
    racers: 0,
    timeLimit: 300,
    start: 'carrier',
  };
}

export function raceConfig({ track, skill, racers, planeId, seed }) {
  return {
    mode: 'race',
    missionName: `Carrera · ${track.name}`,
    trackId: track.id,
    mapKey: track.map,
    planeId,
    seed: seed ?? Math.floor(Math.random() * 1e9),
    killGoal: Infinity,
    enemyCount: 0,
    enemies: 0,
    skill,
    groundTargets: 0,
    gates: track.gates,
    laps: 1,
    racers,
    timeLimit: 240,
    start: 'course',
  };
}
