// Resto de métodos de la sesión: bots, red online, cámara, estelas y cabina.
// Se mezclan en Session.prototype desde session-base.js.
import * as THREE from 'three';
import { clamp } from '../core/rng.js';
import { stepFlight } from './flight.js';
import { Effects } from './effects.js';
import { formatClock } from '../core/format.js';
import { computeShake, shakeOffsets, vaporIntensity, engineDamage, sprayIntensity } from './immersion.js';

const UP = new THREE.Vector3(0, 1, 0);
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();

function yawForward(yaw, out = new THREE.Vector3()) {
  return out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
}

export const restMethods = {
  updateBots(dt) {
    const p = this.player;
    const lead = 0.45 + (this.config.skill ?? 0.55) * 0.4;
    for (const b of this.bots) {
      if (!b.alive) continue;
      const st = b.state;
      let targetPos;
      let wantAB = false;
      let wantBrake = false;
      if (b.team === 'racer') {
        if (b.finished || !this.race) {
          // sigue recto tras terminar
          stepFlight(st, { pitch: 0, roll: 0, yaw: 0, throttle: 0.2, afterburner: false, brake: false }, dt, b.spec);
          b.ai.p = 0;
          b.ai.r = 0;
          b.ai.y = 0;
          this.syncBotMesh(b, dt);
          continue;
        }
        const g = this.gates[b.gate % this.gates.length];
        const next = this.gates[(b.gate + 1) % this.gates.length];
        targetPos = _v4.copy(g.pos).addScaledVector(next.dir, 25);
        wantAB = true;
      } else {
        if (!p.alive || this.phase === 'done') {
          targetPos = _v4.copy(st.pos).addScaledVector(yawForward(st.yaw, _v1), 500).setY(Math.max(st.pos.y, 900));
        } else {
          const dist = st.pos.distanceTo(p.state.pos);
          const t = clamp(dist / 1100, 0, 1.2);
          targetPos = _v4.copy(p.state.pos).addScaledVector(p.state.vel, t * lead);
          wantAB = dist > 1700;
          wantBrake = dist < 190;
        }
      }
      const desired = _v2.copy(targetPos).sub(st.pos);
      const dist = desired.length();
      desired.normalize();
      // esquivar el terreno
      const gy = this.world.groundY(st.pos.x, st.pos.z);
      if (st.pos.y < gy + 260) {
        desired.y = Math.max(desired.y, 0.75);
        desired.normalize();
        wantAB = true;
      }
      if (st.pos.y > 2700) desired.y = Math.min(desired.y, -0.2);
      _q1.copy(st.quat).invert();
      const local = _v3.copy(desired).applyQuaternion(_q1);
      const ahead = -local.z;
      let roll = clamp(local.x * 3.0 - st.roll * 0.9, -1, 1);
      let pitch = clamp(local.y * 3.2, -1, 1);
      let yaw = clamp(local.x * 1.1, -1, 1) * 0.5;
      if (ahead < 0.15) {
        roll = local.x >= 0 ? 1 : -1;
        pitch = 1;
        if (st.roll > 0.5 && local.x >= 0) pitch = 0.8;
      }
      if (Math.abs(local.y) < 0.05 && ahead > 0.5 && st.roll * local.x < 0) pitch = 0;
      let targetThr = 0.92;
      if (b.team === 'racer') targetThr = dist < 90 ? 0.6 : 1;
      else if (dist < 240) targetThr = 0.35;
      else if (dist > 2600) targetThr = 1;
      const input = {
        pitch,
        roll,
        yaw,
        throttle: targetThr > st.throttle ? 1 : -1,
        afterburner: wantAB && st.throttle > 0.55,
        brake: wantBrake,
      };
      b.ai.p = pitch;
      b.ai.r = roll;
      b.ai.y = yaw;
      stepFlight(st, input, dt, b.spec);
      // colisión con terreno
      const gy2 = this.world.groundY(st.pos.x, st.pos.z);
      if (st.pos.y < gy2 + 3) {
        if (b.team === 'racer') {
          b.alive = false;
          b.respawnIn = 2.0;
          b.jet.group.visible = false;
          this.effects.explosion(st.pos, 1.4);
        } else {
          b.alive = false;
          b.respawnIn = 3.2 + Math.random() * 1.2;
          b.jet.group.visible = false;
          this.effects.explosion(st.pos, 1.9);
          this.audio.explosion(0.8);
        }
        continue;
      }
      this.syncBotMesh(b, dt);
      // combate
      if (b.team === 'enemy' && p.alive && this.phase === 'fly') {
        b.ai.fireCd -= dt;
        b.ai.missileCd -= dt;
        const toP = _v1.copy(p.state.pos).sub(st.pos);
        const d = toP.length();
        const fwd = _v2.set(0, 0, -1).applyQuaternion(st.quat);
        const ang = fwd.angleTo(toP.normalize());
        if (d < 560 && ang < 0.16 && b.ai.fireCd <= 0) {
          this.fireCannon(b);
          b.ai.fireCd = 0.14 + Math.random() * 0.12;
        }
        if (d < 1600 && ang < 0.55 && b.ai.missileCd <= 0 && this.config.enemyMissiles !== false) {
          const dmg = 20 + (b.ai.skill || 0.5) * 16;
          this.spawnMissile(b, p, dmg, 'bot');
          b.ai.missileCd = 9 - (b.ai.skill || 0.5) * 2.5 + Math.random() * 5;
          this.notice('¡MISIL ENEMIGO!', 1.5, 'warn');
          this.audio.warning();
        }
      }
    }
  },

  syncBotMesh(b, dt = 0.016) {
    b.jet.setAB(b.state.ab ? 1 : 0);
    b.jet.setControls?.(b.ai.p || 0, b.ai.r || 0, b.ai.y || 0);
    b.jet.update?.(dt, this.time);
    b.jet.group.position.copy(b.state.pos);
    b.jet.group.quaternion.copy(b.state.quat);
    // estela de humo/fuego si el bot está dañado
    if (b.alive && b.maxHp && b.hp < b.maxHp * 0.5) {
      b.ai.trailT -= dt;
      if (b.ai.trailT <= 0) {
        b.ai.trailT = 0.085;
        const dmg = engineDamage(b.hp, b.maxHp);
        _v1.set(0, 0, 1).applyQuaternion(b.state.quat).multiplyScalar(b.jetDef.visual.len * 0.4);
        _v2.copy(b.state.pos).add(_v1);
        this.effects.damagePlume(_v2, b.state.vel, dmg.smoke, dmg.fire, this.time);
      }
    }
  },

  updateRemotes(dt) {
    const k = 1 - Math.exp(-12 * dt);
    for (const r of this.remotes.values()) {
      if (!r.seen) continue;
      r.state.pos.lerp(r.targetPos, k);
      r.state.quat.slerp(r.targetQuat, k);
      r.jet.group.position.copy(r.state.pos);
      r.jet.group.quaternion.copy(r.state.quat);
      if (r.wasAlive && !r.alive) {
        this.effects.explosion(r.state.pos, 2.0);
        this.audio.explosion(0.9);
      }
      if (!r.wasAlive && r.alive) {
        this.effects.sparks(r.state.pos, 0xa8e0ff, 6, 1.2);
      }
      r.jet.group.visible = r.alive;
      r.jet.setAB(r.ab ? 1 : 0);
      r.jet.update?.(dt, this.time);
      // LOD: el interior del GLB solo se dibuja de cerca
      if (r.jet.setDetail) r.jet.setDetail(this.player.state.pos.distanceTo(r.state.pos) < 950);
      if (r.alive && r.hp < 50) {
        r.smokeT = (r.smokeT || 0) - dt;
        if (r.smokeT <= 0) {
          r.smokeT = 0.09;
          const dmg = engineDamage(r.hp, 100);
          _v1.set(0, 0, 1).applyQuaternion(r.state.quat).multiplyScalar(r.jetDef.visual.len * 0.4);
          _v2.copy(r.state.pos).add(_v1);
          this.effects.damagePlume(_v2, r.state.vel, Math.max(0.35, dmg.smoke), Math.max(0.2, dmg.fire * 0.6), this.time);
        }
      }
      r.wasAlive = r.alive;
    }
  },

  updateGates(dt) {
    if (!this.gates.length) return;
    const race = this.race;
    const total = race ? race.total : this.gates.length;
    const nextIdx = race ? Math.min(race.next, total - 1) % this.gates.length : -1;
    // aspecto de las puertas
    this.gates.forEach((g, i) => {
      const active = i === nextIdx && !(race && race.finished);
      const passed = race ? race.next > i && race.next < total : false;
      if (active) {
        g.mat.color.setHex(g.isFinish ? 0x9dffc4 : 0xff6a2a);
        g.mat.opacity = 1;
        g.mat.transparent = false;
        const s = 1 + Math.sin(this.time * 6) * 0.045;
        g.mesh.scale.setScalar(s);
      } else {
        g.mat.color.setHex(passed ? 0x4a2a20 : g.isFinish ? 0x2a8a58 : 0x8a3a22);
        g.mesh.scale.setScalar(1);
      }
    });
    if (!race || race.finished) return;
    const p = this.player;
    if (!p.alive) return;
    const g = this.gates[race.next % this.gates.length];
    if (p.state.pos.distanceTo(g.pos) < g.radius + 3) {
      race.next++;
      this.audio.gate();
      this.effects.sparks(g.pos, 0x9dffc4, 8, 2.2);
      this.emit('gate', { next: race.next, total, time: this.elapsed + race.penalty });
      if (race.next >= total) {
        this.finishRace();
      } else {
        this.notice(`PUERTA ${race.next}/${total}`, 1.3, 'good');
      }
    }
    // corredores bot
    for (const b of this.bots) {
      if (b.team !== 'racer' || !b.alive || b.finished) continue;
      const bg = this.gates[b.gate % this.gates.length];
      if (b.state.pos.distanceTo(bg.pos) < bg.radius + 10) {
        b.gate++;
        if (b.gate >= total) {
          b.finished = true;
          b.finishTime = this.elapsed;
          this.emit('racer-finished', { id: b.id, name: b.name, time: this.elapsed });
        }
      }
    }
  },

  finishRace() {
    const race = this.race;
    if (!race || race.finished) return;
    race.finished = true;
    race.time = this.elapsed + race.penalty;
    const p = this.player;
    p.finished = true;
    let pos = 1;
    for (const b of this.bots) {
      if (b.team === 'racer' && b.finished && b.finishTime != null && b.finishTime < race.time) pos++;
    }
    for (const r of this.remotes.values()) {
      if (r.team === 'racer' && r.finished && r.finishTime != null && r.finishTime < race.time) pos++;
    }
    race.position = pos;
    this.phase = 'done';
    this.emit('finish', { win: pos === 1, time: race.time, position: pos, penalty: race.penalty, mode: 'race' });
  },

  updateObjectives(dt) {
    const p = this.player;
    const cfg = this.config;
    const bnd = this.world.bounds;
    if (p.alive && (Math.abs(p.state.pos.x) > bnd.x || p.state.pos.z < bnd.zMin || p.state.pos.z > bnd.zMax)) {
      this.warnT -= dt;
      if (this.warnT <= 0) {
        this.warnT = 3;
        this.notice('VUELVE A LA ZONA DE COMBATE', 2.2, 'warn');
      }
    }
    if (this.phase !== 'fly') return;
    // limite de tiempo
    if (cfg.timeLimit && this.elapsed > cfg.timeLimit) {
      this.phase = 'done';
      this.emit('finish', { win: false, time: this.elapsed, reason: 'time', mode: cfg.mode });
      return;
    }
    if (this.isOnline) {
      // en duelos online, la app decide el final por marcador
      return;
    }
    if (this.isRace) return;
    const groundLeft = this.ground.filter((g) => g.alive).length;
    const goalDone = !isFinite(this.killGoal) || p.kills >= this.killGoal;
    if (goalDone && groundLeft === 0 && (cfg.groundTargets || 0) === 0) {
      this.completeMission('kill');
    } else if (groundLeft === 0 && (cfg.groundTargets || 0) > 0 && p.kills >= (cfg.enemies || 0)) {
      this.completeMission('kill');
    }
  },

  completeMission() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.emit('finish', { win: true, time: this.elapsed, kills: this.player.kills, deaths: this.player.deaths, mode: this.config.mode, missionId: this.config.missionId });
  },

  // ---------- Online ----------
  getNetState() {
    const p = this.player;
    const s = p.state;
    return {
      i: p.id,
      p: [Math.round(s.pos.x * 10) / 10, Math.round(s.pos.y * 10) / 10, Math.round(s.pos.z * 10) / 10],
      q: [Math.round(s.quat.x * 1000) / 1000, Math.round(s.quat.y * 1000) / 1000, Math.round(s.quat.z * 1000) / 1000, Math.round(s.quat.w * 1000) / 1000],
      v: Math.round(s.speed),
      ab: s.ab ? 1 : 0,
      hp: Math.max(0, Math.round(p.hp)),
      a: p.alive ? 1 : 0,
      k: p.kills,
      d: p.deaths,
      g: this.race ? this.race.next : 0,
      f: (this.race && this.race.finished) || p.finished ? 1 : 0,
      t: this.race && this.race.time != null ? Math.round(this.race.time * 10) / 10 : 0,
      pf: p.jetDef.id,
    };
  },

  applyNetState(st) {
    const r = this.remotes.get(st.i);
    if (!r || !st.p) return;
    r.seen = true;
    r.targetPos.set(st.p[0], st.p[1], st.p[2]);
    if (st.q) r.targetQuat.set(st.q[0], st.q[1], st.q[2], st.q[3]);
    if (!r.jet.group.visible && st.a) {
      r.state.pos.copy(r.targetPos);
      r.state.quat.copy(r.targetQuat);
    }
    r.speed = st.v || 0;
    r.ab = !!st.ab;
    r.hp = st.hp ?? r.hp;
    r.alive = !!st.a;
    r.kills = st.k || 0;
    r.deaths = st.d || 0;
    r.gate = st.g || 0;
    r.finished = !!st.f;
    r.finishTime = st.t || 0;
    r.planeId = st.pf || r.jetDef.id;
  },

  /** Daño recibido desde otro piloto (online). */
  applyOnlineDamage(dmg, attacker) {
    this.damagePlayer(dmg, attacker);
  },

  /** Suma una baja confirmada por la sala (online). */
  addKill() {
    this.player.kills++;
  },

  addDeath() {
    this.player.deaths++;
  },

  /** Puntuación de la sala para la tabla de resultados. */
  getStandings() {
    const rows = [];
    const p = this.player;
    rows.push({ id: p.id, name: 'TÚ', kills: p.kills, deaths: p.deaths, gate: this.race ? this.race.next : 0, finished: this.race ? this.race.finished : false, time: this.race ? this.race.time : null, me: true });
    for (const r of this.remotes.values()) {
      rows.push({ id: r.id, name: r.name, kills: r.kills, deaths: r.deaths, gate: r.gate, finished: r.finished, time: r.finished ? r.finishTime : null, me: false });
    }
    if (this.isRace) {
      rows.sort((a, b) => {
        if (a.finished && b.finished) return a.time - b.time;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.gate - a.gate;
      });
    } else {
      rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    }
    return rows;
  },

  // ---------- Cámara y cabina ----------
  updateCamera(dt) {
    const cam = this.view.camera;
    const p = this.player;
    const st = p.state;
    const c = this.world.carrier;
    const cockpitOn = this.viewMode === 'cockpit' && p.alive;
    this.cockpit.group.visible = cockpitOn;
    if (p.alive) p.jet.group.visible = !cockpitOn || this.launchT < 1.35;

    if (this.phase === 'launch' && c) {
      // plano cinematográfico lateral y luego persecución
      if (this.launchT < 1.35) {
        // plano lateral fijo a babor de la catapulta
        const la = this.world.carrierObj.launch;
        _v2.copy(st.pos).sub(_v3.set(c.x, 0, c.z)).applyAxisAngle(UP, -c.yaw);
        const jlz = _v2.z;
        _v1.set(la.x - 27, c.deckY + 4.2, jlz + 24).applyAxisAngle(UP, c.yaw).add(_v3.set(c.x, 0, c.z));
        cam.position.copy(_v1);
        cam.up.set(0, 1, 0);
        cam.lookAt(st.pos.x, st.pos.y + 2.2, st.pos.z);
        cam.fov = 52;
        cam.updateProjectionMatrix();
      } else {
        this._chaseCam(dt, 55);
      }
      return;
    }

    // vibración de cámara: velocidad, postquemador, cañón, daño y rocío al volar bajo
    const altAbove = st.pos.y - this.world.groundY(st.pos.x, st.pos.z);
    const sprayNow = sprayIntensity({ altAbove, speed: st.speed });
    const keys = this.input.keys;
    const firingNow = p.alive && (this.input.mouseFire || this.input.touchFire || (keys && keys.has('KeyJ')));
    // estela de choque de una explosión cercana (luz de la explosión + distancia)
    const fx = this.effects;
    const blast = fx.lightLife > 0 ? (fx.lightLife / fx.lightMax) * clamp(1 - fx.light.position.distanceTo(st.pos) / 1300, 0, 1) : 0;
    // fogonazo y sacudida al derribar: se detecta el cambio en el contador de bajas
    if (this._seenKills == null) this._seenKills = p.kills;
    if (p.kills > this._seenKills) {
      this._seenKills = p.kills;
      this.killFlash = 0.62;
    }
    if (this.killFlash > 0) this.killFlash = Math.max(0, this.killFlash - dt * 3.0);
    const shake = computeShake({
      speedNorm: st.speed / p.spec.maxSpeed,
      ab: st.ab && p.alive,
      firing: firingNow,
      hitFlash: p.hitFlash,
      gLoad: st.gLoad,
      spray: sprayNow,
      blast,
    });
    const off = shakeOffsets(shake.rot, shake.trans, this.time);

    if (cockpitOn) {
      // ojo del piloto
      _v1.set(0, 1.12, 0.56).applyQuaternion(st.quat).add(st.pos);
      cam.position.copy(_v1).add(_v2.set(off.x, off.y, 0).applyQuaternion(st.quat));
      cam.quaternion.copy(st.quat);
      cam.rotateX(off.rx);
      cam.rotateY(off.ry);
      cam.rotateZ(off.rz);
      this.cockpit.group.position.copy(cam.position);
      this.cockpit.group.quaternion.copy(cam.quaternion);
      const fovT = 74 + (st.ab ? 2.5 : 0) + clamp(st.speed / p.spec.maxSpeed - 0.8, 0, 0.4) * 8;
      cam.fov += (fovT - cam.fov) * Math.min(1, dt * 4);
      cam.updateProjectionMatrix();
    } else {
      this._chaseCam(dt, 64, off, st.roll);
    }
  },

  _chaseCam(dt, baseFov, shakeOff = null, bank = 0) {
    const cam = this.view.camera;
    const p = this.player;
    const st = p.state;
    const fwd = _v1.set(0, 0, -1).applyQuaternion(st.quat);
    const backOff = _v2.set(0, 3.15, 12.3).applyQuaternion(st.quat);
    const desired = _v3.copy(st.pos).add(backOff);
    // no atravesar el terreno
    const gy = this.world.groundY(desired.x, desired.z) + 4;
    if (desired.y < gy) desired.y = gy;
    if (!this.chaseInit) {
      this.chasePos.copy(desired);
      this.chaseInit = true;
    }
    this.chasePos.lerp(desired, 1 - Math.exp(-9 * dt));
    cam.position.copy(this.chasePos);
    cam.up.set(0, 1, 0);
    _v4.copy(st.pos).addScaledVector(fwd, 52);
    _v4.y += 2.8;
    cam.lookAt(_v4);
    if (shakeOff) {
      cam.position.x += shakeOff.x * 0.7;
      cam.position.y += shakeOff.y * 0.7;
      cam.rotateX(shakeOff.rx * 0.7);
      cam.rotateZ(shakeOff.rz * 1.6 - bank * 0.06);
    }
    const fovT = baseFov + clamp(st.speed / p.spec.maxSpeed, 0, 1.2) * 10 + (st.ab ? 4 : 0);
    cam.fov += (fovT - cam.fov) * Math.min(1, dt * 4);
    cam.updateProjectionMatrix();
  },

  /** Estelas: vapor en maniobras fuertes, humo por daño y rocío/polvo al volar bajo. */
  updateTrails(dt) {
    const p = this.player;
    const st = p.state;
    if (!p.alive) return;
    // humo y fuego si el avión está dañado
    const dmg = engineDamage(p.hp, p.maxHp);
    if (dmg.smoke > 0.02 && this.phase === 'fly') {
      this.dmgT -= dt;
      if (this.dmgT <= 0) {
        this.dmgT = 0.05;
        _v1.set(0, 0, 1).applyQuaternion(st.quat).multiplyScalar(p.jetDef.visual.len * 0.42);
        _v2.copy(st.pos).add(_v1);
        this.effects.damagePlume(_v2, st.vel, dmg.smoke, dmg.fire, this.time);
      }
    }
    // vapor en las puntas de ala y cono transónico
    const vap = vaporIntensity({ speed: st.speed, maxSpeed: p.spec.maxSpeed, gLoad: st.gLoad, ab: st.ab, stalled: st.stalled });
    if (vap > 0.05) {
      this.vaporT -= dt;
      if (this.vaporT <= 0) {
        this.vaporT = 0.024;
        const span = p.jetDef.visual.span * 0.5 - 0.5;
        const q = st.quat;
        const size = 1.4 + vap * 2.2;
        const alpha = 0.14 + vap * 0.34;
        const dv = [st.vel.x * 0.12, st.vel.y * 0.12, st.vel.z * 0.12];
        _v1.set(span, 0.06, 0.3).applyQuaternion(q).add(st.pos);
        this.effects.vapor(_v1, size, alpha, dv);
        _v2.set(-span, 0.06, 0.3).applyQuaternion(q).add(st.pos);
        this.effects.vapor(_v2, size, alpha, dv);
        if (vap > 0.55) {
          _v3.set(0, 0.15, 1.2).applyQuaternion(q).add(st.pos);
          this.effects.vaporCone(_v3, 3.6, 0.1 + vap * 0.2);
        }
      }
    }
    // rocío de mar o polvo al volar bajo
    const gy = this.world.groundY(st.pos.x, st.pos.z);
    const spr = sprayIntensity({ altAbove: st.pos.y - gy, speed: st.speed });
    if (spr > 0.05 && this.phase === 'fly') {
      this.sprayT -= dt;
      if (this.sprayT <= 0) {
        this.sprayT = 0.045;
        const overWater = gy <= (this.world.waterY ?? 0) + 0.5;
        _v1.set(0, 0, 1).applyQuaternion(st.quat);
        _v2.copy(st.pos).addScaledVector(_v1, 14);
        _v2.y = gy + 0.7;
        this.effects.spray(_v2, overWater ? 0xe6f0f7 : 0xcdb590, 0.8 + spr * 1.0);
      }
    }
  },

  updateCockpit(dt) {
    const p = this.player;
    const st = p.state;
    const cockpitOn = this.cockpit.group.visible;
    const targets = this.aliveEnemies();
    const ground = this.ground.filter((g) => g.alive);
    const contacts = [];
    for (const e of targets) contacts.push({ x: e.state.pos.x, z: e.state.pos.z, kind: e.kind === 'remote' ? 'enemy' : 'enemy', target: e === p.lockTarget });
    for (const g of ground) contacts.push({ x: g.state.pos.x, z: g.state.pos.z, kind: 'ground', target: g === p.lockTarget });
    let objective = null;
    if (this.race && this.gates.length) {
      const g = this.gates[Math.min(this.race.next, this.race.total - 1) % this.gates.length];
      objective = { x: g.pos.x, z: g.pos.z };
    } else if (p.lockTarget) {
      objective = { x: p.lockTarget.state.pos.x, z: p.lockTarget.state.pos.z };
    } else if (targets.length) {
      let nearest = targets[0];
      let nd = Infinity;
      for (const e of targets) {
        const d = e.state.pos.distanceTo(st.pos);
        if (d < nd) {
          nd = d;
          nearest = e;
        }
      }
      objective = { x: nearest.state.pos.x, z: nearest.state.pos.z };
    }
    if (cockpitOn) {
      const mfd = {
        x: st.pos.x,
        z: st.pos.z,
        yaw: st.yaw,
        contacts,
        objective,
        worldKey: this.world.baseKey || this.world.key,
        mapName: this.world.name,
      };
      this.cockpit.updateMFD(mfd, this.time, dt);
      const cam = this.view.camera;
      let ts = null;
      if (p.lockTarget) {
        const tp = p.lockTarget.state.pos.clone().project(cam);
        if (tp.z < 1) {
          ts = [(tp.x * 0.5 + 0.5) * 512, (-tp.y * 0.5 + 0.5) * 512, p.lockProg >= p.spec.lockTime, st.pos.distanceTo(p.lockTarget.state.pos)];
        }
      }
      const incoming = this.missiles.some((m) => m.ownerKind !== 'player' && m.target === p);
      let targetDist = null;
      if (p.lockTarget) targetDist = st.pos.distanceTo(p.lockTarget.state.pos);
      else if (objective) targetDist = Math.hypot(objective.x - st.pos.x, objective.z - st.pos.z);
      this.cockpit.updateHUD({
        speedKts: st.speed * 1.94384,
        altM: st.pos.y,
        heading: (st.yaw * 180) / Math.PI,
        throttle: st.throttle,
        ab: st.ab,
        stalled: st.stalled,
        pitch: st.pitch,
        roll: st.roll,
        targetScreen: ts,
        hpFrac: p.hp / p.maxHp,
        time: this.time,
        dt,
        mission: this.config.missionName || (this.isRace ? 'Carrera' : 'Duelo'),
        callsign: this.settings.callsign || 'PILOTO',
        clock: formatClock(this.elapsed),
        targetDist,
        incoming,
        missiles: p.missiles,
        kills: p.kills,
        locked: !!(p.lockTarget && p.lockProg >= p.spec.lockTime),
        phase: this.phase,
        killFlash: this.killFlash || 0,
      });
    }
  },

  /**
   * Cambia la escena en caliente (cambio de calidad en Opciones) sin perder la partida:
   * mueve avión, cabina, misiles, bengalas, balas y efectos a la escena nueva.
   * El vuelo, los bots y el online quedan intactos.
   */
  setWorld(world) {
    if (!world || world === this.world) return false;
    const old = this.world;
    old.scene.remove(this.group);
    old.scene.remove(this.cockpit.group);
    this.world = world;
    this.scene = world.scene;
    this.scene.add(this.group); // arrastra cazas, bots, remotos, misiles (mesh + glow)
    this.scene.add(this.cockpit.group);
    // bengalas, partículas y luz de explosión pasan a la escena nueva
    this.effects.setScene(this.scene);
    // trazadoras de las balas en vuelo
    for (const b of this.bullets) if (b.mesh && b.mesh.parent !== this.scene) this.scene.add(b.mesh);
    return true;
  },
};
