// Modelos GLB reales para los aviones de los demás pilotos en el online.
// La cabina del jugador no usa estos modelos: se queda como está.
import * as THREE from 'three';
import { remoteModelFor } from './remotemap.js';

const _gltfCache = new Map();

function modelUrl(file) {
  const base = (import.meta.env && import.meta.env.BASE_URL) || '/';
  return `${base.endsWith('/') ? base : base + '/'}models/${file}`;
}

/** Carga (una sola vez por archivo) la escena GLTF del modelo. */
export function loadRemoteGltf(file) {
  if (_gltfCache.has(file)) return _gltfCache.get(file);
  const p = import('three/addons/loaders/GLTFLoader.js')
    .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(modelUrl(file)))
    .then((gltf) => gltf.scene)
    .catch((err) => {
      _gltfCache.delete(file);
      throw err;
    });
  _gltfCache.set(file, p);
  return p;
}

/** Prepara un material del GLB para el juego (compartido por instancias). */
function tuneMaterials(root, enemy) {
  const cache = new Map();
  const tint = new THREE.Color(0x8f3a32);
  // Piezas de interior (se ocultan de lejos: LOD para ahorrar draw calls en móvil).
  const interior = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.receiveShadow = false;
    // Tren de aterrizaje oculto: los aviones remotos vuelan, ahorra draw calls.
    if (/^Wheel/i.test(o.name) || /gear|strut/i.test(o.name)) {
      o.visible = false;
      return;
    }
    if (/seat|panel|screen|stick|interior|cockpit_|hud|instrument|pedal/i.test(o.name)) {
      interior.push(o);
    }
    const src = o.material;
    const list = Array.isArray(src) ? src : [src];
    const tuned = list.map((m) => {
      const key = `${m.uuid}:${enemy ? 1 : 0}`;
      if (cache.has(key)) return cache.get(key);
      const name = m.name || '';
      const out = new THREE.MeshStandardMaterial();
      out.name = name;
      out.color.copy(m.color || new THREE.Color(0x8c949c));
      out.map = m.map || null;
      out.transparent = !!m.transparent;
      out.opacity = m.opacity;
      out.side = m.side;
      const isCanopy = /canopy/i.test(name);
      const isLamp = /lamp/i.test(name);
      const isScreen = /screen/i.test(name);
      const isFab = /tyre|seat|panel|plastic|exhaust/i.test(name);
      if (isCanopy) {
        out.transparent = true;
        out.opacity = 0.5;
        out.color.set(0x16293c);
        out.metalness = 0.85;
        out.roughness = 0.08;
        out.depthWrite = false;
      } else {
        out.metalness = /steel|aluminium|dark_metal|nozzle/i.test(name) ? 0.8 : 0.45;
        out.roughness = isFab ? 0.82 : 0.42;
        out.depthWrite = true;
        out.envMapIntensity = /paint|aluminium|steel|canopy|nozzle/i.test(name) ? 1.25 : 1.0;
      }
      if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.01) {
        out.emissive.copy(m.emissive);
        out.emissiveIntensity = isScreen ? 1.5 : 2.2;
      }
      // Librea enemiga: tinte rojizo en las pinturas, sin tocar luces ni cabina.
      if (enemy && /paint|aluminium/i.test(name)) {
        out.color.lerp(tint, 0.5);
      }
      cache.set(key, out);
      return out;
    });
    o.material = Array.isArray(src) ? tuned : tuned[0];
  });
  return { interior };
}

function makeFlames(radius, zTail) {
  const group = new THREE.Group();
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(radius, radius * 7, 10, 1, true), flameMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0, 0, zTail + radius * 3.4);
  group.add(flame);
  const core = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.5, radius * 4, 8, 1, true), coreMat);
  core.rotation.x = Math.PI / 2;
  core.position.set(0, 0, zTail + radius * 1.9);
  group.add(core);
  group.visible = false;
  return { group, flame, core };
}

/**
 * Crea el modelo remoto (GLB) con la misma interfaz que buildJet(), pero con carga asíncrona.
 * Mientras carga devuelve el grupo con el modelo procedural de reserva.
 */
export function buildRemoteJet(jetDef, { enemy = false, roundel = null, fallback = null } = {}) {
  const group = new THREE.Group();
  const def = jetDef.visual;
  const file = remoteModelFor(jetDef.id);
  const holder = new THREE.Group();
  group.add(holder);
  let flamePair = null;
  if (fallback) {
    fallback.group.position.set(0, 0, 0);
    holder.add(fallback.group);
  }
  let ab = 0;
  let disposed = false;
  let current = fallback;
  let interior = [];
  let detailOn = true;

  loadRemoteGltf(file)
    .then((src) => {
      if (disposed) return;
      const model = src.clone(true);
      const tuned = tuneMaterials(model, enemy);
      interior = tuned.interior;
      detailOn = false;
      for (const m of interior) m.visible = false;
      // Los GLB miran a +Z; en MachOne el morro es -Z.
      model.rotation.y = Math.PI;
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const scale = def.len / Math.max(0.001, size.z);
      model.position.sub(center);
      const wrap = new THREE.Group();
      wrap.add(model);
      wrap.scale.setScalar(scale);
      wrap.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(wrap);
      const s2 = b2.getSize(new THREE.Vector3());
      flamePair = makeFlames(Math.min(0.55, Math.max(0.3, s2.y * 0.1)), s2.z * 0.44);
      wrap.add(flamePair.group);
      holder.clear();
      holder.add(wrap);
      current = wrap;
    })
    .catch((err) => {
      console.warn('[remotemodel] no se pudo cargar', file, err);
    });

  return {
    group,
    length: def.len,
    setAB(level) {
      ab = Math.max(0, Math.min(1, level));
      if (flamePair) {
        flamePair.group.visible = ab > 0.05;
        flamePair.flame.scale.set(0.8 + ab * 0.3, 0.5 + ab * 0.7, 0.8 + ab * 0.3);
        flamePair.flame.material.opacity = 0.28 + ab * 0.34;
        flamePair.core.scale.set(0.8 + ab * 0.3, 0.4 + ab * 0.9, 0.8 + ab * 0.3);
      }
      if (current && current.setAB) current.setAB(ab);
    },
    setGear() {
      /* el tren ya va recogido en los modelos remotos */
    },
    setVisible(v) {
      group.visible = v;
    },
    /** LOD: 1 = interior visible (cerca), 0 = solo exterior (lejos o en móvil). */
    setDetail(level) {
      const on = !!level;
      if (on === detailOn) return;
      detailOn = on;
      for (const m of interior) m.visible = on;
    },
    dispose() {
      disposed = true;
      if (current && current.dispose) current.dispose();
    },
  };
}
