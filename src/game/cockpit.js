// Cabina 3D: paneles, HUD verde en el cristal, dos MFD (radar y mapa) y espejos retrovisores.
import * as THREE from 'three';
import { ctxRoundRect } from '../ui/canvas.js';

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

const _tileCache = new Map();
function getTile(key) {
  if (!_tileCache.has(key)) _tileCache.set(key, makeTile(key));
  return _tileCache.get(key);
}

function drawRadar(ctx, w, h, d, time) {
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

function drawMap(ctx, w, h, d) {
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

function radioTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a1a10';
  ctx.fillRect(0, 0, 160, 160);
  ctx.strokeStyle = '#2f9a5f';
  ctx.strokeRect(4, 4, 152, 152);
  ctx.fillStyle = '#7dffb0';
  ctx.font = 'bold 15px monospace';
  ctx.textBaseline = 'top';
  const lines = ['UHF 1  263.40', 'VHF 2  119.75', 'STP    04 A', 'INS    NAV'];
  lines.forEach((l, i) => ctx.fillText(l, 12, 12 + i * 22));
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 4; col++) {
      const x = 12 + col * 35;
      const y = 104 + r * 16;
      ctx.fillStyle = r === 0 ? '#1f7a48' : '#14261b';
      ctx.fillRect(x, y, 30, 12);
      ctx.fillStyle = '#9dffc4';
      ctx.font = '11px monospace';
      ctx.fillText(String(1 + r * 4 + col), x + 10, y);
    }
  }
  return c;
}

function gaugeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0b0e11';
  ctx.fillRect(0, 0, 128, 64);
  for (const gx of [32, 96]) {
    ctx.fillStyle = '#1b2228';
    ctx.beginPath();
    ctx.arc(gx, 32, 26, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#aab4be';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, 32, 26, 0, 7);
    ctx.stroke();
    ctx.strokeStyle = '#e8eef4';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI + (i * Math.PI) / 8;
      ctx.moveTo(gx + Math.cos(a) * 20, 32 + Math.sin(a) * 20);
      ctx.lineTo(gx + Math.cos(a) * 24, 32 + Math.sin(a) * 24);
    }
    ctx.stroke();
    ctx.strokeStyle = '#ffd27a';
    ctx.beginPath();
    ctx.moveTo(gx, 32);
    ctx.lineTo(gx + 14, 16);
    ctx.stroke();
  }
  return c;
}

