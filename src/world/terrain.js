// Malla de terreno con colores por vértice (altura y pendiente) y una textura de grano que da
// detalle de cerca sin cargar más triángulos.
import * as THREE from 'three';

let _grain = null;
function terrainGrain() {
  if (_grain) return _grain;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(236,236,236)';
  g.fillRect(0, 0, 128, 128);
  let seed = 733;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // motas de tierra y hierba
  for (let i = 0; i < 950; i++) {
    const v = 190 + Math.floor(rnd() * 66);
    g.fillStyle = `rgba(${v},${v},${v},${0.22 + rnd() * 0.35})`;
    const s = 1 + rnd() * 5;
    g.fillRect(rnd() * 128, rnd() * 128, s, s * (0.5 + rnd()));
  }
  // surcos y roderas finas
  for (let i = 0; i < 70; i++) {
    const v = rnd() < 0.5 ? 176 : 252;
    g.strokeStyle = `rgba(${v},${v},${v},0.16)`;
    g.lineWidth = 0.8;
    g.beginPath();
    const x = rnd() * 128;
    const y = rnd() * 128;
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 26, y + (rnd() - 0.5) * 26);
    g.stroke();
  }
  _grain = new THREE.CanvasTexture(c);
  _grain.wrapS = THREE.RepeatWrapping;
  _grain.wrapT = THREE.RepeatWrapping;
  _grain.colorSpace = THREE.SRGBColorSpace;
  _grain.anisotropy = 4;
  return _grain;
}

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
  const grain = terrainGrain().clone();
  grain.needsUpdate = true;
  const rep = Math.max(8, Math.round(seg / 1.5));
  grain.repeat.set(rep, rep);
  // PBR + oclusión ambiental aproximada por vértice: valles y bases de ladera más oscuros, cumbres más claras
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, bumpMap: grain, bumpScale: 0.6, roughness: 0.96, metalness: 0.0 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vAltura;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAltura = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAltura;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  // AO falso: oscurece la base (hondonadas) y aclara la cima\n  diffuseColor.rgb *= mix(0.84, 1.06, clamp(vAltura / 420.0 + 0.5, 0.0, 1.0));');
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
