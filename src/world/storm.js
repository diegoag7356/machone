// Escenario Tormenta: mar picado, manto de nubes, torre de cumulonimbo y rayos.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';
import { createSky } from './sky.js';
import { createOcean } from './ocean.js';
import { fractalTree } from './fractal.js';
import { createClouds } from './clouds.js';
import { buildCarrier } from './carrier.js';
import { cloudTexture } from './textures.js';

export function createStorm(q = {}) {
  const cloudScale = q.cloudCount ? q.cloudCount / 64 : 1;
  const scene = new THREE.Scene();
  const fogColor = 0x283a50;
  const fogDensity = 0.00011;
  scene.fog = new THREE.FogExp2(fogColor, fogDensity);
  const rnd = mulberry32(6661);

  const sunDir = new THREE.Vector3(0.25, 0.55, -0.8).normalize();
  const sky = createSky({ top: 0x081120, horizon: 0x3b526b, bottom: 0x22344a, sunColor: 0xbdd0e8, sunDir, sunSize: 0.6, sunGlow: 0.16 });
  scene.add(sky.group);
  const hemi = new THREE.HemisphereLight(0x6d84a3, 0x162230, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xa8bcd8, 0.85);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 1400;
  sun.shadow.camera.left = -200;
  sun.shadow.camera.right = 200;
  sun.shadow.camera.top = 200;
  sun.shadow.camera.bottom = -200;
  scene.add(sun);
  scene.add(sun.target);

  const ocean = createOcean({ size: 32000, seg: q.oceanSeg || 80, y: 0, deep: 0x0a1c2c, shallow: 0x1e3f58, sky: 0x30455e, sunDir, wave: 2.6 });
  ocean.setFog(fogColor, fogDensity);
  scene.add(ocean.mesh);

  // Manto de nubes bajo el avión
  const lowDeck = createClouds({ count: Math.round(110 * cloudScale), radius: 5600, minY: 220, maxY: 400, scale: 860, color: 0xc6d0dc, opacity: 0.96, seed: 71, wind: 16, flatten: 0.4 });
  scene.add(lowDeck.group);
  // Nubes altas oscuras
  const highDeck = createClouds({ count: Math.round(52 * cloudScale), radius: 5600, minY: 1650, maxY: 2500, scale: 980, color: 0x4b5d76, opacity: 0.86, seed: 72, wind: 20, flatten: 0.42 });
  scene.add(highDeck.group);

  // Torre de cumulonimbo
  const TOWER = new THREE.Vector3(820, 0, -1500);
  const tower = new THREE.Group();
  const towerMats = [0, 1, 2].map((v) => new THREE.SpriteMaterial({ map: cloudTexture(v), color: 0xd2dae6, transparent: true, opacity: 0.95, depthWrite: false, fog: true }));
  const towerSprites = [];
  for (let i = 0; i < 20; i++) {
    const s = new THREE.Sprite(towerMats[i % 3]);
    const t = i / 19;
    const y = 260 + t * 2450;
    const spread = t < 0.75 ? 90 + t * 160 : 90 + (1 - t) * 620;
    s.position.set(TOWER.x + (rnd() - 0.5) * spread, y, TOWER.z + (rnd() - 0.5) * spread * 0.8);
    const sc = (t < 0.75 ? 700 + t * 500 : 1250 - (t - 0.75) * 700) * (0.9 + rnd() * 0.25);
    s.scale.set(sc * 1.25, sc * 0.82, 1);
    tower.add(s);
    towerSprites.push({ s, y0: y, ph: rnd() * 6.28 });
  }
  scene.add(tower);

  // Rayos fractales: cada descarga principal crece como árbol binario (tronco + ramas hijas)
  const boltGroup = new THREE.Group();
  boltGroup.frustumCulled = false;
  scene.add(boltGroup);
  const boltMat = new THREE.LineBasicMaterial({ color: 0xf2f7ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const bolts = [];
  const BOLT_BRANCHES = 34;
  for (let b = 0; b < BOLT_BRANCHES; b++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const line = new THREE.Line(geo, boltMat.clone());
    line.frustumCulled = false;
    line.visible = false;
    boltGroup.add(line);
    bolts.push(line);
  }
  // segmentos del último rayo que sigue en pantalla (para atenuar)
  let activeBolts = [];
  const flash = new THREE.PointLight(0xcfe0ff, 0, 4200, 1.1);
  flash.position.set(TOWER.x, 2200, TOWER.z);
  scene.add(flash);

  // Lluvia alrededor de la cámara
  const RAIN = 1500;
  const rainPos = new Float32Array(RAIN * 3);
  for (let i = 0; i < RAIN; i++) {
    rainPos[i * 3] = (rnd() - 0.5) * 320;
    rainPos[i * 3 + 1] = rnd() * 260;
    rainPos[i * 3 + 2] = (rnd() - 0.5) * 320;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xb6cbe0, size: 1.0, transparent: true, opacity: 0.55, depthWrite: false }));
  rain.frustumCulled = false;
  scene.add(rain);

  const carrier = buildCarrier();
  const CARRIER = { x: 0, z: 2300, yaw: 0 };
  carrier.group.position.set(CARRIER.x, carrier.waterlineY, CARRIER.z);
  scene.add(carrier.group);

  let nextStrike = 1.5;
  let strikeAt = -10;
  let strikeLight = 0;
  let strikeDur = 0.35;

  const state = {
    key: 'tormenta',
    name: 'Tormenta',
    subtitle: 'Torre de nubes y rayos',
    scene,
    night: false,
    waterY: 0,
    heightAt: () => -40,
    groundY: () => 0,
    spawn: { x: 0, y: 1150, z: 1750, yaw: 0 },
    carrier: { ...CARRIER, deckY: carrier.waterlineY + 0.12 },
    carrierObj: carrier,
    sun,
    hemi,
    sky,
    fogDensity,
    exposure: 1.0,
    bloom: { strength: 0.46, radius: 0.62, threshold: 0.68 },
    bounds: { x: 3800, zMin: -3800, zMax: 3000 },
    lightning: 0,
  };

  state.update = (dt, time, camera, focus) => {
    sky.group.position.copy(camera.position);
    ocean.update(time, focus);
    lowDeck.update(time);
    highDeck.update(time);
    carrier.update(dt, time);
    for (const t of towerSprites) {
      t.s.position.y = t.y0 + Math.sin(time * 0.25 + t.ph) * 14;
    }
    // Rayos fractales
    if (time > nextStrike) {
      strikeAt = time;
      strikeDur = 0.26 + rnd() * 0.32;
      nextStrike = time + 2.2 + rnd() * 4.2;
      const bx = TOWER.x + (rnd() - 0.5) * 520;
      const bz = TOWER.z + (rnd() - 0.5) * 400;
      const top = 1500 + rnd() * 900;
      // árbol fractal: tronco hacia abajo y ramas laterales
      const tree = fractalTree({ x0: bx, y0: 0, angle: Math.PI / 2, length: top * 0.34, profundidad: 4, abrir: 0.5, probRama: 0.8, seed: Math.floor(rnd() * 1e6) + 7, jitter: 0.35, caida: 0.82 });
      // el árbol crece en el plano (x, y) y se inclina un poco en z para dar volumen
      let k = 0;
      activeBolts = [];
      for (const seg of tree) {
        if (k >= bolts.length) break;
        const line = bolts[k++];
        const pos = line.geometry.attributes.position;
        const z0 = bz + (seg.y0 - top * 0.5) * 0.12 + (rnd() - 0.5) * 40;
        const z1 = bz + (seg.y1 - top * 0.5) * 0.12 + (rnd() - 0.5) * 40;
        // el árbol crece hacia abajo desde la nube: y0=0 arriba, se resta la altura recorrida
        pos.setXYZ(0, seg.x0, top - seg.y0, z0);
        pos.setXYZ(1, seg.x1, top - seg.y1, z1);
        pos.needsUpdate = true;
        line.visible = true;
        line.material.opacity = 1;
        activeBolts.push(line);
      }
      for (; k < bolts.length; k++) bolts[k].visible = false;
      flash.position.set(bx, 1500, bz);
    }
    const since = time - strikeAt;
    if (since < strikeDur) {
      const f = 1 - since / strikeDur;
      const flick = 0.55 + 0.45 * Math.sin(since * 90) ** 2;
      flash.intensity = 14 * f * flick;
      strikeLight = f * flick;
      // emisivo: el núcleo se pasa de blanco (>1 en HDR) para que el bloom lo haga brillar
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(since * 55.0));
      for (const b of activeBolts) {
        b.material.opacity = Math.min(1, f * flick * 1.1);
        b.material.color.setRGB(0.85 + pulse * 0.5, 0.92 + pulse * 0.45, 1.0 + pulse * 0.6);
        if (since > 0.12 + 0.1 * activeBolts.length * 0.02) b.visible = false;
      }
    } else {
      flash.intensity = 0;
      strikeLight = 0;
      for (const b of bolts) b.visible = false;
      activeBolts = [];
    }
    state.lightning = strikeLight;
    hemi.intensity = 0.85 + strikeLight * 1.3;

    // Lluvia relativa a la cámara
    rain.position.set(Math.round(camera.position.x / 10) * 10, camera.position.y - 120, Math.round(camera.position.z / 10) * 10);
    const arr = rainGeo.attributes.position.array;
    for (let i = 0; i < RAIN; i++) {
      arr[i * 3 + 1] -= 190 * dt;
      arr[i * 3] -= 26 * dt;
      if (arr[i * 3 + 1] < 0) {
        arr[i * 3 + 1] += 260;
        arr[i * 3] = (rnd() - 0.5) * 320;
        arr[i * 3 + 2] = (rnd() - 0.5) * 320;
      }
    }
    rainGeo.attributes.position.needsUpdate = true;

    if (focus) {
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 560);
    }
  };
  return state;
}
