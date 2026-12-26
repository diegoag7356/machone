// Comprueba public/worlds/harpia-terrain-voronoi-513.bin: 513x513 bytes
// (0..255, fila a fila, x,z en [-100,100]) generado por prepare-harpia.mjs
// desde el heightmap original 257x257 y su ampliacion. El runtime interpreta
// cada byte como 0..44 m (byte/255*44) al construir la malla.
import { readFileSync, existsSync } from 'node:fs';

const FILE = 'public/worlds/harpia-terrain-voronoi-513.bin';
if (!existsSync(FILE)) {
  console.error('falta', FILE);
  process.exit(1);
}
const raw = readFileSync(FILE);
const W = 513, H = 513;
if (raw.length !== W * H) throw new Error('tamaño inesperado ' + raw.length);
const heights = new Float32Array(W * H);
let min = 255, max = 0, sum = 0;
for (let i = 0; i < raw.length; i++) {
  const b = raw[i];
  if (b < min) min = b;
  if (b > max) max = b;
  sum += b;
  heights[i] = (b / 255) * 44;
}
console.log('ok', heights.length, 'bytes', raw.length, 'min', min, 'max', max, 'avg', (sum / raw.length).toFixed(2));
