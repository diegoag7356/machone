// Circuitos por mapa: puertas sobre el terreno, a ras del río en el cañón, y sobre la isla.
export function buildCourse(mapKey, count = 8, seed = 1) {
  const cfg = {
    canon: { start: [-150, 160, 900], yaw: 0, step: 560, maxX: 900, zMin: -2200, zMax: 950, baseY: 130, ampY: 60, turn: 0.4 },
    japon: { start: [-200, 1150, 520], yaw: 0, step: 720, maxX: 1900, zMin: -3200, zMax: 780, baseY: 950, ampY: 230, turn: 0.5 },
    tormenta: { start: [-250, 1250, 780], yaw: 0, step: 700, maxX: 2000, zMin: -3300, zMax: 900, baseY: 1200, ampY: 260, turn: 0.55 },
    nyc: { start: [-900, 760, 3000], yaw: 0, step: 680, maxX: 950, zMin: -3300, zMax: 3050, baseY: 760, ampY: 170, turn: 0.48 },
    harpia: { start: [-120, 420, 520], yaw: 0, step: 520, maxX: 520, zMin: -620, zMax: 620, baseY: 420, ampY: 150, turn: 0.5 },
  }[mapKey] || { start: [0, 1100, 600], yaw: 0, step: 720, maxX: 1800, zMin: -3000, zMax: 800, baseY: 1000, ampY: 200, turn: 0.5 };

  let [x, y, z] = cfg.start;
  const out = [];
  let dir = { x: 0, y: 0, z: -1 };
  for (let i = 0; i < count; i++) {
    out.push({ pos: [x, y, z], dir: [dir.x, dir.y, dir.z] });
    const t = i * cfg.turn + (seed % 7) * 0.11;
    const nx = x + Math.sin(t) * cfg.step * 0.5;
    const nz = z - cfg.step;
    x = Math.max(-cfg.maxX, Math.min(cfg.maxX, nx));
    z = Math.max(cfg.zMin, Math.min(cfg.zMax, nz));
    y = cfg.baseY + Math.sin(i * 0.9 + seed) * cfg.ampY;
    if (mapKey === 'canon') y = Math.max(70, y - 400);
    const next = { x, y, z };
    dir = { x: next.x - out[out.length - 1].pos[0], y: next.y - out[out.length - 1].pos[1], z: next.z - out[out.length - 1].pos[2] };
  }
  return out;
}

export function courseStart(defs) {
  const d = defs[0];
  const [x, y, z] = d.pos;
  const [dx, , dz] = d.dir;
  const yaw = Math.atan2(-dx, -dz);
  return { x: x - dx * 0.6, y: y + 2, z: z - dz * 0.6, yaw };
}

export function liftGates(defs, groundY) {
  return defs.map((d) => {
    const [x, y, z] = d.pos;
    const g = groundY ? groundY(x, z) : 0;
    const lift = Math.max(50, g + 60);
    return { ...d, pos: [x, Math.max(y, lift), z] };
  });
}
