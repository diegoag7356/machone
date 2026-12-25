import * as THREE from 'three';
import { getWorld, qualityParams } from '../world/index.js';
import { getAircraft } from './aircraft.js';
import { buildJet } from './jetmodel.js';

export class Showcase {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.5, 10000);
    this.camera.position.set(0, 2000, 3000);
    this.basePos = new THREE.Vector3();
    this.world = null;
    this.jet = null;
    this.t = 0;
  }

  show(mapKey, planeId, q) {
    if (this.world) {
      this.scene.remove(this.world.scene);
      this.world.dispose();
    }
    if (this.jet) {
      this.scene.remove(this.jet.group);
    }
    this.world = getWorld(mapKey, q);
    this.scene = this.world.scene;
    this.renderer.setWorld(this.world, q);
    const def = getAircraft(planeId);
    this.jet = buildJet(def, { enemy: false, roundel: def.visual.roundel === 'none' ? 'mx' : null });
    this.jet.setAB(mapKey === 'nyc-noche' || mapKey === 'tormenta' ? 0.35 : 0.12);
    // Harpia: el jet sobre la isla (escala x8) a altura de mira
    this.basePos.set(-150, 1215, 760);
    if (mapKey === 'harpia') this.basePos.set(-250, 420, 380);
    this.jet.group.position.copy(this.basePos);
    this.world.scene.add(this.jet.group);
    this.t = 0;
  }

  stop() {
    if (this.jet) this.jet.group.visible = false;
  }

  update(dt) {
    this.t += dt;
    if (this.jet) {
      this.jet.group.position.x = this.basePos.x + Math.sin(this.t * 0.4) * 30;
      this.jet.group.position.y = this.basePos.y + Math.sin(this.t * 0.7) * 8;
      this.jet.group.rotation.y = Math.sin(this.t * 0.3) * 0.4;
    }
    if (this.world) this.world.update(dt, this.t, this.camera);
  }
}
