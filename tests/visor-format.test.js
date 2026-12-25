import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildVisorExport, gatesFromVisorExport, ringDir, ringQuaternion, visorSummary, VISOR_VERSION } from '../src/game/visor-format.js';
import { gatesFromVisor } from '../src/game/course.js';
import { getAircraft } from '../src/game/aircraft.js';
import { deriveSpec } from '../src/game/flight.js';

function sampleExport() {
  const plane = getAircraft('halcon');
  const dir = new THREE.Vector3(0, 0, -1).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  return buildVisorExport({
    world: 'harpia',
    aircraftId: plane.id,
    aircraft: {
      escala: 1.2,
      altura: 15,
      orientacion: { pitch: 5, yaw: 30, roll: -4 },
      vuelo: deriveSpec(plane),
    },
    rings: [
      { pos: [10, 120, -30], rot: [q.x, q.y, q.z, q.w], radio: 30 },
      { pos: [-40, 200, 80], euler: [0.2, 0.4, 0], radio: 22 },
    ],
  });
}

describe('visor: formato del JSON exportado', () => {
  it('incluye versión, mundo, avión con ajustes y valores de vuelo, y anillos numerados', () => {
    const data = sampleExport();
    expect(data.version).toBe(VISOR_VERSION);
    expect(data.world).toBe('harpia');
    expect(data.avion.id).toBe('halcon');
    expect(data.avion.escala).toBe(1.2);
    expect(data.avion.altura).toBe(15);
    expect(data.avion.orientacion).toEqual({ pitch: 5, yaw: 30, roll: -4 });
    // valores de vuelo existentes del avión
    const spec = deriveSpec(getAircraft('halcon'));
    for (const k of ['maxSpeed', 'accelAB', 'pitchRate', 'rollRate', 'yawRate', 'turnRate', 'hp', 'dmg', 'missiles', 'lockTime', 'flares']) {
      expect(data.avion.vuelo[k]).toBeCloseTo(spec[k], 6);
    }
    expect(data.anillos).toHaveLength(2);
    expect(data.anillos.map((r) => r.id)).toEqual([1, 2]);
    for (const r of data.anillos) {
      expect(r.pos).toHaveLength(3);
      expect(r.rot).toHaveLength(4);
      expect(r.euler).toHaveLength(3);
      expect(typeof r.radio).toBe('number');
    }
    expect(data.anillos[0].radio).toBe(30);
    expect(data.anillos[1].radio).toBe(22);
  });

  it('el JSON sobrevive a ida y vuelta por JSON.stringify/parse', () => {
    const data = JSON.parse(JSON.stringify(sampleExport()));
    expect(data.anillos[0].pos).toEqual([10, 120, -30]);
    expect(data.avion.vuelo.maxSpeed).toBeGreaterThan(200);
  });

  it('la rotación del anillo conserva los cuaterniones y los pasa a Euler', () => {
    const data = sampleExport();
    const q0 = ringQuaternion(data.anillos[0]);
    const dir = ringDir(data.anillos[0]);
    expect(Math.hypot(dir[0], dir[1], dir[2])).toBeCloseTo(1, 6);
    // primer anillo: mira hacia -Z, así que se vuela hacia -Z
    expect(dir[0]).toBeCloseTo(0, 5);
    expect(dir[1]).toBeCloseTo(0, 5);
    expect(dir[2]).toBeCloseTo(-1, 5);
    expect(q0.length()).toBeCloseTo(1, 6);
    // segundo anillo: euler [0.2, 0.4, 0] (orden XYZ) girado sobre +Z
    const dir2 = ringDir({ euler: data.anillos[1].euler });
    expect(dir2[0]).toBeCloseTo(Math.sin(0.4), 4);
    expect(dir2[1]).toBeCloseTo(-Math.sin(0.2) * Math.cos(0.4), 4);
    expect(dir2[2]).toBeCloseTo(Math.cos(0.2) * Math.cos(0.4), 4);
    // rot y euler del anillo exportado dan la misma dirección
    const dir2b = ringDir({ rot: data.anillos[1].rot });
    expect(dir2b[0]).toBeCloseTo(dir2[0], 5);
    expect(dir2b[1]).toBeCloseTo(dir2[1], 5);
    expect(dir2b[2]).toBeCloseTo(dir2[2], 5);
  });

  it('las puertas del circuito salen listas para la carrera (pos, dir, radio)', () => {
    const data = sampleExport();
    const gates = gatesFromVisorExport(data);
    expect(gates).toHaveLength(2);
    expect(gates[0].pos).toEqual([10, 120, -30]);
    expect(gates[0].dir).toHaveLength(3);
    expect(Math.hypot(...gates[0].dir)).toBeCloseTo(1, 6);
    expect(gates[0].radio).toBe(30);
    // el código de carrera (course.js) expone el mismo lector
    expect(gatesFromVisor(data)).toEqual(gates);
    // un anillo sin rotación vuela hacia +Z por defecto
    expect(ringDir({ pos: [0, 0, 0] })).toEqual([0, 0, 1]);
  });

  it('tolera listas vacías y datos incompletos', () => {
    const data = buildVisorExport({ world: 'japon', aircraftId: 'lanza', aircraft: {}, rings: [] });
    expect(data.anillos).toEqual([]);
    expect(data.avion.escala).toBe(1);
    expect(data.avion.vuelo).toEqual({});
    expect(gatesFromVisorExport(null)).toEqual([]);
    expect(visorSummary(data)).toContain('japon');
  });
});
