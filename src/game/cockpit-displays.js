// Dibujo de las pantallas de cabina: radar y mapa del MFD, radio, indicadores, panel y HUD del cristal.
import * as THREE from 'three';

const GREEN = '#6dffa6';
const GREEN_DIM = '#2f9a5f';

function makeTile(worldKey) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const S = 512 / 9000;
  const X = (x) => (x + 4500) * S;
  const Y = (z) => (z + 4500) * S;
  if (worldKey === 'harpia') {
    // mapa táctico: isla 200x200 a escala 8 centrada en 0,0 (1600x1600 de escena)
    ctx.fillStyle = '#143c5c';
    ctx.fillRect(0, 0, 512, 512);
    const tile = getHarpiaTile();
    if (tile) {
      const sx = (1600 / 9000) * 512;
      ctx.drawImage(tile, X(-800), Y(-800), sx, sx);
    }
    ctx.strokeStyle = 'rgba(109,255,166,0.25)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, 512, 512);
    return c;
  }
  if (worldKey === 'nyc' || worldKey === 'nyc-noche') {
    ctx.fillStyle = '#173a56';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#3d6a45';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let z = -4500; z <= 4500; z += 60) ctx.lineTo(X(-2700 + 90 * Math.sin(z * 0.0021)), Y(z));
    ctx.lineTo(X(-2700), 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(512, 0);
    for (let z = -4500; z <= 4500; z += 60) ctx.lineTo(X(-220 + 80 * Math.sin(z * 0.0016 + 2)), Y(z));
    ctx.lineTo(X(-220), 512);
    ctx.lineTo(512, 512);
    ctx.closePath();
    ctx.fill();
    // Manhattan
    ctx.fillStyle = '#78838d';
    ctx.beginPath();
    for (let z = -3100; z <= 3100; z += 80) {
      const w = 440 * Math.sqrt(Math.max(0.02, 1 - Math.pow(z / 3150, 2)));
      const px = X(-1450 - w);
      const py = Y(z);
      if (z === -3100) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let z = 3100; z >= -3100; z -= 80) {
      const w = 440 * Math.sqrt(Math.max(0.02, 1 - Math.pow(z / 3150, 2)));
      ctx.lineTo(X(-1450 + w), Y(z));
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3f8a4c';
    ctx.fillRect(X(-1660), Y(-1180), 360 * S, 1020 * S);
    ctx.fillStyle = '#d9e6f2';
    ctx.beginPath();
    ctx.arc(X(-1550), Y(2130), 5, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#e8d9a8';
    ctx.lineWidth = 2;
    for (const [x1, x2, z] of [[-1120, -240, 1980], [-1030, -240, 640], [-2680, -1810, -1500]]) {
      ctx.beginPath();
      ctx.moveTo(X(x1), Y(z));
      ctx.lineTo(X(x2), Y(z));
      ctx.stroke();
    }
  } else if (worldKey === 'canon') {
    ctx.fillStyle = '#8a4526';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(214,120,64,0.25)' : 'rgba(94,40,22,0.25)';
      ctx.beginPath();
      ctx.ellipse((i * 97) % 512, (i * 173) % 512, 30 + (i % 5) * 12, 14 + (i % 3) * 8, i, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = '#2f8f80';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let z = -4500; z <= 4500; z += 60) {
      const x = 250 * Math.sin(z * 0.0016) + 110 * Math.sin(z * 0.0042 + 0.8);
      if (z === -4500) ctx.moveTo(X(x), Y(z));
      else ctx.lineTo(X(x), Y(z));
    }
    ctx.stroke();
  } else if (worldKey === 'tormenta') {
    ctx.fillStyle = '#132638';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(60,92,120,0.5)' : 'rgba(30,54,78,0.6)';
      ctx.beginPath();
      ctx.ellipse((i * 131) % 512, (i * 71) % 512, 30 + (i % 4) * 18, 22 + (i % 3) * 12, i * 0.7, 0, 7);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#1c4c6b';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#33663c';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let x = 0; x <= 512; x += 32) {
      const wx = x / S - 4500;
      ctx.lineTo(x, Y(560 + 130 * Math.sin(wx * 0.0011) + 55 * Math.sin(wx * 0.0031 + 1)));
    }
    ctx.lineTo(512, 0);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 50; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(90,140,70,0.35)' : 'rgba(40,90,50,0.3)';
      ctx.beginPath();
      ctx.ellipse((i * 173) % 512, ((i * 89) % 300), 26 + (i % 4) * 14, 14, i, 0, 7);
      ctx.fill();
    }
    // Fuji
    const fx = X(-900);
    const fy = Y(-1750);
    const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 92);
    g.addColorStop(0, '#f4f7fa');
    g.addColorStop(0.35, '#c9d6dd');
    g.addColorStop(0.55, '#6d7f6a');
    g.addColorStop(1, 'rgba(51,102,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx, fy, 92, 0, 7);
    ctx.fill();
    // Tokio
    ctx.fillStyle = '#8b949c';
    ctx.beginPath();
    ctx.arc(X(1150), Y(60), 44, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#e0533a';
    ctx.beginPath();
    ctx.arc(X(790), Y(150), 5, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#ff7a5a';
    ctx.beginPath();
    ctx.arc(X(60), Y(1320), 4, 0, 7);
    ctx.fill();
  }
  // marco
  ctx.strokeStyle = 'rgba(109,255,166,0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 512, 512);
  return c;
}

let _harpiaTile = null;
function getHarpiaTile() {
  if (_harpiaTile !== null) return _harpiaTile;
  _harpiaTile = false;
  try {
    const bytes = window.__machone && window.__machone.harpiaBytes;
    if (!bytes || bytes.length !== 513 * 513) return _harpiaTile;
    const c = document.createElement('canvas');
    c.width = 513; c.height = 513;
    const g = c.getContext('2d');
    const img = g.createImageData(513, 513);
    for (let i = 0; i < 513 * 513; i++) {
      const h = (bytes[i] / 255) * 44;
      let r, gg, b;
      if (h < 0.9 * 2) { r = 190; gg = 170; b = 128; }
      else if (h < 2.2 * 2) { r = 168; gg = 148; b = 107; }
      else if (h > 18.5 * 2) { r = 237; gg = 240; b = 245; }
      else if (h > 7.5 * 2) { r = 87; gg = 115; b = 74; }
      else { r = 76; gg = 122; b = 59; }
      img.data[i * 4] = r; img.data[i * 4 + 1] = gg; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    _harpiaTile = c;
  } catch { /* sin miniatura */ }
  return _harpiaTile;
}

const _tileCache = new Map();
function getTile(key) {
  if (!_tileCache.has(key)) _tileCache.set(key, makeTile(key));
  return _tileCache.get(key);
}

export function drawRadar(ctx, w, h, d, time) {
  ctx.fillStyle = '#02150b';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = GREEN_DIM;
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = GREEN;
  ctx.font = 'bold 17px Rajdhani, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('RADAR', 14, 10);
  ctx.textAlign = 'right';
  ctx.fillText(`${d.contacts.length} CONT`, w - 14, 10);
  const cx = w / 2;
  const cy = h / 2 + 16;
  const R = Math.min(w, h) * 0.37;
  ctx.textAlign = 'center';
  ctx.font = '13px Rajdhani, monospace';
  ctx.fillStyle = GREEN_DIM;
  ctx.fillText('40 KM', cx + R - 24, cy - R - 4);
  ctx.strokeStyle = '#1d6e42';
  ctx.lineWidth = 1.6;
  for (const f of [0.34, 0.67, 1]) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * f, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - R, cy);
  ctx.lineTo(cx + R, cy);
  ctx.moveTo(cx, cy - R);
  ctx.lineTo(cx, cy + R);
  ctx.stroke();
  // barrido
  const ang = (time * 1.7) % (Math.PI * 2);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, R, -0.6, 0);
  ctx.closePath();
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
  g.addColorStop(0, 'rgba(90,255,150,0.04)');
  g.addColorStop(1, 'rgba(110,255,170,0.42)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(R, 0);
  ctx.stroke();
  ctx.restore();
  // contactos (orientación del morro arriba)
  const yaw = d.yaw || 0;
  const range = 9000;
  for (const c of d.contacts) {
    const dx = c.x - d.x;
    const dz = c.z - d.z;
    const fwd = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const rgt = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const px = cx + (rgt / range) * R;
    const py = cy - (fwd / range) * R;
    if (Math.hypot(px - cx, py - cy) > R - 3) continue;
    const blink = c.target ? 0.6 + 0.4 * Math.sin(time * 12) : 1;
    ctx.fillStyle = c.kind === 'ally' ? '#b8ffd6' : c.kind === 'ground' ? '#ffd27a' : `rgba(140,255,190,${blink})`;
    ctx.beginPath();
    if (c.kind === 'ally') ctx.rect(px - 3, py - 3, 6, 6);
    else {
      ctx.moveTo(px, py - 5);
      ctx.lineTo(px + 5, py + 4);
      ctx.lineTo(px - 5, py + 4);
      ctx.closePath();
    }
    ctx.fill();
    if (c.target) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px - 9, py - 9, 18, 18);
    }
  }
  // morro
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx + 5, cy + 5);
  ctx.lineTo(cx, cy + 2);
  ctx.lineTo(cx - 5, cy + 5);
  ctx.closePath();
  ctx.fill();
  // etiquetas inferiores
  ctx.fillStyle = GREEN;
  ctx.font = 'bold 13px Rajdhani, monospace';
  ctx.fillText('RWS', 30, h - 22);
  ctx.fillText('CRM', 90, h - 22);
  ctx.fillStyle = GREEN_DIM;
  ctx.fillText('SRCH', w / 2, h - 22);
  ctx.fillText('TGT', w - 40, h - 22);
}

