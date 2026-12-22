// Capas de nubes con sprites (livianas en móvil).
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';
import { cloudTexture } from './textures.js';

/**
 * @param {object} o
 * @param {number} o.count número de sprites
 * @param {number} o.radius radio de dispersión
 * @param {number} o.minY altura mínima
 * @param {number} o.maxY altura máxima
 * @param {number} o.scale tamaño base
 * @param {number} o.color tinte
 * @param {number} o.opacity
 * @param {number} o.seed
 * @param {number} o.wind velocidad de deriva (m/s)
 * @param {number} o.flatten achatamiento vertical (0..1)
 */
export function createClouds({ count = 60, radius = 5000, minY = 900, maxY = 1800, scale = 520, color = 0xffffff, opacity = 0.9, seed = 1, wind = 8, flatten = 0.55, center = new THREE.Vector3(0, 0, 0) } = {}) {
  const rnd = mulberry32(seed);
  const group = new THREE.Group();
  const mats = [0, 1, 2].map(
    (v) =>
      new THREE.SpriteMaterial({
        map: cloudTexture(v),
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        fog: true,
      }),
  );
  const items = [];
  for (let i = 0; i < count; i++) {
    const m = mats[i % mats.length];
    const s = new THREE.Sprite(m);
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * radius;
    const base = new THREE.Vector3(center.x + Math.cos(a) * r, minY + rnd() * (maxY - minY), center.z + Math.sin(a) * r);
    const sc = scale * (0.55 + rnd() * 0.95);
    s.scale.set(sc * 1.5, sc * flatten, 1);
    s.position.copy(base);
    s.userData = { base, drift: wind * (0.6 + rnd() * 0.8), phase: rnd() * Math.PI * 2 };
    group.add(s);
    items.push(s);
  }
  return {
    group,
    items,
    update(time) {
      for (const s of items) {
        const u = s.userData;
        // deriva en bucle dentro de la zona
        const span = radius * 2;
        let x = u.base.x + time * u.drift;
        x = center.x + ((((x - center.x + radius) % span) + span) % span) - radius;
        s.position.x = x;
        s.position.y = u.base.y + Math.sin(time * 0.12 + u.phase) * 12;
      }
    },
  };
}
