import { describe, it, expect } from 'vitest';
import { AIRCRAFT, getAircraft } from '../src/game/aircraft.js';
import { deriveSpec, createFlightState, stepFlight, segPointDist } from '../src/game/flight.js';

const HALCON = deriveSpec(getAircraft('halcon'));

describe('catálogo de cazas', () => {
  it('tiene 12 cazas con identificadores únicos', () => {
    expect(AIRCRAFT).toHaveLength(12);
    expect(new Set(AIRCRAFT.map((a) => a.id)).size).toBe(12);
  });

  it('cada caza tiene estadísticas 0..10 y un rol', () => {
    for (const a of AIRCRAFT) {
      expect(a.name.length).toBeGreaterThan(2);
      expect(a.role.length).toBeGreaterThan(2);
      for (const k of ['vel', 'agi', 'arm', 'fue', 'mis']) {
        expect(a.stats[k]).toBeGreaterThanOrEqual(1);
        expect(a.stats[k]).toBeLessThanOrEqual(10);
      }
    }
  });

  it('más agilidad da más giro y más velocidad da más punta', () => {
    const a = deriveSpec({ stats: { vel: 2, agi: 2, arm: 5, fue: 5, mis: 5 } });
    const b = deriveSpec({ stats: { vel: 10, agi: 10, arm: 5, fue: 5, mis: 5 } });
    expect(b.maxSpeed).toBeGreaterThan(a.maxSpeed);
    expect(b.pitchRate).toBeGreaterThan(a.pitchRate);
    expect(b.rollRate).toBeGreaterThan(a.rollRate);
  });
});

describe('física de vuelo', () => {
  it('en vuelo recto y nivelado mantiene rumbo y altitud', () => {
    const st = createFlightState(0, 1000, 0, 0, 200);
    for (let i = 0; i < 600; i++) stepFlight(st, { throttle: 0.3 }, 1 / 60, HALCON);
    expect(st.pos.y).toBeGreaterThan(950);
    expect(st.pos.y).toBeLessThan(1050);
    expect(st.pos.z).toBeLessThan(-1500);
    expect(Math.abs(st.pitch)).toBeLessThan(0.15);
  });

  it('el postquemador acelera más que el empuje militar', () => {
    const a = createFlightState(0, 1000, 0, 0, 150);
    const b = createFlightState(0, 1000, 0, 0, 150);
    for (let i = 0; i < 300; i++) {
      stepFlight(a, { throttle: 1 }, 1 / 60, HALCON);
      stepFlight(b, { throttle: 1, afterburner: true }, 1 / 60, HALCON);
    }
    expect(b.speed).toBeGreaterThan(a.speed + 20);
    expect(a.ab).toBe(false);
    expect(b.ab).toBe(true);
  });

  it('el aerofreno reduce la velocidad', () => {
    const a = createFlightState(0, 1000, 0, 0, 180);
    const b = createFlightState(0, 1000, 0, 0, 180);
    for (let i = 0; i < 240; i++) {
      stepFlight(a, { throttle: 1 }, 1 / 60, HALCON);
      stepFlight(b, { throttle: 1, brake: true }, 1 / 60, HALCON);
    }
    expect(b.speed).toBeLessThan(a.speed);
  });

  it('los mandos giran el morro en el sentido correcto', () => {
    const st = createFlightState(0, 1000, 0, 0, 200);
    for (let i = 0; i < 30; i++) stepFlight(st, { pitch: 1 }, 1 / 60, HALCON);
    expect(st.pitch).toBeGreaterThan(0.1);
    const sr = createFlightState(0, 1000, 0, 0, 200);
    for (let i = 0; i < 30; i++) stepFlight(sr, { roll: 1 }, 1 / 60, HALCON);
    expect(sr.roll).toBeGreaterThan(0.1);
    expect(sr.pos.y).toBeLessThan(1000);
  });

  it('avisa de pérdida si la velocidad cae por debajo de la de pérdida', () => {
    const st = createFlightState(0, 1000, 0, 0, 40);
    stepFlight(st, { pitch: 0.5, throttle: 0 }, 0.05, HALCON);
    expect(st.stalled).toBe(true);
  });
});

describe('geometría', () => {
  it('segPointDist mide la distancia mínima a un segmento', () => {
    expect(segPointDist(0, 5, 0, -10, 0, 0, 10, 0, 0)).toBeCloseTo(5);
    expect(segPointDist(20, 0, 0, 0, 0, 0, 10, 0, 0)).toBeCloseTo(10);
    expect(segPointDist(5, 0, 12, 0, 0, 0, 10, 0, 0)).toBeCloseTo(12);
  });
});