export function drawMap(ctx, w, h, d) {
  ctx.fillStyle = '#03150c';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = GREEN_DIM;
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = GREEN;
  ctx.font = 'bold 17px Rajdhani, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('MAPA TÁCTICO', 14, 10);
  ctx.textAlign = 'right';
  ctx.fillText(d.mapName || '', w - 14, 10);

  const cx = w / 2;
  const cy = h / 2 + 16;
  const R = Math.min(w, h) * 0.37;
  const yaw = d.yaw || 0;
  const tile = getTile(d.worldKey);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(yaw);
  const S = 512 / 9000;
  ctx.drawImage(tile, -(d.x + 4500) * S, -(d.z + 4500) * S);
  ctx.restore();

  // rumbo al objetivo / siguiente puerta
  const toScreen = (x, z) => {
    const dx = x - d.x;
    const dz = z - d.z;
    const fwd = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const rgt = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    return [cx + (rgt / 9000) * R * 1.35, cy - (fwd / 9000) * R * 1.35];
  };
  if (d.objective) {
    const [ox, oy] = toScreen(d.objective.x, d.objective.z);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = '#ffd66b';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ox, oy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd66b';
    ctx.beginPath();
    ctx.arc(ox, oy, 5, 0, 7);
    ctx.fill();
    ctx.restore();
  }
  // aro y morro
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy + 6);
  ctx.lineTo(cx, cy - 9);
  ctx.lineTo(cx + 8, cy + 6);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // norte
  const nx = cx + Math.sin(yaw) * (R - 13);
  const ny = cy - Math.cos(yaw) * (R - 13);
  ctx.fillStyle = '#ffd66b';
  ctx.font = 'bold 15px Rajdhani, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('N', nx, ny - 8);

  ctx.fillStyle = GREEN;
  ctx.font = 'bold 13px Rajdhani, monospace';
  ctx.fillText('ZOOM 40KM', 30, h - 22);
  ctx.fillStyle = GREEN_DIM;
  ctx.fillText('WP', w / 2, h - 22);
  ctx.fillText('NAV', w - 40, h - 22);
}

