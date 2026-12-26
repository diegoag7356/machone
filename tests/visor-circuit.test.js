import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseVisorCircuit, customRaceConfig, VISOR_WORLDS } from '../src/game/visor-circuit.js';
import { buildVisorExport, VISOR_VERSION } from '../src/game/visor-format.js';
import { AIRCRAFT } from '../src/game/aircraft.js';

function sampleJson(overrides = {}) {
  return JSON.stringify({
    ...buildVisorExport({
      world: 'harpia',
      aircraftId: 'arpia',
      aircraft: { escala: 1, altura: 0, orientacion: { pitch: 0, yaw: 0, roll: 0 }, vuelo: {} },
      rings: [
        { pos: [0, 400, 200], rot: [0, 0, 0, 1], radio: 30 },
        { pos: [0, 400, 0], rot: [0, 0, 0, 1], radio: 34 },
      ],
    }),
    ...overrides,
  });
}

describe('circuito propio desde el JSON del visor', () => {
  it('acepta un JSON del visor y saca mundo, avión y puertas', () => {
    const res = parseVisorCircuit(sampleJson());
    expect(res.ok).toBe(true);
    expect(res.circuit.worldKey).toBe('harpia');
    expect(res.circuit.planeId).toBe('arpia');
    expect(res.circuit.ringCount).toBe(2);
    expect(res.circuit.gates).toHaveLength(2);
    expect(res.circuit.gates[0].pos).toEqual([0, 400, 200]);
    expect(res.circuit.gates[0].radio).toBe(30);
    expect(res.circuit.gates[0].dir).toHaveLength(3);
  });

  it('rechaza JSON inválido con un mensaje claro', () => {
    const cases = [
      ['{no es json', /JSON válido/i],
      [JSON.stringify({ world: 'japon' }), /version/i],
      [sampleJson({ world: 'marte' }), /Mundo desconocido/i],
      [sampleJson({ avion: { id: 'ovni' } }), /Avión desconocido/i],
      [sampleJson({ anillos: [] }), /no tiene anillos/i],
      [sampleJson({ anillos: [{ pos: [1, 2], radio: 30 }] }), /posición/i],
      [sampleJson({ anillos: [{ pos: [0, 400, 0], radio: 0 }] }), /radio/i],
      [JSON.stringify([1, 2, 3]), /no contiene un circuito/i],
    ];
    for (const [input, rx] of cases) {
      const res = parseVisorCircuit(input);
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(rx);
    }
  });

  it('customRaceConfig usa el mundo, el avión y las puertas del JSON', () => {
    const res = parseVisorCircuit(sampleJson({ avion: { id: 'tifon' } }));
    expect(res.ok).toBe(true);
    const cfg = customRaceConfig(res.circuit, { skill: 0.78, racers: 1, seed: 42 });
    expect(cfg.mode).toBe('race');
    expect(cfg.mapKey).toBe('harpia');
    expect(cfg.planeId).toBe('tifon');
    expect(cfg.start).toBe('course');
    expect(cfg.gates).toBe(2);
    expect(cfg.gateDefs).toEqual(res.circuit.gates);
    expect(cfg.seed).toBe(42);
    expect(cfg.racers).toBe(1);
    expect(cfg.missionName).toContain(res.circuit.name);
    expect(cfg.timeLimit).toBeGreaterThanOrEqual(240);
    // las puertas son copias: tocarlas no altera el circuito original
    cfg.gateDefs[0].pos[0] = 999;
    expect(res.circuit.gates[0].pos[0]).toBe(0);
  });

  it('los circuitos de public/circuitos son válidos y tienen anillos', () => {
    const dir = path.resolve(process.cwd(), 'public/circuitos');
    const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
    expect(index.circuitos.length).toBeGreaterThanOrEqual(1);
    for (const item of index.circuitos) {
      const raw = fs.readFileSync(path.join(dir, item.file), 'utf8');
      const res = parseVisorCircuit(raw);
      expect(res.ok, `${item.file}: ${res.error}`).toBe(true);
      expect(VISOR_WORLDS).toContain(res.circuit.worldKey);
      expect(AIRCRAFT.some((a) => a.id === res.circuit.planeId)).toBe(true);
      expect(res.circuit.gates.length).toBeGreaterThanOrEqual(4);
      expect(JSON.parse(raw).version).toBe(VISOR_VERSION);
      for (const g of res.circuit.gates) {
        expect(g.pos.every(Number.isFinite)).toBe(true);
        expect(Math.hypot(...g.dir)).toBeCloseTo(1, 4);
        expect(g.radio).toBeGreaterThan(0);
      }
    }
  });
});
