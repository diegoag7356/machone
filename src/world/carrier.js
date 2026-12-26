// Portaviones procedural: casco, cubierta con textura, isla con luces, tripulación y catapulta.
// Fase 6: las piezas estáticas se fusionan por material (un draw call por material en vez de ~90).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { deckTexture, glowTexture } from './textures.js';

function mat(hex, opts = {}) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8, metalness: 0.25, ...opts });
}

// Fase 7: tripulación instanciada. Dos mallas para todos los marinos (cuerpo con color por
// vértice y chaleco con color por instancia) en vez de una malla fusionada por material.
let crewShared = null;
function getCrewShared() {
  if (crewShared) return crewShared;
  const bodyParts = [];
  const vestParts = [];
  const push = (list, geo, hex, x, y, z, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color') g.deleteAttribute(name);
    }
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const c = new THREE.Color(hex);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
    list.push(g);
  };
  // piernas, cabeza y casco (colores fijos)
  for (const dx of [-0.13, 0.13]) push(bodyParts, new THREE.CylinderGeometry(0.11, 0.09, 0.95, 6), 0x4a515c, dx, 0.48, 0);
  push(bodyParts, new THREE.SphereGeometry(0.17, 10, 8), 0xe0b48f, 0, 1.86, 0);
  push(bodyParts, new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), 0xf2f2f2, 0, 1.88, 0);
  // torso y brazos: geometría blanca que se tiñe con el color del chaleco de cada instancia
  push(vestParts, new THREE.BoxGeometry(0.56, 0.72, 0.32), 0xffffff, 0, 1.32, 0);
  for (const dx of [-0.37, 0.37]) push(vestParts, new THREE.CylinderGeometry(0.085, 0.075, 0.72, 6), 0xffffff, dx, 1.28, 0.04, dx < 0 ? -0.12 : 0.12);
  crewShared = {
    bodyGeo: mergeGeometries(bodyParts, false),
    vestGeo: mergeGeometries(vestParts, false),
    bodyMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.25 }),
    vestMat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.2 }),
    colors: {
      yellow: new THREE.Color(0xf2c230),
      green: new THREE.Color(0x2fbf6a),
      orange: new THREE.Color(0xff7a2f),
    },
  };
  for (const g of [...bodyParts, ...vestParts]) g.dispose();
  return crewShared;
}