export function radioTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#06140c');
    g.addColorStop(1, '#020a06');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1f6e45';
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#7dffb0';
    ctx.font = 'bold 19px monospace';
    ctx.textBaseline = 'top';
    ctx.fillText('UHF 263.40', 16, 16);
    ctx.fillStyle = '#5fd68f';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('VHF 119.75', 16, 42);
    ctx.fillStyle = '#ffd27a';
    ctx.fillText('STP 04A · INS NAV', 16, 64);
    ctx.strokeStyle = '#1c5c3a';
    ctx.beginPath();
    ctx.moveTo(14, 88);
    ctx.lineTo(w - 14, 88);
    ctx.stroke();
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'ENT'];
    ctx.font = 'bold 15px monospace';
    keys.forEach((k, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 16 + col * 76;
      const y = 98 + row * 36;
      ctx.fillStyle = i === 11 ? '#1d6b41' : i === 9 ? '#4a2216' : '#0e2416';
      ctx.fillRect(x, y, 68, 28);
      ctx.strokeStyle = '#2a7a4d';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 68, 28);
      ctx.fillStyle = '#b9ffd4';
      ctx.fillText(k, x + 22, y + 7);
    });
  });
}

export function gaugeTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#070a0d';
    ctx.fillRect(0, 0, w, h);
    for (const gx of [64, 192]) {
      ctx.fillStyle = '#13191f';
      ctx.beginPath();
      ctx.arc(gx, 64, 50, 0, 7);
      ctx.fill();
      ctx.strokeStyle = '#8b98a4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(gx, 64, 50, 0, 7);
      ctx.stroke();
      ctx.strokeStyle = '#e8eef4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 13; i++) {
        const a = -Math.PI + (i * Math.PI) / 12;
        ctx.moveTo(gx + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
        ctx.lineTo(gx + Math.cos(a) * 47, 64 + Math.sin(a) * 47);
      }
      ctx.stroke();
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx, 64);
      ctx.lineTo(gx + 26, 34);
      ctx.stroke();
      ctx.fillStyle = '#c9d4de';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(gx < 100 ? 'RPM' : 'NOZ', gx, 112);
    }
  });
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let _panelTextures = null;
export function panelTextures() {
  if (_panelTextures) return _panelTextures;
  // Panel principal: etiquetas, tornillos, interruptores y líneas de sección.
  const main = canvasTexture(1024, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#353c44');
    g.addColorStop(0.5, '#2a3037');
    g.addColorStop(1, '#1f242a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      const a = rnd() * 0.06;
      ctx.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.6})`;
      ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 1);
    }
    // líneas de panel
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 3;
    for (const x of [280, 384, 640, 744]) {
      ctx.beginPath();
      ctx.moveTo(x, 10);
      ctx.lineTo(x, h - 10);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (const x of [282, 386, 642, 746]) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, h - 12);
      ctx.stroke();
    }
    // tornillos
    for (const x of [18, w - 18]) {
      for (let y = 24; y < h; y += 56) {
        ctx.fillStyle = '#12161a';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#59636e';
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, 7);
        ctx.fill();
      }
    }
    // etiquetas pintadas
    ctx.fillStyle = 'rgba(214,224,232,0.72)';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'left';
    const labels = [
      [24, 26, 'MASTER ARM'], [304, 26, 'RADAR'], [406, 26, 'NAV'], [666, 26, 'ENG'], [766, 26, 'ECM'],
      [24, 300, 'TRIM'], [24, 336, 'FLAPS'], [766, 300, 'FUEL'], [766, 336, 'HYD'],
    ];
    for (const [x, y, t] of labels) ctx.fillText(t, x, y);
    const sw = (x, y, on, col) => {
      ctx.fillStyle = '#0d1114';
      ctx.fillRect(x - 9, y - 22, 18, 44);
      ctx.fillStyle = col;
      ctx.fillRect(x - 6, y - 19, 12, 20);
      ctx.fillStyle = on ? '#8fdcb2' : '#3a444e';
      ctx.fillRect(x - 5, y + 1, 10, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x - 5, y + 1, 10, 3);
    };
    const cols = ['#c8d2dc', '#c8d2dc', '#ff6a58', '#ffc247', '#8fdcb2'];
    for (let i = 0; i < 4; i++) {
      sw(44 + i * 54, 74, i % 2 === 0, cols[i]);
      sw(44 + i * 54, 168, i % 2 === 1, cols[(i + 2) % 5]);
      sw(w - 44 - i * 54, 74, i % 2 === 1, cols[(i + 1) % 5]);
      sw(w - 44 - i * 54, 168, i % 2 === 0, cols[i]);
    }
    for (const x of [300, 760]) {
      ctx.fillStyle = 'rgba(8,11,14,0.85)';
      ctx.fillRect(x, 240, 70, 94);
      ctx.fillStyle = 'rgba(120,134,148,0.35)';
      for (let y = 248; y < 330; y += 12) ctx.fillRect(x + 6, y, 58, 4);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(388, 104, 250, 12);
    ctx.clip();
    ctx.fillStyle = '#e2b33c';
    ctx.fillRect(388, 104, 250, 12);
    ctx.fillStyle = '#15191d';
    for (let x = 380; x < 660; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 116);
      ctx.lineTo(x + 12, 104);
      ctx.lineTo(x + 24, 104);
      ctx.lineTo(x + 12, 116);
      ctx.fill();
    }
    ctx.restore();
  });

  // Consola lateral: filas de interruptores.
  const side = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#232930';
    ctx.fillRect(0, 0, w, h);
    let seed = 21;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rnd() * 0.04})`;
      ctx.fillRect(rnd() * w, rnd() * h, 3, 1);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    for (let y = 64; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(w - 8, y);
      ctx.stroke();
    }
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 7; i++) {
        const x = 34 + i * 68;
        const y = 32 + row * 64;
        ctx.fillStyle = '#0c1013';
        ctx.fillRect(x - 10, y - 12, 20, 24);
        ctx.fillStyle = ['#c8d2dc', '#ffc247', '#ff6a58', '#8fdcb2'][(i + row) % 4];
        ctx.fillRect(x - 6, y - 9, 12, 9);
        ctx.fillStyle = '#2f3740';
        ctx.fillRect(x - 6, y + 1, 12, 9);
        ctx.fillStyle = 'rgba(214,224,232,0.55)';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(['LT', 'ARM', 'NAV', 'ECM', 'FUEL', 'HYD', 'O2'][i], x - 8, y + 22);
      }
    }
  });

  _panelTextures = { main, side };
  return _panelTextures;
}

