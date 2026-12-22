// Portaviones procedural: casco, cubierta con textura, isla con luces, tripulación y catapulta.
import * as THREE from 'three';
import { deckTexture, glowTexture } from './textures.js';

function makeCrew(vest, helmet = 0xf2f2f2, armsUp = false) {
  const g = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: 0x4a515c, roughness: 0.9 });
  const vestMat = new THREE.MeshStandardMaterial({ color: vest, roughness: 0.75, emissive: vest, emissiveIntensity: 0.12 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0b48f, roughness: 0.8 });
  const helmMat = new THREE.MeshStandardMaterial({ color: helmet, roughness: 0.5 });
  for (const dx of [-0.13, 0.13]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.95, 6), legMat);
    leg.position.set(dx, 0.48, 0);
    g.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.32), vestMat);
  torso.position.y = 1.32;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), skinMat);
  head.position.y = 1.86;
  g.add(head);
  const helmetMesh = new THREE.Mesh(new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), helmMat);
  helmetMesh.position.y = 1.88;
  g.add(helmetMesh);
  for (const dx of [-0.37, 0.37]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.72, 6), vestMat);
    if (armsUp) {
      arm.position.set(dx * 0.95, 1.92, 0.05);
      arm.rotation.z = dx < 0 ? -0.35 : 0.35;
      arm.rotation.x = -0.25;
    } else {
      arm.position.set(dx, 1.28, 0.04);
      arm.rotation.z = dx < 0 ? -0.12 : 0.12;
    }
    g.add(arm);
  }
  return g;
}

export function buildCarrier() {
  const group = new THREE.Group();
  const HULL = 0x5c626a;
  const hullMat = new THREE.MeshStandardMaterial({ color: HULL, roughness: 0.8, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.85, metalness: 0.2 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ab, roughness: 0.6, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a2633, roughness: 0.2, metalness: 0.6, emissive: 0x335577, emissiveIntensity: 0.35 });

  // Casco
  const hull = new THREE.Mesh(new THREE.BoxGeometry(78, 24, 300), hullMat);
  hull.position.set(0, -12, 5);
  hull.castShadow = true;
  group.add(hull);
  // proa
  const bowGeo = new THREE.CylinderGeometry(39, 39, 24, 3, 1);
  const bow = new THREE.Mesh(bowGeo, hullMat);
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
  // bordes
  const rimA = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 335), darkMat);
  rimA.position.set(-41.6, 0.4, 2);
  group.add(rimA);
  // isla (babor/estribor: a la derecha del sentido de avance)
  const island = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(15, 12, 44), lightMat);
  base.position.set(0, 6, 0);
  base.castShadow = true;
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
  // mástil y antenas
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.6, metalness: 0.5 });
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
  // luces de la isla
  const lightGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const redLight = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
  const whiteLight = new THREE.MeshBasicMaterial({ color: 0xfff2c8 });
  const greenLight = new THREE.MeshBasicMaterial({ color: 0x4dff8a });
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
  const blinkers = [];
  for (const [x, y, z, m] of lightPos) {
    const l = new THREE.Mesh(lightGeo, m);
    l.position.set(x, y, z);
    island.add(l);
    if (m === redLight) blinkers.push(l);
  }
  // franja amarilla y negra en la base de la isla
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.7 });
  const yellowBase = new THREE.Mesh(new THREE.BoxGeometry(15.4, 1.1, 44.4), stripeMat);
  yellowBase.position.set(0, 11.4, 0);
  island.add(yellowBase);
  island.position.set(27, 0, 6);
  group.add(island);

  // Tripulación de cubierta
  const crewDefs = [
    // [x, z, vest, armsUp, yaw]
    [-8.5, 66, 0xf2c230, true, 0.4],
    [-25, 52, 0x2fbf6a, false, 0.2],
    [-24, 38, 0xff7a2f, false, -0.4],
    [-6, 36, 0x8a56d6, false, 0.9],
    [6, 46, 0x3b78d8, false, -0.6],
    [10, 12, 0xf2f2f2, false, 0.1],
    [-34, 84, 0xd23b3b, false, 1.2],
    [18, 96, 0x8a5a3a, false, 0.5],
    [-12, 104, 0x2fbf6a, false, 0.0],
  ];
  for (const [x, z, vest, up, yaw] of crewDefs) {
    const c = makeCrew(vest, 0xf2f2f2, up);
    c.position.set(x, 0.08, z);
    c.rotation.y = yaw;
    c.scale.setScalar(1.18);
    group.add(c);
  }

  // Vapor de catapulta
  const steamMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xd8d5ce, transparent: true, opacity: 0, depthWrite: false });
  const steam = [];
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Sprite(steamMat.clone());
    s.position.set(-16.4 + (i % 2 ? 2 : -2), 1.2, 70 - i * 9);
    s.scale.set(9 + i * 1.4, 6 + i, 1);
    s.userData.phase = i * 0.7;
    group.add(s);
    steam.push(s);
  }

  // Caña de catapulta
  const shuttle = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 2.4), new THREE.MeshStandardMaterial({ color: 0xd6a91e, metalness: 0.5, roughness: 0.4 }));
  shuttle.position.set(-16.4, 0.22, 80);
  group.add(shuttle);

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
      for (const l of blinkers) l.visible = Math.sin(time * 3.2) > 0.2;
      for (const s of steam) {
        const target = steamLevel * (0.16 + 0.16 * Math.sin(time * 14 + s.userData.phase) ** 2);
        s.material.opacity += (target - s.material.opacity) * Math.min(1, dt * 6);
        s.scale.x += ((5.5 + s.userData.phase * 1.1) * (0.7 + steamLevel * 0.5) - s.scale.x) * Math.min(1, dt * 4);
        s.position.z = shuttleZ - 1 - s.userData.phase * 2.2;
        s.position.x = -16.4 - 1.4 + Math.sin(s.userData.phase * 3.1 + time * 2) * 0.6;
      }
    },
  };
}
