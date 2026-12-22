// Malla de terreno con colores por vértice (altura y pendiente).
import * as THREE from 'three';

/**
 * @param {object} o
 * @param {number} o.size lado del cuadrado
 * @param {number} o.seg segmentos por lado
 * @param {(x:number,z:number)=>number} o.heightAt altura
 * @param {(h:number,x:number,z:number,slope:number)=>[number,number,number]} o.colorAt color RGB 0..1
 */
export function buildTerrain({ size, seg, heightAt, colorAt }) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const n = pos.count;
  const colors = new Float32Array(n * 3);
  const cell = size / seg;
  const eps = cell * 0.75;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const dx = heightAt(x + eps, z) - heightAt(x - eps, z);
    const dz = heightAt(x, z + eps) - heightAt(x, z - eps);
    const slope = Math.min(1, Math.sqrt(dx * dx + dz * dz) / (2 * eps) * 0.9);
    const c = colorAt(h, x, z, slope);
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