/** Indicadores redondos vivos: RPM (acelerador) y tobera (postquemador) con aguja y lectura. */
export function drawGauges(ctx, w, h, d) {
  ctx.fillStyle = '#06090c';
  ctx.fillRect(0, 0, w, h);
  const vals = [
    { label: 'RPM %', v: Math.round((d.throttle || 0) * 100), hot: false },
    { label: 'NOZ %', v: d.ab ? 100 : Math.round((d.throttle || 0) * 62), hot: !!d.ab },
  ];
  for (let i = 0; i < 2; i++) {
    const gx = 64 + i * 128;
    const cy = 62;
    ctx.fillStyle = '#13191f';
    ctx.beginPath();
    ctx.arc(gx, cy, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8b98a4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(gx, cy, 50, 0, Math.PI * 2);
    ctx.stroke();
    // arco de zona caliente
    ctx.strokeStyle = 'rgba(255,120,70,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(gx, cy, 43, -Math.PI * 0.25, Math.PI * 0.25);
    ctx.stroke();
    ctx.strokeStyle = '#e8eef4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < 13; k++) {
      const a = Math.PI * 0.75 + (k * Math.PI * 1.5) / 12;
      const big = k % 3 === 0;
      ctx.moveTo(gx + Math.cos(a) * (big ? 37 : 41), cy + Math.sin(a) * (big ? 37 : 41));
      ctx.lineTo(gx + Math.cos(a) * 47, cy + Math.sin(a) * 47);
    }
    ctx.stroke();
    const v = Math.max(0, Math.min(100, vals[i].v));
    const a = Math.PI * 0.75 + (v / 100) * Math.PI * 1.5;
    ctx.strokeStyle = vals[i].hot ? '#ff8a4a' : '#ffd27a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(gx, cy);
    ctx.lineTo(gx + Math.cos(a) * 38, cy + Math.sin(a) * 38);
    ctx.stroke();
    ctx.fillStyle = '#1b232c';
    ctx.beginPath();
    ctx.arc(gx, cy, 5, 0, 7);
    ctx.fill();
    ctx.fillStyle = vals[i].hot ? '#ffb070' : '#c9d4de';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${vals[i].label} ${v}`, gx, 118);
  }
  // lectura de velocidad/altura entre los diales
  ctx.fillStyle = '#7dffb0';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(d.speedKts || 0)}KT`, w / 2, 40);
  ctx.fillStyle = '#ffd27a';
  ctx.fillText(`${Math.round(d.altM || 0)}M`, w / 2, 84);
}

