// Modelos de caza 100% procedurales a partir de la ficha visual de cada avión.
// Incluye superficies de control animadas, tren retráctil, postquemador con detalles,
// luces de navegación, pilones con misiles y desgaste de pintura.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundelTexture } from '../world/textures.js';
import { clamp } from '../core/rng.js';

// Caja con chaflán: sustituye a las cajas duras (biseles redondeados de 1 segmento)
function bevelBox(w, h, d, r = Math.max(0.012, Math.min(w, h, d) * 0.12)) {
  // caja subdividida: mueve los vértices hacia dentro según la distancia al borde (chaflán suave)
  const geo = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
  const pos = geo.attributes.position;
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const rr = Math.min(r, hw * 0.9, hh * 0.9, hd * 0.9);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // distancia normalizada al borde más cercano en cada eje
    const ex = Math.max(0, 1 - (hw - Math.abs(x)) / rr);
    const ey = Math.max(0, 1 - (hh - Math.abs(y)) / rr);
    const ez = Math.max(0, 1 - (hd - Math.abs(z)) / rr);
    const corner = ex * ey + ey * ez + ex * ez;
    const k = 1 - Math.min(1, corner) * 0.16;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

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
  const geo = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.07, bevelSegments: 2 });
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
  const geo = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.06, bevelSegments: 2 });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

// Textura de desgaste/juntas de panel (compartida por todos los cazas).
let _wearTex = null;
function wearTexture() {
  if (_wearTex) return _wearTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e2e2e2';
  g.fillRect(0, 0, 256, 256);
  let seed = 1234;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // manchas de suciedad y aceite
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 4 + rnd() * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rnd() < 0.5 ? 70 : 40},${rnd() < 0.5 ? 66 : 44},${rnd() < 0.5 ? 58 : 46},${0.025 + rnd() * 0.04})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
  // líneas de panel
  g.strokeStyle = 'rgba(30,34,38,0.2)';
  g.lineWidth = 1.4;
  for (let i = 1; i < 8; i++) {
    g.beginPath();
    g.moveTo(0, i * 32 + (rnd() - 0.5) * 5);
    g.lineTo(256, i * 32 + (rnd() - 0.5) * 5);
    g.stroke();
  }
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.moveTo(i * 42 + (rnd() - 0.5) * 6, 0);
    g.lineTo(i * 42 + (rnd() - 0.5) * 6, 256);
    g.stroke();
  }
  // remaches
  g.fillStyle = 'rgba(40,44,48,0.22)';
  for (let y = 16; y < 256; y += 32) for (let x = 10; x < 256; x += 36) g.fillRect(x, y, 2, 2);
  _wearTex = new THREE.CanvasTexture(c);
  _wearTex.wrapS = THREE.RepeatWrapping;
  _wearTex.wrapT = THREE.RepeatWrapping;
  _wearTex.colorSpace = THREE.SRGBColorSpace;
  return _wearTex;
}

