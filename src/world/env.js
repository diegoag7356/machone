// Mapa de entorno (equirectangular) generado a partir de los colores del cielo de cada escenario.
// Da reflejos de cielo y sol al cristal de la cabina, al fuselaje y a los modelos remotos.
import * as THREE from 'three';

const cache = new WeakMap();

/** Crea (o reutiliza) una textura equirect para scene.environment a partir del material del cielo. */
export function getSkyEnv(sky) {
  if (!sky || !sky.material || !sky.material.uniforms) return null;
  if (cache.has(sky)) return cache.get(sky);
  const u = sky.material.uniforms;
  const top = u.topColor ? u.topColor.value : new THREE.Color(0x2b62ba);
  const horizon = u.horizonColor ? u.horizonColor.value : new THREE.Color(0xf3c896);
  const bottom = u.bottomColor ? u.bottomColor.value : new THREE.Color(0x9fb6c9);
  const sunColor = u.sunColor ? u.sunColor.value : new THREE.Color(0xfff0d8);
  const sunDir = (u.sunDir ? u.sunDir.value : new THREE.Vector3(0.3, 0.5, -0.8)).clone().normalize();
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  // degradado vertical: arriba (cenit) -> horizonte -> suelo
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `#${top.getHexString()}`);
  grad.addColorStop(0.36, `#${top.clone().lerp(horizon, 0.55).getHexString()}`);
  grad.addColorStop(0.5, `#${horizon.getHexString()}`);
  grad.addColorStop(0.62, `#${horizon.clone().lerp(bottom, 0.65).getHexString()}`);
  grad.addColorStop(1, `#${bottom.getHexString()}`);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // banda cálida en el horizonte
  const band = g.createLinearGradient(0, h * 0.4, 0, h * 0.62);
  band.addColorStop(0, 'rgba(255,255,255,0)');
  band.addColorStop(0.5, `rgba(255,240,220,0.22)`);
  band.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = band;
  g.fillRect(0, 0, w, h);
  // sol: u = atan2(z, x)/2π + 0.5 ; v = asin(y)/π + 0.5 (v=1 arriba)
  const uu = Math.atan2(sunDir.z, sunDir.x) / (Math.PI * 2) + 0.5;
  const vv = Math.asin(Math.max(-1, Math.min(1, sunDir.y))) / Math.PI + 0.5;
  const sx = uu * w;
  const sy = (1 - vv) * h;
  const sc = `#${sunColor.getHexString()}`;
  // halo ancho + disco
  for (const rad of [70, 34, 16]) {
    const rg = g.createRadialGradient(sx, sy, 0, sx, sy, rad);
    rg.addColorStop(0, `rgba(255,250,235,${rad > 50 ? 0.4 : 0.95})`);
    rg.addColorStop(1, 'rgba(255,250,235,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(sx, sy, rad, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = sc;
  g.globalAlpha = 0.85;
  g.beginPath();
  g.arc(sx, sy, 9, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(sky, tex);
  return tex;
}
