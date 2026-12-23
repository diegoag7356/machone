// Texturas procedurales con canvas: nubes, ventanas de edificios, cubierta de portaviones, halos.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';

export function canvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  // (las nubes usan 256 px para carga rápida en móvil)
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.needsUpdate = true;
  return t;
}

const cache = new Map();
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/** Nube esponjosa: cúmulo de degradados radiales sobre fondo transparente. */
export function cloudTexture(variant = 0) {
  return cached(`cloud${variant}`, () =>
    canvasTex(256, 256, (ctx, w, h) => {
      const rnd = mulberry32(100 + variant * 37);
      ctx.clearRect(0, 0, w, h);
      const puff = (x, y, rad, top, alpha, tone) => {
        const g = ctx.createRadialGradient(x - rad * 0.18, y - rad * 0.32, rad * 0.05, x, y, rad);
        g.addColorStop(0, `rgba(${top},${top},${top + 4},${alpha})`);
        g.addColorStop(0.42, `rgba(${top - 10},${top - 8},${top - 2},${alpha * 0.72})`);
        g.addColorStop(0.72, `rgba(${tone},${tone + 2},${tone + 8},${alpha * 0.28})`);
        g.addColorStop(1, `rgba(${tone},${tone + 4},${tone + 12},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      };
      // base en sombra: da volumen y un borde inferior más plano
      const baseN = 7 + variant * 2;
      for (let i = 0; i < baseN; i++) {
        const t = (i + 0.5) / baseN;
        const x = w * (0.26 + t * 0.48) + (rnd() - 0.5) * 24;
        const y = h * 0.58 + (rnd() - 0.5) * 16;
        puff(x, y + 8, 34 + rnd() * 22, 178, 0.5, 150);
      }
      // cuerpo principal: muchos puffs medianos solapados
      const blobs = 22 + variant * 5;
      for (let i = 0; i < blobs; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.pow(rnd(), 0.62) * 64;
        const x = w / 2 + Math.cos(a) * r * 1.28;
        const y = h / 2 + Math.sin(a) * r * 0.6 - 10;
        const rad = 22 + rnd() * 30;
        const shade = 226 + Math.floor(rnd() * 18);
        puff(x, y, rad, shade, 0.5 + rnd() * 0.2, 188);
      }
      // luces superiores: dan la sensación de nube iluminada por arriba
      const tops = 14 + variant * 3;
      for (let i = 0; i < tops; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.pow(rnd(), 0.8) * 50;
        const x = w / 2 + Math.cos(a) * r * 1.15;
        const y = h / 2 + Math.sin(a) * r * 0.42 - 24;
        puff(x, y, 18 + rnd() * 24, 252, 0.42, 215);
      }
      // velo general suave para que no se vean los bordes de los círculos
      const veil = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.5);
      veil.addColorStop(0, 'rgba(244,246,250,0.06)');
      veil.addColorStop(0.65, 'rgba(236,240,248,0.02)');
      veil.addColorStop(1, 'rgba(230,236,248,0)');
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, w, h);
    }),
  );
}

/** Halo suave (para partículas, explosiones, luces). */
export function glowTexture() {
  return cached('glow', () =>
    canvasTex(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }),
  );
}

/** Anillo de choque / humo. */
export function ringTexture() {
  return cached('ring', () =>
    canvasTex(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.22, w / 2, h / 2, w * 0.5);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.62, 'rgba(255,255,255,0.85)');
      g.addColorStop(0.8, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }),
  );
}

/** Ventanas de rascacielos: día (azul grisáceo) y noche (encendidas). */
export function windowTexture(night = false) {
  return cached(night ? 'win-night' : 'win-day', () =>
    canvasTex(64, 128, (ctx, w, h) => {
      const rnd = mulberry32(night ? 77 : 33);
      ctx.fillStyle = night ? '#0d1320' : '#9aa4ae';
      ctx.fillRect(0, 0, w, h);
      const cols = 6;
      const rows = 16;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw + 1.5;
          const y = r * ch + 1.5;
          if (night) {
            const v = rnd();
            if (v < 0.42) ctx.fillStyle = v < 0.2 ? '#ffd48a' : v < 0.32 ? '#ffe9c4' : '#bcd8ff';
            else if (v < 0.52) ctx.fillStyle = '#5d6f8c';
            else ctx.fillStyle = '#141c2c';
          } else {
            const v = rnd();
            ctx.fillStyle = v < 0.18 ? '#5d7288' : v < 0.55 ? '#42566b' : '#6e8299';
          }
          ctx.fillRect(x, y, cw - 3, ch - 3);
        }
      }
      // banda de planta técnica
      ctx.fillStyle = night ? '#0a0f19' : '#7d8894';
      ctx.fillRect(0, h * 0.3, w, 2.5);
      ctx.fillRect(0, h * 0.72, w, 2.5);
    }),
  );
}

/** Cubierta del portaviones (líneas de catapulta, pista angulada y número). */
export function deckTexture() {
  return cached('deck', () =>
    canvasTex(1024, 2048, (ctx, w, h) => {
      const rnd = mulberry32(9);
      ctx.fillStyle = '#2a2e35';
      ctx.fillRect(0, 0, w, h);
      // textura gastada
      for (let i = 0; i < 2600; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        const s = 1 + rnd() * 3;
        ctx.fillStyle = `rgba(${rnd() < 0.5 ? 70 : 20},${rnd() < 0.5 ? 76 : 22},${rnd() < 0.5 ? 86 : 28},0.25)`;
        ctx.fillRect(x, y, s * 4, s);
      }
      // pista angulada (de popa-derecha a proa-izquierda)
      ctx.save();
      ctx.translate(w * 0.52, h * 0.55);
      ctx.rotate(-0.16);
      ctx.fillStyle = '#333941';
      ctx.fillRect(-w * 0.2, -h * 0.56, w * 0.4, h * 0.92);
      ctx.strokeStyle = '#e8e8e0';
      ctx.lineWidth = 10;
      ctx.setLineDash([70, 46]);
      ctx.strokeRect(-w * 0.17, -h * 0.5, w * 0.34, h * 0.84);
      ctx.setLineDash([]);
      ctx.strokeStyle = '#f2c230';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.5);
      ctx.lineTo(0, h * 0.34);
      ctx.stroke();
      ctx.restore();
      // catapultas (dos carriles)
      for (const x of [w * 0.3, w * 0.5]) {
        ctx.fillStyle = '#1c2026';
        ctx.fillRect(x - 16, h * 0.08, 32, h * 0.62);
        ctx.strokeStyle = '#f2c230';
        ctx.lineWidth = 6;
        ctx.strokeRect(x - 18, h * 0.08, 36, h * 0.62);
        ctx.fillStyle = '#d9dde2';
        for (let y = h * 0.1; y < h * 0.68; y += 46) ctx.fillRect(x - 22, y, 44, 6);
      }
      // líneas amarillas de borde y aparcamiento
      ctx.strokeStyle = '#f2c230';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.075);
      ctx.lineTo(w, h * 0.075);
      ctx.stroke();
      ctx.setLineDash([40, 26]);
      ctx.strokeStyle = '#e6e2d2';
      ctx.lineWidth = 7;
      for (const y of [h * 0.34, h * 0.46, h * 0.58]) {
        ctx.beginPath();
        ctx.moveTo(w * 0.62, y);
        ctx.lineTo(w * 0.96, y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      // número de cubierta
      ctx.fillStyle = '#e9e9e2';
      ctx.font = 'bold 190px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('07', w * 0.82, h * 0.9);
      ctx.font = 'bold 54px sans-serif';
      ctx.fillStyle = '#f2c230';
      ctx.fillText('MACH ONE', w * 0.5, h * 0.96);
    }),
  );
}

/** Emblema redondo para alas y colas. */
export function roundelTexture(kind = 'ny') {
  return cached(`roundel-${kind}`, () =>
    canvasTex(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const c = w / 2;
      if (kind === 'ny') {
        ctx.fillStyle = '#2f5d9e';
        ctx.beginPath();
        ctx.arc(c, c, 60, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2f4f6';
        star(ctx, c, c, 42, 18, 5);
        ctx.fill();
        ctx.fillStyle = '#e2b33c';
        ctx.beginPath();
        ctx.arc(c, c, 14, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'jp') {
        ctx.fillStyle = '#f4f4f0';
        ctx.beginPath();
        ctx.arc(c, c, 60, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cc2b2b';
        ctx.beginPath();
        ctx.arc(c, c, 36, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'ru') {
        ctx.fillStyle = '#c0392b';
        ctx.beginPath();
        ctx.arc(c, c, 60, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f0c040';
        star(ctx, c, c, 46, 19, 5);
        ctx.fill();
      } else if (kind === 'fr') {
        ctx.fillStyle = '#2b4f9e';
        ctx.beginPath();
        ctx.arc(c, c, 60, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f0f2f5';
        ctx.beginPath();
        ctx.arc(c, c, 40, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cc2b2b';
        ctx.beginPath();
        ctx.arc(c, c, 20, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'mx') {
        ctx.fillStyle = '#12161b';
        ctx.beginPath();
        ctx.arc(c, c, 60, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#56d6a0';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(c, c, 48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#56d6a0';
        star(ctx, c, c, 34, 14, 4);
        ctx.fill();
      }
    }),
  );
}

function star(ctx, cx, cy, outer, inner, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
