// Escenario Cañón Rojo: mesetas de roca estratificada, río en el fondo y cielo despejado.
import * as THREE from 'three';
import { makeNoise2D, fbm, smoothstep, clamp } from '../core/rng.js';
import { createSky } from './sky.js';
import { createOcean } from './ocean.js';
import { createClouds } from './clouds.js';
import { buildTerrain } from './terrain.js';

export const canyonCenter = (z) => 250 * Math.sin(z * 0.0016) + 110 * Math.sin(z * 0.0042 + 0.8);

export function createCanyon(q = {}) {
  const terrainSeg = q.terrainSeg || 140;
  const cloudCount = Math.round((q.cloudCount ?? 34) * 0.6);
  const scene = new THREE.Scene();
  const fogColor = 0xe8cba6;
  const fogDensity = 0.000052;
  scene.fog = new THREE.FogExp2(fogColor, fogDensity);
  const noise = makeNoise2D(4411);
  const noise2 = makeNoise2D(9123);

  const RIVER_Y = 30;

  function heightAt(x, z) {
    const xc = canyonCenter(z);
    const wob = 34 * Math.sin(z * 0.006 + 1.3);
    const d = Math.abs(x - xc + wob);
    const halfW = 195 + 36 * Math.sin(z * 0.0031 + 2);
    const wall = 235 + 70 * Math.sin(z * 0.0023 + 0.5) + 50 * fbm(noise, x * 0.003, z * 0.003, 2);
    const plateau = 480 + 90 * fbm(noise, x * 0.0017, z * 0.0017, 4) + 140 * Math.max(0, fbm(noise2, x * 0.0009, z * 0.0009, 3));
    let t = smoothstep(halfW, halfW + wall, d);
    // terrazas escalonadas
    t = clamp(t + 0.08 * Math.sin(d * 0.045) * t * (1 - t) * 4, 0, 1);
    const h = 22 + (plateau - 22) * t + fbm(noise2, x * 0.012, z * 0.012, 3) * 18 * clamp(t * 2, 0, 1);
    return h;
  }

  function colorAt(h, x, z, slope) {
    if (h < 56) return [0.3, 0.18, 0.12];
    const band = 0.5 + 0.5 * Math.sin(h * 0.05 + x * 0.0025 + z * 0.001);
    const top = smoothstep(410, 520, h);
    let r = 0.62 + band * 0.17;
    let g = 0.29 + band * 0.14;
    let b = 0.16 + band * 0.08;
    r = r * (1 - top) + 0.8 * top;
    g = g * (1 - top) + 0.56 * top;
    b = b * (1 - top) + 0.34 * top;
    if (slope > 0.6) {
      const t = smoothstep(0.6, 1, slope);
      r *= 1 - t * 0.22;
      g *= 1 - t * 0.22;
      b *= 1 - t * 0.18;
    }
    return [r, g, b];
  }

  const terrain = buildTerrain({ size: 9800, seg: terrainSeg, heightAt, colorAt });
  terrain.frustumCulled = false;
  scene.add(terrain);

  const sunDir = new THREE.Vector3(0.32, 0.62, 0.46).normalize();
  const sky = createSky({ top: 0x2463c8, horizon: 0xf2d6b0, bottom: 0xd8b088, sunColor: 0xfff0d0, sunDir, sunSize: 1.0, sunGlow: 0.4 });
  scene.add(sky.group);
  const hemi = new THREE.HemisphereLight(0xd4e2ff, 0xb45a36, 0.78);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe8c4, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 1500;
  sun.shadow.camera.left = -260;
  sun.shadow.camera.right = 260;
  sun.shadow.camera.top = 260;
  sun.shadow.camera.bottom = -260;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);

  const ocean = createOcean({ size: 10000, seg: q.oceanSeg || 64, y: RIVER_Y, deep: 0x1f5a52, shallow: 0x3f907c, sky: 0xd9c4a2, sunDir, wave: 0.3 });
  ocean.setFog(fogColor, fogDensity);
  scene.add(ocean.mesh);
  // segunda lámina de agua para el horizonte lejano
  const farWater = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshBasicMaterial({ color: 0xb07a4c }));
  farWater.rotation.x = -Math.PI / 2;
  farWater.position.y = -6;
  scene.add(farWater);

  const clouds = createClouds({ count: cloudCount, radius: 7500, minY: 1900, maxY: 2900, scale: 520, color: 0xfff4e6, opacity: 0.85, seed: 31, wind: 6 });
  scene.add(clouds.group);

  const spawnZ = 2450;
  const state = {
    key: 'canon',
    name: 'Cañón Rojo',
    subtitle: 'Carrera entre paredes de roca',
    scene,
    night: false,
    waterY: RIVER_Y,
    heightAt,
    groundY: (x, z) => Math.max(heightAt(x, z), RIVER_Y),
    spawn: { x: canyonCenter(spawnZ), y: 210, z: spawnZ, yaw: 0 },
    carrier: null,
    sun,
    hemi,
    sky,
    fogDensity,
    exposure: 0.95,
    bloom: { strength: 0.24, radius: 0.48, threshold: 0.9 },
    bounds: { x: 3800, zMin: -3800, zMax: 3800 },
  };

  state.update = (dt, time, camera, focus) => {
    sky.group.position.copy(camera.position);
    ocean.update(time, focus);
    clouds.update(time);
    if (focus) {
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 620);
    }
  };
  return state;
}
