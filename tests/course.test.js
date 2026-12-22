import { describe, it, expect } from 'vitest';
import { buildCourse, courseStart } from '../src/game/course.js';
import { courseSeed } from '../src/net/protocol.js';

describe('circuitos aéreos', () => {
  it('genera las puertas pedidas con dirección unitaria y dentro del mapa', () => {
    for (const map of ['japon', 'nyc', 'tormenta', 'canon']) {
      const gates = buildCourse(map, 8, 12345);
      expect(gates.length).toBe(8);
      for (const g of gates) {
        expect(g.pos).toHaveLength(3);
        const len = Math.hypot(g.dir[0], g.dir[1], g.dir[2]);
        expect(len).toBeCloseTo(1, 3);
        expect(g.pos[2]).toBeGreaterThanOrEqual(-3600);
        expect(g.pos[2]).toBeLessThanOrEqual(3200);
        expect(Number.isFinite(g.pos[1])).toBe(true);
        if (map === 'canon') {
          expect(g.pos[1]).toBeGreaterThan(100);
          expect(g.pos[1]).toBeLessThan(260);
        }
      }
    }
  });

  it('es determinista con la misma semilla y cambia con otra', () => {
    const a = buildCourse('japon', 8, 777);
    const b = buildCourse('japon', 8, 777);
    const c = buildCourse('japon', 8, 778);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  it('la salida queda antes de la primera puerta y mira hacia ella', () => {
    for (const map of ['japon', 'nyc', 'canon', 'tormenta']) {
      const gates = buildCourse(map, 8, 42);
      const st = courseStart(gates);
      const d = Math.hypot(st.x - gates[0].pos[0], st.y - gates[0].pos[1], st.z - gates[0].pos[2]);
      expect(d).toBeCloseTo(150, 1);
      expect(st.yaw).toBeCloseTo(Math.atan2(-gates[0].dir[0], -gates[0].dir[2]), 3);
    }
  });

  it('la semilla de sala da el mismo circuito para todos los pilotos', () => {
    const s1 = courseSeed('ABCDE', 'race');
    const s2 = courseSeed('abcde', 'race');
    expect(JSON.stringify(buildCourse('nyc', 8, s1))).toBe(JSON.stringify(buildCourse('nyc', 8, s2)));
  });
});