export function createCockpit() {
  const group = new THREE.Group();
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.85, metalness: 0.15 });
  const panelMat2 = new THREE.MeshStandardMaterial({ color: 0x2e343b, roughness: 0.8, metalness: 0.2 });
  const shieldMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.95 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3a4047, roughness: 0.7, metalness: 0.3 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3d444b, roughness: 0.9 });

  // Salpicadero
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.56, 0.32), panelMat);
  dash.position.set(0, -0.46, -0.76);
  group.add(dash);
  const glareshield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.06, 0.34), shieldMat);
  glareshield.position.set(0, -0.16, -0.62);
  glareshield.rotation.x = 0.1;
  group.add(glareshield);
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.5), panelMat);
  pedestal.position.set(0, -0.72, -0.6);
  group.add(pedestal);

  // Pantallas MFD
  const mfdW = 320;
  const mfdH = 240;
  const radarCanvas = document.createElement('canvas');
  radarCanvas.width = mfdW;
  radarCanvas.height = mfdH;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = mfdW;
  mapCanvas.height = mfdH;
  const radarTex = new THREE.CanvasTexture(radarCanvas);
  const mapTex = new THREE.CanvasTexture(mapCanvas);
  radarTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.colorSpace = THREE.SRGBColorSpace;
  const mfdMatL = new THREE.MeshBasicMaterial({ map: radarTex, toneMapped: false });
  const mfdMatR = new THREE.MeshBasicMaterial({ map: mapTex, toneMapped: false });
  const mfdGeo = new THREE.PlaneGeometry(0.4, 0.3);
  for (const [x, mat] of [[-0.41, mfdMatL], [0.41, mfdMatR]]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.03), shieldMat);
    bezel.position.set(x, -0.31, -0.615);
    group.add(bezel);
    const scr = new THREE.Mesh(mfdGeo, mat);
    scr.position.set(x, -0.31, -0.597);
    group.add(scr);
    // botones del marco
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.02, 0.02), panelMat2);
      b.position.set(x - 0.12 + i * 0.08, -0.15, -0.606);
      group.add(b);
      const b2 = b.clone();
      b2.position.y = -0.47;
      group.add(b2);
    }
  }
  const botones = [0xff5a4a, 0x6dffa6, 0xf2c230, 0x9fb6e8];
  for (let i = 0; i < 4; i++) {
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.02), new THREE.MeshBasicMaterial({ color: botones[i] }));
      l.position.set(sx * (0.69 + (i % 2) * 0.045), -0.24 - Math.floor(i / 2) * 0.055, -0.606);
      group.add(l);
    }
  }

  // Panel de radio central
  const radioTex = new THREE.CanvasTexture(radioTexture());
  radioTex.colorSpace = THREE.SRGBColorSpace;
  const radio = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.19), new THREE.MeshBasicMaterial({ map: radioTex, toneMapped: false }));
  radio.position.set(0, -0.285, -0.596);
  group.add(radio);
  // Indicadores redondos
  const gaugeTex = new THREE.CanvasTexture(gaugeTexture());
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const gauges = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.11), new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped: false }));
  gauges.position.set(0, -0.42, -0.596);
  group.add(gauges);

  // Consolas laterales
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.9), panelMat2);
    side.position.set(sx * 0.84, -0.6, -0.42);
    side.rotation.z = sx * 0.42;
    group.add(side);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.5), padMat);
    pad.position.set(sx * 0.7, -0.42, -0.6);
    pad.rotation.z = sx * 0.55;
    group.add(pad);
    // raíles de la cabina
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.5), frameMat);
    rail.position.set(sx * 0.66, -0.25, -0.5);
    group.add(rail);
  }

  // Arco de la cúpula
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.013, 6, 28, Math.PI), frameMat);
  bow.position.set(0, 0.0, -1.0);
  bow.scale.set(1.08, 0.98, 1);
  group.add(bow);
  const bowMid = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.04), frameMat);
  bowMid.position.set(0, -0.11, -0.99);
  group.add(bowMid);

  // HUD en el cristal
  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = 512;
  hudCanvas.height = 512;
  const hudTex = new THREE.CanvasTexture(hudCanvas);
  hudTex.colorSpace = THREE.SRGBColorSpace;
  const hudMat = new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.AdditiveBlending, opacity: 0.95 });
  const hudGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.62), hudMat);
  hudGlass.position.set(0, -0.03, -0.98);
  hudGlass.rotation.x = 0.12;
  hudGlass.renderOrder = 20;
  group.add(hudGlass);
  const projector = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.1), shieldMat);
  projector.position.set(0, -0.2, -0.88);
  group.add(projector);

  // Espejos retrovisores en los postes
  const mirrorRT = new THREE.WebGLRenderTarget(192, 84, { depthBuffer: true });
  mirrorRT.texture.colorSpace = THREE.SRGBColorSpace;
  // Textura estática de reserva para calidad baja (sin render real de espejos)
  const mirrorFallback = (() => {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 42;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 42);
    gr.addColorStop(0, '#3d6fa6');
    gr.addColorStop(0.5, '#a9c4dd');
    gr.addColorStop(0.53, '#3f6a86');
    gr.addColorStop(1, '#163851');
    g.fillStyle = gr;
    g.fillRect(0, 0, 96, 42);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const mirrorMat = new THREE.MeshBasicMaterial({ map: mirrorRT.texture, toneMapped: false });
  const mirrors = [];
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.34, 6), frameMat);
    post.position.set(sx * 0.5, -0.16, -0.74);
    post.rotation.x = 0.25;
    post.rotation.z = sx * 0.14;
    group.add(post);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.125, 0.05), shieldMat);
    housing.position.set(sx * 0.53, 0.03, -0.76);
    housing.rotation.y = -sx * 0.42;
    housing.rotation.x = -0.05;
    group.add(housing);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.265, 0.095), mirrorMat);
    glass.position.set(sx * 0.526, 0.03, -0.733);
    glass.rotation.y = -sx * 0.42;
    glass.rotation.x = -0.05;
    group.add(glass);
    mirrors.push(glass);
  }
  const rearCam = new THREE.PerspectiveCamera(58, 192 / 84, 1, 7000);

  let mfdTimer = 0;
  let mirrorFrame = 0;
  let mirrorsOn = true;
  const ctxR = radarCanvas.getContext('2d');
  const ctxM = mapCanvas.getContext('2d');
  const ctxH = hudCanvas.getContext('2d');

  function updateMFD(d, time, dt) {
    mfdTimer -= dt;
    if (mfdTimer > 0) return;
    mfdTimer = 0.08;
    drawRadar(ctxR, mfdW, mfdH, d, time);
    drawMap(ctxM, mfdW, mfdH, d);
    radarTex.needsUpdate = true;
    mapTex.needsUpdate = true;
  }

  function updateHUD(h) {
    const w = 512;
    const hh = 512;
    ctxH.clearRect(0, 0, w, hh);
    ctxH.save();
    ctxH.strokeStyle = GREEN;
    ctxH.fillStyle = GREEN;
    ctxH.lineWidth = 3;
    ctxH.lineCap = 'round';
    ctxH.font = '600 22px Rajdhani, monospace';
    ctxH.textBaseline = 'middle';
    ctxH.shadowColor = 'rgba(90,255,150,0.7)';
    ctxH.shadowBlur = 6;
    const cx = w / 2;
    const cy = hh / 2;
    // escala de cabeceo
    const rad = h.pitch;
    const roll = h.roll;
    ctxH.save();
    ctxH.translate(cx, cy);
    ctxH.rotate(-roll);
    const ppd = 5.2;
    for (let d = -30; d <= 30; d += 10) {
      const y = (rad - (d * Math.PI) / 180) * (180 / Math.PI) * ppd;
      if (Math.abs(y) > 190) continue;
      const half = d === 0 ? 120 : 58;
      ctxH.globalAlpha = d === 0 ? 0.95 : 0.7;
      ctxH.beginPath();
      if (d === 0) {
        ctxH.moveTo(-half, y);
        ctxH.lineTo(-24, y);
        ctxH.moveTo(24, y);
        ctxH.lineTo(half, y);
      } else {
        ctxH.setLineDash(d < 0 ? [8, 8] : []);
        ctxH.moveTo(-half, y);
        ctxH.lineTo(-20, y);
        ctxH.lineTo(-20, y + (d > 0 ? 10 : -10));
        ctxH.moveTo(half, y);
        ctxH.lineTo(20, y);
        ctxH.lineTo(20, y + (d > 0 ? 10 : -10));
        ctxH.stroke();
        ctxH.setLineDash([]);
        if (d !== 0) {
          ctxH.textAlign = 'right';
          ctxH.fillText(String(Math.abs(d)), -half - 8, y);
          ctxH.textAlign = 'left';
          ctxH.fillText(String(Math.abs(d)), half + 8, y);
        }
        continue;
      }
      ctxH.stroke();
    }
    ctxH.globalAlpha = 1;
    ctxH.restore();
    // retícula fija
    ctxH.beginPath();
    ctxH.moveTo(cx - 26, cy);
    ctxH.lineTo(cx - 8, cy);
    ctxH.moveTo(cx + 8, cy);
    ctxH.lineTo(cx + 26, cy);
    ctxH.moveTo(cx, cy - 26);
    ctxH.lineTo(cx, cy - 8);
    ctxH.moveTo(cx, cy + 8);
    ctxH.lineTo(cx, cy + 26);
    ctxH.stroke();
    ctxH.beginPath();
    ctxH.arc(cx, cy, 3, 0, 7);
    ctxH.fill();
    // velocidad y altitud
    ctxH.textAlign = 'left';
    ctxH.fillText(`${Math.round(h.speedKts)}`, 46, 150);
    ctxH.font = '600 15px Rajdhani, monospace';
    ctxH.fillText('KTS', 46, 174);
    ctxH.font = '600 22px Rajdhani, monospace';
    ctxH.fillText(`${Math.round(h.altM)}`, 46, 366);
    ctxH.font = '600 15px Rajdhani, monospace';
    ctxH.fillText('M ALT', 46, 390);
    // rumbo
    const hdg = ((h.heading % 360) + 360) % 360;
    ctxH.textAlign = 'center';
    ctxH.fillText(String(Math.round(hdg)).padStart(3, '0'), cx, 64);
    ctxH.font = '600 15px Rajdhani, monospace';
    ctxH.fillText('HDG', cx, 86);
    // recuadros de estado
    ctxH.strokeRect(380, 120, 92, 44);
    ctxH.fillText(h.ab ? 'A/B' : `${Math.round(h.throttle * 100)}%`, 426, 142);
    if (h.stalled) {
      ctxH.fillStyle = '#ff5a4a';
      ctxH.fillText('PÉRDIDA', cx, cy + 220);
    }
    // objetivo bloqueado (marco)
    if (h.targetScreen) {
      const [tx, ty, locked, dist] = h.targetScreen;
      ctxH.strokeStyle = locked ? '#ffffff' : GREEN;
      ctxH.lineWidth = 3;
      const s = 26;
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
      ctxH.font = '600 15px Rajdhani, monospace';
      ctxH.fillText(`${(dist / 1000).toFixed(1)} KM`, tx, ty + s + 16);
    }
    ctxH.restore();
    hudTex.needsUpdate = true;
  }

  /** Renderiza la vista trasera en los espejos. */
  function renderMirrors(renderer, scene, playerPos, playerQuat) {
    if (!mirrorsOn) return;
    mirrorFrame++;
    if (mirrorFrame % 3 !== 0) return;
    const prevTone = renderer.toneMapping;
    const prevTarget = renderer.getRenderTarget();
    const wasVisible = group.visible;
    const prevCockpit = wasVisible;
    group.visible = false;
    rearCam.position.copy(playerPos);
    rearCam.position.y += 0.15;
    rearCam.quaternion.copy(playerQuat);
    rearCam.rotateY(Math.PI);
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(mirrorRT);
    renderer.clear();
    renderer.render(scene, rearCam);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    renderer.toneMapping = prevTone;
    group.visible = prevCockpit;
  }

  return {
    group,
    rearCam,
    updateMFD,
    updateHUD,
    renderMirrors,
    setMirrors(on) {
      mirrorsOn = on;
      mirrorMat.map = on ? mirrorRT.texture : mirrorFallback;
      mirrorMat.needsUpdate = true;
    },
    forceMFD() {
      mfdTimer = 0;
    },
  };
}
