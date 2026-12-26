// Mundo Harpia Voronoi 513: heightmap real 513x513 servido como bytes 0..255.
// El centro 257x257 es el terreno original; el resto es la ampliacion (2x lado,
// 4x superficie). La altura maxima pasa de 22 a 44 unidades de heightmap: las
// mismas formas, el doble de altas (pico maximo 44*8 = 352 m).
import * as THREE from 'three';
import { createSky } from './sky.js';
import { createOcean } from './ocean.js';

export const HARPIA_SIZE = 513;
export const HARPIA_X0 = -100;
export const HARPIA_X1 = 100;
export const HARPIA_Z0 = -100;
export const HARPIA_Z1 = 100;
export const HARPIA_MAX_Y = 44;
// Escala de la altura original del heightmap (0..22) para mantener proporciones
// de colores y roca al estirar en vertical.
const VERT = HARPIA_MAX_Y / 22;
// Escala visual del mundo: el heightmap cubre 200x200 unidades de juego, pero
// la escena MachOne trabaja en metros (×8) para aviones, bots y puertas.
export const SCALE = 8;
export const HARPIA_URL = '/worlds/harpia-terrain-voronoi-513.bin';

let bytesCache = null;
let loadPromise = null;

export function getHarpiaBytes() {
  return bytesCache;
}

export async function loadHarpiaBytes() {
  if (bytesCache) return bytesCache;
  if (!loadPromise) {
    loadPromise = fetch(HARPIA_URL).then(async (r) => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const ab = await r.arrayBuffer();
      const u8 = new Uint8Array(ab);
      if (u8.length !== HARPIA_SIZE * HARPIA_SIZE) throw new Error('tamano inesperado ' + u8.length);
      bytesCache = u8;
      return u8;
    }).catch((e) => { loadPromise = null; throw e; });
  }
  return loadPromise;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) { return t * t * (3 - 2 * t); }

function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

function fbm(x, z) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < 3; i++) { v += valueNoise(x * f, z * f) * amp; amp *= 0.5; f *= 2; }
  return v;
}

function makeHeightSampler(bytes) {
  const N = HARPIA_SIZE;
  const real = new Float32Array(N * N);
  for (let i = 0; i < real.length; i++) real[i] = (bytes[i] / 255) * HARPIA_MAX_Y;
  const at = (ix, iz) => real[iz * N + ix];
  // Altura real (metros, 0..44) en coordenadas del heightmap: x,z en [-100,100].
  function heightReal(x, z) {
    const fx = ((x - HARPIA_X0) / (HARPIA_X1 - HARPIA_X0)) * (N - 1);
    const fz = ((z - HARPIA_Z0) / (HARPIA_Z1 - HARPIA_Z0)) * (N - 1);
    const cx = Math.max(0, Math.min(N - 1, fx));
    const cz = Math.max(0, Math.min(N - 1, fz));
    const ix = Math.min(N - 2, Math.floor(cx));
    const iz = Math.min(N - 2, Math.floor(cz));
    const tx = cx - ix, tz = cz - iz;
    const h00 = at(ix, iz), h10 = at(ix + 1, iz), h01 = at(ix, iz + 1), h11 = at(ix + 1, iz + 1);
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }
  return { real, heightReal };
}

