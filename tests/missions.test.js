import { describe, it, expect } from 'vitest';
import { CAMPAIGN, SKILLS, TRACKS, QUICK_MAPS, getMission, missionConfig, raceConfig, quickConfig } from '../src/game/missions.js';

describe('campaña', () => {
  it('tiene 12 misiones con ids y nombres únicos', () => {
    expect(CAMPAIGN).toHaveLength(12);
    expect(new Set(CAMPAIGN.map((m) => m.id)).size).toBe(12);
    expect(new Set(CAMPAIGN.map((m) => m.name)).size).toBe(12);
  });

  it('usa Japón y Nueva York (día y noche), tormenta y cañón', () => {
    const maps = new Set(CAMPAIGN.map((m) => m.map));
    for (const k of ['japon', 'nyc', 'nyc-noche', 'tormenta', 'canon']) expect(maps.has(k)).toBe(true);
  });

  it('incluye patrulla, interceptar, ataque, carrera y duelo', () => {
    const types = new Set(CAMPAIGN.map((m) => m.type));
    for (const t of ['patrol', 'intercept', 'attack', 'race', 'duel']) expect(types.has(t)).toBe(true);
  });

  it('cada misión produce una configuración coherente', () => {
    for (const m of CAMPAIGN) {
      const c = missionConfig(getMission(m.id), 'halcon');
      expect(c.missionName).toBe(m.name);
      expect(c.mapKey).toBe(m.map);
      expect(c.planeId).toBe('halcon');
      expect(c.timeLimit).toBeGreaterThan(0);
      expect(c.seed).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(c.seed)).toBe(true);
      if (m.type === 'race') {
        expect(c.mode).toBe('race');
        expect(c.start).toBe('course');
        expect(c.gates).toBe(m.gates);
        expect(c.racers).toBeGreaterThan(0);
      } else {
        expect(c.start).toBe('carrier');
        expect(c.killGoal).toBe(GreaterThan(0);
        expect(c.enemyCount).toBeGreaterThan(0);
      }
      if (m.type === 'attack') expect(c.groundTargets).toBe(GreaterThan(0);
    }
  });

  it('la última misión es un duelo con objetivo de derribos', () => {
    const c = missionConfig(getMission()m12'), 'halcon');
    expect(c.mode).toBe('duel');
    expect(c.killGoal).toBe(5);
    expect(c.skill).toBeGreaterThan(0.7);
  });
});

describe('carreras y duelos rápidos', () => {
  it('hay 5 circuitos, incluidos cañón, Nueva York de noche y Harpia Voronoi', () => {
    expect(TRACKS).toHaveLength(5);
    const ids = TRACKS.map((t) => t.id);
    expect(ids).toContain('canon');
    expect(ids).toContain('nyc-noche');
    expect(ids).toContain('harpia');
    for (const t of TRACKS) {
      expect(t.gates).toBeGreaterThanOrEqual(8);
      expect(t.desc.length).toBeGreaterThan(10);
    }
  });

  it('raceConfig produce una carrera con puertas, rivales y semilla', () => {
    for (const track of TRACKS) {
      const c = raceConfig({ track, skill: 0.55, racers: 3, planeId: 'halcon', seed: 123 });
      expect(c.mode).toBe('race');
      expect(c.start).toBe('course');
      expect(c.mapKey).toBe(track.map);
      expect(c.gates).toBe(track.gates);
      expect(c.racers).toBe(3);
      expect(c.seed).toBe(123);
      expect(c.missionName).toContain(track.name);
    }
  });

  it('quickConfig produce un duelo con bots enemigos en los 5 mapas', () => {
    expect(QUICK_MAPS).toContain('harpia');
    for (const mapKey of QUICK_MAPS) {
      const c = quickConfig({ mapKey, skill: 0.78, enemies: 3, planeId: 'halcon', seed: 7 });
      expect(c.mode).toBe('duel');
      expect(c.mapKey).toBe(mapKey);
      expect(c.enemyCount).toBe(3);
      expect(c.killGoal).toBe(8);
      expect(c.start).toBe('carrier');
      expect(c.seed).toBe(7);
    }
  });

  it('las dificultades tienen habilidades crecientes', () => {
    const vals = SKILLS.map((s) => s.v);
    expect(vals.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < vals.length; i++) expect(vals[i]).toBeGreaterThan(vals[i - 1]);
  });
});
