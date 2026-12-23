// Escenario Nueva York: Manhattan, One WTC, puentes colgantes, ríos y costa. Día o noche.
import * as THREE from 'three';
import { makeNoise2D, fbm, mulberry32, smoothstep, clamp } from '../core/rng.js';
import { createSky } from './sky.js';
import { createOcean } from './ocean.js';
import { createClouds } from './clouds.js';
import { buildTerrain } from './terrain.js';
import { createBuildingField } from './buildings.js';
import { buildCarrier } from './carrier.js';
import { glowTexture } from './textures.js';

const PALETTE = {
  day: {
    top: 0x2759b5,
    horizon: 0xc2d8ef,
    bottom: 0xa8bccf,
    sunColor: 0xfff3dc,
    fog: 0xc2d6ea,
    fogDensity: 0.00005,
    sunDir: new THREE.Vector3(0.45, 0.52, 0.72),
    sunIntensity: 2.2,
    hemiSky: 0xc4dcff,
    hemiGround: 0x5e6872,
    hemiIntensity: 0.8,
    exposure: 0.94,
    ocean: { deep: 0x0e2c4a, shallow: 0x2c628a, sky: 0xbcd3ea },
    cloudColor: 0xffffff,
    cloudOpacity: 0.9,
  },
  night: {
    top: 0x040915,
    horizon: 0x16273f,
    bottom: 0x0a1322,
    sunColor: 0xa9c2ff,
    fog: 0x0d1930,
    fogDensity: 0.00006,
    sunDir: new THREE.Vector3(-0.35, 0.5, -0.6),
    sunIntensity: 0.55,
    hemiSky: 0x2b3f6b,
    hemiGround: 0x0b1018,
    hemiIntensity: 0.5,
    exposure: 1.08,
    ocean: { deep: 0x050b16, shallow: 0x0f2036, sky: 0x1a2c48 },
    cloudColor: 0x38496a,
    cloudOpacity: 0.55,
  },
};

