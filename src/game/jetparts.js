// Piezas y materiales compartidos por los modelos procedurales de caza (Fase 3).
import * as THREE from 'three';

// Caja con chaflán suave (sustituye a las cajas duras)
export function bevelBox(w, h, d, r = Math.max(0.012, Math.min(w, h, d) * 0.14)) {
  const geo = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
  const pos = geo.attributes.position;
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const rr = Math.min(r, hw * 0.9, hh * 0.9, hd * 0.9);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ex = Math.max(0, 1 - (hw - Math.abs(x)) / rr);
    const ey = Math.max(0, 1 - (hh - Math.abs(y)) / rr);
    const ez = Math.max(0, 1 - (hd - Math.abs(z)) / rr);
    const corner = ex * ey + ey * ez + ex * ez;
    const k = 1 - Math.min(1, corner) * 0.15;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// Fuselaje por secciones: anillos superelípticos unidos de morro a cola.
// Cada sección: { z, w (ancho total), h (alto total), y (centro vertical) }.
export function loftGeometry(sections, radial = 20, n = 2.35) {
  const pos = [];
  const uv = [];
  const idx = [];
  const rows = sections.length;
  for (let i = 0; i < rows; i++) {
    const s = sections[i];
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const si = Math.sin(a);
      const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * (s.w / 2);
      const y = s.y + Math.sign(si) * Math.pow(Math.abs(si), 2 / n) * (s.h / 2);
      pos.push(x, y, s.z);
      uv.push(j / radial, i / (rows - 1));
    }
  }
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b = i * radial + ((j + 1) % radial);
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + ((j + 1) % radial);
      idx.push(a, b, c, b, d, c);
    }
  }
  // Tapas (morro y cola) con un vértice central
  const first = sections[0];
  const last = sections[rows - 1];
  const fci = pos.length / 3;
  pos.push(0, first.y, first.z);
  uv.push(0.5, 0);
  const lci = fci + 1;
  pos.push(0, last.y, last.z);
  uv.push(0.5, 1);
  for (let j = 0; j < radial; j++) {
    const a = j;
    const b = (j + 1) % radial;
    idx.push(fci, b, a);
    const na = (rows - 1) * radial + j;
    const nb = (rows - 1) * radial + ((j + 1) % radial);
    idx.push(lci, na, nb);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Ala/plano: planta en (x = envergadura, y = cuerda hacia el morro) extruida en Y.
export function wingGeometry({ chordRoot, sweep, halfSpan, tipChord, thickness = 0.15, mirror = false, lerx = 0 }) {
  const s = new THREE.Shape();
  const front = chordRoot * 0.52;
  const back = -chordRoot * 0.48;
  const sx = mirror ? -1 : 1;
  if (lerx > 0) {
    s.moveTo(0, front + lerx);
    s.lineTo(sx * halfSpan * 0.22, front + lerx * 0.42);
    s.lineTo(sx * halfSpan, front - sweep);
  } else {
    s.moveTo(0, front);
    s.lineTo(sx * halfSpan, front - sweep);
  }
  s.lineTo(sx * halfSpan, front - sweep - tipChord);
  s.lineTo(0, back);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.05, bevelSegments: 1 });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// Deriva vertical: planta en (x = barrido hacia atrás, y = altura) extruida en X.
export function finGeometry({ chord, height, sweep, tipChord, thickness = 0.13 }) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(sweep, height);
  s.lineTo(sweep + tipChord, height);
  s.lineTo(chord, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.045, bevelSegments: 1 });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

