// HUD verde proyectado en el cristal de la cabina (canvas 1024x1024, líneas gruesas y nítidas).
/** Resolución de la textura del HUD del cristal (cuadrada, potencia de 2). */
export const HUD_TEX_SIZE = 1024;

// Verde brillante del HUD: más claro que el verde del juego para contrastar con el cielo.
const HUD_GREEN = '#6bffad';

/**
 * HUD verde proyectado en el cristal de la cabina.
 * Se dibuja en un espacio lógico de 512x512 y se escala a 1024x1024 (factor 2),
 * con líneas gruesas, texto en negrita y sin desenfoque, para que se lea nítido.
 */
const TapeTop = () => 24;

export function drawCockpitHud(ctxH, h) {
  const SIZE = HUD_TEX_SIZE;
  const k = SIZE / 512;
  ctxH.save();
  // Borra todo el lienzo real y luego trabaja en coordenadas lógicas de 512.
  ctxH.setTransform(1, 0, 0, 1, 0, 0);
  ctxH.clearRect(0, 0, SIZE, SIZE);
  ctxH.setTransform(k, 0, 0, k, 0, 0);
  ctxH.strokeStyle = HUD_GREEN;
  ctxH.fillStyle = HUD_GREEN;
  ctxH.lineCap = 'round';
  ctxH.lineJoin = 'round';
  ctxH.textBaseline = 'middle';
  const cx = 256;
  const cy = 256;
  const rad = h.pitch;
  const roll = h.roll || 0;
  const mainW = 7.5; // líneas principales (15 px reales)
  const tickW = 4.6; // marcas y escalas (9,2 px reales)

  // ---------- Escala de cabeceo y línea del horizonte ----------
  ctxH.save();
  ctxH.translate(cx, cy);
  ctxH.rotate(-roll);
  const ppd = 5.2;
  for (let d = -30; d <= 30; d += 10) {
    const y = (rad - (d * Math.PI) / 180) * (180 / Math.PI) * ppd;
    if (Math.abs(y) > 142) continue;
    const horizon = d === 0;
    const half = horizon ? 152 : 72;
    ctxH.lineWidth = horizon ? mainW + 1 : tickW;
    ctxH.globalAlpha = horizon ? 1 : 0.95;
    ctxH.setLineDash(d < 0 ? [11, 9] : []);
    ctxH.beginPath();
    if (horizon) {
      ctxH.moveTo(-half, y);
      ctxH.lineTo(-32, y);
      ctxH.moveTo(32, y);
      ctxH.lineTo(half, y);
    } else {
      ctxH.moveTo(-half, y);
      ctxH.lineTo(-24, y);
      ctxH.lineTo(-24, y + (d > 0 ? 13 : -13));
      ctxH.moveTo(half, y);
      ctxH.lineTo(24, y);
      ctxH.lineTo(24, y + (d > 0 ? 13 : -13));
    }
    ctxH.stroke();
    ctxH.setLineDash([]);
    if (!horizon) {
      ctxH.font = '700 23px Rajdhani, Inter, sans-serif';
      ctxH.textAlign = 'right';
      ctxH.fillText(String(Math.abs(d)), -half - 9, y);
      ctxH.textAlign = 'left';
      ctxH.fillText(String(Math.abs(d)), half + 9, y);
    }
  }
  ctxH.globalAlpha = 1;
  ctxH.restore();

  // ---------- Indicador de banqueo (arco superior con marcas) ----------
  const arcR = 176;
  ctxH.save();
  ctxH.translate(cx, cy);
  ctxH.lineWidth = tickW;
  ctxH.globalAlpha = 0.95;
  ctxH.beginPath();
  ctxH.arc(0, 0, arcR, -Math.PI / 2 - 0.95, -Math.PI / 2 + 0.95);
  ctxH.stroke();
  for (const deg of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const a = -Math.PI / 2 + (deg * Math.PI) / 180;
    const big = deg % 30 === 0;
    const len = big ? 15 : 9;
    ctxH.lineWidth = big ? mainW - 1.5 : tickW;
    ctxH.beginPath();
    ctxH.moveTo(Math.cos(a) * (arcR - len), Math.sin(a) * (arcR - len));
    ctxH.lineTo(Math.cos(a) * (arcR + 3), Math.sin(a) * (arcR + 3));
    ctxH.stroke();
  }
  // Puntero de banqueo: gira con el alabeo y señala el arco.
  ctxH.save();
  ctxH.rotate(-roll);
  ctxH.fillStyle = HUD_GREEN;
  ctxH.beginPath();
  ctxH.moveTo(0, -arcR + 8);
  ctxH.lineTo(-10, -arcR + 25);
  ctxH.lineTo(10, -arcR + 25);
  ctxH.closePath();
  ctxH.fill();
  ctxH.restore();
  ctxH.restore();

  // ---------- Retícula fija ----------
  ctxH.lineWidth = mainW;
  ctxH.beginPath();
  ctxH.moveTo(cx - 36, cy);
  ctxH.lineTo(cx - 10, cy);
  ctxH.moveTo(cx + 10, cy);
  ctxH.lineTo(cx + 36, cy);
  ctxH.moveTo(cx, cy - 36);
  ctxH.lineTo(cx, cy - 10);
  ctxH.moveTo(cx, cy + 10);
  ctxH.lineTo(cx, cy + 36);
  ctxH.stroke();
  ctxH.beginPath();
  ctxH.arc(cx, cy, 4.2, 0, 7);
  ctxH.fill();

  // ---------- Cinta de rumbo (arriba, centrada en el rumbo actual) ----------
  const hdg = ((h.heading % 360) + 360) % 360;
  const tapeY = 40;
  const pxPerDeg = 3.5;
  ctxH.save();
  ctxH.beginPath();
  ctxH.rect(cx - 136, TapeTop(), 272, 62);
  ctxH.clip();
  ctxH.textAlign = 'center';
  ctxH.font = '700 21px Rajdhani, Inter, sans-serif';
  for (let deg = Math.floor((hdg - 40) / 5) * 5; deg <= hdg + 40; deg += 5) {
    const x = cx + (deg - hdg) * pxPerDeg;
    const norm = ((deg % 360) + 360) % 360;
    const major = norm % 10 === 0;
    ctxH.lineWidth = major ? tickW + 0.8 : tickW - 1.2;
    ctxH.beginPath();
    ctxH.moveTo(x, tapeY + (major ? -2 : 4));
    ctxH.lineTo(x, tapeY + 16);
    ctxH.stroke();
    if (major && norm % 30 === 0) ctxH.fillText(String(norm / 10).padStart(2, '0'), x, tapeY - 14);
  }
  ctxH.restore();
  ctxH.lineWidth = mainW - 1.5;
  ctxH.strokeRect(cx - 30, tapeY + 16, 60, 30);
  ctxH.font = '700 24px Rajdhani, Inter, sans-serif';
  ctxH.textAlign = 'center';
  ctxH.fillText(String(Math.round(hdg) % 360).padStart(3, '0'), cx, tapeY + 32);

  // ---------- Velocidad, altitud y potencia ----------
  ctxH.textAlign = 'left';
  ctxH.font = '700 50px Rajdhani, Inter, sans-serif';
  ctxH.fillText(`${Math.round(h.speedKts)}`, 28, 138);
  ctxH.font = '700 22px Rajdhani, Inter, sans-serif';
  ctxH.fillText('KTS', 32, 176);
  ctxH.lineWidth = tickW;
  ctxH.beginPath();
  ctxH.moveTo(32, 194);
  ctxH.lineTo(146, 194);
  ctxH.stroke();

  ctxH.font = '700 50px Rajdhani, Inter, sans-serif';
  ctxH.fillText(`${Math.round(h.altM)}`, 28, 340);
  ctxH.font = '700 22px Rajdhani, Inter, sans-serif';
  ctxH.fillText('M ALT', 32, 380);

  ctxH.lineWidth = tickW + 0.8;
  ctxH.strokeRect(372, 126, 108, 50);
  ctxH.textAlign = 'center';
  ctxH.font = '700 26px Rajdhani, Inter, sans-serif';
  ctxH.fillText(h.ab ? 'A/B' : `${Math.round(h.throttle * 100)}%`, 426, 152);

  if (h.stalled) {
    ctxH.fillStyle = '#ff6a58';
    ctxH.font = '700 30px Rajdhani, Inter, sans-serif';
    ctxH.fillText('PÉRDIDA', cx, cy + 204);
    ctxH.fillStyle = HUD_GREEN;
  }
  if (h.targetScreen) {
    const [tx, ty, locked, dist] = h.targetScreen;
    ctxH.strokeStyle = locked ? '#ffffff' : HUD_GREEN;
    ctxH.lineWidth = locked ? mainW : tickW + 1;
    const s = 30;
    if (locked) {
      ctxH.beginPath();
      ctxH.moveTo(tx, ty - s);
      ctxH.lineTo(tx + s, ty);
      ctxH.lineTo(tx, ty + s);
      ctxH.lineTo(tx - s, ty);
      ctxH.closePath();
      ctxH.stroke();
    } else {
      ctxH.strokeRect(tx - s, ty - s, s * 2, s * 2);
    }
    ctxH.font = '700 22px Rajdhani, Inter, sans-serif';
    ctxH.fillText(`${(dist / 1000).toFixed(1)} KM`, tx, ty + s + 20);
  }
  ctxH.restore();
}
