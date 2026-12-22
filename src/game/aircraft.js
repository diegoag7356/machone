// Catálogo de 12 cazas propios. Los modelos son procedurales (src/game/jetmodel.js)
// y cada uno tiene estadísticas, silueta y colores distintos.
// stats: 1..10 -> vel (velocidad), agi (agilidad), arm (blindaje), fue (fuego), mis (misiles)

export const AIRCRAFT = [
  {
    id: 'halcon',
    name: 'A-27 Halcón',
    role: 'Embarcado',
    desc: 'El todoterreno de la flota. Equilibrado, aguanta golpes y despega de cualquier cubierta.',
    stats: { vel: 7, agi: 7, arm: 6, fue: 6, mis: 6 },
    visual: {
      len: 17.1, span: 12.2, body: 0x9aa3ab, accent: 0xe2b33c, trim: 0x3b4148,
      twinTail: true, twinEngine: true, canards: false, delta: false,
      sweep: 4.4, tipChord: 1.5, tailHeight: 3.1, tailSweep: 1.9, tailChord: 3.0,
      tailX: 1.55, wingY: -0.2, wingChord: 5.6, nose: 4.6, roundel: 'ny',
    },
  },
  {
    id: 'lanza',
    name: 'P-16 Lanza',
    role: 'Caza ligero',
    desc: 'Pequeño, nervioso y barato de mover. Gira más que ninguno en su categoría.',
    stats: { vel: 7, agi: 8, arm: 4, fue: 6, mis: 4 },
    visual: {
      len: 15.0, span: 9.6, body: 0xb9c0c6, accent: 0xd64545, trim: 0x4a4f55,
      twinTail: false, twinEngine: false, canards: false, delta: false,
      sweep: 4.1, tipChord: 1.1, tailHeight: 2.9, tailSweep: 1.7, tailChord: 2.8,
      tailX: 0, wingY: -0.15, wingChord: 4.9, nose: 4.2, roundel: 'ny',
    },
  },
  {
    id: 'fantasma',
    name: 'R-22 Fantasma',
    role: 'Superioridad furtiva',
    desc: 'Diamante gris que casi no existe en el radar. Rápido, letal y caro de derribar.',
    stats: { vel: 9, agi: 8, arm: 7, fue: 7, mis: 7 },
    visual: {
      len: 18.9, span: 13.5, body: 0x6d747c, accent: 0x3d4a5a, trim: 0x2c3238,
      twinTail: true, twinEngine: true, canards: false, delta: true,
      sweep: 6.0, tipChord: 2.2, tailHeight: 2.9, tailSweep: 2.4, tailChord: 3.2,
      tailX: 1.7, wingY: -0.1, wingChord: 7.4, nose: 4.4, roundel: 'none',
    },
  },
  {
    id: 'relampago',
    name: 'R-35 Relámpago',
    role: 'Multiuso furtivo',
    desc: 'Un solo motor enorme y mucha electrónica. Aguanta bien y lanza misiles a montones.',
    stats: { vel: 8, agi: 7, arm: 8, fue: 6, mis: 7 },
    visual: {
      len: 15.6, span: 10.7, body: 0x7c838b, accent: 0xc9a23a, trim: 0x30363c,
      twinTail: true, twinEngine: false, canards: false, delta: false,
      sweep: 5.0, tipChord: 1.6, tailHeight: 2.7, tailSweep: 2.0, tailChord: 2.8,
      tailX: 1.45, wingY: -0.1, wingChord: 5.4, nose: 4.0, roundel: 'none',
    },
  },
  {
    id: 'felino',
    name: 'A-14 Felino',
    role: 'Interceptor embarcado',
    desc: 'Alas muy barridas y dos motores. Vuela lejos y rápido; no perdona errores.',
    stats: { vel: 9, agi: 6, arm: 6, fue: 7, mis: 8 },
    visual: {
      len: 19.1, span: 12.8, body: 0xa7aeb4, accent: 0xd8a23c, trim: 0x3c4248,
      twinTail: true, twinEngine: true, canards: false, delta: false,
      sweep: 6.6, tipChord: 1.2, tailHeight: 3.0, tailSweep: 2.2, tailChord: 3.0,
      tailX: 1.75, wingY: -0.25, wingChord: 5.8, nose: 4.9, roundel: 'ny',
    },
  },
  {
    id: 'titan',
    name: 'K-27 Titán',
    role: 'Superioridad pesado',
    desc: 'Bestia de dos motores con morro largo. Mucha salud, mucho alcance, poca sutileza.',
    stats: { vel: 9, agi: 7, arm: 8, fue: 7, mis: 7 },
    visual: {
      len: 21.0, span: 14.4, body: 0x8f9aa3, accent: 0x3d6fb5, trim: 0x333a42,
      twinTail: true, twinEngine: true, canards: false, delta: false,
      sweep: 5.6, tipChord: 1.4, tailHeight: 3.3, tailSweep: 2.0, tailChord: 3.6,
      tailX: 1.9, wingY: -0.2, wingChord: 6.8, nose: 5.2, roundel: 'ru',
    },
  },
  {
    id: 'grifo',
    name: 'M-29 Grifo',
    role: 'Caza ligero',
    desc: 'Compacto y con una subida brutal. Dos motores pequeños y una cola muy viva.',
    stats: { vel: 8, agi: 8, arm: 5, fue: 6, mis: 5 },
    visual: {
      len: 17.3, span: 11.2, body: 0x9ba3a8, accent: 0xc8563c, trim: 0x363c42,
      twinTail: true, twinEngine: true, canards: false, delta: false,
      sweep: 4.6, tipChord: 1.3, tailHeight: 3.2, tailSweep: 2.2, tailChord: 3.0,
      tailX: 1.6, wingY: -0.15, wingChord: 5.2, nose: 4.2, roundel: 'ru',
    },
  },
  {
    id: 'tifon',
    name: 'E-200 Tifón',
    role: 'Caza europeo',
    desc: 'Delta con canards. Una máquina de girar: si te engancha, no lo sueltas.',
    stats: { vel: 9, agi: 9, arm: 5, fue: 7, mis: 6 },
    visual: {
      len: 16.0, span: 11.0, body: 0xb0b6ba, accent: 0x3a7d5b, trim: 0x3d444a,
      twinTail: true, twinEngine: true, canards: true, delta: true,
      sweep: 4.2, tipChord: 1.6, tailHeight: 2.6, tailSweep: 1.8, tailChord: 2.6,
      tailX: 1.45, wingY: -0.1, wingChord: 6.2, nose: 4.0, roundel: 'none',
    },
  },
  {
    id: 'dardo',
    name: 'M-2000 Dardo',
    role: 'Interceptor delta',
    desc: 'Ala en delta pura y un solo motor. Sube como un cohete y frena regular.',
    stats: { vel: 8, agi: 7, arm: 4, fue: 6, mis: 4 },
    visual: {
      len: 14.4, span: 9.1, body: 0xa5adb2, accent: 0x3c62a8, trim: 0x363c42,
      twinTail: false, twinEngine: false, canards: false, delta: true,
      sweep: 3.6, tipChord: 0.6, tailHeight: 2.9, tailSweep: 1.9, tailChord: 2.6,
      tailX: 0, wingY: -0.1, wingChord: 6.6, nose: 4.2, roundel: 'fr',
    },
  },
  {
    id: 'aguila',
    name: 'A-15 Águila',
    role: 'Superioridad',
    desc: 'Clásico de dos colas. Gran techo de velocidad y una ración generosa de misiles.',
    stats: { vel: 9, agi: 7, arm: 7, fue: 7, mis: 7 },
    visual: {
      len: 19.4, span: 13.0, body: 0x8b9298, accent: 0xc9a13c, trim: 0x30363c,
      twinTail: true, twinEngine: true, canards: false, delta: false,
      sweep: 5.0, tipChord: 1.5, tailHeight: 3.3, tailSweep: 1.9, tailChord: 3.2,
      tailX: 1.7, wingY: -0.2, wingChord: 6.0, nose: 5.0, roundel: 'ny',
    },
  },
  {
    id: 'espectro',
    name: 'K-57 Espectro',
    role: 'Furtivo pesado',
    desc: 'Silueta afilada y oscura. Mucho aguante, muchos misiles y un morro que asusta.',
    stats: { vel: 9, agi: 8, arm: 7, fue: 7, mis: 9 },
    visual: {
      len: 20.1, span: 13.8, body: 0x505861, accent: 0x8f3b3b, trim: 0x24292e,
      twinTail: true, twinEngine: true, canards: false, delta: false,
      sweep: 5.8, tipChord: 1.4, tailHeight: 2.7, tailSweep: 2.3, tailChord: 3.4,
      tailX: 1.8, wingY: -0.15, wingChord: 6.6, nose: 5.0, roundel: 'ru',
    },
  },
  {
    id: 'arpia',
    name: 'X-9 Arpía',
    role: 'Prototipo',
    desc: 'El caza experimental del proyecto MachOne. Canards, delta y un motor imposible.',
    stats: { vel: 10, agi: 9, arm: 6, fue: 8, mis: 6 },
    visual: {
      len: 17.8, span: 12.2, body: 0x3b4047, accent: 0x56d6a0, trim: 0x1c2024,
      twinTail: true, twinEngine: true, canards: true, delta: true,
      sweep: 5.4, tipChord: 1.8, tailHeight: 2.8, tailSweep: 2.2, tailChord: 3.0,
      tailX: 1.55, wingY: -0.1, wingChord: 6.8, nose: 4.4, roundel: 'mx',
    },
  },
];

export const DEFAULT_AIRCRAFT = 'halcon';

export function getAircraft(id) {
  return AIRCRAFT.find((a) => a.id === id) || AIRCRAFT[0];
}

export function nextAircraftId(id, dir = 1) {
  const i = AIRCRAFT.findIndex((a) => a.id === id);
  return AIRCRAFT[(i + dir + AIRCRAFT.length) % AIRCRAFT.length].id;
}

// Aviones enemigos según mapa (aspecto distinto, con librea roja/oscura)
export const ENEMY_POOL = ['espectro', 'titan', 'grifo', 'fantasma', 'arpia', 'relampago'];
