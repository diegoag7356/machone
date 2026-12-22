// Descarga los modelos GLB remotos (vinish.dev, CC BY 4.0) a public/models si faltan.
// Se ejecuta solo en `prebuild` y en las pruebas; los archivos no viven en el repositorio.
// Verifica tamaño y SHA-256 para detectar descargas rotas o cambiadas.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'models');
const BASE = 'https://vinish-models.pages.dev/fighter-jets/';

// nombre -> [bytes, sha256]
export const MODELS = {
  'canard-delta-fighter.glb': [354308, '4f2bf4b229d1b0968ef356eafbac24df2557aa55b8892eb8927a66fec9a3c217'],
  'carrier-jet-fighter.glb': [374500, '46ff2d5bb1c052591d24fb9eb5f0ce590eaf98004ce944024e61660f7a6c4e48'],
  'delta-wing-interceptor.glb': [350884, 'c6d01dd9352b23e117a997b1ec0d082de21b27d0b0d4a344506bee5121f51218'],
  'faceted-stealth-jet.glb': [131448, 'e71b1035d1a825e6f160fea43616c576281334389fc4535d5cea4e25eac2d2d2'],
  'multirole-fighter.glb': [401744, 'a21b0d38515bd313794f94e511f1bf0aa87fcd14912b8360c17df49bfd61f609'],
  'straight-wing-attack-jet.glb': [459892, 'de2cd37f591fe8c2bcf4e4f97ced31306e0187df667624e984eeeff982328c57'],
  'swing-wing-fighter-bomber.glb': [446828, '63b71add659d31becb34463cc46f6ef8850f1f49aa5897dfacb8ce3a808f52dc'],
  'tandem-jet-trainer.glb': [270812, 'e59ce6537e52df6229030d8432d5cd99d089e90785ba5e726e907b471378da23'],
  'vtol-jump-jet.glb': [400092, '906c322ebd5fe3f96ea2aaaad244ff0f2998655b1f27bc85988f9c7f317365a3'],
};

async function ok(file, bytes, sha) {
  try {
    const full = path.join(OUT, file);
    const st = await stat(full);
    if (st.size !== bytes) return false;
    const buf = await readFile(full);
    return createHash('sha256').update(buf).digest('hex') === sha;
  } catch {
    return false;
  }
}

async function download(file, bytes, sha) {
  const url = BASE + file;
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length !== bytes) throw new Error(`tamaño ${buf.length} != ${bytes}`);
      const got = createHash('sha256').update(buf).digest('hex');
      if (got !== sha) throw new Error(`SHA-256 no coincide (${got})`);
      const tmp = path.join(OUT, `${file}.tmp`);
      await writeFile(tmp, buf);
      await rename(tmp, path.join(OUT, file));
      return;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  throw new Error(`No se pudo descargar ${url}: ${lastErr?.message || lastErr}`);
}

export async function ensureModels({ log = true } = {}) {
  await mkdir(OUT, { recursive: true });
  let fetched = 0;
  for (const [file, [bytes, sha]] of Object.entries(MODELS)) {
    if (await ok(file, bytes, sha)) continue;
    if (log) console.log(`[models] descargando ${file}…`);
    await download(file, bytes, sha);
    fetched++;
  }
  if (log) console.log(`[models] ${Object.keys(MODELS).length} modelos listos (${fetched} descargados)`);
  return fetched;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  ensureModels().catch((e) => {
    console.error('[models]', e.message);
    process.exit(1);
  });
}