function makeBridge({ x1, x2, z, deckY, towerH, color, night }) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.2 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.9 });
  const span = x2 - x1;
  const cx = (x1 + x2) / 2;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 3.4, 26), deckMat);
  deck.position.set(cx, deckY - 1.7, z);
  g.add(deck);
  // rampas
  const ramp = (x, dir) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(160, 3.2, 24), deckMat);
    r.position.set(x + dir * 78, deckY - 8, z);
    r.rotation.z = dir * 0.05;
    g.add(r);
  };
  ramp(x1, -1);
  ramp(x2, 1);
  const towerXs = [x1 + span * 0.2, x2 - span * 0.2];
  const lightPts = [];
  for (const tx of towerXs) {
    for (const dz of [-11, 11]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(7, towerH, 5), mat);
      col.position.set(tx, deckY + towerH / 2 - 6, z + dz);
      g.add(col);
    }
    for (const fy of [0.42, 0.78, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 30), mat);
      beam.position.set(tx, deckY - 6 + towerH * fy, z);
      g.add(beam);
    }
    lightPts.push([tx, deckY + towerH + 2, z, 1]);
  }
  // cables principales (parábolas por tramo)
  const cableMat = new THREE.MeshStandardMaterial({ color: night ? 0xffdca0 : 0x2c3138, roughness: 0.6, metalness: 0.4, emissive: night ? 0x8a6a30 : 0x000000, emissiveIntensity: night ? 0.8 : 0 });
  const topY = deckY - 6 + towerH;
  const anchors = [
    new THREE.Vector3(x1, deckY + 1, z),
    new THREE.Vector3(towerXs[0], topY, z),
    new THREE.Vector3(cx, deckY + 14, z),
    new THREE.Vector3(towerXs[1], topY, z),
    new THREE.Vector3(x2, deckY + 1, z),
  ];
  for (const dz of [-10, 10]) {
    const curve = new THREE.CatmullRomCurve3(anchors.map((a) => new THREE.Vector3(a.x, a.y, a.z + dz * 0.35)));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.9, 5, false), cableMat);
    g.add(tube);
    // tirantes verticales
    const nSus = 16;
    for (let i = 1; i < nSus; i++) {
      const p = curve.getPoint(i / nSus);
      if (p.y > deckY + 3) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, p.y - deckY, 4), cableMat);
        s.position.set(p.x, (p.y + deckY) / 2, z + dz * 0.5);
        g.add(s);
      }
      if (night && i % 2 === 0) lightPts.push([p.x, p.y + 2.5, z + dz * 0.5, 0.8]);
    }
  }
  // luces de calzada
  if (night) {
    for (let x = x1 + 40; x < x2; x += 70) {
      lightPts.push([x, deckY + 10, z - 12, 0.7], [x, deckY + 10, z + 12, 0.7]);
    }
    const pos = new Float32Array(lightPts.length * 3);
    const col = new Float32Array(lightPts.length * 3);
    lightPts.forEach((p, i) => {
      pos[i * 3] = p[0];
      pos[i * 3 + 1] = p[1];
      pos[i * 3 + 2] = p[2];
      col[i * 3] = 1.0 * p[3];
      col[i * 3 + 1] = 0.78 * p[3];
      col[i * 3 + 2] = 0.45 * p[3];
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTexture(), size: 14, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    g.add(pts);
  }
  return g;
}

export function createNYC(q = {}, night = false) {
  const P = night ? PALETTE.night : PALETTE.day;
  const terrainSeg = q.terrainSeg || 140;
  const cityScale = q.cityScale ?? 1;
  const cloudCount = Math.round((q.cloudCount ?? 52) * (night ? 0.5 : 1));
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(P.fog, P.fogDensity);
  const noise = makeNoise2D(2024);
  const noise2 = makeNoise2D(909);

  const ISL_X = -1450;
  const islandW = (z) => 440 * Math.sqrt(Math.max(0.02, 1 - Math.pow(z / 3150, 2)));
  const inManhattan = (x, z) => Math.abs(z) < 3100 && Math.abs(x - ISL_X) < islandW(z);
  const park = (x, z) => x > -1660 && x < -1300 && z > -1180 && z < -160;

  function baseHeight(x, z) {
    // Manhattan
    if (inManhattan(x, z)) {
      const e = Math.abs(x - ISL_X) / islandW(z);
      return 4 + 4 * (1 - e) + 2 * fbm(noise, x * 0.004, z * 0.004, 2);
    }
    // Nueva Jersey (oeste)
    const njEdge = -2700 + 90 * Math.sin(z * 0.0021) + 60 * Math.sin(z * 0.005);
    if (x < njEdge) {
      const t = smoothstep(njEdge, njEdge - 160, x);
      return t * (5 + 9 * (fbm(noise, x * 0.002, z * 0.002, 3) * 0.5 + 0.5)) + 0.5;
    }
    // Brooklyn / Queens (este)
    const bkEdge = -220 + 80 * Math.sin(z * 0.0016 + 2) + 50 * Math.sin(z * 0.004 + 0.5);
    if (x > bkEdge) {
      const t = smoothstep(bkEdge, bkEdge + 180, x);
      return t * (5 + 10 * (fbm(noise2, x * 0.002, z * 0.002, 3) * 0.5 + 0.5)) + 0.5;
    }
    return -26;
  }

  // El terreno se centra en (0,0): sin desplazamiento
  const heightAt = baseHeight;

  function colorAt(h, x, z, slope) {
    if (h < 0.8) return [0.6, 0.58, 0.5];
    if (park(x, z)) {
      const n = fbm(noise2, x * 0.01, z * 0.01, 2) * 0.5 + 0.5;
      return [0.18 + n * 0.08, 0.36 + n * 0.12, 0.16 + n * 0.05];
    }
    if (inManhattan(x, z) || Math.abs(x - ISL_X) < 900) return [0.3, 0.31, 0.33];
    const n = fbm(noise, x * 0.004, z * 0.004, 2) * 0.5 + 0.5;
    return [0.26 + n * 0.1, 0.29 + n * 0.1, 0.24 + n * 0.07];
  }

  const terrain = buildTerrain({ size: 8600, seg: terrainSeg, heightAt, colorAt });
  terrain.frustumCulled = false;
  scene.add(terrain);

  const groundY = (x, z) => Math.max(heightAt(x, z), 0);

  // Cielo y luces
  const sunDir = P.sunDir.clone().normalize();
  const sky = createSky({ top: P.top, horizon: P.horizon, bottom: P.bottom, sunColor: P.sunColor, sunDir, sunSize: night ? 0.8 : 1.1, sunGlow: night ? 0.25 : 0.55, stars: night });
  scene.add(sky.group);
  const hemi = new THREE.HemisphereLight(P.hemiSky, P.hemiGround, P.hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(night ? 0xa9c2ff : 0xfff2da, P.sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 1600;
  sun.shadow.camera.left = -260;
  sun.shadow.camera.right = 260;
  sun.shadow.camera.top = 260;
  sun.shadow.camera.bottom = -260;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);
  if (night) {
    // resplandor cálido de la ciudad
    const cityGlow = new THREE.PointLight(0xffb066, 2.2, 5200, 1.4);
    cityGlow.position.set(-1100, 420, 600);
    scene.add(cityGlow);
  }

  const ocean = createOcean({ size: 30000, seg: q.oceanSeg || 80, y: 0, deep: P.ocean.deep, shallow: P.ocean.shallow, sky: P.ocean.sky, sunDir, wave: 0.8 });
  ocean.setFog(P.fog, P.fogDensity);
  scene.add(ocean.mesh);

  const clouds = createClouds({ count: cloudCount, radius: 7000, minY: night ? 1700 : 1300, maxY: 2600, scale: 680, color: P.cloudColor, opacity: P.cloudOpacity, seed: night ? 51 : 17, wind: 6, center: new THREE.Vector3(-800, 0, -400) });
  scene.add(clouds.group);

  // Edificios
  const rnd = mulberry32(8842);
  const buildings = [];
  const WTX = -1550;
  const WTZ = 2130;
  // Manhattan
  for (let z = -2960; z <= 2960; z += 96) {
    for (let x = -1860; x <= -1040; x += 92) {
      const w = islandW(z);
      if (Math.abs(x - ISL_X) > w - 58) continue;
      if (park(x, z) || park(x + 46, z + 46)) continue;
      if (Math.hypot(x - WTX, z - WTZ) < 150) continue;
      if (rnd() > cityScale && Math.hypot(x - ISL_X, z) > 900) continue;
      const downtown = Math.exp(-Math.pow((z - 1850) / 850, 2));
      const midtown = Math.exp(-Math.pow((z + 220) / 700, 2));
      const core = Math.max(downtown, midtown);
      let h = 26 + rnd() * 55 + core * (120 + rnd() * 230);
      if (rnd() < 0.04 + core * 0.1) h += 70 + rnd() * 90;
      h = Math.min(h, 360);
      const bw = 34 + rnd() * 26;
      const bd = 34 + rnd() * 26;
      const gy = groundY(x, z);
      buildings.push({
        x: x + (rnd() - 0.5) * 14, y: gy - 1, z: z + (rnd() - 0.5) * 14, w: bw, h, d: bd,
        color: new THREE.Color().setHSL(0.58 + rnd() * 0.06, 0.05 + rnd() * 0.1, 0.38 + rnd() * 0.3).getHex(),
        tint: rnd(),
      });
      if (rnd() < 0.5 && core < 0.45) {
        const h2 = 18 + rnd() * 40;
        buildings.push({
          x: x + 38 + (rnd() - 0.5) * 12, y: gy - 1, z: z + 40 * (rnd() < 0.5 ? 1 : -1), w: 26 + rnd() * 16, h: h2, d: 26 + rnd() * 16,
          color: new THREE.Color().setHSL(0.58, 0.08, 0.4 + rnd() * 0.25).getHex(), tint: rnd(),
        });
      }
    }
  }
  // Nueva Jersey y Brooklyn/Queens
  for (let z = -3200; z <= 3200; z += 128) {
    for (let x = -3560; x <= -2780; x += 120) {
      if (rnd() > cityScale) continue;
      const gy = groundY(x, z);
      if (gy < 2) continue;
      const cluster = Math.exp(-Math.pow((z + 900) / 500, 2)) * 0.8 + Math.exp(-Math.pow((z - 2400) / 600, 2)) * 0.5;
      buildings.push({ x: x + rnd() * 30, y: gy - 1, z: z + rnd() * 30, w: 30 + rnd() * 30, h: 14 + rnd() * 38 + cluster * (50 + rnd() * 110), d: 30 + rnd() * 30, color: new THREE.Color().setHSL(0.6, 0.05, 0.42 + rnd() * 0.2).getHex(), tint: rnd() });
    }
    for (let x = -120; x <= 1000; x += 128) {
      if (rnd() > cityScale) continue;
      const gy = groundY(x, z);
      if (gy < 2) continue;
      const cluster = Math.exp(-Math.pow((z - 2050) / 650, 2)) * 0.9 + Math.exp(-Math.pow((z + 600) / 500, 2)) * 0.4;
      buildings.push({ x: x + rnd() * 30, y: gy - 1, z: z + rnd() * 30, w: 30 + rnd() * 28, h: 12 + rnd() * 32 + cluster * (40 + rnd() * 120), d: 30 + rnd() * 28, color: new THREE.Color().setHSL(0.58, 0.06, 0.4 + rnd() * 0.22).getHex(), tint: rnd() });
    }
  }
  const city = createBuildingField(buildings, night);
  scene.add(city);

  // One WTC
  const wtc = new THREE.Group();
  const wtcMat = new THREE.MeshStandardMaterial({ color: 0x9db8d2, metalness: 0.85, roughness: 0.16, emissive: night ? 0x2a5c9e : 0x000000, emissiveIntensity: night ? 0.9 : 0 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(21, 33, 330, 4, 1), wtcMat);
  shaft.rotation.y = Math.PI / 4;
  shaft.position.y = 165;
  wtc.add(shaft);
  const podium = new THREE.Mesh(new THREE.BoxGeometry(56, 14, 56), new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.6, metalness: 0.4 }));
  podium.position.y = 4;
  wtc.add(podium);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.6, 104, 8), new THREE.MeshStandardMaterial({ color: 0xd7dde3, metalness: 0.8, roughness: 0.3, emissive: night ? 0x5588cc : 0x000000, emissiveIntensity: night ? 0.7 : 0 }));
  spire.position.y = 330 + 52;
  wtc.add(spire);
  const wtcLight = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), new THREE.MeshBasicMaterial({ color: night ? 0xbfe0ff : 0xffffff }));
  wtcLight.position.y = 330 + 104;
  wtc.add(wtcLight);
  wtc.position.set(WTX, 4, WTZ);
  scene.add(wtc);

  // Puentes
  scene.add(makeBridge({ x1: -1120, x2: -240, z: 1980, deckY: 34, towerH: 88, color: night ? 0xb8a488 : 0x9a8f7a, night }));
  scene.add(makeBridge({ x1: -1030, x2: -240, z: 640, deckY: 34, towerH: 104, color: 0x6f7f92, night }));
  scene.add(makeBridge({ x1: -2680, x2: -1810, z: -1500, deckY: 76, towerH: 200, color: 0x7d8794, night }));

  // Portaviones en el Hudson
  const carrier = buildCarrier();
  const CARRIER = { x: -2260, z: 3300, yaw: 0 };
  carrier.group.position.set(CARRIER.x, carrier.waterlineY, CARRIER.z);
  carrier.group.rotation.y = CARRIER.yaw;
  scene.add(carrier.group);

  const state = {
    key: night ? 'nyc-noche' : 'nyc',
    baseKey: 'nyc',
    name: night ? 'Nueva York de noche' : 'Nueva York',
    subtitle: night ? 'Manhattan · Luces de la ciudad' : 'Manhattan · One WTC',
    scene,
    night,
    waterY: 0,
    heightAt,
    groundY,
    spawn: { x: -2240, y: 820, z: 2760, yaw: 0 },
    carrier: { ...CARRIER, deckY: carrier.waterlineY + 0.12 },
    carrierObj: carrier,
    sun,
    hemi,
    sky,
    fogDensity: P.fogDensity,
    exposure: P.exposure,
    bloom: night ? { strength: 0.5, radius: 0.58, threshold: 0.62 } : { strength: 0.22, radius: 0.48, threshold: 0.9 },
    bounds: { x: 3800, zMin: -3800, zMax: 3800 },
  };

  state.update = (dt, time, camera, focus) => {
    sky.group.position.copy(camera.position);
    ocean.update(time, focus);
    clouds.update(time);
    carrier.update(dt, time);
    if (focus) {
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 620);
    }
  };
  return state;
}