export function buildCarrier() {
  const group = new THREE.Group();
  const hullMat = mat(0x5c626a);
  const darkMat = mat(0x2b3038, { roughness: 0.85, metalness: 0.2 });
  const lightMat = mat(0x9aa2ab, { roughness: 0.6, metalness: 0.3 });
  const glassMat = mat(0x1a2633, { roughness: 0.2, metalness: 0.6, emissive: 0x335577, emissiveIntensity: 0.35 });
  const mastMat = mat(0x3a4048, { roughness: 0.6, metalness: 0.5 });
  const stripeMat = mat(0xf2c230, { roughness: 0.7, metalness: 0.25 });
  const shuttleMat = mat(0xd6a91e, { metalness: 0.5, roughness: 0.4, emissive: 0xd6a91e, emissiveIntensity: 0.05 });

  // Casco
  const hull = new THREE.Mesh(new THREE.BoxGeometry(78, 24, 300), hullMat);
  hull.position.set(0, -12, 5);
  group.add(hull);
  // proa
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(39, 39, 24, 3, 1), hullMat);
  bow.rotation.y = Math.PI;
  bow.scale.set(1, 1, 1.9);
  bow.position.set(0, -12, -158);
  group.add(bow);
  // cintura oscura
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(79, 3.4, 301), darkMat);
  stripe.position.set(0, -3, 5);
  group.add(stripe);

  // Cubierta
  const deckMat = new THREE.MeshStandardMaterial({ map: deckTexture(), roughness: 0.92, metalness: 0.05 });
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(82, 335), deckMat);
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(0, 0.06, 2);
  deck.receiveShadow = true;
  group.add(deck);
  const rimA = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 335), darkMat);
  rimA.position.set(-41.6, 0.4, 2);
  group.add(rimA);

  // Isla (a estribor)
  const island = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(15, 12, 44), lightMat);
  base.position.set(0, 6, 0);
  island.add(base);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(12, 9, 30), lightMat);
  mid.position.set(-0.5, 16.5, -2);
  island.add(mid);
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(12.3, 1.8, 30.4), glassMat);
  winBand.position.set(-0.5, 17.5, -2);
  island.add(winBand);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(15.5, 4.6, 21), lightMat);
  bridge.position.set(-1.2, 23.2, -4);
  island.add(bridge);
  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(15.9, 2.2, 21.4), glassMat);
  bridgeGlass.position.set(-1.2, 23.4, -4);
  island.add(bridgeGlass);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(17, 0.8, 23), darkMat);
  roof.position.set(-1.2, 25.8, -4);
  island.add(roof);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 15, 6), mastMat);
  mast.position.set(0.5, 33.5, 2);
  island.add(mast);
  for (let i = 0; i < 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(7 - i * 1.6, 0.35, 0.35), mastMat);
    bar.position.set(0.5, 29 + i * 3.4, 2);
    island.add(bar);
  }
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), lightMat);
  dish.position.set(0.5, 27, 8);
  dish.scale.set(1, 0.6, 1);
  island.add(dish);
  const dish2 = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8), lightMat);
  dish2.position.set(-3, 26, -11);
  dish2.scale.set(1, 0.55, 1);
  island.add(dish2);
  const lightGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const redLight = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
  const whiteLight = new THREE.MeshBasicMaterial({ color: 0xfff2c8 });
  const greenLight = whiteLight; // misma luz para blancas y verdes: se fusionan en una malla
  const lightPos = [
    [0.5, 41.2, 2, redLight],
    [4, 29, 2, whiteLight],
    [-3, 29, 2, whiteLight],
    [-8.6, 24.6, -12, whiteLight],
    [-8.6, 24.6, 4, whiteLight],
    [-8.9, 19.2, -14, greenLight],
    [-8.9, 19.2, 10, greenLight],
    [-8.6, 12.5, 18, whiteLight],
  ];
  let redBlinker = null;
  for (const [x, y, z, m] of lightPos) {
    const l = new THREE.Mesh(lightGeo, m);
    l.position.set(x, y, z);
    island.add(l);
    if (m === redLight && !redBlinker) redBlinker = l;
  }
  const yellowBase = new THREE.Mesh(new THREE.BoxGeometry(15.4, 1.1, 44.4), stripeMat);
  yellowBase.position.set(0, 11.4, 0);
  island.add(yellowBase);
  island.position.set(27, 0, 6);
  group.add(island);

  // Tripulación de cubierta (paleta corta de chalecos para fusionar por material)
  const crewDefs = [
    // [x, z, vest, armsUp, yaw]
    [-8.5, 66, 'yellow', true, 0.4],
    [-25, 52, 'green', false, 0.2],
    [-24, 38, 'orange', false, -0.4],
    [-6, 36, 'green', false, 0.9],
    [6, 46, 'green', false, -0.6],
    [10, 12, 'yellow', false, 0.1],
    [-34, 84, 'orange', false, 1.2],
    [18, 96, 'green', false, 0.5],
    [-12, 104, 'green', false, 0.0],
  ];
  // Caña de catapulta (se mueve: malla aparte)
  const shuttle = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 2.4), shuttleMat);
  shuttle.position.set(-16.4, 0.22, 80);
  group.add(shuttle);

  // Vapor de catapulta: 5 sprites con un solo material compartido (antes 10 con material propio).
  const steamMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xd8d5ce, transparent: true, opacity: 0, depthWrite: false });
  const steam = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Sprite(steamMat);
    s.position.set(-16.4 + (i % 2 ? 2.6 : -2.6), 1.4, 70 - i * 14);
    s.scale.set(12 + i * 2.4, 8 + i * 1.6, 1);
    s.userData.phase = i * 1.35;
    s.visible = false;
    group.add(s);
    steam.push(s);
  }

  // ---------- Fusión de piezas estáticas por material ----------
  group.updateMatrixWorld(true);
  const buckets = new Map();
  const skip = new Set([shuttle, ...steam]);
  const collect = (root) => {
    for (const c of [...root.children]) {
      if (skip.has(c)) continue;
      if (c.isGroup) {
        collect(c);
        continue;
      }
      if (!c.isMesh || c.isInstancedMesh || c === redBlinker) continue;
      const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
      g.applyMatrix4(c.matrixWorld);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      for (const name of Object.keys(g.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
      }
      const key = `${c.material.uuid}:${c.castShadow ? 1 : 0}`;
      if (!buckets.has(key)) buckets.set(key, { mat: c.material, shadow: c.castShadow || c.receiveShadow, geos: [] });
      buckets.get(key).geos.push(g);
      root.remove(c);
    }
  };
  collect(group);
  for (const { mat: m, shadow, geos } of buckets.values()) {
    let merged = null;
    try {
      merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    } catch {
      merged = null;
    }
    if (merged) {
      const mesh = new THREE.Mesh(merged, m);
      mesh.castShadow = !!shadow && m !== glassMat;
      mesh.receiveShadow = !!shadow;
      group.add(mesh);
    } else {
      for (const g of geos) group.add(new THREE.Mesh(g, m));
    }
  }

  // Tripulación instanciada (2 draw calls para los 9 marinos), fuera de la fusión por material.
  {
    const cs = getCrewShared();
    const n = crewDefs.length;
    const body = new THREE.InstancedMesh(cs.bodyGeo, cs.bodyMat, n);
    const vests = new THREE.InstancedMesh(cs.vestGeo, cs.vestMat, n);
    body.name = 'crew-body';
    vests.name = 'crew-vests';
    body.frustumCulled = false;
    vests.frustumCulled = false;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3(1.18, 1.18, 1.18);
    const up = new THREE.Vector3(0, 1, 0);
    crewDefs.forEach(([x, z, vest, , yaw], i) => {
      pos.set(x, 0.08, z);
      q.setFromAxisAngle(up, yaw);
      m4.compose(pos, q, scl);
      body.setMatrixAt(i, m4);
      vests.setMatrixAt(i, m4);
      vests.setColorAt(i, cs.colors[vest] || cs.colors.yellow);
    });
    body.instanceMatrix.needsUpdate = true;
    vests.instanceMatrix.needsUpdate = true;
    if (vests.instanceColor) vests.instanceColor.needsUpdate = true;
    group.add(body, vests);
  }

  let steamLevel = 0;
  let shuttleZ = 80;
  return {
    group,
    /** Altura sobre el agua a la que se coloca el grupo. */
    waterlineY: 19,
    launch: { x: -16.4, z: 80, endZ: -142, yaw: 0 },
    setSteam(v) {
      steamLevel = THREE.MathUtils.clamp(v, 0, 1);
    },
    resetShuttle() {
      shuttleZ = 80;
    },
    setShuttle(t) {
      shuttleZ = 80 + (-142 - 80) * t;
      shuttle.position.z = shuttleZ;
    },
    update(dt, time) {
      if (redBlinker) redBlinker.visible = Math.sin(time * 3.2) > 0.2;
      const active = steamLevel > 0.01;
      const target = steamLevel * (0.3 + 0.12 * Math.sin(time * 14) ** 2);
      steamMat.opacity += (target - steamMat.opacity) * Math.min(1, dt * 6);
      if (!active && steamMat.opacity < 0.01) {
        for (const s of steam) s.visible = false;
        return;
      }
      for (const s of steam) {
        s.visible = true;
        s.scale.x += ((9 + s.userData.phase * 2.6) * (0.7 + steamLevel * 0.55) - s.scale.x) * Math.min(1, dt * 4);
        s.position.z = shuttleZ - 1 - s.userData.phase * 4.2;
        s.position.x = -16.4 - 1.4 + Math.sin(s.userData.phase * 3.1 + time * 2) * 0.8;
      }
    },
  };
}
