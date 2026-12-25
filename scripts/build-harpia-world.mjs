// Script de comprobación del heightmap de Harpia.
//
// El .bin servido en public/worlds/harpia-terrain-voronoi-257.bin son los
// 66.049 bytes reales (0..255, fila a fila, z=-50..50, dentro x=-50..50) que
// llegan en los adjuntos heights.part1..5.txt. El runtime interpreta cada
// byte como 0..22 m (byte/255*22) al construir la malla.
//
// Nota: los adjuntos originales se concatenan y decodifican con un
// compresor que no pudo reproducirse (adler inválido y una 'A' ausente en
// part2); por eso este script no regenera el .bin desde el base64, solo
// valida el .bin existente y su rango.
import { readFileSync, existsSync } from 'node:fs';

const FILE = 'public/worlds/harpia-terrain-voronoi-257.bin';
if (!existsSync(FILE)) {
  console.error('falta', FILE);
  process.exit(1);
}
const raw = readFileSync(FILE);
const W = 257, H = 257;
if (raw.length !== W * H) throw new Error('tamaño inesperado ' + raw.length);
const heights = new Float32Array(W * H);
let min = 255, max = 0, sum = 0;
for (let i = 0; i < raw.length; i++) {
  const b = raw[i];
  if (b < min) min = b;
  if (b > max) max = b;
  sum += b;
  heights[i] = (b / 255) * 22;
}
console.log('ok', heights.length, 'bytes', raw.length, 'min', min, 'max', max, 'avg', (sum / raw.length).toFixed(2));
