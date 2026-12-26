// Persistencia local: ajustes, progreso de campaña y mejor marca de carreras.
const KEY = 'machone:v1';

const DEFAULTS = {
  callsign: '',
  plane: 'halcon',
  sound: true,
  quality: 'auto', // auto | alta | media | baja
  saverMode: false, // modo ahorro: sin bloom, sombras ni cáusticas; menos nubes y follaje (usa la calidad 'baja' especial)
  sensitivity: 1,
  touchSens: 'normal', // suave | normal | rapida (joystick táctil)
  invertY: false,
  showFps: false, // contador de FPS (oculto por defecto)
  controlsSize: 'normal', // normal | grande (botones táctiles)
  seenTouchHelp: false, // ayuda de controles táctiles ya vista
  progress: {}, // misión -> { done, best }
  records: {}, // circuito -> mejor tiempo
  seenHelp: false,
};

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const data = JSON.parse(raw);
    return { ...structuredClone(DEFAULTS), ...data, progress: { ...(data.progress || {}) }, records: { ...(data.records || {}) } };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

let state = load();
const listeners = new Set();

export function getSettings() {
  return state;
}

export function setSettings(patch) {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* almacenamiento lleno o bloqueado */
  }
  for (const fn of listeners) fn(state);
  return state;
}

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function completeMission(id, score, best) {
  const prev = state.progress[id] || {};
  const next = { done: true, score: Math.max(prev.score || 0, score || 0), best: prev.best ?? best ?? null };
  setSettings({ progress: { ...state.progress, [id]: next } });
}

export function saveRecord(trackId, time) {
  const prev = state.records[trackId];
  if (prev == null || time < prev) {
    setSettings({ records: { ...state.records, [trackId]: time } });
    return true;
  }
  return false;
}

export function isUnlocked(missionIndex, missions) {
  if (missionIndex <= 0) return true;
  const prev = missions[missionIndex - 1];
  if (!prev) return true;
  return !!state.progress[prev.id]?.done;
}