// Textura de desgaste/juntas de panel (compartida por todos los cazas).
let _wearTex = null;
export function wearTexture() {
  if (_wearTex) return _wearTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f1f1f1';
  g.fillRect(0, 0, 256, 256);
  let seed = 1234;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // manchas suaves de suciedad y aceite (más marcadas que antes para que se lean de lejos)
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 6 + rnd() * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rnd() < 0.5 ? 58 : 34},${rnd() < 0.5 ? 54 : 36},${rnd() < 0.5 ? 46 : 38},${0.04 + rnd() * 0.06})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
  // regueros de escape (franjas suaves a lo largo, como hollín en el sentido de la marcha)
  for (let i = 0; i < 14; i++) {
    const x = rnd() * 256;
    const w = 3 + rnd() * 9;
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, 'rgba(30,28,24,0)');
    gr.addColorStop(0.5, `rgba(30,28,24,${0.05 + rnd() * 0.07})`);
    gr.addColorStop(1, 'rgba(30,28,24,0)');
    g.fillStyle = gr;
    g.fillRect(x, 0, w, 256);
  }
  // líneas de panel y remaches
  g.strokeStyle = 'rgba(22,26,30,0.3)';
  g.lineWidth = 1.4;
  for (let i = 1; i < 8; i++) {
    g.beginPath();
    g.moveTo(0, i * 32 + (rnd() - 0.5) * 4);
    g.lineTo(256, i * 32 + (rnd() - 0.5) * 4);
    g.stroke();
  }
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.moveTo(i * 42 + (rnd() - 0.5) * 5, 0);
    g.lineTo(i * 42 + (rnd() - 0.5) * 5, 256);
    g.stroke();
  }
  g.fillStyle = 'rgba(20,22,26,0.32)';
  for (let i = 0; i < 90; i++) g.fillRect(rnd() * 256, rnd() * 256, 1.3, 1.3);
  _wearTex = new THREE.CanvasTexture(c);
  _wearTex.wrapS = THREE.RepeatWrapping;
  _wearTex.wrapT = THREE.RepeatWrapping;
  _wearTex.colorSpace = THREE.SRGBColorSpace;
  return _wearTex;
}

const matCache = new Map();
export function jetMaterials(v, enemy) {
  const key = `${v.body}:${v.accent}:${v.trim}:${enemy ? 1 : 0}`;
  if (matCache.has(key)) return matCache.get(key);
  const bodyColor = enemy ? new THREE.Color(v.body).multiplyScalar(0.62).getHex() : v.body;
  const accentColor = enemy ? 0xb8382e : v.accent;
  const wear = wearTexture();
  const mats = {
    // PBR ligero: pintura metálica satinada que refleja el cielo (environment del mundo).
    // El mapa de desgaste hace de color y de rugosidad: las manchas y juntas cambian el brillo.
    body: new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.84, roughness: 0.34, map: wear, roughnessMap: wear, envMapIntensity: 1.2, emissive: bodyColor, emissiveIntensity: 0.02 }),
    accent: new THREE.MeshStandardMaterial({ color: accentColor, metalness: 0.6, roughness: 0.4, map: wear, roughnessMap: wear, envMapIntensity: 1.1, emissive: accentColor, emissiveIntensity: 0.02 }),
    trim: new THREE.MeshStandardMaterial({ color: v.trim, metalness: 0.76, roughness: 0.42, map: wear, roughnessMap: wear, envMapIntensity: 1.1, emissive: v.trim, emissiveIntensity: 0.015 }),
    // cristal de cabina: PBR barato (sin pase de transmisión) con brillo fuerte del cielo
    glass: new THREE.MeshPhysicalMaterial({ color: 0x2b4f6b, metalness: 0.25, roughness: 0.04, transparent: true, opacity: 0.34, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 3.0, depthWrite: false, side: THREE.DoubleSide }),
    nozzle: new THREE.MeshStandardMaterial({ color: 0x24282d, metalness: 0.95, roughness: 0.28, map: wear, roughnessMap: wear, envMapIntensity: 1.5 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 }),
    weathered: new THREE.MeshStandardMaterial({ color: 0x343a40, roughness: 0.8, metalness: 0.35, envMapIntensity: 1.0 }),
    steel: null, // se asigna abajo (comparte material con el misil)
    missile: new THREE.MeshStandardMaterial({ color: 0xe4e8ec, metalness: 0.4, roughness: 0.42 }),
    missileTip: new THREE.MeshStandardMaterial({ color: 0xc23a2e, metalness: 0.3, roughness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0f1317, roughness: 0.88, metalness: 0.2 }),
  };
  // Un avión = un draw call por material: acero→misil, punta de misil→acento, piezas oscuras→desgastado
  mats.steel = mats.missile;
  mats.missileTip = mats.accent;
  mats.dark = mats.weathered;
  matCache.set(key, mats);
  return mats;
}
