import { describe, it, expect } from 'vitest';
import {
  normalizeCode,
  isValidCode,
  makeRoomCode,
  seedFromCode,
  courseSeed,
  directLink,
  rankDuelists,
  rankRacers,
  playersFromPresence,
  hostIdFromPlayers,
  MAX_PILOTS,
} from '../src/net/protocol.js';

describe('códigos de sala', () => {
  it('genera códigos de 6 caracteres sin letras ambiguas', () => {
    for (let i = 0; i < 50; i++) {
      const c = makeRoomCode();
      expect(c).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
      expect(isValidCode(c)).toBe(true);
    }
  });

  it('normaliza lo que escribe el usuario', () => {
    expect(normalizeCode('  ab-cd1 ')).toBe('ABCD1');
    expect(normalizeCode('k7m2pq')).toBe('K7M2PQ');
    expect(normalizeCode(null)).toBe('');
    expect(normalizeCode('a'.repeat(20))).toHaveLength(6);
  });

  it('acepta solo códigos de 5 o 6 caracteres válidos', () => {
    expect(isValidCode('ABCDE')).toBe(true);
    expect(isValidCode('ABCDEF')).toBe(true);
    expect(isValidCode('A')).toBe(false);
    expect(isValidCode('ABCDE0')).toBe(false);
    expect(isValidCode('ABCDO')).toBe(false);
  });

  it('admite hasta 8 pilotos', () => {
    expect(MAX_PILOTS).toBe(8);
  });

  it('la semilla y el circuito dependen del código y del modo', () => {
    expect(seedFromCode('abcde', 'race')).toBe(seedFromCode('ABCDE', 'race'));
    expect(seedFromCode('ABCDE', 'race')).not.toBe(seedFromCode('ABCDX', 'race'));
    expect(courseSeed('ABCDE', 'race')).toBe(courseSeed('ABCDE', 'race'));
    expect(courseSeed('ABCDE', 'race')).toBeGreaterThanOrEqual(0);
    expect(courseSeed('ABCDE', 'race')).not.toBe(courseSeed('ABCDE', 'duel'));
  });

  it('crea un enlace directo con el código', () => {
    expect(directLink('abcde', 'https://machone.vercel.app/')).toBe('https://machone.vercel.app/?sala=ABCDE');
  });
});

describe('reglas de la sala', () => {
  it('ordena a los pilotos por bajas y muertes', () => {
    const rows = rankDuelists([
      { id: 'a', kills: 2, deaths: 1 },
      { id: 'b', kills: 5, deaths: 3 },
      { id: 'c', kills: 2, deaths: 0 },
    ]);
    expect(rows.map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });

  it('ordena a los corredores por puertas y tiempo, y primero los que terminan', () => {
    const rows = rankRacers([
      { id: 'a', finished: false, progress: 3, time: 40 },
      { id: 'b', finished: true, progress: 8, time: 95 },
      { id: 'c', finished: false, progress: 5, time: 41 },
      { id: 'd', finished: true, progress: 8, time: 88 },
    ]);
    expect(rows.map((r) => r.id)).toEqual(['d', 'b', 'c', 'a']);
  });

  it('extrae los pilotos de la presencia y el anfitrión es el más antiguo', () => {
    const state = {
      k1: [{ id: 'p2', name: 'RAYO', plane: 'halcon', joinedAt: 200, isHost: false }],
      k2: [{ id: 'p1', name: 'TIBURÓN', plane: 'titan', joinedAt: 100, isHost: true }],
      k3: [],
    };
    const list = playersFromPresence(state);
    expect(list.map((p) => p.name)).toEqual(['TIBURÓN', 'RAYO']);
    expect(hostIdFromPlayers(list)).toBe('p1');
    expect(hostIdFromPlayers([])).toBe(null);
  });
});
