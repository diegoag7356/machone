// Catálogo de 12 cazas reales. Los modelos son procedurales (src/game/jetmodel.js)
// y cada uno tiene silueta, colores y prestaciones propias.
// Los ids internos (halcon, lanza...) se mantienen para no romper partidas, misiones y online.
// stats: 1..10 -> vel (velocidad), agi (agilidad), arm (blindaje), fue (fuego), mis (misiles)
// real: datos reales del avión (velocidad máxima, Mach, motores) que inspiran esas estadísticas.

export const AIRCRAFT = [
  {
    id: 'halcon',
    name: 'F/A-18E Super Hornet',
    role: 'Caza embarcado',
    desc: 'El todoterreno de la flota: Mach 1,6 (1.915 km/h) con dos General Electric F414 y una agilidad excelente a baja cota.',
    real: { speedKmh: 1915, mach: 1.6, engines: '2× GE F414' },
    stats: { vel: 7, agi: 7, arm: 6, fue: 6, mis: 7 },
    visual: {
      len: 18.3, span: 13.6, bodyW: 1.95, bodyH: 1.5, body: 0x9aa3ab, accent: 0xe0b23c, trim: 0x3b4148,
      roundel: 'ny',
      cockpit: { z: -0.25, len: 2.9, w: 0.78, h: 0.64, seats: 1 },
      intake: 'side', twinEngine: true, engineX: 0.5, engineR: 0.44,
      twinTail: true, tailX: 0.84, tailHeight: 2.9, tailSweep: 2.0, tailChord: 2.9, tailCant: 0.16,
      canards: false, delta: false, sweep: 4.6, tipChord: 1.4, wingChord: 5.4, wingY: -0.18, dihedral: 0.02, lerx: 1.7,
      stab: true, stabSpan: 3.4, stabSweep: 1.5, wingTipMissiles: true,
    },
  },
  {
    id: 'lanza',
    name: 'F-16C Fighting Falcon',
    role: 'Caza ligero',
    desc: 'Pequeño, nervioso y barato de mover: Mach 2 (2.175 km/h), un Pratt & Whitney F110 y 9 G de agilidad.',
    real: { speedKmh: 2175, mach: 2.0, engines: '1× P&W F110' },
    stats: { vel: 8, agi: 8, arm: 4, fue: 6, mis: 5 },
    visual: {
      len: 15.1, span: 9.96, bodyW: 1.38, bodyH: 1.25, body: 0xb7bdc3, accent: 0xd64545, trim: 0x3e454c,
      roundel: 'ny',
      cockpit: { z: -0.25, len: 2.7, w: 0.72, h: 0.62, seats: 1 },
      intake: 'chin', twinEngine: false, engineX: 0, engineR: 0.5,
      twinTail: false, tailX: 0, tailHeight: 2.9, tailSweep: 1.8, tailChord: 2.6, tailCant: 0,
      canards: false, delta: false, sweep: 3.9, tipChord: 1.2, wingChord: 4.6, wingY: -0.1, dihedral: 0.02, lerx: 1.3,
      stab: true, stabSpan: 2.9, stabSweep: 1.3, wingTipMissiles: true,
    },
  },
  {
    id: 'fantasma',
    name: 'F-22A Raptor',
    role: 'Superioridad furtiva',
    desc: 'Diamante gris que casi no existe en el radar: Mach 2,25 con supercrucero, dos Pratt & Whitney F119 y empuje vectorial.',
    real: { speedKmh: 2410, mach: 2.25, engines: '2× P&W F119' },
    stats: { vel: 9, agi: 9, arm: 7, fue: 7, mis: 7 },
    visual: {
      len: 18.9, span: 13.56, bodyW: 2.3, bodyH: 1.5, body: 0x6e7884, accent: 0x2f3a47, trim: 0x1c2229, noseDroop: 0.08,
      roundel: 'none',
      cockpit: { z: -0.3, len: 2.9, w: 0.76, h: 0.66, seats: 1 },
      intake: 'side', twinEngine: true, engineX: 0.54, engineR: 0.48,
      twinTail: true, tailX: 1.0, tailHeight: 3.0, tailSweep: 2.2, tailChord: 3.0, tailCant: 0.42,
      canards: false, delta: true, sweep: 4.6, tipChord: 1.4, wingChord: 6.8, wingZ: 0.08, wingY: -0.12, dihedral: 0,
      lerx: 1.1, stab: true, stabSpan: 3.4, stabSweep: 1.9, wingTipMissiles: false,
    },
  },
  {
    id: 'relampago',
    name: 'F-35A Lightning II',
    role: 'Multiuso furtivo',
    desc: 'Un solo motor enorme (Pratt & Whitney F135), Mach 1,6, sensor fusion y 8 misiles en bodega interna.',
    real: { speedKmh: 1930, mach: 1.6, engines: '1× P&W F135' },
    stats: { vel: 7, agi: 7, arm: 8, fue: 6, mis: 7 },
    visual: {
      len: 15.7, span: 10.7, bodyW: 2.05, bodyH: 1.35, body: 0x8a9199, accent: 0xc9a23a, trim: 0x2c3238,
      roundel: 'none',
      cockpit: { z: -0.25, len: 2.8, w: 0.74, h: 0.66, seats: 1 },
      intake: 'side', twinEngine: false, engineX: 0, engineR: 0.6,
      twinTail: true, tailX: 0.8, tailHeight: 2.4, tailSweep: 1.9, tailChord: 2.6, tailCant: 0.32,
      canards: false, delta: false, sweep: 3.4, tipChord: 1.3, wingChord: 4.6, wingY: -0.12, dihedral: 0, lerx: 1.2,
      stab: true, stabSpan: 2.7, stabSweep: 1.6, wingTipMissiles: false,
    },
  },
  {
    id: 'felino',
    name: 'F-14A Tomcat',
    role: 'Interceptor embarcado',
    desc: 'Alas de geometría variable y dos motores: Mach 2,34 (2.485 km/h), biplaza y hasta seis AIM-54 Phoenix.',
    real: { speedKmh: 2485, mach: 2.34, engines: '2× P&W TF30' },
    stats: { vel: 9, agi: 6, arm: 6, fue: 7, mis: 8 },
    visual: {
      len: 19.1, span: 12.8, bodyW: 2.15, bodyH: 1.5, body: 0xa7aeb4, accent: 0xd8a23c, trim: 0x33393f,
      roundel: 'ny',
      cockpit: { z: -0.22, len: 4.0, w: 0.78, h: 0.64, seats: 2 },
      intake: 'nacelle', twinEngine: true, engineX: 0.82, engineR: 0.56,
      twinTail: true, tailX: 1.0, tailHeight: 3.0, tailSweep: 2.0, tailChord: 2.9, tailCant: 0.1,
      canards: false, delta: false, sweep: 5.6, tipChord: 1.2, wingChord: 5.8, wingY: -0.18, dihedral: 0.02, lerx: 1.2,
      stab: true, stabSpan: 3.6, stabSweep: 1.6, wingTipMissiles: false,
    },
  },
  {
    id: 'titan',
    name: 'Su-27 Flanker',
    role: 'Superioridad pesada',
    desc: 'Bestia de dos motores con morro largo: Mach 2,35, dos Saturn AL-31F, supermaniobrabilidad y enorme alcance.',
    real: { speedKmh: 2500, mach: 2.35, engines: '2× Saturn AL-31F' },
    stats: { vel: 9, agi: 8, arm: 8, fue: 7, mis: 7 },
    visual: {
      len: 21.9, span: 14.7, bodyW: 2.45, bodyH: 1.6, body: 0x8fa3b5, accent: 0x2f5f9e, trim: 0x343c45,
      roundel: 'ru',
      cockpit: { z: -0.26, len: 2.9, w: 0.76, h: 0.66, seats: 1 },
      intake: 'nacelle', twinEngine: true, engineX: 0.92, engineR: 0.54,
      twinTail: true, tailX: 1.25, tailHeight: 3.2, tailSweep: 2.1, tailChord: 3.2, tailCant: 0.02,
      canards: false, delta: false, sweep: 5.4, tipChord: 1.6, wingChord: 6.2, wingY: -0.15, dihedral: -0.01, lerx: 2.2,
      stab: true, stabSpan: 4.2, stabSweep: 1.6, wingTipMissiles: false, probe: true,
    },
  },
  {
    id: 'grifo',
    name: 'MiG-29 Fulcrum',
    role: 'Caza ligero',
    desc: 'Compacto y con una subida brutal: Mach 2,25, dos Klimov RD-33 y una cola muy viva para su tamaño.',
    real: { speedKmh: 2400, mach: 2.25, engines: '2× Klimov RD-33' },
    stats: { vel: 9, agi: 8, arm: 5, fue: 6, mis: 5 },
    visual: {
      len: 17.3, span: 11.4, bodyW: 2.0, bodyH: 1.45, body: 0x9ba3a8, accent: 0xc8563c, trim: 0x333940,
      roundel: 'ru',
      cockpit: { z: -0.27, len: 2.6, w: 0.7, h: 0.62, seats: 1 },
      intake: 'nacelle', twinEngine: true, engineX: 0.76, engineR: 0.46,
      twinTail: true, tailX: 1.08, tailHeight: 3.1, tailSweep: 2.1, tailChord: 2.9, tailCant: 0.02,
      canards: false, delta: false, sweep: 4.4, tipChord: 1.3, wingChord: 5.0, wingY: -0.12, dihedral: -0.01, lerx: 1.9,
      stab: true, stabSpan: 3.5, stabSweep: 1.5, wingTipMissiles: false,
    },
  },
  {
    id: 'tifon',
    name: 'Eurofighter Typhoon',
    role: 'Caza europeo',
    desc: 'Delta con canards y dos Eurojet EJ200: Mach 2,0 y una máquina de girar; si te engancha, no lo sueltas.',
    real: { speedKmh: 2495, mach: 2.0, engines: '2× Eurojet EJ200' },
    stats: { vel: 9, agi: 9, arm: 5, fue: 7, mis: 6 },
    visual: {
      len: 16.0, span: 11.0, bodyW: 2.0, bodyH: 1.3, body: 0xb0b6ba, accent: 0x2f6f53, trim: 0x3a4148,
      roundel: 'none',
      cockpit: { z: -0.27, len: 2.7, w: 0.72, h: 0.64, seats: 1 },
      intake: 'nacelle', twinEngine: true, engineX: 0.62, engineR: 0.5,
      twinTail: true, tailX: 0.66, tailHeight: 2.6, tailSweep: 1.9, tailChord: 2.6, tailCant: 0.1,
      canards: true, canardSpan: 2.6, canardZ: -0.31, delta: true, sweep: 4.3, tipChord: 0.6, wingChord: 8.2, wingZ: 0.15,
      wingY: -0.1, dihedral: 0, stab: false, wingTipMissiles: false,
    },
  },
  {
    id: 'dardo',
    name: 'Mirage 2000-5',
    role: 'Interceptor delta',
    desc: 'Ala en delta pura y un solo motor Snecma M53-P2: Mach 2,2 (2.530 km/h) y una subida de cohete.',
    real: { speedKmh: 2530, mach: 2.2, engines: '1× Snecma M53-P2' },
    stats: { vel: 9, agi: 7, arm: 4, fue: 6, mis: 5 },
    visual: {
      len: 14.4, span: 9.1, bodyW: 1.55, bodyH: 1.3, body: 0xa5adb2, accent: 0x3c62a8, trim: 0x363c42,
      roundel: 'fr',
      cockpit: { z: -0.27, len: 2.6, w: 0.68, h: 0.6, seats: 1 },
      intake: 'side', twinEngine: false, engineX: 0, engineR: 0.55,
      twinTail: false, tailX: 0, tailHeight: 2.9, tailSweep: 1.9, tailChord: 2.5, tailCant: 0,
      canards: false, delta: true, sweep: 4.2, tipChord: 0.35, wingChord: 7.2, wingZ: 0.13,
      wingY: -0.1, dihedral: 0.02, stab: false, wingTipMissiles: false,
    },
  },
  {
    id: 'aguila',
    name: 'F-15C Eagle',
    role: 'Superioridad',
    desc: 'Clásico de dos colas y dos Pratt & Whitney F100: Mach 2,5 (2.665 km/h), enorme techo y una ración generosa de misiles.',
    real: { speedKmh: 2665, mach: 2.5, engines: '2× P&W F100' },
    stats: { vel: 10, agi: 7, arm: 7, fue: 7, mis: 7 },
    visual: {
      len: 19.4, span: 13.05, bodyW: 2.2, bodyH: 1.5, body: 0x8b9298, accent: 0xc9a13c, trim: 0x2e343a,
      roundel: 'ny',
      cockpit: { z: -0.27, len: 2.8, w: 0.76, h: 0.64, seats: 1 },
      intake: 'nacelle', twinEngine: true, engineX: 0.86, engineR: 0.52,
      twinTail: true, tailX: 0.95, tailHeight: 3.2, tailSweep: 1.8, tailChord: 3.0, tailCant: 0,
      canards: false, delta: false, sweep: 4.8, tipChord: 1.4, wingChord: 6.0, wingY: -0.12, dihedral: 0.01, lerx: 1.0,
      stab: true, stabSpan: 3.6, stabSweep: 1.5, wingTipMissiles: false,
    },
  },
  {
    id: 'espectro',
    name: 'Su-57 Felon',
    role: 'Furtivo pesado',
    desc: 'Silueta afilada y oscura: Mach 2,0, dos Saturn AL-41F1 con empuje vectorial 3D y bodega interna para misiles de largo alcance.',
    real: { speedKmh: 2135, mach: 2.0, engines: '2× Saturn AL-41F1' },
    stats: { vel: 8, agi: 8, arm: 7, fue: 7, mis: 8 },
    visual: {
      len: 20.1, span: 14.1, bodyW: 2.4, bodyH: 1.45, body: 0x3f474f, accent: 0xb5483a, trim: 0x1a1f24, noseDroop: 0.1,
      roundel: 'ru',
      cockpit: { z: -0.28, len: 2.8, w: 0.76, h: 0.66, seats: 1 },
      intake: 'nacelle', twinEngine: true, engineX: 0.82, engineR: 0.55,
      twinTail: true, tailX: 0.9, tailHeight: 2.9, tailSweep: 2.3, tailChord: 3.1, tailCant: 0.34,
      canards: false, delta: true, sweep: 5.2, tipChord: 2.4, wingChord: 8.0, wingZ: 0.12,
      wingY: -0.12, dihedral: 0, stab: true, stabSpan: 3.2, stabSweep: 1.7, wingTipMissiles: false,
    },
  },
  {
    id: 'arpia',
    name: 'J-20 Mighty Dragon',
    role: 'Furtivo de largo alcance',
    desc: 'Canards, delta y dos motores: Mach 2,0, 2× WS-10C, silueta afilada y misiles PL-15 en bodega interna.',
    real: { speedKmh: 2100, mach: 2.0, engines: '2× WS-10C' },
    stats: { vel: 8, agi: 8, arm: 6, fue: 7, mis: 7 },
    visual: {
      len: 20.4, span: 13.0, bodyW: 2.25, bodyH: 1.4, body: 0x38423f, accent: 0xd8574a, trim: 0x171b1d, noseDroop: 0.08,
      roundel: 'none',
      cockpit: { z: -0.26, len: 2.9, w: 0.76, h: 0.68, seats: 1 },
      intake: 'side', twinEngine: true, engineX: 0.52, engineR: 0.55,
      twinTail: true, tailX: 0.92, tailHeight: 2.9, tailSweep: 2.2, tailChord: 3.0, tailCant: 0.3,
      canards: true, canardSpan: 3.2, canardZ: -0.34, delta: true, sweep: 5.0, tipChord: 0.8, wingChord: 8.6, wingZ: 0.12,
      wingY: -0.1, dihedral: 0, stab: false, wingTipMissiles: false,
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