export function createHarpia(q, bytes) {
  const tier = q.tier || 'alta';
  const scene = new THREE.Scene();
  const fog = 0xc9d9e6;
  scene.fog = new THREE.Fog(fog, 2600, 9000);
  const sunDir = new THREE.Vector3(-0.5, 0.8, 0.3).normalize();
  const sky = createSky({
    top: 0x8fb8de,
    horizon: 0xf3e3c8,
    bottom: 0xc9d9e6,
    sunColor: 0xfff0d8,
    sunDir,
    sunSize: 1.0,
    sunGlow: 0.45,
  });
  scene.add(sky.group);
  const sun = new THREE.DirectionalLight(0xd9c7a8, 1.05);
  sun.position.copy(sunDir).multiplyScalar(600);
  scene.add(sun);
  scene.add(sun.target);
  scene.add(new THREE.AmbientLight(0x8899aa, 0.55));
  const ocean = createOcean({
    size: 14000,
    seg: 48,
    y: -2,
    deep: 0x0e3558,
    shallow: 0x2b5a7a,
    sky: 0x8fb8de,
    sunDir,
    wave: 1.0,
  });
  scene.add(ocean.mesh);

  const N = HARPIA_SIZE;
  const seg = Math.min(256, Math.max(32, q.terrainSeg || 140));
  const sampler = bytes ? makeHeightSampler(bytes) : null;
  const worldSize = (HARPIA_X1 - HARPIA_X0) * SCALE;

  const geo = new THREE.PlaneGeometry(worldSize, worldSize, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const rnd = mulberry(257);
  const noiseSeed = rnd() * 1000;
  const cols = new Float32Array(pos.count * 3);
  const heights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    // posición en escena -> coordenadas del heightmap [-100,100]
    const hx = pos.getX(i) / SCALE;
    const hz = pos.getZ(i) / SCALE;
    const h = sampler ? sampler.heightReal(hx, hz) : 0;
    pos.setY(i, h * SCALE);
    heights[i] = h;
  }
  // Pendiente aproximada por diferencias locales sobre el propio grid
  const row = seg + 1;
  const step = worldSize / seg;
  for (let i = 0; i < pos.count; i++) {
    const ix = i % row, iz = Math.floor(i / row);
    const h = heights[i];
    const hN = heights[Math.min(pos.count - 1, iz * row + Math.min(row - 1, ix + 1))];
    const hW = heights[Math.min(pos.count - 1, iz * row + Math.max(0, ix - 1))];
    const hS = heights[Math.max(0, Math.min(pos.count - 1, (iz + 1) * row + ix))];
    const hZ = heights[Math.max(0, Math.min(pos.count - 1, (iz - 1) * row + ix))];
    const slope = (Math.abs(hN - hW) + Math.abs(hS - hZ)) * SCALE / (2 * step);
    const hx = pos.getX(i) / SCALE, hz = pos.getZ(i) / SCALE;
    const n = fbm(hx * 0.09 + noiseSeed, hz * 0.09 + noiseSeed);
    let r, g, b;
    if (h < 1.2 * VERT) { r = 0.72; g = 0.68; b = 0.52; } // arena/agua
    else if (slope > 0.75 * VERT) { r = 0.44; g = 0.42; b = 0.40; } // roca
    else if (h > 13.5 * VERT) { const t = Math.min(1, (h - 13.5 * VERT) / (4 * VERT)); r = 0.70 + t * 0.28; g = 0.74 + t * 0.24; b = 0.80 + t * 0.20; } // nieve
    else { const t = (h - 1.2 * VERT) / (12 * VERT); r = 0.24 + t * 0.22; g = 0.52 - t * 0.20; b = 0.22 + t * 0.08; } // verde
    const v = 0.88 + n * 0.24;
    cols[i * 3] = Math.min(1, r * v);
    cols[i * 3 + 1] = Math.min(1, g * v);
    cols[i * 3 + 2] = Math.min(1, b * v);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.02 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'harpia-terrain';
  scene.add(mesh);

  function groundY(x, z) {
    if (!sampler) return 0;
    return sampler.heightReal(x / SCALE, z / SCALE) * SCALE;
  }

  return {
    key: 'harpia',
    baseKey: 'harpia',
    name: 'Harpia',
    subtitle: 'Isla 513×513',
    scene,
    night: false,
    waterY: -2,
    groundY,
    getHeight: (x, z) => groundY(x, z),
    // Punto de salida en el aire sobre la isla (yaw 0 = hacia -Z).
    // 640 m: por encima del pico maximo (352 m) con margen.
    spawn: { x: 0, y: 640, z: 380, yaw: 0 },
    carrier: null,
    carrierObj: null,
    sun,
    sky,
    exposure: 1.0,
    bloom: { strength: 0.22, radius: 0.48, threshold: 0.9 },
    // El terreno no proyecta sombra (malla grande y sombra direccional sin configurar).
    shadows: false,
    // Limites de sala: el terreno nuevo cubre x,z en [-800, 800] m (con margen para las puertas de carrera).
    bounds: { x: 900, zMin: -900, zMax: 900 },
    update(dt, t, camera) {
      sky.group.position.copy(camera.position);
      ocean.update(t, null);
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
      ocean.mesh.geometry.dispose();
      ocean.mesh.material.dispose();
    },
  };
}