const matCache = new Map();
function jetMaterials(v, enemy) {
  const key = `${v.body}:${v.accent}:${v.trim}:${v.roundel}:${enemy ? 1 : 0}`;
  if (matCache.has(key)) return matCache.get(key);
  const bodyColor = enemy ? new THREE.Color(v.body).multiplyScalar(0.45).getHex() : v.body;
  const accentColor = enemy ? 0xb8382e : v.accent;
  const wear = wearTexture();
  const mats = {
    // PBR: fuselaje metálico con pintura satinada, desgaste y barniz suave (clearcoat) que refleja el cielo
    body: (() => {
      const m = new THREE.MeshPhysicalMaterial({ color: bodyColor, metalness: 0.62, roughness: 0.37, map: wear, envMapIntensity: 1.2, clearcoat: 0.45, clearcoatRoughness: 0.32 });
      return m;
    })(),
    accent: new THREE.MeshStandardMaterial({ color: accentColor, metalness: 0.45, roughness: 0.45, envMapIntensity: 1.0 }),
    trim: new THREE.MeshStandardMaterial({ color: v.trim, metalness: 0.55, roughness: 0.48, envMapIntensity: 1.0 }),
    // cristal de la cabina: transmisión física (se ve el interior a través) + brillo del cielo.
    // Opaco en la lista de render (no 'transparent') porque la transmisión de three usa el pase opaco;
    // la transparencia real viene de `transmission`.
    glass: new THREE.MeshPhysicalMaterial({ color: 0xcfe8f2, metalness: 0.0, roughness: 0.03, transmission: 0.86, thickness: 0.35, ior: 1.45, emissive: 0x16283a, emissiveIntensity: 0.25, envMapIntensity: 1.9 }),
    nozzle: new THREE.MeshStandardMaterial({ color: 0x2b2f35, metalness: 0.92, roughness: 0.32, envMapIntensity: 1.3 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 }),
    // hojas de desgaste / suciedad en los bordes (aletas, radomo y tobera)
    weathered: new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.82, metalness: 0.3, map: wear, envMapIntensity: 0.9 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xcfd6dd, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.2 }),
    missile: new THREE.MeshStandardMaterial({ color: 0xe4e8ec, metalness: 0.4, roughness: 0.45 }),
    missileTip: new THREE.MeshStandardMaterial({ color: 0xc23a2e, metalness: 0.3, roughness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x101418, roughness: 0.9, metalness: 0.2 }),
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
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.34, L * 0.78, 14, 1), mats.body);
  fus.rotation.x = Math.PI / 2;
  fus.scale.set(0.95, 0.72, 1);
  fus.position.set(0, 0, L * 0.08);
  fus.castShadow = true;
  group.add(fus);
  // lomo (columna dorsal) y panza
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, L * 0.44, 8, 1), mats.body);
  spine.rotation.x = Math.PI / 2;
  spine.scale.set(0.9, 0.55, 1);
  spine.position.set(0, 0.52, L * 0.14);
  group.add(spine);
  const belly = new THREE.Mesh(bevelBox(0.9, 0.22, L * 0.34), mats.trim);
  belly.position.set(0, -0.56, L * 0.05);
  group.add(belly);

  // Morro
  const noseLen = L * 0.36 + v.nose * 0.22;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.62, noseLen, 14), mats.body);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(0.95, 0.72, 1);
  nose.position.set(0, 0, -L * 0.31 - noseLen * 0.5 + 0.1);
  nose.castShadow = true;
  group.add(nose);
  // punta de morro (radomo) y tubo de Pitot
  const radome = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.4, 10), mats.trim);
  radome.rotation.x = -Math.PI / 2;
  radome.scale.set(0.95, 0.72, 1);
  radome.position.set(0, 0, -L * 0.31 - noseLen + 0.6);
  group.add(radome);
  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.5, 5), mats.steel);
  pitot.rotation.x = Math.PI / 2;
  pitot.position.set(0, -0.05, -L * 0.31 - noseLen - 0.35);
  group.add(pitot);

  // Cabina
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mats.glass);
  canopy.scale.set(0.55, 0.5, L * 0.185);
  canopy.position.set(0, 0.5, -L * 0.24);
  group.add(canopy);
  // Interior de la cabina: asiento, piloto (casco) y panel, visibles a través del cristal transmisivo
  const canopyInt = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.16), mats.dark);
  seat.position.set(0, 0.42, -L * 0.24 + 0.35);
  canopyInt.add(seat);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), mats.weathered);
  helmet.position.set(0, 0.55, -L * 0.24 + 0.12);
  helmet.castShadow = false;
  canopyInt.add(helmet);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.05), mats.dark);
  visor.position.set(0, 0.56, -L * 0.24 - 0.03);
  canopyInt.add(visor);
  group.add(canopyInt);
  const canopyFrame = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 6, 12, Math.PI), mats.trim);
  canopyFrame.rotation.y = Math.PI / 2;
  canopyFrame.position.set(0, 0.46, -L * 0.24 + L * 0.05);
  group.add(canopyFrame);

  // Tomas de aire
  if (v.twinEngine) {
    for (const sx of [-1, 1]) {
      const intake = new THREE.Mesh(bevelBox(0.52, 0.52, L * 0.32), mats.trim);
      intake.position.set(sx * 0.72, -0.22, -L * 0.03);
      group.add(intake);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.2), mats.body);
      lip.position.set(sx * 0.72, -0.22, -L * 0.03 - L * 0.16);
      group.add(lip);
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.06), mats.dark);
      mouth.position.set(sx * 0.72, -0.22, -L * 0.03 - L * 0.16 - 0.1);
      group.add(mouth);
    }
  } else {
    const intake = new THREE.Mesh(bevelBox(0.66, 0.5, L * 0.3), mats.trim);
    intake.position.set(0, -0.52, -L * 0.06);
    group.add(intake);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.06), mats.dark);
    mouth.position.set(0, -0.52, -L * 0.06 - L * 0.15 - 0.02);
    group.add(mouth);
  }

  // Alas + alerones animados
  const wingRootZ = v.delta ? L * 0.16 : L * 0.07;
  const rootChord = v.delta ? v.wingChord * 1.28 : v.wingChord;
  const sweep = v.delta ? halfSpan * 0.92 : v.sweep;
  const tipChord = v.delta ? Math.max(0.5, v.tipChord * 0.45) : v.tipChord;
  const stabZ = L * 0.42;
  const stabHalf = v.span * 0.155;
  const stabSweep = v.delta ? 1.5 : 1.35;
  const ailerons = [];
  const elevators = [];
  for (const mirror of [false, true]) {
    const w = new THREE.Mesh(wingGeometry({ chordRoot: rootChord, sweep, halfSpan: halfSpan - 0.45, tipChord, thickness: 0.16, mirror }), mats.body);
    w.position.set(0, v.wingY, wingRootZ);
    w.castShadow = true;
    group.add(w);
    // borde de ataque acentuado
    const edge = new THREE.Mesh(wingGeometry({ chordRoot: rootChord * 0.22, sweep: sweep * 0.99, halfSpan: halfSpan - 0.45, tipChord: tipChord * 0.35, thickness: 0.19, mirror }), mats.accent);
    edge.position.set(0, v.wingY + 0.01, wingRootZ - rootChord * 0.4);
    group.add(edge);
    // alerón: bisagra en el borde de salida del ala (tramo exterior)
    const sx = mirror ? -1 : 1;
    const hingeX = sx * (halfSpan - 0.45) * 0.58;
    const t = 0.58;
    const hingeZ = wingRootZ + (-rootChord * 0.48) + (sweep * t) * 0.55;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, v.wingY, hingeZ);
    pivot.rotation.y = sx * Math.atan2(sweep, halfSpan - 0.45) * 0.9;
    const chordA = Math.max(0.6, (tipChord + rootChord) * 0.16);
    const lenA = (halfSpan - 0.45) * 0.42;
    const flap = new THREE.Mesh(bevelBox(lenA, 0.075, chordA), mats.accent);
    flap.position.set(sx * lenA * 0.5, 0, chordA * 0.42);
    pivot.add(flap);
    group.add(pivot);
    ailerons.push({ pivot, sx });

    // Estabilizador horizontal + timón de profundidad
    const st = new THREE.Mesh(wingGeometry({ chordRoot: v.delta ? 2.3 : 2.5, sweep: stabSweep, halfSpan: stabHalf, tipChord: 0.75, thickness: 0.1, mirror }), mats.body);
    st.position.set(0, 0.02, stabZ);
    group.add(st);
    const ep = new THREE.Group();
    ep.position.set(sx * stabHalf * 0.58, 0.02, stabZ + (v.delta ? 2.3 : 2.5) * -0.48 + stabSweep * 0.28);
    ep.rotation.y = sx * Math.atan2(stabSweep, stabHalf) * 0.9;
    const ef = new THREE.Mesh(bevelBox(stabHalf * 0.78, 0.06, 0.55), mats.body);
    ef.position.set(sx * stabHalf * 0.39, 0, 0.24);
    ep.add(ef);
    group.add(ep);
    elevators.push({ pivot: ep, sx });

    // Pilones con misiles bajo las alas
    const pyX = sx * halfSpan * 0.42;
    const pylon = new THREE.Mesh(bevelBox(0.16, 0.32, 1.7), mats.trim);
    pylon.position.set(pyX, v.wingY - 0.24, wingRootZ + 0.5 * 0.2);
    group.add(pylon);
    const ms = new THREE.CylinderGeometry(0.11, 0.11, 2.6, 6);
    ms.rotateX(Math.PI / 2);
    const mis = new THREE.Mesh(ms, mats.missile);
    mis.position.set(pyX, v.wingY - 0.5, wingRootZ + 0.1);
    mis.castShadow = false;
    group.add(mis);
    const tipGeo = new THREE.ConeGeometry(0.11, 0.55, 6);
    tipGeo.rotateX(-Math.PI / 2);
    const tip = new THREE.Mesh(tipGeo, mats.missileTip);
    tip.position.set(pyX, v.wingY - 0.5, wingRootZ + 0.1 - 1.55);
    group.add(tip);
    for (const fs of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, 0.36), mats.trim);
      fin.position.set(pyX + fs * 0.17, v.wingY - 0.5, wingRootZ + 0.1 + 1.1);
      group.add(fin);
    }

    // Luces de navegación en la punta del ala (roja a babor, verde a estribor)
    const navMat = new THREE.MeshBasicMaterial({ color: sx < 0 ? 0xff3b2f : 0x3bff6a, toneMapped: false });
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), navMat);
    nav.position.set(sx * (halfSpan - 0.38), v.wingY + 0.02, wingRootZ - sweep - tipChord + 0.35);
    group.add(nav);
  }
  // Canards
  if (v.canards) {
    for (const mirror of [false, true]) {
      const c = new THREE.Mesh(wingGeometry({ chordRoot: 2.3, sweep: 1.5, halfSpan: 1.85, tipChord: 0.55, thickness: 0.12, mirror }), mats.body);
      c.position.set(0, 0.12, -L * 0.28);
      group.add(c);
    }
  }

  // Derivas verticales + timones de dirección
  const tails = v.twinTail ? [-v.tailX, v.tailX] : [0];
  const rudders = [];
  for (const tx of tails) {
    const fin = new THREE.Mesh(finGeometry({ chord: v.tailChord, height: v.tailHeight, sweep: v.tailSweep, tipChord: 1.05 }), mats.body);
    fin.position.set(tx, 0.34, L * 0.3);
    if (v.twinTail) fin.rotation.z = tx < 0 ? 0.1 : -0.1;
    fin.castShadow = true;
    group.add(fin);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 1.6), mats.accent);
    tip.position.set(tx * (v.twinTail ? 1.06 : 1), 0.34 + v.tailHeight, L * 0.3 - v.tailSweep - 0.6);
    group.add(tip);
    // timón: bisagra vertical en el borde de salida
    const rp = new THREE.Group();
    rp.position.set(tx, 0.34 + v.tailHeight * 0.32, L * 0.3 - v.tailChord + v.tailSweep * 0.3);
    const rMesh = new THREE.Mesh(bevelBox(0.1, v.tailHeight * 0.62, 0.62), mats.trim);
    rMesh.position.set(0, v.tailHeight * 0.27, 0.3);
    rp.add(rMesh);
    group.add(rp);
    rudders.push(rp);
  }
  // Baliza anticolisión en la deriva y antena
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a20, toneMapped: false });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), beaconMat);
  beacon.position.set(0, 0.34 + v.tailHeight + 0.28, L * 0.3 - v.tailSweep - 0.6);
  group.add(beacon);
  const antenna = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.5), mats.trim);
  antenna.position.set(0, 0.62, L * 0.08);
  group.add(antenna);

  // Motores / toberas + postquemador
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
    const petal = new THREE.Mesh(new THREE.CylinderGeometry(engR * 1.02, engR * 1.04, 0.34, 12, 1, true), mats.trim);
    petal.rotation.x = Math.PI / 2;
    petal.position.set(ex, -0.02, tailZ - 0.55);
    group.add(petal);
    // disco interior
    const glowMat = new THREE.MeshBasicMaterial({ color: enemy ? 0x7a2a1a : 0x8a3a18 });
    const glow = new THREE.Mesh(new THREE.CircleGeometry(engR * 0.8, 12), glowMat);
    glow.position.set(ex, -0.02, tailZ + 0.6);
    group.add(glow);
    nozzles.push(glow);
    // llama de postquemador: cono exterior, núcleo y diamantes de choque
    const fMat = new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(engR * 0.62, 4.8, 12, 1, true), fMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(ex, -0.02, tailZ + 0.7 + 2.4);
    flame.visible = false;
    group.add(flame);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const core = new THREE.Mesh(new THREE.ConeGeometry(engR * 0.32, 2.6, 8, 1, true), coreMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(ex, -0.02, tailZ + 0.7 + 1.3);
    core.visible = false;
    group.add(core);
    const diamonds = new THREE.Group();
    const dMat = new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Mesh(new THREE.ConeGeometry(engR * (0.34 - i * 0.07), 0.55, 8, 1, true), dMat);
      d.rotation.x = Math.PI / 2;
      d.position.set(ex, -0.02, tailZ + 1.0 + i * 1.05);
      diamonds.add(d);
    }
    diamonds.visible = false;
    group.add(diamonds);
    flames.push({ flame, core, diamonds });
  }

  // Emblemas en las alas
  const rk = enemy ? roundel || 'jp' : roundel || v.roundel;
  if (rk && rk !== 'none') {
    const rMat = new THREE.MeshBasicMaterial({ map: roundelTexture(rk), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const sx of [-1, 1]) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), rMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(sx * halfSpan * 0.6, v.wingY + 0.13, wingRootZ + 0.2);
      group.add(decal);
    }
  }

  // Tren de aterrizaje retráctil (para la catapulta)
  const gear = new THREE.Group();
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const legs = [];
  const mkGear = (x, z, len, foldDir) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.1, z);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 6), mats.trim);
    strut.position.set(0, -len / 2, 0);
    pivot.add(strut);
    const wheel = new THREE.Mesh(wheelGeo, mats.tire);
    wheel.position.set(0, -len, 0);
    pivot.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 8), mats.steel);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(0, -len, 0);
    pivot.add(hub);
    gear.add(pivot);
    legs.push({ pivot, foldDir });
  };
  mkGear(0, -L * 0.26, 1.3, 1);
  mkGear(-1.25, L * 0.08, 1.4, -1);
  mkGear(1.25, L * 0.08, 1.4, -1);
  gear.visible = false;
  group.add(gear);

  // ---------- Optimización: fusiona las piezas estáticas por material (menos draw calls en móvil) ----------
  const dynamic = new Set([beacon, ...nozzles, ...flames.flatMap((f) => [f.flame, f.core])]);
  const buckets = new Map();
  for (const c of [...group.children]) {
    if (!c.isMesh || dynamic.has(c)) continue;
    const key = c.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat: c.material, geos: [] });
    c.updateMatrix();
    const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
    g.applyMatrix4(c.matrix);
    buckets.get(key).geos.push(g);
    group.remove(c);
  }
  for (const { mat, geos } of buckets.values()) {
    if (!geos.length) continue;
    let merged = null;
    try {
      merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    } catch {
      merged = null;
    }
    if (merged) {
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = mat !== mats.glass && mat !== mats.missile && mat !== mats.missileTip;
      group.add(m);
    } else {
      // si la fusión fallase, se conservan las piezas originales
      for (let i = 0; i < geos.length; i++) group.add(new THREE.Mesh(geos[i], mat));
    }
  }

  let abLevel = 0;
  let gearTarget = 0; // 0 arriba, 1 abajo
  let gearExt = 0;
  let ctrl = { elevator: 0, aileron: 0, rudder: 0 };
  const ONE = { pitch: 1, roll: 1, yaw: 1 };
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
      for (const n of nozzles) n.material.color.setHex(abLevel > 0.05 ? 0xffc070 : enemy ? 0x7a2a1a : 0x8a3a18);
      for (const f of flames) {
        const on = abLevel > 0.05;
        f.flame.visible = on;
        f.core.visible = on;
        f.diamonds.visible = on;
        f.flame.scale.set(0.8 + abLevel * 0.3, 0.5 + abLevel * 0.7, 0.8 + abLevel * 0.3);
        f.flame.material.opacity = 0.28 + abLevel * 0.36;
        f.core.scale.set(0.8 + abLevel * 0.3, 0.4 + abLevel * 0.9, 0.8 + abLevel * 0.3);
        f.diamonds.scale.setScalar(0.7 + abLevel * 0.45);
      }
    },
    /** Superficies de control: pitch/roll/yaw en -1..1. */
    setControls(pitch, roll, yaw) {
      const p = clamp(pitch || 0, -1, 1) * ONE.pitch;
      const r = clamp(roll || 0, -1, 1) * ONE.roll;
      const y = clamp(yaw || 0, -1, 1) * ONE.yaw;
      ctrl.elevator = p * 0.4;
      ctrl.aileron = r * 0.36;
      ctrl.rudder = y * 0.32;
      for (const a of ailerons) a.pivot.rotation.x = -ctrl.aileron * a.sx * 1.0;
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
      // tren: animación suave
      if (gearExt !== gearTarget) {
        const speed = 1 / 0.55;
        if (gearExt < gearTarget) gearExt = Math.min(gearTarget, gearExt + dt * speed);
        else gearExt = Math.max(gearTarget, gearExt - dt * speed);
        const e = gearExt * gearExt * (3 - 2 * gearExt);
        fold(e);
      }
      // baliza intermitente y parpadeo de postquemador
      beacon.visible = Math.sin(time * 5.2) > 0.55;
      if (abLevel > 0.05) {
        const fl = 0.9 + 0.1 * Math.sin(time * 47 + L);
        for (const f of flames) {
          f.flame.scale.x = (0.8 + abLevel * 0.3) * fl;
          f.flame.scale.z = (0.8 + abLevel * 0.3) * fl;
        }
      }
    },
  };
}
