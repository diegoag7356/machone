// Modelos de caza 100% procedurales a partir de la ficha visual de cada avión.
import * as THREE from 'three';
import { roundelTexture } from '../world/textures.js';

function wingGeometry({ chordRoot, sweep, halfSpan, tipChord, thickness = 0.16, mirror = false }) {
  const s = new THREE.Shape();
  const front = chordRoot * 0.52;
  const back = -chordRoot * 0.48;
  const sx = mirror ? -1 : 1;
  s.moveTo(0, front);
  s.lineTo(sx * halfSpan, front - sweep);
  s.lineTo(sx * halfSpan, front - sweep - tipChord);
  s.lineTo(0, back);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.07, bevelSegments: 1 });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function finGeometry({ chord, height, sweep, tipChord, thickness = 0.14 }) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(-sweep, height);
  s.lineTo(-sweep - tipChord, height);
  s.lineTo(-chord, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.06, bevelSegments: 1 });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

const matCache = new Map();
function jetMaterials(v, enemy) {
  const key = `${v.body}:${v.accent}:${v.trim}:${v.roundel}:${enemy ? 1 : 0}`;
  if (matCache.has(key)) return matCache.get(key);
  const bodyColor = enemy ? new THREE.Color(v.body).multiplyScalar(0.45).getHex() : v.body;
  const accentColor = enemy ? 0xb8382e : v.accent;
  const mats = {
    body: new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.55, roughness: 0.42 }),
    accent: new THREE.MeshStandardMaterial({ color: accentColor, metalness: 0.45, roughness: 0.45 }),
    trim: new THREE.MeshStandardMaterial({ color: v.trim, metalness: 0.5, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x132132, metalness: 0.92, roughness: 0.08, emissive: 0x1d3247, emissiveIntensity: 0.35 }),
    nozzle: new THREE.MeshStandardMaterial({ color: 0x2b2f35, metalness: 0.9, roughness: 0.35 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 }),
  };
  matCache.set(key, mats);
  return mats;
}

/**
 * Construye un caza procedural.
 * @param {object} jetDef ficha de AIRCRAFT
 * @param {object} opts { enemy, roundel }
 */
