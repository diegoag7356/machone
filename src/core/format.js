// Utilidades de formato para la interfaz.
export function formatTime(sec) {
  if (sec == null || !isFinite(sec)) return '--:--';
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  if (r < 10) return `${m}:${r.toFixed(1).padStart(4, '0')}`;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}

export function formatClock(sec) {
  if (sec == null || !isFinite(sec)) return '0:00';
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function ordinal(n) {
  return `${n}º`;
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
