// Escenario Japón: Monte Fuji, bahía, Tokio con Tokyo Tower y portaviones al atardecer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeNoise2D, fbm, mulberry32, smoothstep, clamp } from '../core/rng.js';
import { createSky } from './sky.js';
import { createOcean } from './ocean.js';
import { createClouds } from './clouds.js';
import { buildTerrain } from './terrain.js';
import { createBuildingField } from './buildings.js';
import { buildCarrier } from './carrier.js';
import { createForest } from './foliage.js';
import { fractalTree, fractalPaths } from './fractal.js';

const SUNSET = {
  top: 0x2b62ba,
  horizon: 0xf3c896,
  bottom: 0xb9a58f,
  sunColor: 0xffd9a0,
  fog: 0xe0c5a6,
  fogDensity: 0.000048,
  sunDir: new THREE.Vector3(-0.62, 0.22, -0.75),
  sunIntensity: 2.1,
  hemiSky: 0xbcd3ff,
  hemiGround: 0x6a5a44,
  hemiIntensity: 0.72,
  exposure: 0.92,
};

export function createJapan(q = {}) {
  const terrainSeg = q.terrainSeg || 140;
  const cityScale = q.cityScale ?? 1;
  const cloudCount = Math.round((q.cloudCount ?? 64) * cloudScaleOf(q));
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(SUNSET.fog, SUNSET.fogDensity);

  const noise = makeNoise2D(1337);
  const noise2 = makeNoise2D(7331);
  const FUJI = { x: -900, z: -1750, r: 1550, h: 1320 };
  const TOKYO = { x: 1150, z: 60, r: 760, h: 24 };
  const coastZ = (x) => 560 + 130 * Math.sin(x * 0.0011) + 55 * Math.sin(x * 0.0031 + 1);

  function heightAt(x, z) {
    // Fuji
    const fd = Math.hypot(x - FUJI.x, z - FUJI.z);
    let hFuji = -1e9;
    if (fd < FUJI.r) {
      const t = 1 - fd / FUJI.r;
      hFuji = FUJI.h * Math.pow(t, 1.75) + fbm(noise, x * 0.004, z * 0.004, 3) * 40 * (1 - t * 0.6);
      // cráter
      if (fd < 70) hFuji -= (70 - fd) * 1.8;
    }
    const cz = coastZ(x);
    if (z > cz) {
      const d = smoothstep(cz, cz + 320, z);
      return -d * 46 - 1;
    }
    const inland = smoothstep(cz, cz - 360, z);
    let h = inland * (14 + 34 * (fbm(noise, x * 0.0012, z * 0.0012, 4) * 0.5 + 0.5) + 26 * (fbm(noise2, x * 0.0045, z * 0.0045, 3) * 0.5 + 0.5));
    // llanura de Tokio
    const td = Math.hypot(x - TOKYO.x, z - TOKYO.z);
    const tw = smoothstep(TOKYO.r + 380, TOKYO.r - 200, td);
    h = h * (1 - tw) + TOKYO.h * tw;
    // montañas del norte
    const north = smoothstep(-900, -2600, z);
    h += north * (320 * Math.abs(fbm(noise, x * 0.0009 + 4, z * 0.0009, 4)) + 60);
    if (hFuji > h) h = hFuji;
    return h;
  }

  function colorAt(h, x, z, slope) {
    if (h < 1.2) return [0.72, 0.66, 0.52]; // arena
    // nieve en la cima del Fuji
    if (h > 760) return [0.93, 0.95, 0.98];
    if (h > 560) {
      const t = smoothstep(560, 760, h);
      return [0.36 + t * 0.2, 0.4 + t * 0.22, 0.42 + t * 0.25];
    }
    const n = fbm(noise2, x * 0.006 + 9, z * 0.006, 2) * 0.5 + 0.5;
    let r = 0.2 + n * 0.14;
    let g = 0.38 + n * 0.16;
    let b = 0.15 + n * 0.06;
    // parches de cultivo
    const field = fbm(noise, x * 0.009, z * 0.009 + 3, 2);
    if (field > 0.2) {
      r = 0.4 + n * 0.1;
      g = 0.48 + n * 0.08;
      b = 0.2;
    }
    // ciudad: asfalto
    const td = Math.hypot(x - TOKYO.x, z - TOKYO.z);
    if (td < TOKYO.r + 60 && h < 60) return [0.32, 0.33, 0.35];
    if (h > 220) {
      const t = smoothstep(220, 520, h);
      r = r * (1 - t) + 0.34 * t;
      g = g * (1 - t) + 0.31 * t;
      b = b * (1 - t) + 0.27 * t;
    }
    // roca en pendientes fuertes
    if (slope > 0.55) {
      const t = smoothstep(0.55, 0.95, slope);
      r = r * (1 - t) + 0.42 * t;
      g = g * (1 - t) + 0.39 * t;
      b = b * (1 - t) + 0.35 * t;
    }
    return [r, g, b];
  }

  // El terreno está centrado en (300,-700): las funciones trabajan en coordenadas del mundo.
  const terrain = buildTerrain({ size: 9600, seg: terrainSeg, heightAt: (x, z) => heightAt(x - 300, z + 700), colorAt: (h, x, z, s) => colorAt(h, x - 300, z + 700, s) });
  terrain.position.set(300, 0, -700);
  terrain.frustumCulled = false;
  scene.add(terrain);

  const worldHeight = (x, z) => heightAt(x - 300, z + 700);

  // Bosque instanciado alrededor de Tokio y las faldas del Fuji (evita ciudad, mar y cima nevada)
  const forestCount = Math.round(170 * (q.foliage ?? 1) * (q.cityScale ?? 1) + 20);
  const forest = createForest({
    count: forestCount,
    radius: 2600,
    center: [200, -500],
    heightAt: (x, z) => worldHeight(x, z),
    avoid: (x, z) => {
      const h = worldHeight(x, z);
      if (h < 3 || h > 740) return true;
      if (Math.hypot(x - TOKYO.x, z - TOKYO.z) < TOKYO.r + 40) return true;
      if (Math.hypot(x - FUJI.x, z - FUJI.z) > 1150) return true;
      return false;
    },
    height: 1.5,
    seed: 41,
    wind: 1.0,
    shadows: !!q.shadows,
    color: 0x4a8a46,
    shrubColor: 0x5c9a4e,
  });
  scene.add(forest.group);

  // Afluentes fractales: ríos finos que bajan hacia la bahía (una sola malla de cintas)
  const riverPaths = [];
  for (let k = 0; k < 5; k++) {
    const startX = -1500 + k * 760 + (k % 2) * 120;
    const startZ = -900 - (k % 3) * 260;
    const tree = fractalTree({ x0: startX, y0: startZ, angle: Math.PI / 2, length: 140, profundidad: 6, abrir: 0.42, probRama: 0.55, seed: 900 + k * 17, jitter: 0.35, caida: 0.86 });
    for (const path of fractalPaths(tree)) riverPaths.push(path);
  }
  const river = buildRivers(riverPaths, worldHeight);
  if (river) scene.add(river);

  // Cielo
  const sunDir = SUNSET.sunDir.clone().normalize();
  const sky = createSky({ top: SUNSET.top, horizon: SUNSET.horizon, bottom: SUNSET.bottom, sunColor: SUNSET.sunColor, sunDir, sunSize: 1.0, sunGlow: 0.45 });
  scene.add(sky.group);

  // Luces
  const hemi = new THREE.HemisphereLight(SUNSET.hemiSky, SUNSET.hemiGround, SUNSET.hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b8, SUNSET.sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 1400;
  sun.shadow.camera.left = -240;
  sun.shadow.camera.right = 240;
  sun.shadow.camera.top = 240;
  sun.shadow.camera.bottom = -240;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0x9fb6e8, 0.35);
  fill.position.set(0.5, 0.6, 0.7);
  scene.add(fill);

  // Mar
  const ocean = createOcean({ size: 32000, seg: q.oceanSeg || 80, y: 0, deep: 0x0e3558, shallow: 0x2a789e, sky: 0xd8b58e, sunDir, wave: 1.1 });
  ocean.setFog(SUNSET.fog, SUNSET.fogDensity);
  scene.add(ocean.mesh);

  // Nubes
  const clouds = createClouds({ count: cloudCount, radius: 6800, minY: 1250, maxY: 2500, scale: 640, color: 0xfff1e2, opacity: 0.92, seed: 11, wind: 7, center: new THREE.Vector3(0, 0, -600) });
  scene.add(clouds.group);
  const clouds2 = createClouds({ count: Math.round(cloudCount * 0.45), radius: 3200, minY: 700, maxY: 1150, scale: 360, color: 0xffe8d6, opacity: 0.75, seed: 23, wind: 10, center: new THREE.Vector3(900, 0, -600) });
  scene.add(clouds2.group);

  // Ciudad de Tokio
  const rnd = mulberry32(555);
  const buildings = [];
  const cell = 112;
  const half = 8;
  for (let gx = -half; gx <= half; gx++) {
    for (let gz = -half; gz <= half; gz++) {
      const bx = TOKYO.x + gx * cell;
      const bz = TOKYO.z + gz * cell;
      const d = Math.hypot(bx - TOKYO.x, bz - TOKYO.z);
      if (d > TOKYO.r) continue;
      if (worldHeight(bx, bz) < 4) continue;
      if (rnd() > cityScale && d > 220) continue;
      const core = 1 - clamp(d / TOKYO.r, 0, 1);
      const n = d < 300 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const w = 26 + rnd() * 26;
        const dd = 26 + rnd() * 26;
        let h = 18 + rnd() * 46 + core * 60 * rnd();
        if (rnd() < 0.05 + core * 0.12) h += 60 + rnd() * 110;
        const ox = (rnd() - 0.5) * (cell - 52);
        const oz = (rnd() - 0.5) * (cell - 52);
        const px = bx + ox;
        const pz = bz + oz;
        const gy = Math.max(TOKYO.h, worldHeight(px, pz));
        buildings.push({
          x: px, y: gy - 2, z: pz, w, h, d: dd,
          color: new THREE.Color().setHSL(0.58 + rnd() * 0.05, 0.06 + rnd() * 0.08, 0.42 + rnd() * 0.22).getHex(),
        });
      }
    }
  }
  const city = createBuildingField(buildings, false);
  scene.add(city);

  // Tokyo Tower (roja y blanca) — piezas fusionadas por material (3 draw calls)
  const tower = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xd9432b, roughness: 0.55, metalness: 0.3 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf0efe8, roughness: 0.55, metalness: 0.2 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x22303f, roughness: 0.2, metalness: 0.6, emissive: 0x6fa0d0, emissiveIntensity: 0.35 });
  const towerBuckets = new Map([[red, []], [white, []], [winMat, []]]);
  const addTowerGeo = (mat, geo, pos, rotY = 0) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(rotY).setPosition(pos.x, pos.y, pos.z));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') g.deleteAttribute(n);
    towerBuckets.get(mat).push(g);
  };
  const segH = [52, 46, 40, 36, 34, 34];
  let ty = 0;
  let r0 = 19;
  for (let i = 0; i < segH.length; i++) {
    const r1 = r0 * 0.72;
    addTowerGeo(i % 2 === 0 ? red : white, new THREE.CylinderGeometry(r1, r0, segH[i], 4, 1), new THREE.Vector3(0, ty + segH[i] / 2, 0), Math.PI / 4);
    // patas en el primer tramo
    if (i === 0) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        addTowerGeo(red, new THREE.BoxGeometry(3.2, 6, 3.2), new THREE.Vector3(sx * r0 * 0.62, 3, sz * r0 * 0.62));
      }
    }
    ty += segH[i];
    r0 = r1;
  }
  // mirador
  addTowerGeo(white, new THREE.CylinderGeometry(r0 * 2.2, r0 * 2.0, 14, 8), new THREE.Vector3(0, 108, 0));
  addTowerGeo(winMat, new THREE.CylinderGeometry(r0 * 2.25, r0 * 2.25, 5, 8), new THREE.Vector3(0, 108, 0));
  addTowerGeo(red, new THREE.CylinderGeometry(r0 * 1.5, r0 * 1.5, 9, 8), new THREE.Vector3(0, 186, 0));
  addTowerGeo(white, new THREE.CylinderGeometry(0.6, 1.8, 50, 6), new THREE.Vector3(0, ty + 20, 0));
  for (const [mat, geos] of towerBuckets) {
    if (!geos.length) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (merged) {
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = true;
      tower.add(m);
    }
  }
  tower.position.set(TOKYO.x - 360, TOKYO.h, TOKYO.z + 90);
  tower.scale.setScalar(1.0);
  scene.add(tower);

  // Portaviones
  const carrier = buildCarrier();
  const CARRIER = { x: 60, z: 1320, yaw: 0.05 };
  carrier.group.position.set(CARRIER.x, carrier.waterlineY, CARRIER.z);
  carrier.group.rotation.y = CARRIER.yaw;
  scene.add(carrier.group);

  const state = {
    key: 'japon',
    name: 'Japón',
    subtitle: 'Monte Fuji · Tokio',
    scene,
    night: false,
    waterY: 0,
    heightAt: worldHeight,
    groundY: (x, z) => Math.max(worldHeight(x, z), 0),
    spawn: { x: 0, y: 1100, z: 760, yaw: 0 },
    carrier: { ...CARRIER, deckY: carrier.waterlineY + 0.12 },
    carrierObj: carrier,
    sun,
    hemi,
    sky,
    fogDensity: SUNSET.fogDensity,
    exposure: SUNSET.exposure,
    bloom: { strength: 0.24, radius: 0.5, threshold: 0.9 },
    hydrate: 0,
    bounds: { x: 3600, zMin: -4200, zMax: 2000 },
  };

  state.update = (dt, time, camera, focus) => {
    sky.group.position.copy(camera.position);
    ocean.update(time, focus);
    clouds.update(time);
    clouds2.update(time);
    forest.update(time);
    if (ocean.setHydrate) ocean.setHydrate(state.hydrate || 0);
    carrier.update(dt, time);
    if (focus) {
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 620);
    }
  };

  return state;
}

function cloudScaleOf(q) {
  // cloudCount ya viene escalado por calidad; este factor queda en 1
  return 1;
}

/** Cintas de río a partir de las polilíneas fractales; se hunden en el terreno y se ocultan bajo el mar. */
function buildRivers(paths, heightAt) {
  const pos = [];
  const idx = [];
  let base = 0;
  for (const path of paths) {
    const pts = [];
    for (const seg of path) { pts.push([seg.x0, seg.y0]); pts.push([seg.x1, seg.y1]); }
    if (pts.length < 2) continue;
    let ok = false;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next[0] - prev[0];
      const dz = next[1] - prev[1];
      const l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l;
      const nz = dx / l;
      const w = 7 * (1 - i / pts.length * 0.6) * (path[0] ? path[0].ancho : 1) + 3;
      const h = heightAt(x, z);
      if (h < 1.5) { ok = false; break; }
      pos.push(x + nx * w, h + 0.8, z + nz * w, x - nx * w, h + 0.8, z - nz * w);
      if (i > 0) {
        const a = base + (i - 1) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      ok = true;
    }
    if (!ok) { pos.length = Math.min(pos.length, base * 3); }
    base = pos.length / 3;
  }
  if (!idx.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x3f7fa6, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  return mesh;
}
