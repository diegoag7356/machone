// Ampliacion determinista del heightmap de Harpia: 257x257 -> 513x513.
// El original es una tesela sin costuras de 256x256 celdas (fila 0 = fila 256 y
// columna 0 = columna 256). El centro se conserva celda a celda; alrededor (128
// celdas por lado) se extiende la misma tesela de forma periodica (sin costura)
// fundida con una copia desplazada de si misma lejos del borde, para que el
// relieve no se repita a la vista. Mismo estilo Voronoi, sin cortes.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export const HARPIA_OLD_N = 257;
export const HARPIA_N = 513;
export const HARPIA_PAD = (HARPIA_N - HARPIA_OLD_N) / 2; // 128
const PERIOD = 256;
const SHIFT_X = 97;
const SHIFT_Z = 61;
const BLEND = 28; // celdas de fundido desde el borde del terreno original

export function readPacked(base) {
  if (fs.existsSync(base)) return fs.readFileSync(base);
  const dir = path.dirname(base);
  const name = path.basename(base);
  const parts = fs.readdirSync(dir)
    .filter((f) => f.startsWith(name + '.part'))
    .sort((a, b) => Number(a.split('.part').pop()) - Number(b.split('.part').pop()));
  if (!parts.length) return null;
  return Buffer.concat(parts.map((f) => fs.readFileSync(path.join(dir, f))));
}

/** Descomprime delta por filas + brotli (trozos .partN ya unidos). */
export function unpackDeltaBrotli(packed, n) {
  const delta = zlib.brotliDecompressSync(packed);
  if (delta.length !== n * n) throw new Error('delta inesperado ' + delta.length);
  const bytes = new Uint8Array(n * n);
  for (let r = 0; r < n; r++) {
    let prev = 0;
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      const v = (delta[i] + prev) & 255;
      bytes[i] = v;
      prev = v;
    }
  }
  return bytes;
}

/** Empaqueta un heightmap como delta por filas + brotli. */
export function packDeltaBrotli(bytes, n) {
  const delta = Buffer.alloc(n * n);
  for (let r = 0; r < n; r++) {
    let prev = 0;
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      delta[i] = (bytes[i] - prev) & 255;
      prev = bytes[i];
    }
  }
  return zlib.brotliCompressSync(delta, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
}

export function expandHarpia(old) {
  if (old.length !== HARPIA_OLD_N * HARPIA_OLD_N) throw new Error('heightmap original inesperado ' + old.length);
  const mod = (v) => ((v % PERIOD) + PERIOD) % PERIOD;
  const oldAt = (x, z) => old[mod(z) * HARPIA_OLD_N + mod(x)];
  const smooth = (t) => t * t * (3 - 2 * t);
  const out = new Uint8Array(HARPIA_N * HARPIA_N);
  for (let z = 0; z < HARPIA_N; z++) {
    for (let x = 0; x < HARPIA_N; x++) {
      const tx = x - HARPIA_PAD;
      const tz = z - HARPIA_PAD;
      if (tx >= 0 && tx <= PERIOD && tz >= 0 && tz <= PERIOD) {
        out[z * HARPIA_N + x] = oldAt(tx, tz);
        continue;
      }
      const d = Math.max(0 - tx, tx - PERIOD, 0 - tz, tz - PERIOD, 0);
      const w = smooth(Math.min(1, d / BLEND));
      const a = oldAt(tx, tz);
      const b = oldAt(tx + SHIFT_X, tz + SHIFT_Z);
      out[z * HARPIA_N + x] = Math.max(0, Math.min(255, Math.round(a * (1 - w) + b * w)));
    }
  }
  return out;
}

/** Lee los trozos originales de data/ y devuelve el heightmap 513x513 (bytes 0..255). */
export function loadExpandedHarpia(dataDir = path.resolve('data')) {
  const packed = readPacked(path.join(dataDir, 'harpia-terrain-voronoi-257.delta.br'));
  if (!packed) throw new Error('falta el terreno original en data/');
  return expandHarpia(unpackDeltaBrotli(packed, HARPIA_OLD_N));
}
