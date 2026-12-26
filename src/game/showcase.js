// Escena de fondo para los menús: el caza elegido volando con cámara orbitando.
import * as THREE from 'three';
import { getWorld, getWorldAsync } from '../world/index.js';
import { buildJet } from './jetmodel.js';
import { getAircraft } from './aircraft.js';

export class Showcase {
  constructor(view) {
    this.view = view;
    this.world = null;
    this.jet = null;
    this.mapKey = null;
    this.planeId = null;
    this.t = 0;
    this.basePos = new THREE.Vector3(-150, 1215, 760);
  }

  show(mapKey, planeId, q) {
    if (this.mapKey === mapKey && this.planeId === planeId && this.world) return;
    let world = null;
    try {
      world = getWorld(mapKey, q);
    } catch {
      // Escenario aún no descargado (NYC, cañón, tormenta, Harpia): se pide y se muestra al llegar.
      const token = `${mapKey}:${planeId}:${q.tier}`;
      this._pending = token;
      getWorldAsync(mapKey, q)
        .then(() => {
          if (this._pending !== token) return;
          this._pending = null;
          this.mapKey = null;
          this.planeId = null;
          this.show(mapKey, planeId, q);
        })
        .catch(() => {});
      return;
    }
    this._pending = null;
    this._removeJet();
    this.mapKey = mapKey;
    this.planeId = planeId;
    this.world = world;
    this.view.setWorld(this.world, q);
    const def = getAircraft(planeId);
    this.jet = buildJet(def, { enemy: false, roundel: def.visual.roundel === 'none' ? 'mx' : null });
    this.jet.setAB(mapKey === 'nyc-noche' || mapKey === 'tormenta' ? 0.35 : 0.12);
    // Harpia: el jet sobre la isla (escala x8) a altura de mira (picos nuevos hasta 352 m)
    this.basePos.set(-150, 1215, 760);
    if (mapKey === 'harpia') this.basePos.set(-250, 540, 380);
    this.jet.group.position.copy(this.basePos);
    this.world.scene.add(this.jet.group);
    this.t = 0;
  }

  _removeJet() {
    if (this.jet && this.world) this.world.scene.remove(this.jet.group);
    this.jet = null;
    this.mapKey = null;
    this.planeId = null;
  }

  stop() {
    this._removeJet();
    this.world = null;
  }

  update(dt) {
    if (!this.jet || !this.world) return;
    this.t += dt;
    const t = this.t;
    const pos = this.basePos;
    this.jet.group.position.set(pos.x, pos.y + Math.sin(t * 0.4) * 1.6, pos.z);
    _e.set(0.02 + Math.sin(t * 0.33) * 0.03, 0.07, Math.sin(t * 0.45) * 0.3, 'YXZ');
    this.jet.group.quaternion.setFromEuler(_e);
    this.jet.setControls?.(Math.sin(t * 0.33) * 0.25, Math.sin(t * 0.45) * 0.55, Math.sin(t * 0.45) * 0.2);
    this.jet.update?.(dt, t + 30);
    const cam = this.view.camera;
    const a = 0.8 + Math.sin(t * 0.11) * 0.55;
    const aspect = cam.aspect || 1.6;
    const R = aspect > 1.15 ? 36 : 42;
    cam.position.set(pos.x + Math.sin(a) * R, pos.y + 4.2 + Math.sin(t * 0.21) * 1.4, pos.z + Math.cos(a) * R);
    cam.up.set(0, 1, 0);
    // En pantallas anchas el menú ocupa la izquierda: desplazamos la mirada para que el caza quede a la derecha, entero.
    _d.copy(pos).sub(cam.position).normalize();
    _r.crossVectors(_d, UP).normalize();
    const shift = aspect > 1.15 ? 11.5 : 0;
    cam.lookAt(pos.x - _r.x * shift, pos.y + 0.4 + (aspect > 1.15 ? 0.4 : 0), pos.z - _r.z * shift);
    cam.fov = 50;
    cam.updateProjectionMatrix();
    this.world.update(dt, t + 30, cam, pos);
  }
}

const _e = new THREE.Euler();
const _d = new THREE.Vector3();
const _r = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
