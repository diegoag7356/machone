// Herramienta opcional: vuelca el heightmap ampliado 513x513 a trozos
// comprimidos (delta por filas + brotli, 3600 bytes por trozo) desde los datos
// originales 257x257 de data/. El build no la necesita: prepare-harpia.mjs
// llama directamente a scripts/harpia-expand.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { HARPIA_N, loadExpandedHarpia, packDeltaBrotli } from './harpia-expand.mjs';

const CHUNK = 3600;
const DATA_DIR = path.resolve('data');
const NEW_BASE = path.join(DATA_DIR, 'harpia-terrain-voronoi-513.delta.br');
const out = loadExpandedHarpia(DATA_DIR);
const packed = packDeltaBrotli(out, HARPIA_N);
for (const f of fs.readdirSync(DATA_DIR)) {
  if (f.startsWith(path.basename(NEW_BASE) + '.part')) fs.unlinkSync(path.join(DATA_DIR, f));
}
let n = 0;
for (let off = 0; off < packed.length; off += CHUNK) {
  n++;
  fs.writeFileSync(`${NEW_BASE}.part${n}`, packed.subarray(off, off + CHUNK));
}
let mn = 255, mx = 0, sum = 0;
for (const v of out) { if (v < mn) mn = v; if (v > mx) mx = v; sum += v; }
console.log('[expand-harpia]', HARPIA_N + 'x' + HARPIA_N, 'raw', out.length, 'bytes; delta.br', packed.length, 'bytes en', n, 'trozos; min', mn, 'max', mx, 'avg', (sum / out.length).toFixed(1));
