import { describe, it, expect } from 'vitest';
import { AIRCRAFT, getAircraft } from '../src/game/aircraft.js';
import { deriveSpec } from '../src/game/flight.js';

describe('catálogo de aviones reales (Fase 3)', () => {
  it('tiene 12 aviones reales con nombres y datos únicos', () => {
    expect(AIRCRAFT).toHaveLength(12);
    expect(new Set(AIRCRAFT.map((a) => a.name)).size).toBe(12);
    for (const a of AIRCRAFT) {
      expect(a.name.length).toBeGreaterThan(4);
      expect(a.real).toBeTruthy();
      expect(typeof a.real.speedKmh).toBe('number');
      expect(typeof a.real.mach).toBe('number');
      expect(typeof a.real.engines).toBe('string');
      expect(a.real.engines.length).toBeGreaterThan(3);
      // prestaciones dentro de rangos reales de cazas
      expect(a.real.speedKmh).toBeGreaterThanOrEqual(1800);
      expect(a.real.speedKmh).toBeLessThanOrEqual(2800);
      expect(a.real.mach).toBeGreaterThanOrEqual(1.5);
      expect(a.real.mach).toBeLessThanOrEqual(2.6);
    }
  });

  it('la estadística de velocidad sigue la velocidad máxima real', () => {
    for (const a of AIRCRAFT) {
      for (const b of AIRCRAFT) {
        if (a.real.speedKmh > b.real.speedKmh + 40) {
          expect(a.stats.vel).toBeGreaterThanOrEqual(b.stats.vel);
        }
      }
    }
  });

  it('cada silueta es distinta: hay deltas, canards, bimotores y colas simples y dobles', () => {
    const vs = AIRCRAFT.map((a) => a.visual);
    expect(vs.some((v) => v.delta)).toBe(true);
    expect(vs.some((v) => v.canards)).toBe(true);
    expect(vs.some((v) => v.twinEngine)).toBe(true);
    expect(vs.some((v) => !v.twinEngine)).toBe(true);
    expect(vs.some((v) => v.twinTail)).toBe(true);
    expect(vs.some((v) => !v.twinTail)).toBe(true);
    // no hay dos aviones con la misma ficha visual
    const keys = vs.map((v) => `${v.len}|${v.span}|${v.delta}|${v.twinTail}|${v.twinEngine}|${v.canards}`);
    expect(new Set(keys).size).toBe(12);
    // todos los aviones tienen los campos visuales que usa el modelo
    for (const v of vs) {
      for (const k of ['len', 'span', 'bodyW', 'bodyH', 'body', 'accent', 'trim', 'sweep', 'tipChord', 'wingChord', 'wingY', 'tailHeight', 'tailSweep', 'tailChord']) {
        expect(typeof v[k]).toBe('number');
      }
      expect(['chin', 'side', 'nacelle']).toContain(v.intake);
      expect(v.cockpit).toBeTruthy();
      expect(v.cockpit.len).toBeGreaterThan(1.5);
    }
  });

  it('getAircraft devuelve el avión pedido y deriveSpec funciona con todos', () => {
    for (const a of AIRCRAFT) {
      expect(getAircraft(a.id).name).toBe(a.name);
      const spec = deriveSpec(a);
      expect(spec.maxSpeed).toBeGreaterThan(200);
      expect(spec.missiles).toBeGreaterThanOrEqual(6);
    }
    // el F-15C es el más rápido y el F-35A el multiuso furtivo
    expect(getAircraft('aguila').name).toContain('F-15C');
    expect(getAircraft('relampago').name).toContain('F-35A');
  });
});
