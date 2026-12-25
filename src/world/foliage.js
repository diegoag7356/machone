// Vegetación instanciada: pinos y arbustos con balanceo por viento en el shader (1 draw call cada grupo).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Geometría de pino: tronco + 3 pisos de cono. Devuelve una geometría fusionada con atributo aSway. */
function pineGeometry() {
  const parts = [];
  const addSway = (geo, h0, h1) => {
    const pos = geo.attributes.position;
    const sway = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) sway[i] = (pos.getY(i) - h0) / Math.max(0.001, h1 - h0);
    geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    parts.push(geo);
  };
  // tronco (hasta y=4.2, sin balanceo en la base)
  const tronco = new THREE.CylinderGeometry(0.35, 0.55, 4.2, 6, 1);
  tronco.translate(0, 2.1, 0);
  addSway(tronco, 0, 10);
  // tres conos de copa
  const pisos = [
    [3.9, 4.3, 6.2, 0.0],
    [3.2, 4.0, 9.6, 0.0],
    [2.4, 3.5, 12.9, 0.0],
  ];
  for (const [r, h, y] of pisos) {
    const c = new THREE.ConeGeometry(r, h, 7, 1, false);
    c.translate(0, y, 0);
    addSway(c, 2.0, 14.5);
    parts.push(c);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Geometría de arbusto: dos esferas achatadas un poco desordenadas. */
function shrubGeometry() {
  const parts = [];
  const addSway = (geo, y0, y1) => {
    const pos = geo.attributes.position;
    const sway = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) sway[i] = Math.max(0, Math.min(1, (pos.getY(i) - y0) / Math.max(0.001, y1 - y0)));
    geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    parts.push(geo);
  };
  const a = new THREE.SphereGeometry(1.3, 7, 5);
  a.scale(1.2, 0.8, 1.2);
  a.translate(0, 0.9, 0);
  addSway(a, 0.1, 2.2);
  const b = new THREE.SphereGeometry(0.95, 6, 4);
  b.scale(1.1, 0.7, 1.1);
  b.translate(0.9, 0.65, 0.35);
  addSway(b, 0.1, 2.2);
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

let _pineGeo = null;
let _shrubGeo = null;

/**
 * Crea un bosque instanciado.
 * @param {object} o
 * @param {number} o.count pinos
 * @param {number} o.shrubs arbustos
 * @param {number} o.radius radio de reparto
 * @param {[number, number]} o.center centro en x,z
 * @param {(x:number,z:number)=>number} o.heightAt altura del terreno (para plantar en la ladera)
 * @param {(x:number,z:number)=>boolean} o.avoid zonas vetadas (pistas, ciudad, agua)
 * @param {number} o.scale factor de tamaño general
 * @param {number} o.seed semilla
 * @param {number} o.color base en hex
 * @param {number} o.wind fuerza del viento 0..2
 */
export function createFoliage({
  count = 0, shrubs = 0, radius = 500, center = [0, 0], heightAt = () => 0, avoid = () => false,
  scale = 1, seed = 7, color = 0x3f7a3a, shrubColor = 0x4f8a44, wind = 1, shadows = true,
} = {}) {
  if (!_pineGeo) { _pineGeo = pineGeometry(); _shrubGeo = shrubGeometry(); }
  const group = new THREE.Group();
  const uTime = { value: 0 };
  const uWind = { value: wind };
  const mats = [];
  const makeMat = (base, rough) => {
    const m = new THREE.MeshStandardMaterial({ color: base, roughness: rough, metalness: 0.0, flatShading: true });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.uniforms.uWind = uWind;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aSway;\nuniform float uTime, uWind;\nvarying float vSway;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vSway = aSway;
          // viento: ráfaga viajera + temblor de hoja, crece con la altura del árbol
          vec3 wpos = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          float gust = sin(uTime * 1.35 + wpos.x * 0.045 + wpos.z * 0.06) * 0.6 + sin(uTime * 2.7 + wpos.x * 0.11 + wpos.z * 0.07) * 0.25;
          transformed.x += gust * aSway * aSway * 1.1 * uWind;
          transformed.z += gust * aSway * aSway * 0.45 * uWind;
        `);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSway;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  // sombreado interior + hojas más claras arriba\n  diffuseColor.rgb *= mix(0.72, 1.14, vSway);');
    };
    mats.push(m);
    return m;
  };

  const rnd = (s) => () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const place = (geo, mat, n, baseColor, sizeK, minDist) => {
    if (!geo || n <= 0) return null;
    const pts = [];
    const r = rnd(seed * 31 + 7);
    let tries = 0;
    while (pts.length < n && tries < n * 25) {
      tries++;
      const a = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * radius;
      const x = center[0] + Math.cos(a) * rad;
      const z = center[1] + Math.sin(a) * rad;
      if (avoid(x, z)) continue;
      if (minDist > 0 && pts.some((p) => Math.hypot(p.x - x, p.z - z) < minDist)) continue;
      const h = heightAt(x, z);
      if (h < 2) continue;
      pts.push({ x, z, y: h, s: sizeK * (0.62 + r() * 0.8), rot: r() * Math.PI * 2, tone: r() });
    }
    if (!pts.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, pts.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    pts.forEach((pt, i) => {
      p.set(pt.x, pt.y - 0.15, pt.z);
      q.setFromAxisAngle(_up, pt.rot);
      s.set(pt.s * (0.85 + pt.tone * 0.3), pt.s * (0.9 + (1 - pt.tone) * 0.4), pt.s * (0.85 + pt.tone * 0.3));
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      c.setRGB(1, 1, 1).offsetHSL((pt.tone - 0.5) * 0.04, 0, (pt.tone - 0.5) * 0.16);
      mesh.setColorAt(i, c);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = shadows;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };

  const pineMat = makeMat(color, 0.92);
  const shrubMat = makeMat(shrubColor, 0.95);
  const pines = place(_pineGeo, pineMat, count, color, scale, 16 * (scale / 1));
  const bushes = place(_shrubGeo, shrubMat, shrubs, shrubColor, scale * 0.9, 7 * (scale / 1));

  return {
    group,
    pines,
    bushes,
    update(time) {
      uTime.value = time;
    },
    setWind(w) {
      uWind.value = w;
    },
    dispose() {
      for (const m of mats) m.dispose();
      group.clear();
    },
  };
}

const _up = new THREE.Vector3(0, 1, 0);

/** Atajo: bosque a partir de scatterTrees + altura del terreno. */
export function createForest({ count = 80, radius = 500, center = [0, 0], heightAt, avoid, height = 1, seed = 5, wind = 1, shadows = true, color = 0x3f7a3a, shrubColor = 0x4f8a44 }) {
  return createFoliage({ count, shrubs: Math.round(count * 0.6), radius, center, heightAt, avoid, scale: height, seed, color, shrubColor, wind, shadows });
}