/** Pantalla de radio y datos vivos del vuelo (misión, rumbo, objetivo, tiempo, armas). */
export function drawRadio(ctx, w, h, d) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#06140c');
  g.addColorStop(1, '#020a06');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1f6e45';
  ctx.lineWidth = 3;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7dffb0';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('UHF 263.40', 16, 14);
  ctx.fillStyle = '#5fd68f';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`CANAL 04 · ${d.callsign || 'PILOTO'}`, 16, 38);
  ctx.fillStyle = '#ffd27a';
  ctx.fillText((d.mission || 'PATRULLA').slice(0, 22).toUpperCase(), 16, 58);
  ctx.strokeStyle = '#1c5c3a';
  ctx.beginPath();
  ctx.moveTo(14, 82);
  ctx.lineTo(w - 14, 82);
  ctx.stroke();
  const rows = [
    ['RUMBO', `${String(Math.round(((d.heading || 0) % 360 + 360) % 360)).padStart(3, '0')}°`],
    ['VELOCIDAD', `${Math.round(d.speedKts || 0)} KT`],
    ['ALTITUD', `${Math.round(d.altM || 0)} M`],
    ['TIEMPO', d.clock || '00:00'],
    ['OBJETIVO', d.targetDist != null ? `${(d.targetDist / 1000).toFixed(1)} KM` : '—'],
    ['ARMAS', `${d.missiles ?? 0} MIS · ${d.kills ?? 0} BAJAS`],
  ];
  ctx.font = 'bold 13px monospace';
  rows.forEach(([k, v], i) => {
    const y = 94 + i * 23;
    ctx.fillStyle = '#4fb47a';
    ctx.fillText(k, 16, y);
    ctx.fillStyle = i === 4 && d.targetDist != null && d.targetDist < 1500 ? '#ff8a6a' : '#b9ffd4';
    ctx.textAlign = 'right';
    ctx.fillText(v, w - 16, y);
    ctx.textAlign = 'left';
  });
  if (d.incoming) {
    const on = Math.sin((d.time || 0) * 16) > 0;
    ctx.fillStyle = on ? '#ff5a4a' : '#7a2a22';
    ctx.fillRect(14, h - 32, w - 28, 20);
    ctx.fillStyle = '#ffe1dc';
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('¡MISIL! BENGALAS', w / 2, h - 29);
    ctx.textAlign = 'left';
  } else if ((d.hpFrac ?? 1) < 0.35) {
    const on = Math.sin((d.time || 0) * 8) > 0;
    ctx.fillStyle = on ? '#ffc247' : '#5a4416';
    ctx.fillRect(14, h - 32, w - 28, 20);
    ctx.fillStyle = '#2a1c05';
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('AVISO · CASCO BAJO', w / 2, h - 29);
    ctx.textAlign = 'left';
  }
}
