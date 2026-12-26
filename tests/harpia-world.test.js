import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  createHarpia,
  HARPIA_SIZE,
  HARPIA_X0,
  HARPIA_X1,
  HARPIA_Z0,
  HARPIA_Z1,
  HARPIA_MAX_Y,
  SCALE,
} from '../src/world/harpia.js';
import { qualityParams } from '../src/world/index.js';
import { buildCourse, liftGates } from '../src/game/course.js';
import { loadExpandedHarpia } from '../scripts/harpia-expand.mjs';

function fakeBytes(fill) {
  const N = HARPIA_SIZE;
  const bytes = new Uint8Array(N * N);
  for (let i = 0; i < bytes.length; i++) bytes[i] = typeof fill === 'function' ? fill(i % N, Math.floor(i / N)) : fill;
  return bytes;
}

function realBytes() {
  return loadExpandedHarpia(path.resolve(process.cwd(), 'data'));
}

function oldBytes() {
  const dataDir = path.resolve(process.cwd(), 'data');
  const packed = fs.readFileSync(path.join(dataDir, 'harpia-terrain-voronoi-257.delta.br.part1'));
  const parts = fs.readdirSync(dataDir)
    .filter((f) => f.startsWith('harpia-terrain-voronoi-257.delta.br.part'))
    .sort((a, b) => Number(a.split('.part').pop()) - Number(b.split('.part').pop()));
  const all = Buffer.concat(parts.map((f) => fs.readFileSync(path.join(dataDir, f))));
  if (!packed) throw new Error('sin datos originales');
  // mismo decodificador que scripts/harpia-expand.mjs
  const { unpackDeltaBrotli } = requireExpand();
  return unpackDeltaBrotli(all, 257);
}

let _expand = null;
function requireExpand() {
  if (!_expand) _expand = { unpackDeltaBrotli: (packed, n) => {
    const zlib = globalThis.__zlib;
    const delta = zlib.brotliDecompressSync(packed);
    const bytes = new Uint8Array(n * n);
    for (let r = 0; r < n; r++) {
      let prev = 0;
      for (let c = 0; c < n; c++) {
        const v = (delta[r * n + c] + prev) & 255;
        bytes[r * n + c] = v;
        prev = v;
      }
    }
    return bytes;
  } };
  return _expand;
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

  it('tiene punto de salida en el aire por encima del terreno y dentro de los límites', () => {
    const s = world.spawn;
    expect(s).toBeTruthy();
    for (const k of ['x', 'y', 'z', 'yaw']) expect(typeof s[k]).toBe('number');
    expect(s.y).toBeGreaterThan(world.groundY(s.x, s.z) + 50);
    expect(Number.isFinite(world.groundY(s.x, s.z))).toBe(true);
    expect(Math.abs(s.x)).toBeLessThanOrEqual(world.bounds.x);
    expect(s.z).toBeGreaterThanOrEqual(world.bounds.zMin);
    expect(s.z).toBeLessThanOrEqual(world.bounds.zMax);
  });

  it('las alturas del heightmap se leen como 0..44 m escalados', () => {
    const w2 = createHarpia(qualityParams('baja'), fakeBytes((x, z) => (x === 0 && z === 0 ? 255 : 0)));
    // esquina (x=-100, z=-100) del heightmap -> altura 44 m * SCALE (352 m)
    expect(w2.groundY(HARPIA_X0 * SCALE, HARPIA_Z0 * SCALE)).toBeCloseTo(HARPIA_MAX_Y * SCALE, 4);
    expect(w2.groundY(HARPIA_X1 * SCALE, HARPIA_Z1 * SCALE)).toBeCloseTo(0, 4);
  });

  it('el mundo nuevo cubre 200x200 unidades de heightmap (1600x1600 m)', () => {
    expect(HARPIA_SIZE).toBe(513);
    expect(HARPIA_X0).toBe(-100);
    expect(HARPIA_X1).toBe(100);
    expect(HARPIA_Z0).toBe(-100);
    expect(HARPIA_Z1).toBe(100);
    expect(HARPIA_MAX_Y).toBe(44);
    expect(world.bounds).toEqual({ x: 900, zMin: -900, zMax: 900 });
  });
});

describe('heightmap ampliado de Harpia (513x513)', () => {
  const bytes = realBytes();

  it('conserva el centro 257x257 celda a celda y estira los picos', () => {
    expect(bytes.length).toBe(513 * 513);
    const old = oldBytes();
    let diff = 0;
    for (let r = 0; r < 257; r++) {
      for (let c = 0; c < 257; c++) {
        if (bytes[(r + 128) * 513 + (c + 128)] !== old[r * 257 + c]) diff++;
      }
    }
    expect(diff).toBe(0);
    // mismo byte maximo (255) -> pico nuevo 352 m
    let max = 0;
    for (const b of bytes) if (b > max) max = b;
    expect((max / 255) * HARPIA_MAX_Y * SCALE).toBeCloseTo(352, 4);
  });

  it('el relieve exterior es continuo: sin saltos en el borde del terreno original', () => {
    let maxJump = 0;
    for (let i = 0; i < 513; i++) {
      // borde izquierdo (x=127->128) y derecho (x=384->385), y lo mismo en z
      for (const [a, b] of [[127, 128], [384, 385]]) {
        maxJump = Math.max(maxJump, Math.abs(bytes[i * 513 + a] - bytes[i * 513 + b]));
        maxJump = Math.max(maxJump, Math.abs(bytes[a * 513 + i] - bytes[b * 513 + i]));
      }
    }
    // los cambios de altura entre celdas vecinas del original ya son de decenas
    expect(maxJump).toBeLessThan(40);
  });

  it('los anillos de «Vuelta a Harpia» caben en los límites y quedan por encima del suelo', () => {
    const world = createHarpia(qualityParams('baja'), bytes);
    const json = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/circuitos/harpia-vuelta.json'), 'utf8'));
    expect(json.world).toBe('harpia');
    expect(json.anillos.length).toBe(7);
    for (const r of json.anillos) {
      const [x, y, z] = r.pos;
      expect(Math.abs(x)).toBeLessThanOrEqual(world.bounds.x);
      expect(z).toBeGreaterThanOrEqual(world.bounds.zMin);
      expect(z).toBeLessThanOrEqual(world.bounds.zMax);
      // el aro completo (radio 30) queda por encima del terreno
      expect(y - r.radio).toBeGreaterThan(world.groundY(x, z) + 50);
    }
  });

  it('las puertas de carrera generadas para Harpia caben y se elevan sobre el terreno', () => {
    const world = createHarpia(qualityParams('baja'), bytes);
    const gates = liftGates(buildCourse('harpia', 8, 12345), (x, z) => world.groundY(x, z));
    expect(gates.length).toBe(8);
    for (const g of gates) {
      expect(Math.abs(g.pos[0])).toBeLessThanOrEqual(world.bounds.x);
      expect(g.pos[2]).toBeGreaterThanOrEqual(world.bounds.zMin);
      expect(g.pos[2]).toBeLessThanOrEqual(world.bounds.zMax);
      expect(g.pos[1]).toBeGreaterThanOrEqual(world.groundY(g.pos[0], g.pos[2]) + 60);
    }
  });
});