export function buildJet(jetDef, { enemy = false, roundel = null } = {}) {
  const v = jetDef.visual;
  const L = v.len;
  const mats = jetMaterials(v, enemy);
  const group = new THREE.Group();
  const halfSpan = v.span / 2;

  // Fuselaje principal
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.34, L * 0.78, 12, 1), mats.body);
  fus.rotation.x = Math.PI / 2;
  fus.scale.set(0.95, 0.72, 1);
  fus.position.set(0, 0, L * 0.08);
  fus.castShadow = true;
  group.add(fus);

  // Morro
  const noseLen = L * 0.36 + v.nose * 0.22;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.62, noseLen, 12), mats.body);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(0.95, 0.72, 1);
  nose.position.set(0, 0, -L * 0.31 - noseLen * 0.5 + 0.1);
  nose.castShadow = true;
  group.add(nose);
  // punta de morro (radomo)
  const radome = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.4, 10), mats.trim);
  radome.rotation.x = -Math.PI / 2;
  radome.scale.set(0.95, 0.72, 1);
  radome.position.set(0, 0, -L * 0.31 - noseLen + 0.6);
  group.add(radome);

  // Cabina
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mats.glass);
  canopy.scale.set(0.55, 0.5, L * 0.185);
  canopy.position.set(0, 0.5, -L * 0.24);
  group.add(canopy);
  const canopyFrame = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 6, 12, Math.PI), mats.trim);
  canopyFrame.rotation.y = Math.PI / 2;
  canopyFrame.position.set(0, 0.46, -L * 0.24 + L * 0.05);
  group.add(canopyFrame);

  // Tomas de aire
  if (v.twinEngine) {
    for (const sx of [-1, 1]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, L * 0.32), mats.trim);
      intake.position.set(sx * 0.72, -0.22, -L * 0.03);
      group.add(intake);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.2), mats.body);
      lip.position.set(sx * 0.72, -0.22, -L * 0.03 - L * 0.16);
      group.add(lip);
    }
  } else {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.5, L * 0.3), mats.trim);
    intake.position.set(0, -0.52, -L * 0.06);
    group.add(intake);
  }

  // Alas
  const wingRootZ = v.delta ? L * 0.16 : L * 0.07;
  const rootChord = v.delta ? v.wingChord * 1.28 : v.wingChord;
  const sweep = v.delta ? halfSpan * 0.92 : v.sweep;
  const tipChord = v.delta ? Math.max(0.5, v.tipChord * 0.45) : v.tipChord;
  for (const mirror of [false, true]) {
    const w = new THREE.Mesh(wingGeometry({ chordRoot: rootChord, sweep, halfSpan: halfSpan - 0.45, tipChord, thickness: 0.16, mirror }), mats.body);
    w.position.set(0, v.wingY, wingRootZ);
    w.castShadow = true;
    group.add(w);
    // borde de ataque acentuado
    const edge = new THREE.Mesh(wingGeometry({ chordRoot: rootChord * 0.22, sweep: sweep * 0.99, halfSpan: halfSpan - 0.45, tipChord: tipChord * 0.35, thickness: 0.19, mirror }), mats.accent);
    edge.position.set(0, v.wingY + 0.01, wingRootZ - rootChord * 0.4);
    group.add(edge);
  }
  // Canards
  if (v.canards) {
    for (const mirror of [false, true]) {
      const c = new THREE.Mesh(wingGeometry({ chordRoot: 2.3, sweep: 1.5, halfSpan: 1.85, tipChord: 0.55, thickness: 0.12, mirror }), mats.body);
      c.position.set(0, 0.12, -L * 0.28);
      group.add(c);
    }
  }

  // Estabilizadores horizontales
  const stabZ = L * 0.42;
  for (const mirror of [false, true]) {
    const st = new THREE.Mesh(wingGeometry({ chordRoot: v.delta ? 2.3 : 2.5, sweep: v.delta ? 1.5 : 1.35, halfSpan: v.span * 0.155, tipChord: 0.75, thickness: 0.1, mirror }), mats.body);
    st.position.set(0, 0.02, stabZ);
    group.add(st);
  }

  // Derivas verticales
  const tails = v.twinTail ? [-v.tailX, v.tailX] : [0];
  for (const tx of tails) {
    const fin = new THREE.Mesh(finGeometry({ chord: v.tailChord, height: v.tailHeight, sweep: v.tailSweep, tipChord: 1.05 }), mats.body);
    fin.position.set(tx, 0.34, L * 0.3);
    if (v.twinTail) fin.rotation.z = tx < 0 ? 0.1 : -0.1;
    fin.castShadow = true;
    group.add(fin);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 1.6), mats.accent);
    tip.position.set(tx * (v.twinTail ? 1.06 : 1), 0.34 + v.tailHeight, L * 0.3 - v.tailSweep - 0.6);
    group.add(tip);
  }

  // Motores / toberas
  const tailZ = L * 0.47;
  const nozzles = [];
  const flames = [];
  const engX = v.twinEngine ? [-0.55, 0.55] : [0];
  const engR = v.twinEngine ? 0.42 : 0.62;
  for (const ex of engX) {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(engR * 0.84, engR, 1.5, 12, 1, true), mats.nozzle);
    noz.rotation.x = Math.PI / 2;
    noz.position.set(ex, -0.02, tailZ);
    group.add(noz);
    // disco interior
    const glowMat = new THREE.MeshBasicMaterial({ color: enemy ? 0x7a2a1a : 0x8a3a18 });
    const glow = new THREE.Mesh(new THREE.CircleGeometry(engR * 0.8, 12), glowMat);
    glow.position.set(ex, -0.02, tailZ + 0.6);
    group.add(glow);
    nozzles.push(glow);
    // llama de postquemador
    const fMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(engR * 0.56, 4.2, 10, 1, true), fMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(ex, -0.02, tailZ + 0.7 + 2.1);
    flame.visible = false;
    group.add(flame);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false });
    const core = new THREE.Mesh(new THREE.ConeGeometry(engR * 0.3, 2.4, 8, 1, true), coreMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(ex, -0.02, tailZ + 0.7 + 1.2);
    core.visible = false;
    group.add(core);
    flames.push({ flame, core });
  }

  // Emblemas en las alas
  const rk = enemy ? (roundel || 'jp') : roundel || v.roundel;
  if (rk && rk !== 'none') {
    const rMat = new THREE.MeshBasicMaterial({ map: roundelTexture(rk), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const sx of [-1, 1]) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), rMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(sx * halfSpan * 0.6, v.wingY + 0.13, wingRootZ + 0.2);
      group.add(decal);
    }
  }

  // Tren de aterrizaje (para la catapulta)
  const gear = new THREE.Group();
  const strutMat = mats.trim;
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const mkGear = (x, z, len) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 6), strutMat);
    strut.position.set(x, -0.1 - len / 2, z);
    gear.add(strut);
    const wheel = new THREE.Mesh(wheelGeo, mats.tire);
    wheel.position.set(x, -0.1 - len, z);
    gear.add(wheel);
  };
  mkGear(0, -L * 0.26, 1.3);
  mkGear(-1.25, L * 0.08, 1.4);
  mkGear(1.25, L * 0.08, 1.4);
  gear.visible = false;
  group.add(gear);

  let abLevel = 0;
  let gearOn = false;
  return {
    group,
    length: L,
    setAB(level) {
      abLevel = Math.max(0, Math.min(1, level));
      for (const n of nozzles) n.material.color.setHex(abLevel > 0.05 ? 0xffc070 : enemy ? 0x7a2a1a : 0x8a3a18);
      for (const f of flames) {
        f.flame.visible = abLevel > 0.05;
        f.core.visible = abLevel > 0.05;
        f.flame.scale.set(0.8 + abLevel * 0.3, 0.5 + abLevel * 0.7, 0.8 + abLevel * 0.3);
        f.flame.material.opacity = 0.28 + abLevel * 0.34;
        f.core.scale.set(0.8 + abLevel * 0.3, 0.4 + abLevel * 0.9, 0.8 + abLevel * 0.3);
      }
    },
    setGear(on) {
      if (gearOn === on) return;
      gearOn = on;
      gear.visible = on;
    },
    setVisible(v) {
      group.visible = v;
    },
  };
}
