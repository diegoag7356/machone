import { describe, it, expect } from 'vitest';
import { computeShake, shakeOffsets, controlDeflection, vaporIntensity, engineDamage, gearExtension, sprayIntensity } from '../src/game/immersion.js';

describe('inmersión: vibración de cámara', () => {
  it('crece con velocidad, postquemador, disparo y daño', () => {
    const base = computeShake({ speedNorm: 0.5 });
    const fast = computeShake({ speedNorm: 1.1 });
    const ab = computeShake({ speedNorm: 0.5, ab: true });
    const firing = computeShake({ speedNorm: 0.5, firing: true });
    const hit = computeShake({ speedNorm: 0.5, hitFlash: 1 });
    expect(fast.rot).toBeGreaterThan(base.rot);
    expect(ab.trans).toBeGreaterThan(base.trans);
    expect(firing.rot).toBeGreaterThan(base.rot);
    expect(hit.trans).toBeGreaterThan(firing.trans);
    expect(computeShake({ speedNorm: 99, ab: true, firing: true, hitFlash: 5, gLoad: 80 }).trans).toBeLessThan(4);
    // una explosión cercana sacude más que el vuelo normal
    const blast = computeShake({ speedNorm: 0.5, blast: 1 });
    expect(blast.trans).toBeGreaterThan(base.trans * 2);
    expect(blast.rot).toBeGreaterThan(base.rot * 2);
    expect(computeShake({ speedNorm: 0.5, blast: -3 }).trans).toBeCloseTo(base.trans, 5);
  });
  it('los desplazamientos son finitos y acotados', () => {
    const s = computeShake({ speedNorm: 1, ab: true, firing: true, hitFlash: 0.5, gLoad: 3 });
    for (const t of [0, 0.37, 1.9, 123.4]) {
      const o = shakeOffsets(s.rot, s.trans, t);
      for (const k of ['rx', 'ry', 'rz']) expect(Math.abs(o[k])).toBeLessThanOrEqual(s.rot * 1.0001 + 1e-9);
      for (const k of ['x', 'y']) expect(Math.abs(o[k])).toBeLessThanOrEqual(s.trans * 1.0001 + 1e-9);
    }
  });
});

describe('inmersión: superficies de control', () => {
  it('responde con signo y se limita', () => {
    const up = controlDeflection({ pitch: 1, roll: 1, yaw: 1 });
    expect(up.elevator).toBeGreaterThan(0);
    expect(up.aileron).toBeLessThan(0);
    expect(up.rudder).toBeGreaterThan(0);
    expect(controlDeflection({ pitch: -1 }).elevator).toBeLessThan(0);
    const max = controlDeflection({ pitch: 9, roll: 9, yaw: 9, authority: 1 });
    expect(max.elevator).toBeLessThanOrEqual(0.45);
    expect(Math.abs(max.aileron)).toBeLessThanOrEqual(0.4);
    expect(Math.abs(max.rudder)).toBeLessThanOrEqual(0.36);
    expect(controlDeflection({}).elevator).toBe(0);
  });
});

describe('inmersión: vapor, daño, tren y rocío', () => {
  it('vapor: cero en crucero suave, alto en maniobra fuerte o transónico', () => {
    expect(vaporIntensity({ speed: 90, maxSpeed: 220, gLoad: 1.2 })).toBe(0);
    // un viraje fuerte ya deja estela en las puntas de ala
    expect(vaporIntensity({ speed: 150, maxSpeed: 220, gLoad: 2.0 })).toBeGreaterThan(0.1);
    expect(vaporIntensity({ speed: 120, maxSpeed: 220, gLoad: 4 })).toBeGreaterThan(0.25);
    expect(vaporIntensity({ speed: 205, maxSpeed: 220, gLoad: 1.5 })).toBeGreaterThan(0.4);
    expect(vaporIntensity({ speed: 200, maxSpeed: 220, gLoad: 4, ab: true, stalled: true })).toBeLessThanOrEqual(1);
  });
  it('daño: humo a media salud, fuego solo muy dañado', () => {
    expect(engineDamage(100, 100)).toEqual({ smoke: 0, fire: 0 });
    const half = engineDamage(40, 100);
    expect(half.smoke).toBeGreaterThan(0);
    expect(half.fire).toBe(0);
    const bad = engineDamage(10, 100);
    expect(bad.smoke).toBeGreaterThan(0.7);
    expect(bad.fire).toBeGreaterThan(0.4);
    expect(engineDamage(0, 100).fire).toBe(1);
  });
  it('tren: curva suave de 0 a 1', () => {
    expect(gearExtension(-1)).toBe(0);
    expect(gearExtension(0)).toBe(0);
    expect(gearExtension(1)).toBe(1);
    expect(gearExtension(0.5)).toBeCloseTo(0.5, 6);
    expect(gearExtension(2)).toBe(1);
  });
  it('rocío: solo cerca del agua o del suelo', () => {
    expect(sprayIntensity({ altAbove: 120, speed: 200 })).toBe(0);
    expect(sprayIntensity({ altAbove: 10, speed: 200 })).toBeGreaterThan(0.5);
    expect(sprayIntensity({ altAbove: 5, speed: 20 })).toBeLessThan(0.1);
    expect(sprayIntensity({ altAbove: -5, speed: 999 })).toBeLessThanOrEqual(1);
  });
});
