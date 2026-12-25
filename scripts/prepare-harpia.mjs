// Genera public/worlds/harpia-terrain-voronoi-257.bin a partir del terreno
// comprimido que vive en data/ (dos partes .p1/.p2, brotli de un delta por filas).
// El .bin son 257*257 bytes: una altura 0..255 por celda, fila a fila.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const N = 257;
const BASE = path.resolve('data/harpia-terrain-voronoi-257.delta.br');
const OUT_DIR = path.resolve('public/worlds');
const OUT = path.join(OUT_DIR, 'harpia-terrain-voronoi-257.bin');

function readPacked() {
  if (fs.existsSync(BASE)) return fs.readFileSync(BASE);
  const p1 = BASE + '.p1';
  const p2 = BASE + '.p2';
  if (!fs.existsSync(p1) || !fs.existsSync(p2)) return null;
  return Buffer.concat([fs.readFileSync(p1), fs.readFileSync(p2)]);
}

const packed = readPacked();
if (!packed) {
  console.warn('[harpia] no hay terreno comprimido en data/, se omite');
  process.exit(0);
}

const delta = zlib.brotliDecompressSync(packed);
if (delta.length !== N * N) throw new Error('delta inesperado ' + delta.length);

const bytes = Buffer.alloc(delta.length);
for (let r = 0; r < N; r++) {
  let prev = 0;
  for (let c = 0; c < N; c++) {
    const i = r * N + c;
    const v = (delta[i] + prev) & 255;
    bytes[i] = v;
    prev = v;
  }
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT, bytes);
console.log('[harpia] terreno listo:', bytes.length, 'bytes');
