import { describe, it, expect } from 'vitest';
import { createHarpia, HARPIA_SIZE } from '../src/world/harpia.js';
import { qualityParams } from '../src/world/index.js';

function fakeBytes(fill) {
  const N = HARPIA_SIZE;
  const bytes = new Uint8Array(N * N);
  for (let i = 0; i < bytes.length; i++) bytes[i] = typeof fill === 'function' ? fill(i % N, Math.floor(i / N)) : fill;
  return bytes;
}

describe('mundo Harpia: interfaz común de escenario', () => {
  const world = createHarpia(qualityParams('baja'), fakeBytes(40));

  it('expone los campos que usan sesión, cámara y render', () => {
    expect(world.key).toBe('harpia');
    expect(world.baseKey).toBe('harpia');
    expect(world.scene).toBeTruthy();
    expect(typeof world.groundY).toBe('function');
    expect(typeof world.update).toBe('function');
    expect(world.carrier).toBeNull();
    expect(world.carrierObj).toBeNull();
    expect(world.waterY).toBeDefined();
    expect(world.bounds).toMatchObject({ x: expect.any(Number), zMin: expect.any(Number), zMax: expect.any(Number) });
  });

  it('tiene punto de salida en el aire por encima del terreno', () => {
    const s = world.spawn;
    expect(s).toBeTruthy();
    for (const k of ['x', 'y', 'z', 'yaw']) expect(typeof s[k]).toBe('number');
    expect(s.y).toBeGreaterThan(world.groundY(s.x, s.z) + 50);
    expect(Number.isFinite(world.groundY(s.x, s.z))).toBe(true);
  });

  it('las alturas del heightmap se leen como 0..22 m escalados', () => {
    const w2 = createHarpia(qualityParams('baja'), fakeBytes((x, z) => (x === 0 && z === 0 ? 255 : 0)));
    // esquina (x=-50, z=-50) del heightmap -> altura 22 m * SCALE
    expect(w2.groundY(-50 * 8, -50 * 8)).toBeCloseTo(22 * 8, 4);
    expect(w2.groundY(50 * 8, 50 * 8)).toBeCloseTo(0, 4);
  });
});
