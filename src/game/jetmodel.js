// Modelos de caza procedurales (Fase 3): alas, superficies de control, derivas,
// motores, misiles, tren retráctil y fusión de piezas por material.
// El fuselaje, la cabina y las tomas están en jetfuselage.js; piezas y PBR en jetparts.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundelTexture } from '../world/textures.js';
import { clamp } from '../core/rng.js';
import { bevelBox, wingGeometry, finGeometry, jetMaterials } from './jetparts.js';
import { buildFuselage } from './jetfuselage.js';

// Materiales compartidos entre aviones (luces y emblemas): sin duplicados por instancia.
const basicCache = new Map();
function basicMat(hex) {
  if (!basicCache.has(hex)) basicCache.set(hex, new THREE.MeshBasicMaterial({ color: hex, toneMapped: false }));
  return basicCache.get(hex);
}
const roundelCache = new Map();
function roundelMat(key) {
  if (!roundelCache.has(key)) {
    roundelCache.set(key, new THREE.MeshBasicMaterial({ map: roundelTexture(key), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  }
  return roundelCache.get(key);
}

/**
 * Construye un caza procedural.
 * @param {object} jetDef ficha de AIRCRAFT
 * @param {object} opts { enemy, roundel }
 */
const navMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
function paintVerts(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  return geo;
}
const staticGeoCache = new Map();

export function buildJet(jetDef, { enemy = false, roundel = null } = {}) {
  const v = jetDef.visual;
  const L = v.len;
  const W = v.bodyW || 1.8;
  const H = v.bodyH || 1.4;
  const mats = jetMaterials(v, enemy);
  const group = new THREE.Group();
  const halfSpan = v.span / 2;
  const bodyY = v.bodyY || 0;

  buildFuselage(v, mats, L, W, H, group);

  // ---------- Alas, alerones, estabilizadores, pilones y luces ----------
  const wingRootZ = (v.wingZ ?? (v.delta ? 0.12 : 0.07)) * L;
  const rootChord = v.wingChord;
  const sweep = v.sweep;
  const tipChord = v.tipChord;
  const lerx = v.lerx || 0;
  const dih = v.dihedral || 0;
  const front = rootChord * 0.52;
  const wingThick = v.delta ? 0.13 : 0.15;
  const ailerons = [];
  const elevators = [];
  const rudders = [];
  const tipZ = wingRootZ - front + sweep + tipChord * 0.5;

  for (const sx of [-1, 1]) {
    const mirror = sx < 0;
    const w = new THREE.Mesh(wingGeometry({ chordRoot: rootChord, sweep, halfSpan: halfSpan - 0.05, tipChord, thickness: wingThick, mirror, lerx }), mats.body);
    w.position.set(0, v.wingY, wingRootZ);
    w.rotation.z = sx * dih;
    w.castShadow = true;
    group.add(w);

    // alerón/elevón en el borde de salida (tramo exterior)
    const t = 0.6;
    const hingeX = sx * (halfSpan - 0.05) * t;
    const leZ = wingRootZ - front - lerx * (1 - t) + sweep * t;
    const chordT = rootChord * (1 - t) + tipChord * t;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, v.wingY + Math.sin(dih) * Math.abs(hingeX), leZ + chordT * 0.82);
    pivot.rotation.y = -sx * Math.atan2(sweep + lerx, halfSpan) * 0.85;
    const flap = new THREE.Mesh(bevelBox(0.45 * halfSpan, 0.07, chordT * 0.24), mats.trim);
    flap.position.set(sx * 0.22 * halfSpan, 0, chordT * 0.1);
    pivot.add(flap);
    group.add(pivot);
    ailerons.push({ pivot, sx });

    // estabilizador horizontal todo-móvil (si el avión lo tiene)
    if (v.stab !== false) {
      const stabHalf = v.stabSpan || v.span * 0.15;
      const stabChord = 2.3;
      const stabZ = L * 0.43;
      const st = new THREE.Mesh(wingGeometry({ chordRoot: stabChord, sweep: v.stabSweep || 1.4, halfSpan: stabHalf, tipChord: 0.65, thickness: 0.085, mirror }), mats.body);
      st.position.set(0, bodyY + H * 0.04, stabZ);
      group.add(st);
      const ep = new THREE.Group();
      ep.position.set(sx * stabHalf * 0.6, bodyY + H * 0.04, stabZ + stabChord * 0.48);
      ep.rotation.y = -sx * Math.atan2(v.stabSweep || 1.4, stabHalf) * 0.85;
      const ef = new THREE.Mesh(bevelBox(stabHalf * 0.7, 0.055, 0.5), mats.trim);
      ef.position.set(sx * stabHalf * 0.34, 0, 0.24);
      ep.add(ef);
      group.add(ep);
      elevators.push({ pivot: ep, sx });
    }

    // pilón + misil bajo el ala
    const px = sx * halfSpan * 0.46;
    const py = v.wingY + Math.sin(dih) * Math.abs(px);
    const pz = wingRootZ + 0.15;
    const pylon = new THREE.Mesh(bevelBox(0.15, 0.28, 1.6), mats.trim);
    pylon.position.set(px, py - 0.22, pz);
    group.add(pylon);
    const msGeo = new THREE.CylinderGeometry(0.105, 0.105, 2.7, 8);
    msGeo.rotateX(Math.PI / 2);
    const mis = new THREE.Mesh(msGeo, mats.missile);
    mis.position.set(px, py - 0.47, pz - 0.1);
    group.add(mis);
    const tipGeo = new THREE.ConeGeometry(0.105, 0.5, 8);
    tipGeo.rotateX(-Math.PI / 2);
    const mTip = new THREE.Mesh(tipGeo, mats.missileTip);
    mTip.position.set(px, py - 0.47, pz - 0.1 - 1.6);
    group.add(mTip);

    // raíl y misil de punta de ala (si el avión lo lleva)
    const tipY = v.wingY + Math.sin(dih) * halfSpan;
    if (v.wingTipMissiles) {
      const rail = new THREE.Mesh(bevelBox(0.09, 0.12, 1.5), mats.trim);
      rail.position.set(sx * (halfSpan - 0.02), tipY + 0.01, tipZ - 0.55);
      group.add(rail);
      const tms = new THREE.Mesh(msGeo, mats.missile);
      tms.position.set(sx * (halfSpan + 0.11), tipY + 0.02, tipZ - 0.35);
      group.add(tms);
      const tmt = new THREE.Mesh(tipGeo, mats.missileTip);
      tmt.position.set(sx * (halfSpan + 0.11), tipY + 0.02, tipZ - 0.35 - 1.6);
      group.add(tmt);
    }

    // luz de navegación en la punta del ala (roja a babor, verde a estribor)
    const nav = new THREE.Mesh(paintVerts(new THREE.SphereGeometry(0.09, 6, 5), sx < 0 ? 0xff3b2f : 0x3bff6a), navMat);
    nav.position.set(sx * (halfSpan + 0.02), tipY + 0.02, tipZ + tipChord * 0.35);
    group.add(nav);
  }

  // canards (Eurofighter, J-20)
  if (v.canards) {
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(wingGeometry({ chordRoot: 1.7, sweep: 1.0, halfSpan: v.canardSpan || 2.2, tipChord: 0.42, thickness: 0.085, mirror: sx < 0 }), mats.body);
      c.position.set(0, bodyY + H * 0.12, (v.canardZ ?? -0.31) * L);
      group.add(c);
    }
  }

  // ---------- Derivas verticales + timones ----------
  const tails = v.twinTail ? [-v.tailX, v.tailX] : [0];
  // Base de la deriva apoyada en el fuselaje (o en la nacela, en aviones con motores exteriores).
  const tailBaseY = bodyY + (v.tailY ?? (v.intake === 'nacelle' ? -H * 0.08 : v.twinTail ? H * 0.16 : H * 0.24));
  const cant = v.tailCant || 0;
  for (const tx of tails) {
    const fin = new THREE.Mesh(finGeometry({ chord: v.tailChord, height: v.tailHeight, sweep: v.tailSweep, tipChord: 0.9 }), mats.body);
    fin.position.set(tx, tailBaseY, L * 0.33);
    if (v.twinTail && cant) fin.rotation.z = tx < 0 ? cant : -cant;
    fin.castShadow = true;
    group.add(fin);
    const topX = tx + (v.twinTail ? (tx < 0 ? -1 : 1) * Math.sin(cant) * v.tailHeight : 0);
    const tip = new THREE.Mesh(bevelBox(0.2, 0.14, 0.95), mats.accent);
    tip.position.set(topX, tailBaseY + v.tailHeight - 0.1, L * 0.33 + v.tailSweep + 0.42);
    if (v.twinTail && cant) tip.rotation.z = tx < 0 ? cant : -cant;
    group.add(tip);
    // timón de dirección: bisagra vertical cerca del borde de salida
    const rp = new THREE.Group();
    rp.position.set(tx, tailBaseY + v.tailHeight * 0.3, L * 0.33 + v.tailSweep * 0.4 + v.tailChord * 0.42);
    if (v.twinTail && cant) rp.rotation.z = tx < 0 ? cant : -cant;
    const rMesh = new THREE.Mesh(bevelBox(0.1, v.tailHeight * 0.56, 0.6), mats.trim);
    rMesh.position.set(0, v.tailHeight * 0.26, 0.28);
    rp.add(rMesh);
    group.add(rp);
    rudders.push(rp);
  }
  // baliza anticolisión en la primera deriva y antena dorsal
  const bTail = tails[0];
  const bTopX = bTail + (v.twinTail ? (bTail < 0 ? -1 : 1) * Math.sin(cant) * v.tailHeight : 0);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), basicMat(0xff2a20));
  beacon.position.set(bTopX, tailBaseY + v.tailHeight + 0.16, L * 0.33 + v.tailSweep + 0.45);
  group.add(beacon);
  const antenna = new THREE.Mesh(bevelBox(0.05, 0.42, 0.45), mats.trim);
  antenna.position.set(0, bodyY + H * 0.5 + 0.14, L * 0.12);
  group.add(antenna);

  // ---------- Motores: toberas y postquemador ----------
  const tailZ = L * 0.47;
  const engX = v.twinEngine ? [-(v.engineX || W * 0.3), v.engineX || W * 0.3] : [0];
  const engY = bodyY + (v.intake === 'nacelle' ? -H * 0.17 : -H * 0.04);
  const engR = v.engineR || 0.5;
  // Materiales de motor compartidos entre todos los motores del mismo avión.
  const glowMat = new THREE.MeshBasicMaterial({ color: enemy ? 0x7a2a1a : 0x8a3a18 });
  // Postquemador en dos mallas (llama+núcleo con color por vértice, y diamantes) para todos los motores.
  const abMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const dMat = new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const prep = (geo, hex) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (hex !== undefined) paintVerts(g, hex);
    return g;
  };
  const glowGeos = [];
  const abGeos = [];
  const dParts = [];
  const flameGeo = new THREE.ConeGeometry(engR * 0.62, 4.8, 12, 1, true);
  flameGeo.rotateX(Math.PI / 2);
  const coreGeo = new THREE.ConeGeometry(engR * 0.32, 2.6, 8, 1, true);
  coreGeo.rotateX(Math.PI / 2);
  for (const ex of engX) {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(engR * 0.84, engR, 1.5, 14, 1, true), mats.nozzle);
    noz.rotation.x = Math.PI / 2;
    noz.position.set(ex, engY, tailZ);
    group.add(noz);
    const petal = new THREE.Mesh(new THREE.CylinderGeometry(engR * 1.03, engR * 1.05, 0.34, 14, 1, true), mats.trim);
    petal.rotation.x = Math.PI / 2;
    petal.position.set(ex, engY, tailZ - 0.55);
    group.add(petal);
    const gg = prep(new THREE.CircleGeometry(engR * 0.8, 14));
    gg.translate(ex, 0, 0);
    glowGeos.push(gg);
    const fg = prep(flameGeo.clone(), 0xff9a3c);
    fg.translate(ex, 0, 2.4);
    abGeos.push(fg);
    const cg = prep(coreGeo.clone(), 0xbfe0ff);
    cg.translate(ex, 0, 1.3);
    abGeos.push(cg);
    for (let i = 0; i < 3; i++) {
      const dg = prep(new THREE.ConeGeometry(engR * (0.34 - i * 0.07), 0.55, 8, 1, true));
      dg.rotateX(Math.PI / 2);
      dg.translate(ex, 0, 1.0 + i * 1.05 - 0.7);
      dParts.push(dg);
    }
  }
  flameGeo.dispose();
  coreGeo.dispose();
  const glowMesh = new THREE.Mesh(mergeGeometries(glowGeos, false) || glowGeos[0], glowMat);
  glowMesh.position.set(0, engY, tailZ + 0.62);
  group.add(glowMesh);
  const abMesh = new THREE.Mesh(mergeGeometries(abGeos, false) || abGeos[0], abMat);
  abMesh.position.set(0, engY, tailZ + 0.7);
  abMesh.visible = false;
  group.add(abMesh);
  const abDiamonds = new THREE.Mesh(mergeGeometries(dParts, false) || dParts[0], dMat);
  abDiamonds.position.set(0, engY, tailZ + 0.7);
  abDiamonds.visible = false;
  group.add(abDiamonds);

  // ---------- Emblemas en las alas ----------
  const rk = enemy ? roundel || 'jp' : roundel || v.roundel;
  if (rk && rk !== 'none') {
    const rMat = roundelMat(rk);
    const t = 0.62;
    const leZ = wingRootZ - front - lerx * (1 - t) + sweep * t;
    const chordT = rootChord * (1 - t) + tipChord * t;
    for (const sx of [-1, 1]) {
      const x = sx * halfSpan * t;
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), rMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(x, v.wingY + Math.sin(dih) * Math.abs(x) + 0.135, leZ + chordT * 0.44);
      group.add(decal);
    }
  }

  // ---------- Tren de aterrizaje retráctil (para la catapulta) ----------
  const gear = new THREE.Group();
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const legs = [];
  const mkGear = (x, z, len, foldDir) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, bodyY - H * 0.32, z);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, len, 6), mats.trim);
    strut.position.set(0, -len / 2, 0);
    pivot.add(strut);
    const wheel = new THREE.Mesh(wheelGeo, mats.tire);
    wheel.position.set(0, -len, 0);
    pivot.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 8), mats.steel);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(0, -len, 0);
    pivot.add(hub);
    gear.add(pivot);
    legs.push({ pivot, foldDir });
  };
  mkGear(0, -L * 0.22, 1.2, 1);
  mkGear(-W * 0.55, L * 0.08, 1.3, -1);
  mkGear(W * 0.55, L * 0.08, 1.3, -1);
  gear.visible = false;
  group.add(gear);

  // ---------- Optimización: fusiona las piezas estáticas por material ----------
  const dynamic = new Set([beacon, glowMesh, abMesh, abDiamonds]);
  const buckets = new Map();
  const addGeo = (mat, g) => {
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const name of Object.keys(g.attributes)) {
      const keep = name === 'position' || name === 'normal' || name === 'uv' || (mat === navMat && name === 'color');
      if (!keep) g.deleteAttribute(name);
    }
    const key = mat.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat, geos: [] });
    buckets.get(key).geos.push(g);
  };
  // Las superficies de control pasan a la malla estática (menos draw calls; el giro de alerones es sutil).
  for (const pv of [...ailerons.map((a) => a.pivot), ...elevators.map((e) => e.pivot), ...rudders]) {
    pv.updateMatrix();
    for (const cm of [...pv.children]) {
      if (!cm.isMesh) continue;
      cm.updateMatrix();
      const g = cm.geometry.index ? cm.geometry.toNonIndexed() : cm.geometry.clone();
      g.applyMatrix4(pv.matrix.clone().multiply(cm.matrix));
      addGeo(cm.material, g);
    }
    group.remove(pv);
  }
  ailerons.length = 0;
  elevators.length = 0;
  rudders.length = 0;
  for (const c of [...group.children]) {
    if (!c.isMesh || dynamic.has(c)) continue;
    c.updateMatrix();
    const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
    g.applyMatrix4(c.matrix);
    addGeo(c.material, g);
    group.remove(c);
  }
  // Caché de geometrías fusionadas por modelo: los aviones del mismo tipo comparten geometría.
  const rkCache = enemy ? roundel || 'jp' : roundel || v.roundel;
  const cacheKey = `${jetDef.id || jetDef.name || L}_${rkCache || ''}_${v.twinEngine ? 1 : 0}_${v.twinTail ? 1 : 0}_${engX.length}`;
  const cached = staticGeoCache.get(cacheKey);
  const list = [...buckets.values()];
  const useCache = cached && cached.length === list.length && cached.every((geos, i) => geos.length === list[i].geos.length);
  if (useCache) {
    for (let i = 0; i < list.length; i++) {
      for (const g of list[i].geos) g.dispose();
      list[i].geos = cached[i];
    }
  }
  for (const { mat, geos } of list) {
    if (!geos.length) continue;
    let merged = null;
    try {
      merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    } catch {
      merged = null;
    }
    if (merged) {
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = mat !== mats.glass && mat !== mats.missile && mat !== mats.missileTip && mat !== mats.tire;
      group.add(m);
    } else {
      for (let i = 0; i < geos.length; i++) group.add(new THREE.Mesh(geos[i], mat));
    }
  }
  if (!useCache) staticGeoCache.set(cacheKey, list.map((b) => b.geos));

  let abLevel = 0;
  let gearTarget = 0; // 0 arriba, 1 abajo
  let gearExt = 0;
  const ctrl = { elevator: 0, aileron: 0, rudder: 0 };
  const fold = (ext) => {
    gear.visible = ext > 0.02;
    const a = (1 - ext) * 1.45;
    for (const l of legs) l.pivot.rotation.x = l.foldDir * a;
  };
  fold(0);
  return {
    group,
    length: L,
    setAB(level) {
      abLevel = clamp(level, 0, 1);
      glowMat.color.setHex(abLevel > 0.05 ? 0xffc070 : enemy ? 0x7a2a1a : 0x8a3a18);
      const on = abLevel > 0.05;
      abMesh.visible = on;
      abDiamonds.visible = on;
      const rad = 0.8 + abLevel * 0.3;
      abMesh.scale.set(rad, rad, 0.5 + abLevel * 0.7);
      abMat.opacity = 0.28 + abLevel * 0.36;
      abDiamonds.scale.setScalar(0.7 + abLevel * 0.45);
    },
    /** Superficies de control: pitch/roll/yaw en -1..1. */
    setControls(pitch, roll, yaw) {
      const p = clamp(pitch || 0, -1, 1);
      const r = clamp(roll || 0, -1, 1);
      const y = clamp(yaw || 0, -1, 1);
      ctrl.elevator = p * 0.4;
      ctrl.aileron = r * 0.36;
      ctrl.rudder = y * 0.32;
      for (const a of ailerons) a.pivot.rotation.x = -ctrl.aileron * a.sx;
      for (const e of elevators) e.pivot.rotation.x = -ctrl.elevator;
      for (const rd of rudders) rd.rotation.y = ctrl.rudder;
    },
    setGear(on) {
      gearTarget = on ? 1 : 0;
      if (on && gearExt < 0.02) {
        gearExt = 1;
        fold(1);
      }
    },
    setVisible(vis) {
      group.visible = vis;
    },
    update(dt, time = 0) {
      if (gearExt !== gearTarget) {
        const speed = 1 / 0.55;
        if (gearExt < gearTarget) gearExt = Math.min(gearTarget, gearExt + dt * speed);
        else gearExt = Math.max(gearTarget, gearExt - dt * speed);
        const e = gearExt * gearExt * (3 - 2 * gearExt);
        fold(e);
      }
      beacon.visible = Math.sin(time * 5.2) > 0.55;
      if (abLevel > 0.05) {
        const fl = 0.9 + 0.1 * Math.sin(time * 47 + L);
        abMesh.scale.x = (0.8 + abLevel * 0.3) * fl;
        abMesh.scale.y = (0.8 + abLevel * 0.3) * fl;
      }
    },
  };
}
