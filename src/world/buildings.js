// Edificios instanciados con textura de ventanas (día y noche).
import * as THREE from 'three';
import { windowTexture } from './textures.js';

const _soot = new THREE.Color(0x4a4f55);

export function createBuildingField(buildings, night) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  // PBR: asfalto y hormigón con variación de rugosidad por instancia; de noche las ventanas emiten luz
  const mat = night
    ? new THREE.MeshStandardMaterial({ map: windowTexture(true), roughness: 0.7, metalness: 0.1, emissiveMap: windowTexture(true), emissive: 0xffffff, emissiveIntensity: 0.9 })
    : new THREE.MeshStandardMaterial({ map: windowTexture(false), roughness: 0.76, metalness: 0.16, envMapIntensity: 0.9 });
  const mesh = new THREE.InstancedMesh(geo, mat, buildings.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  buildings.forEach((b, i) => {
    p.set(b.x, b.y, b.z);
    s.set(b.w, b.h, b.d);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
    if (night) c.setRGB(0.72 + (b.tint || 0) * 0.3, 0.72 + (b.tint || 0) * 0.3, 0.78 + (b.tint || 0) * 0.22);
    else {
      // desgaste: cada edificio tira a un tono algo más sucio/oscuro (bordes y esquinas envejecen)
      c.setHex(b.color || 0x9aa4ae).lerp(_soot, ((i * 2654435761) >>> 0) % 1000 / 1000 * 0.28);
    }
    mesh.setColorAt(i, c);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = !night;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}
