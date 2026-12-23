import { describe, it, expect } from 'vitest';
import { createOcean } from '../src/world/ocean.js';

describe('estela del mar bajo el avión', () => {
  it('solo se activa cuando el avión vuela bajo sobre el agua', () => {
    const ocean = createOcean({});
    const mat = ocean.mesh.material;

    ocean.update(1, { x: 10, y: 30, z: 20 });
    expect(mat.uniforms.uWakeK.value).toBeGreaterThan(0.5);
    expect(mat.uniforms.uWake.value.toArray()).toEqual([10, 0, 20]);

    ocean.update(1, { x: 10, y: 120, z: 20 });
    expect(mat.uniforms.uWakeK.value).toBeLessThan(0.5);

    ocean.update(1, { x: 10, y: 400, z: 20 });
    expect(mat.uniforms.uWakeK.value).toBe(0);

    // por debajo del agua no hay estela
    ocean.update(1, { x: 10, y: -5, z: 20 });
    expect(mat.uniforms.uWakeK.value).toBe(0);
  });
});
