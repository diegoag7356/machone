// Utilidades para dibujar HUD en canvas 2D.
export function ctxRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function drawChip(ctx, x, y, text, { align = 'left', bg = 'rgba(6,16,26,0.62)', fg = '#c9f7dc', border = 'rgba(109,255,166,0.35)', size = 15, padX = 10, padY = 6 } = {}) {
  ctx.font = `600 ${size}px Rajdhani, Inter, sans-serif`;
  const w = ctx.measureText(text).width + padX * 2;
  const h = size + padY * 2;
  const px = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  ctx.fillStyle = bg;
  ctxRoundRect(ctx, px, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, px + padX, y + h / 2 + 1);
  return w;
}
