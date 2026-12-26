// Genera public/worlds/harpia-terrain-voronoi-513.bin (delta por filas + brotli
// en trozos en data/harpia-terrain-voronoi-257.delta.br.partN, el terreno
// original 257x257). El .bin son 513*513 bytes: una altura 0..255 por celda,
// fila a fila. El centro 257*257 es el original; el resto es la ampliacion
// (scripts/harpia-expand.mjs). Si existe data/harpia-terrain-voronoi-513.delta.br
// (.partN) se usa tal cual; si no, se expande el original en el momento.
import fs from 'node:fs';
import path from 'node:path';
import { HARPIA_N, loadExpandedHarpia, readPacked, unpackDeltaBrotli } from './harpia-expand.mjs';

const OUT_DIR = path.resolve('public/worlds');
const OUT = path.join(OUT_DIR, 'harpia-terrain-voronoi-513.bin');
const EXPANDED = path.resolve('data/harpia-terrain-voronoi-513.delta.br');

let bytes;
const packed = readPacked(EXPANDED);
if (packed) {
  bytes = unpackDeltaBrotli(packed, HARPIA_N);
} else {
  try {
    bytes = loadExpandedHarpia();
  } catch (e) {
    console.warn('[harpia] no hay terreno en data/, se omite:', e.message);
    process.exit(0);
  }
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT, bytes);
console.log('[harpia] terreno listo:', bytes.length, 'bytes');
