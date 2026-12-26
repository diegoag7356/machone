// Fuselaje, cabina y tomas de aire de los cazas procedurales (Fase 3).
import * as THREE from 'three';
import { bevelBox, loftGeometry } from './jetparts.js';

/**
 * Añade al grupo el fuselaje suavizado, radomo, cabina de burbuja con piloto y tomas de aire.
 * @param {object} v ficha visual del avión (AIRCRAFT[i].visual)
 */
export function buildFuselage(v, mats, L, W, H, group) {
  const droop = v.noseDroop || 0;
  const bodyY = v.bodyY || 0;

  // ---------- Fuselaje (loft de secciones suavizadas) ----------
  // La cola se dimensiona para cubrir las toberas (nada de motores flotando detrás).
  const nacelle = v.intake === 'nacelle';
  const engR = v.engineR || 0.5;
  const twinX = v.twinEngine ? Math.abs(v.engineX || W * 0.3) : 0;
  const tailW = nacelle ? 0.62 : Math.min(0.92, Math.max(0.56, ((twinX + engR) * 2 * 1.06) / W));
  const tailH = nacelle ? 0.56 : Math.min(0.72, Math.max(0.5, (engR * 2 * 1.06) / H));
  const profile = [
    [0.0, 0.05, 0.05],
    [0.055, 0.24, 0.2],
    [0.13, 0.5, 0.42],
    [0.21, 0.74, 0.66],
    [0.29, 0.92, 0.86],
    [0.41, 1.0, 1.0],
    [0.62, 1.0, 0.98],
    [0.8, 0.86 + (tailW - 0.56) * 0.25, 0.8 + (tailH - 0.5) * 0.25],
    [0.92, 0.6 + (tailW - 0.56) * 0.5, 0.54 + (tailH - 0.5) * 0.5],
    [1.0, tailW, tailH],
  ];
  const sections = profile.map(([f, wf, hf]) => ({
    z: -L / 2 + f * L,
    w: W * wf,
    h: H * hf,
    y: bodyY - droop * Math.pow(1 - f, 2.4),
  }));
  const fuselage = new THREE.Mesh(loftGeometry(sections, 20, 2.35), mats.body);
  fuselage.castShadow = true;
  group.add(fuselage);

  // Radomo y tubo de Pitot
  const radome = new THREE.Mesh(new THREE.ConeGeometry(0.055 * W + 0.02, 0.5, 8), mats.trim);
  radome.rotation.x = -Math.PI / 2;
  radome.position.set(0, bodyY - droop * 0.94, -L / 2 - 0.2);
  group.add(radome);
  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 1.1, 5), mats.steel);
  pitot.rotation.x = Math.PI / 2;
  pitot.position.set(0, bodyY - droop * 0.94, -L / 2 - 0.85);
  group.add(pitot);
  if (v.probe) {
    const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.25, 6), mats.steel);
    probe.rotation.x = Math.PI / 2;
    probe.position.set(W * 0.17, bodyY + H * 0.1, -L * 0.43);
    group.add(probe);
  }

  // ---------- Cabina: cúpula de burbuja, marcos, piloto y asiento ----------
  const cp = v.cockpit || { z: -0.26, len: 2.8, w: 0.72, h: 0.64, seats: 1 };
  const cz = cp.z * L;
  const cl = cp.len;
  const cw = cp.w;
  const ch = cp.h;
  const seats = cp.seats || 1;
  const cBaseY = bodyY + H * 0.27;

  const domeGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const canopy = new THREE.Mesh(domeGeo, mats.glass);
  canopy.scale.set(cw, ch, cl * 0.5);
  canopy.position.set(0, cBaseY, cz);
  canopy.renderOrder = 2;
  group.add(canopy);
  // parabrisas delantero más tendido (segunda burbuja baja, pegada al morro)
  const wind = new THREE.Mesh(domeGeo, mats.glass);
  wind.scale.set(cw * 0.74, ch * 0.5, cl * 0.28);
  wind.position.set(0, cBaseY - ch * 0.1, cz - cl * 0.36);
  wind.renderOrder = 2;
  group.add(wind);

  // marcos de la cúpula (aros) y largueros laterales (más gruesos para que la cabina no parezca una losa)
  const frameGeo = new THREE.TorusGeometry(1, 0.048, 5, 18, Math.PI);
  for (const [fz, k] of [[-0.78, 0.8], [-0.18, 1.02], [0.52, 1.0]]) {
    const fr = new THREE.Mesh(frameGeo, mats.trim);
    fr.scale.set(cw * k, ch * k, 1);
    fr.position.set(0, cBaseY, cz + cl * 0.5 * fz);
    group.add(fr);
  }
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(bevelBox(0.07, 0.08, cl * 1.02), mats.trim);
    rail.position.set(sx * cw * 0.93, cBaseY + 0.02, cz);
    group.add(rail);
  }

  // interior: asientos, cascos, visores y panel (directos al grupo para fusionarse por material)
  for (let i = 0; i < seats; i++) {
    const seatZ = seats === 2 ? cz + (i === 0 ? -0.22 : 0.34) * cl : cz + 0.12 * cl;
    const seat = new THREE.Mesh(bevelBox(cw * 0.46, 0.32, 0.16), mats.dark);
    seat.position.set(0, cBaseY + 0.14, seatZ + 0.05);
    group.add(seat);
    const back = new THREE.Mesh(bevelBox(cw * 0.46, 0.46, 0.1), mats.dark);
    back.position.set(0, cBaseY + 0.38, seatZ + 0.2);
    back.rotation.x = -0.18;
    group.add(back);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 8, 6), mats.weathered);
    helmet.position.set(0, cBaseY + 0.36, seatZ - 0.02);
    group.add(helmet);
    const visor = new THREE.Mesh(bevelBox(0.22, 0.06, 0.05), mats.dark);
    visor.position.set(0, cBaseY + 0.38, seatZ - 0.14);
    group.add(visor);
  }
  const coaming = new THREE.Mesh(bevelBox(cw * 1.15, 0.13, 0.5), mats.dark);
  coaming.position.set(0, cBaseY + 0.04, cz - cl * 0.55);
  group.add(coaming);
  const hud = new THREE.Mesh(bevelBox(0.26, 0.17, 0.03), mats.trim);
  hud.position.set(0, cBaseY + 0.19, cz - cl * 0.44);
  hud.rotation.x = -0.25;
  group.add(hud);

  // ---------- Tomas de aire ----------
  if (v.intake === 'nacelle') {
    const r = (v.engineR || 0.5) * 1.12;
    const ex = v.engineX || W * 0.34;
    const ny = bodyY - H * 0.17;
    const nLen = L * 0.62;
    const nGeo = new THREE.CylinderGeometry(r, r * 0.94, nLen, 14, 1);
    for (const sx of [-1, 1]) {
      const nac = new THREE.Mesh(nGeo, mats.body);
      nac.rotation.x = Math.PI / 2;
      nac.position.set(sx * ex, ny, L * 0.19);
      group.add(nac);
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 1.0, 0.5, 14, 1, true), mats.trim);
      lip.rotation.x = Math.PI / 2;
      lip.position.set(sx * ex, ny, -L * 0.12 + 0.1);
      group.add(lip);
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(r * 0.84, 14), mats.dark);
      mouth.rotation.y = Math.PI;
      mouth.position.set(sx * ex, ny, -L * 0.12 - 0.16);
      group.add(mouth);
    }
  } else if (v.intake === 'side') {
    const iw = W * 0.3;
    const ih = H * 0.34;
    const iLen = L * 0.17;
    const ix = W * 0.44;
    const iy = bodyY - H * 0.06;
    for (const sx of [-1, 1]) {
      const box = new THREE.Mesh(bevelBox(iw, ih, iLen), mats.trim);
      box.position.set(sx * ix, iy, -L * 0.16);
      group.add(box);
      const lip = new THREE.Mesh(bevelBox(iw * 1.04, ih * 1.04, 0.24), mats.body);
      lip.position.set(sx * ix, iy, -L * 0.16 - iLen * 0.5 + 0.05);
      group.add(lip);
      const mouth = new THREE.Mesh(bevelBox(iw * 0.84, ih * 0.84, 0.08), mats.dark);
      mouth.position.set(sx * ix, iy, -L * 0.16 - iLen * 0.5 - 0.06);
      group.add(mouth);
    }
  } else {
    // toma bajo el morro (estilo F-16)
    const iw = W * 0.5;
    const ih = H * 0.36;
    const iLen = L * 0.19;
    const box = new THREE.Mesh(bevelBox(iw, ih, iLen), mats.trim);
    box.position.set(0, bodyY - H * 0.42, -L * 0.15);
    group.add(box);
    const lip = new THREE.Mesh(bevelBox(iw * 1.05, ih * 1.05, 0.26), mats.body);
    lip.position.set(0, bodyY - H * 0.42, -L * 0.15 - iLen * 0.5 + 0.06);
    group.add(lip);
    const mouth = new THREE.Mesh(bevelBox(iw * 0.82, ih * 0.8, 0.08), mats.dark);
    mouth.position.set(0, bodyY - H * 0.42, -L * 0.15 - iLen * 0.5 - 0.06);
    group.add(mouth);
  }
}
