import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { AIRCRAFT } from '../src/game/aircraft.js';
import { REMOTE_MODELS, remoteModelFor, REMOTE_CREDIT } from '../src/game/remotemap.js';

const MODELS_DIR = path.resolve(process.cwd(), 'public/models');

function readGlb(file) {
  const buf = fs.readFileSync(path.join(MODELS_DIR, file));
  expect(buf.readUInt32LE(0)).toBe(0x46546c67); // 'glTF'
  expect(buf.readUInt32LE(4)).toBe(2);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  return { buf, json };
}

function triangles(json) {
  let tris = 0;
  for (const m of json.meshes || []) {
    for (const p of m.primitives || []) {
      const acc = json.accessors[p.indices !== undefined ? p.indices : p.attributes.POSITION];
      tris += acc.count / 3;
    }
  }
  return Math.round(tris);
}

describe('modelos remotos (online)', () => {
  beforeAll(() => {
    // En un clon limpio los GLB no están en git: se descargan y verifican con npm run models.
    const missing = [...new Set(Object.values(REMOTE_MODELS))].some((f) => !fs.existsSync(path.join(MODELS_DIR, f)));
    if (missing) execFileSync(process.execPath, [path.resolve(process.cwd(), 'scripts/fetch-models.mjs')], { stdio: 'ignore' });
  });

  it('cada caza tiene un modelo GLB asignado', () => {
    for (const a of AIRCRAFT) {
      expect(REMOTE_MODELS[a.id], `falta modelo para ${a.id}`).toBeTruthy();
      expect(remoteModelFor(a.id)).toMatch(/\.glb$/);
    }
    // no se usan aviones repetidos dentro de lo posible: al menos 8 modelos distintos
    expect(new Set(Object.values(REMOTE_MODELS)).size).toBeGreaterThanOrEqual(8);
  });

  it('todos los GLB existen, son glTF 2 válidos y caben en móvil', () => {
    for (const file of new Set(Object.values(REMOTE_MODELS))) {
      const full = path.join(MODELS_DIR, file);
      expect(fs.existsSync(full), `no existe ${file}`).toBe(true);
      const { buf, json } = readGlb(file);
      expect(json.asset.version).toBe('2.0');
      expect(buf.length).toBeLessThan(520 * 1024); // < 520 KB por modelo
      expect(triangles(json)).toBeLessThan(21000);
      expect(json.meshes.length).toBeGreaterThan(0);
      // texturas incrustadas o ninguna: nada de descargas externas en tiempo de ejecución
      for (const img of json.images || []) expect(img.uri).toBeUndefined();
    }
  });

  it('los modelos traen cabina interior (asiento, panel, pantalla) y crédito CC BY', () => {
    for (const file of new Set(Object.values(REMOTE_MODELS))) {
      const { json } = readGlb(file);
      const matNames = (json.materials || []).map((m) => m.name || '');
      const joined = matNames.join(' ');
      expect(joined, `${file} sin asiento`).toMatch(/Seat/i);
      expect(joined, `${file} sin panel`).toMatch(/Panel/i);
      expect(joined, `${file} sin pantalla`).toMatch(/Screen/i);
      expect(JSON.stringify(json.asset.copyright || '')).toContain('vinish.dev');
    }
    expect(REMOTE_CREDIT).toContain('vinish.dev');
    expect(REMOTE_CREDIT).toContain('CC BY 4.0');
  });

  it('el README deja el crédito de los modelos', () => {
    const readme = fs.readFileSync(path.resolve(process.cwd(), 'README.md'), 'utf8');
    expect(readme).toContain('vinish.dev');
    expect(readme).toContain('CC BY 4.0');
  });
});
