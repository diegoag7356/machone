// Entrada de la sesión de juego: extiende el motor de session-base.js
// para que los aviones de los demás pilotos (online) usen los GLB reales.
import * as THREE from 'three';
import { Session as BaseSession } from './session-base.js';
import { buildJet } from './jetmodel.js';
import { buildRemoteJet } from './remotemodel.js';
import { getAircraft } from './aircraft.js';
import { deriveSpec, createFlightState } from './flight.js';

export class Session extends BaseSession {
  // Modelos GLB reales solo para los pilotos remotos; el jugador y la cabina no cambian.
  buildRemotes() {
    if (!this.config.online) return;
    for (const p of this.config.online.players) {
      if (p.id === this.config.online.myId) continue;
      const jetDef = getAircraft(p.plane || 'halcon');
      const fallback = buildJet(jetDef, { enemy: !this.isRace, roundel: 'jp' });
      const jet = buildRemoteJet(jetDef, { enemy: !this.isRace, roundel: 'jp', fallback });
      jet.group.visible = false;
      this.group.add(jet.group);
      const r = {
        kind: 'remote',
        id: p.id,
        name: p.name || 'PILOTO',
        team: this.isRace ? 'racer' : 'enemy',
        jetDef,
        spec: deriveSpec(jetDef),
        state: createFlightState(0, 1400, 0, 0, 200),
        targetPos: new THREE.Vector3(0, 1400, 0),
        targetQuat: new THREE.Quaternion(),
        hp: 100,
        alive: false,
        seen: false,
        wasAlive: false,
        jet,
        radius: 11,
        kills: 0,
        deaths: 0,
        gate: 0,
        finished: false,
        finishTime: null,
        ab: false,
        speed: 200,
      };
      jet.group.position.copy(r.state.pos);
      this.remotes.set(p.id, r);
    }
  }
}
