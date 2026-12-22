// Reglas puras de la sala online (códigos, jugadores, anfitrión, llegada).
// Se usan en el cliente y en las pruebas.
import { mulberry32, hashStr } from '../core/rng.js';

export const ROOM_CODE_LEN = 6;
export const MAX_PILOTS = 8;
// Sin caracteres ambiguos (0/O, 1/I/L)
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function normalizeCode(raw) {
  const clean = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return clean.slice(0, ROOM_CODE_LEN);
}

export function isValidCode(code) {
  const c = normalizeCode(code);
  if (c.length < 5 || c.length > 6) return false;
  for (const ch of c) if (!CODE_ALPHABET.includes(ch)) return false;
  return true;
}

export function makeRoomCode(rand = Math.random) {
  let out = '';
  for (let i = 0; i < ROOM_CODE_LEN; i++) out += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return out;
}

/** Semilla numérica determinista a partir Del código y el modo. */
export function seedFromCode(code, salt = '') {
  return hashStr(`${normalizeCode(code)}:${salt}`);
}

export function playersFromPresence(state) {
  const out = [];
  for (const key of Object.keys(state || {})) {
    const metas = state[key];
    if (!metas || !metas.length) continue;
    const m = metas[metas.length - 1];
    if (!m || !m.id) continue;
    out.push({
      id: m.id,
      name: m.name,
      plane: m.plane,
      color: m.color,
      isHost: !!m.isHost,
      joinedAt: m.joinedAt || 0,
      ready: !!m.ready,
    });
  }
  out.sort((a, b) => a.joinedAt - b.joinedAt || String(a.id).localeCompare(String(b.id)));
  return out;
}

/** Anfitrión = piloto más antiguo de la sala. */
export function hostIdFromPlayers(players) {
  if (!players || !players.length) return null;
  return players[0].id;
}

/** Ordena pilotos por progreso (vueltas, puertas, bajas) y tiempo. */
export function rankRacers(racers) {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.time - b.time;
    if (a.finished) return -1;
    if (b.finished) return 1;
    if (b.progress !== a.progress) return b.progress - a.progress;
    return a.time - b.time;
  });
}

export function rankDuelists(pilots) {
  return [...pilots].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || String(a.id).localeCompare(String(b.id)));
}

/** Genera una semilla de circuito compartida y estable para todos los pilotos. */
export function courseSeed(code, mode) {
  const rnd = mulberry32(seedFromCode(code, mode));
  return Math.floor(rnd() * 1e9);
}

export function directLink(code, base) {
  const url = new URL(base || 'https://machone-theta.vercel.app/');
  url.searchParams.set('sala', normalizeCode(code));
  return url.toString();
}
