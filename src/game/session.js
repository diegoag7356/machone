// Sesión de juego: vuelo del jugador, bots, armas, puertas, objetivos, cámara, cabina y online.
import * as THREE from 'three';
import { buildJet } from './jetmodel.js';
import { getAircraft, AIRCRAFT, ENEMY_POOL } from './aircraft.js';
import { deriveSpec, createFlightState, stepFlight, segPointDist } from './flight.js';
import { Effects } from './effects.js';
import { createCockpit } from './cockpit.js';
import { buildCourse, courseStart } from './course.js';
import { clamp, mulberry32 } from '../core/rng.js';
import { glowTexture } from '../world/textures.js';

const UP = new THREE.Vector3(0, 1, 0);
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();

const BOT_NAMES = ['BANDIT', 'COBRA', 'VÍBORA', 'ZORRO', 'TIBURÓN', 'CUERVO', 'LOBO', 'ESCORPIÓN', 'HALCÓN NEGRO', 'PANTERA'];
const RACER_NAMES = ['RAYO', 'COMETA', 'FULGOR', 'VENTISCA', 'BÓLIDO'];
const GROUND_BASE = {
  japon: { x: 1560, z: 120, r: 250 },
  nyc: { x: 500, z: 1900, r: 270 },
  'nyc-noche': { x: 500, z: 1900, r: 270 },
};

function courseKey(world) {
  if (world.key === 'nyc-noche') return 'nyc';
  return world.key;
}

function yawForward(yaw, out = new THREE.Vector3()) {
  return out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
}

export class Session {
  constructor({ world, view, input, audio, settings, config, onEvent }) {
    this.world = world;
    this.view = view;
    this.input = input;
    this.audio = audio;
    this.settings = settings || { sensitivity: 1 };
    this.config = config;
    this.onEvent = onEvent || (() => {});
    this.scene = world.scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.effects = new Effects(this.scene);

    this.time = 0;
    this.elapsed = 0;
    this.phase = 'fly';
    this.launchT = 0;
    this.viewMode = 'cockpit';
    this.viewMode = config.startView || 'cockpit';
    this.chasePos = new THREE.Vector3();
    this.chaseInit = false;
    this.notices = [];
    this.warnT = 0;
    this.bullets = [];
    this.missiles = [];
    this.decoys = [];
    this.bots = [];
    this.remotes = new Map();
    this.gates = [];
    this.race = null;
    this.ground = [];
    this.elapsed = 0;
    this.killGoal = config.killGoal ?? Infinity;
    this.isRace = config.mode === 'race' || config.mode === 'online-race';
    this.isOnline = !!config.online;
    this.rnd = mulberry32((config.seed || 1) ^ 0x9e3779b9);

    // Materiales compartidos de proyectiles
    this.bulletMatP = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff2a8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.bulletMatE = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff7a4a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.missileGeo = new THREE.ConeGeometry(0.32, 1.7, 6);
    this.missileGeo.rotateX(Math.PI / 2);
    this.missileMatP = new THREE.MeshBasicMaterial({ color: 0xfff0d0 });
    this.missileMatE = new THREE.MeshBasicMaterial({ color: 0xff8a5a });

    this.buildPlayer();
    this.buildGates();
    this.buildGround();
    this.buildBots();
    this.buildRemotes();

    this.cockpit = createCockpit();
    this.cockpit.setMirrors(!this.view.quality || this.view.quality.tier !== 'baja');
    this.scene.add(this.cockpit.group);
    this.cockpit.group.visible = false;

    this.initStart();
  }

  // ---------- Construcción ----------
  buildPlayer() {
    const jetDef = getAircraft(this.config.planeId);
    const spec = deriveSpec(jetDef);
    const jet = buildJet(jetDef, { enemy: false });
    this.group.add(jet.group);
    this.player = {
      kind: 'player',
      id: this.config.online?.myId || 'me',
      name: 'TÚ',
      team: 'ally',
      jetDef,
      spec,
      state: createFlightState(),
      hp: spec.hp,
      maxHp: spec.hp,
      alive: true,
      kills: 0,
      deaths: 0,
      missiles: spec.missiles,
      flares: spec.flares,
      gunCd: 0,
      missileCd: 0,
      lockProg: 0,
      lockTarget: null,
      wasLocked: false,
      respawnIn: 0,
      hitFlash: 0,
      finished: false,
      lastAttacker: null,
      jet,
      radius: 9,
    };
  }

  buildGates() {
    if (!this.config.gates) return;
    const defs = buildCourse(courseKey(this.world), this.config.gates, this.config.seed || 1);
    this.gateDefs = defs;
    const torusGeo = new THREE.TorusGeometry(27, 1.5, 8, 30);
    const torusFin = new THREE.TorusGeometry(29, 2.0, 8, 30);
    defs.forEach((d, i) => {
      const isFinish = i === defs.length - 1;
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: isFinish ? 0x6dffa6 : 0xff5a2a, toneMapped: true });
      const ring = new THREE.Mesh(isFinish ? torusFin : torusGeo, mat);
      g.add(ring);
      // postes de luz
      const postMat = new THREE.MeshBasicMaterial({ color: isFinish ? 0xbfffd9 : 0xff8a5a });
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 14, 6), postMat);
        post.position.set(sx * 30, 0, 0);
        g.add(post);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), postMat);
        lamp.position.set(sx * 30, 0, 0);
        g.add(lamp);
      }
      // 4 balizas
      const beaconMat = new THREE.SpriteMaterial({ map: glowTexture(), color: isFinish ? 0x9dffc4 : 0xff7a4a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        const b = new THREE.Sprite(beaconMat);
        b.position.set(Math.cos(a) * 27, Math.sin(a) * 27, 0);
        b.scale.set(11, 11, 1);
        g.add(b);
      }
      const pos = new THREE.Vector3(...d.pos);
      const dir = new THREE.Vector3(...d.dir).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      g.position.copy(pos);
      g.quaternion.copy(q);
      this.group.add(g);
      this.gates.push({ pos, dir, radius: isFinish ? 32 : 28, mesh: g, mat, ring, isFinish, def: d });
    });
  }

  buildGround() {
    const n = this.config.groundTargets || 0;
    if (!n) return;
    const base = GROUND_BASE[this.world.key] || { x: 700, z: 1900, r: 250 };
    const rnd = mulberry32((this.config.seed || 5) * 13 + 7);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3a4230, roughness: 0.85, metalness: 0.25 });
    const turMat = new THREE.MeshStandardMaterial({ color: 0x2a3024, roughness: 0.8, metalness: 0.3 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
      const r = base.r * (0.35 + rnd() * 0.6);
      const x = base.x + Math.cos(a) * r;
      const z = base.z + Math.sin(a) * r;
      const y = this.world.groundY(x, z);
      const g = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(13, 4.4, 8), bodyMat);
      hull.position.y = 2.2;
      hull.castShadow = true;
      g.add(hull);
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 2.4, 8), turMat);
      tur.position.y = 5.2;
      g.add(tur);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 8, 6), turMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(5.2, 5.4, 0);
      g.add(barrel);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.7, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff5a3a }));
      lamp.position.set(-3, 6.2, 0);
      g.add(lamp);
      g.position.set(x, y, z);
      g.rotation.y = rnd() * Math.PI * 2;
      this.group.add(g);
      this.ground.push({ kind: 'ground', id: `g${i}`, name: 'OBJETIVO', team: 'ground', state: { pos: new THREE.Vector3(x, y + 4, z) }, hp: 60, maxHp: 60, alive: true, radius: 16, mesh: g, respawnIn: 0 });
    }
  }

  buildBots() {
    const cfg = this.config;
    const skill = cfg.skill ?? 0.55;
    if (this.isRace) {
      const n = cfg.racers ?? 3;
      for (let i = 0; i < n; i++) {
        const jetDef = getAircraft(AIRCRAFT[(((i * 3 + 2 + (cfg.seed || 0)) % AIRCRAFT.length) + AIRCRAFT.length) % AIRCRAFT.length].id);
        this.addBot({ team: 'racer', name: RACER_NAMES[i % RACER_NAMES.length], jetDef, skill, enemy: false, idx: i });
      }
      return;
    }
    if (cfg.online) return; // los duelos online son solo entre pilotos
    const n = cfg.enemyCount ?? 3;
    for (let i = 0; i < n; i++) {
      const jetId = cfg.enemyJet || ENEMY_POOL[(((i + (cfg.seed || 0)) % ENEMY_POOL.length) + ENEMY_POOL.length) % ENEMY_POOL.length];
      const jetDef = getAircraft(jetId);
      this.addBot({ team: 'enemy', name: BOT_NAMES[((i + (cfg.seed || 0)) % BOT_NAMES.length + BOT_NAMES.length) % BOT_NAMES.length], jetDef, skill, enemy: true, idx: i });
    }
  }

  addBot({ team, name, jetDef, skill, enemy, idx }) {
    const base = deriveSpec(jetDef);
    const spec = {
      ...base,
      pitchRate: base.pitchRate * (0.78 + skill * 0.3),
      rollRate: base.rollRate * (0.78 + skill * 0.28),
      turnRate: base.turnRate * (0.82 + skill * 0.28),
      yawRate: base.yawRate * (0.8 + skill * 0.3),
      accelAB: base.accelAB * (team === 'racer' ? 0.86 + skill * 0.2 : 0.95),
      maxSpeed: base.maxSpeed * (team === 'racer' ? 0.88 + skill * 0.12 : 1.0),
      hp: base.hp * (0.4 + skill * 0.3),
      dmg: base.dmg * (0.45 + skill * 0.55),
    };
    spec.dragK = spec.accelAB / (spec.maxSpeed * spec.maxSpeed);
    const jet = buildJet(jetDef, { enemy: enemy || team === 'racer', roundel: enemy ? 'jp' : null });
    this.group.add(jet.group);
    const bot = {
      kind: 'bot',
      id: `${team}-${idx}`,
      name,
      team,
      jetDef,
      spec,
      state: createFlightState(0, 1500, 0, 0, 190),
      hp: spec.hp,
      maxHp: spec.hp,
      alive: true,
      respawnIn: 0,
      idx,
      jet,
      radius: 11,
      kills: 0,
      ai: { skill, fireCd: 1 + Math.random() * 2, missileCd: 4 + Math.random() * 5, trailT: 0 },
      gate: 0,
      finished: false,
      finishTime: null,
    };
    this.bots.push(bot);
    return bot;
  }

  buildRemotes() {
    if (!this.config.online) return;
    for (const p of this.config.online.players) {
      if (p.id === this.config.online.myId) continue;
      const jetDef = getAircraft(p.plane || 'halcon');
      const jet = buildJet(jetDef, { enemy: true, roundel: 'jp' });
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

  initStart() {
    const cfg = this.config;
    const w = this.world;
    if (this.gates.length) {
      const st = courseStart(this.gateDefs);
      this.placePlayer(st.x, st.y, st.z, st.yaw, 175);
      this.phase = 'fly';
      this.race = {
        next: 0,
        laps: cfg.laps || 1,
        total: this.gates.length * (cfg.laps || 1),
        finished: false,
        time: null,
        penalty: 0,
        position: 0,
      };
      this.placeRacers(st, this.gateDefs[0]);
    } else if (w.carrier && cfg.start !== 'air') {
      this.phase = 'launch';
      this.launchT = 0;
      const c = w.carrier;
      const p = this.player;
      p.state = createFlightState(c.x + c.deckY * 0, c.deckY + 2, c.z, c.yaw, 0);
      p.state.throttle = 0;
      p.state.vel.set(0, 0, 0);
      this.carrierLocal(c.x, c.deckY + 1.95, w.carrierObj.launch.z, p.state.pos);
      p.jet.setGear(true);
      // enemigos por delante del portaviones
      const fw = yawForward(c.yaw);
      const anchor = new THREE.Vector3(c.x + fw.x * 2200, 1100, c.z + fw.z * 2200);
      this.bots.forEach((b, i) => this.placeEnemy(b, i, anchor, c.yaw));
    } else {
      const s = w.spawn;
      this.placePlayer(s.x, s.y, s.z, s.yaw, 205);
      this.phase = 'fly';
      this.bots.forEach((b, i) => this.placeEnemy(b, i, this.player.state.pos, s.yaw));
    }
  }

  placePlayer(x, y, z, yaw, speed) {
    const p = this.player;
    p.state = createFlightState(x, y, z, yaw, speed);
    p.state.throttle = 0.85;
    p.hp = p.maxHp;
    p.alive = true;
    p.missiles = p.spec.missiles;
    p.flares = p.spec.flares;
    p.lockProg = 0;
    p.lockTarget = null;
    p.gunCd = 0;
    p.missileCd = 0;
    p.jet.setGear(false);
    p.jet.group.visible = this.viewMode !== 'cockpit';
    this.chaseInit = false;
    this.input.recenter();
  }

  placeEnemy(bot, i, anchor, baseYaw) {
    const n = this.bots.filter((b) => b.team === bot.team).length || 1;
    const ang = (i - (n - 1) / 2) * 0.42 + (this.rnd() - 0.5) * 0.3;
    const dist = 1600 + this.rnd() * 700 + i * 120;
    const f = yawForward(baseYaw + ang);
    const rgt = new THREE.Vector3(-f.z, 0, f.x);
    const x = anchor.x + f.x * dist + rgt.x * (i - (n - 1) / 2) * 260;
    const z = anchor.z + f.z * dist + rgt.z * (i - (n - 1) / 2) * 260;
    const y = clamp(anchor.y + (i % 2 ? 160 : -130) + (this.rnd() - 0.5) * 120, this.world.groundY(x, z) + 420, 2300);
    const yaw = Math.atan2(-(anchor.x - x), -(anchor.z - z));
    bot.state = createFlightState(x, y, z, yaw, 190);
    bot.state.throttle = 0.9;
    bot.hp = bot.maxHp;
    bot.alive = true;
    bot.respawnIn = 0;
    bot.ai.fireCd = 1.2 + this.rnd() * 1.5;
    bot.ai.missileCd = 3.5 + this.rnd() * 4;
    bot.jet.group.visible = true;
  }

  placeRacers(st, firstGate) {
    let i = 0;
    for (const b of this.bots) {
      if (b.team !== 'racer') continue;
      const dir = new THREE.Vector3(...firstGate.dir);
      const rgt = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
      const back = 55 + i * 52;
      const side = (i % 2 === 0 ? 1 : -1) * (28 + Math.floor(i / 2) * 22);
      const x = st.x - dir.x * back + rgt.x * side;
      const y = st.y - dir.y * back + (i % 2 ? 12 : -10);
      const z = st.z - dir.z * back + rgt.z * side;
      const yaw = Math.atan2(-dir.x, -dir.z);
      b.state = createFlightState(x, y, z, yaw, 165);
      b.state.throttle = 1;
      b.gate = 0;
      b.finished = false;
      b.finishTime = null;
      b.alive = true;
      b.jet.group.visible = true;
      b.jet.group.position.copy(b.state.pos);
      b.jet.group.quaternion.copy(b.state.quat);
      i++;
    }
  }

  carrierLocal(x, y, z, out) {
    const c = this.world.carrier;
    return out.set(x, y, z).applyAxisAngle(UP, c.yaw).add(_v5.set(c.x, 0, c.z));
  }

  // ---------- Utilidades ----------
  notice(text, dur = 2.2, kind = 'info') {
    this.notices.push({ text, until: this.time + dur, kind });
    if (this.notices.length > 4) this.notices.shift();
  }

  emit(type, payload) {
    this.onEvent(type, payload);
  }

  dispose() {
    this.input.setEnabled(false);
    this.audio.stopEngine();
    this.scene.remove(this.group);
    this.scene.remove(this.cockpit.group);
    this.cockpit.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map && o.material.map.isCanvasTexture) o.material.map.dispose();
        o.material.dispose();
      }
    });
    this.effects.dispose();
  }

  aliveEnemies() {
    const out = [];
    for (const b of this.bots) if (b.team === 'enemy' && b.alive) out.push(b);
    for (const r of this.remotes.values()) if (r.team === 'enemy' && r.alive) out.push(r);
    return out;
  }

  // ---------- Bucle principal ----------
  update(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    const input = this.input;
    const axes = input.read();

    // acciones de un solo disparo
    if (input.consume('view')) this.toggleView();
    if (input.consume('pause')) this.emit('pause-request');
    if (this.phase === 'launch') {
      this.updateLaunch(dt);
    } else {
      if (this.phase === 'fly') this.elapsed += dt;
      if (this.phase === 'fly' || this.phase === 'done') {
        this.updatePlayer(dt, axes);
      }
      this.updateBots(dt);
      this.updateRemotes(dt);
      this.updateBullets(dt);
      this.updateMissiles(dt);
      this.updateDecoys(dt);
      this.updateGates(dt);
      this.updateRespawns(dt);
      this.updateObjectives(dt);
    }
    this.updateCamera(dt);
    this.effects.update(dt);
    this.world.update(dt, this.time, this.view.camera, this.player.state.pos);
    this.updateCockpit(dt);
    const p = this.player;
    // espejos retrovisores (solo en calidad media/alta)
    if (this.cockpit.group.visible && p.alive && this.view.quality && this.view.quality.tier !== 'baja' && this.phase !== 'done') {
      this.cockpit.renderMirrors(this.view.renderer, this.scene, p.state.pos, p.state.quat);
    }
    this.audio.updateEngine(p.state.throttle, p.state.ab, clamp(p.state.speed / p.spec.maxSpeed, 0, 1.2));
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 2.2);
  }

  toggleView() {
    this.viewMode = this.viewMode === 'cockpit' ? 'chase' : 'cockpit';
    this.chaseInit = false;
    this.input.recenter();
    this.emit('view', this.viewMode);
    this.notice(this.viewMode === 'cockpit' ? 'VISTA: CABINA' : 'VISTA: PERSECUCIÓN', 1.4);
  }

  updateLaunch(dt) {
    const p = this.player;
    const c = this.world.carrier;
    const la = this.world.carrierObj.launch;
    this.launchT += dt;
    const dur = 2.2;
    const u = clamp(this.launchT / dur, 0, 1);
    const ease = u * u * (3 - 2 * u) * 0.4 + u * 0.6;
    const zl = la.z + (la.endZ - la.z) * ease;
    this.carrierLocal(la.x, c.deckY + 1.95, zl, p.state.pos);
    p.state.quat.setFromAxisAngle(UP, c.yaw);
    p.state.speed = u * 108;
    yawForward(c.yaw, p.state.vel).multiplyScalar(p.state.speed);
    p.state.ab = u > 0.55;
    p.state.throttle = 1;
    p.jet.setAB(p.state.ab ? 1 : 0);
    p.jet.group.position.copy(p.state.pos);
    p.jet.group.quaternion.copy(p.state.quat);
    this.world.carrierObj.setShuttle(u);
    this.world.carrierObj.setSteam(0.4 + u * 0.6);
    // cabeceo y vibración
    p.state.pos.y += Math.sin(this.time * 38) * 0.04 * u;
    if (u >= 1) {
      // ¡despegue!
      const f = yawForward(c.yaw);
      this.carrierLocal(la.x, c.deckY + 22, la.endZ - 34, p.state.pos);
      p.state.speed = 118;
      p.state.vel.copy(f).multiplyScalar(118);
      p.state.throttle = 1;
      p.jet.setGear(false);
      this.world.carrierObj.setSteam(0);
      this.world.carrierObj.setShuttle(0);
      this.phase = 'fly';
      this.chaseInit = false;
      this.notice('¡DESPEGUE!', 2.2, 'good');
      this.audio.lockOn();
      this.emit('launch-done');
    }
  }

  updatePlayer(dt, axes) {
    const p = this.player;
    const inp = this.input;
    if (!p.alive) {
      p.jet.group.visible = false;
      return;
    }
    p.gunCd -= dt;
    p.missileCd -= dt;
    if (this.phase === 'fly') {
      stepFlight(p.state, axes, dt, p.spec);
    } else {
      // fase 'done': piloto automático recto
      stepFlight(p.state, { pitch: 0, roll: 0, yaw: 0, throttle: 0.3, afterburner: false, brake: false }, dt, p.spec);
    }
    // colisión con el terreno
    const gy = this.world.groundY(p.state.pos.x, p.state.pos.z);
    if (p.state.pos.y < gy + 3.2) {
      this.crashPlayer();
      return;
    }
    p.jet.setAB(p.state.ab ? 1 : 0);
    p.jet.group.position.copy(p.state.pos);
    p.jet.group.quaternion.copy(p.state.quat);

    if (this.phase !== 'fly') return;

    // armas
    if (axes.firing && p.gunCd <= 0) {
      this.fireCannon(p);
      p.gunCd = 1 / p.spec.fireRate;
    }
    if (this.input.consume('missile') || this.input.consume('missileAlt')) this.tryFireMissile(p);
    if (this.input.consume('flare')) this.dropFlares(p);
    if (this.input.consume('target')) this.cycleTarget();

    // fijado
    const target = this.pickTarget();
    if (target) {
      if (target !== p.lockTarget) {
        p.lockTarget = target;
        p.lockProg = 0;
      }
      p.lockProg = Math.min(p.spec.lockTime, p.lockProg + dt);
      if (p.lockProg >= p.spec.lockTime && !p.wasLocked) {
        p.wasLocked = true;
        this.audio.lockOn();
      }
    } else {
      p.lockTarget = null;
      p.lockProg = 0;
      p.wasLocked = false;
    }
  }

  angleToTarget(target, outFwd) {
    const p = this.player;
    const tp = target.state.pos;
    _v1.copy(tp).sub(p.state.pos);
    const dist = _v1.length();
    _v1.divideScalar(Math.max(1, dist));
    const ang = Math.acos(clamp(outFwd.dot(_v1), -1, 1));
    return { ang, dist };
  }

  pickTarget() {
    const p = this.player;
    const fwd = _v5.set(0, 0, -1).applyQuaternion(p.state.quat);
    let best = null;
    let bestScore = Infinity;
    const candidates = [...this.aliveEnemies(), ...this.ground.filter((g) => g.alive)];
    for (const c of candidates) {
      const { ang, dist } = this.angleToTarget(c, fwd);
      if (dist > 7000) continue;
      const isCurrent = c === p.lockTarget;
      const maxAng = isCurrent ? 0.5 : 0.34;
      if (ang > maxAng) continue;
      const score = ang * 2.2 + dist * 0.00012 + (isCurrent ? -0.12 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  cycleTarget() {
    const p = this.player;
    const fwd = _v5.set(0, 0, -1).applyQuaternion(p.state.quat);
    const list = [...this.aliveEnemies(), ...this.ground.filter((g) => g.alive)]
      .map((c) => ({ c, ...this.angleToTarget(c, fwd) }))
      .filter((o) => o.ang < 1.4)
      .sort((a, b) => a.ang - b.ang);
    if (!list.length) return;
    const idx = list.findIndex((o) => o.c === p.lockTarget);
    const next = list[(idx + 1) % list.length].c;
    p.lockTarget = next;
    p.lockProg = 0;
    p.wasLocked = false;
  }

  fireCannon(owner) {
    const st = owner.state;
    const isPlayer = owner.kind === 'player';
    const fwd = _v1.set(0, 0, -1).applyQuaternion(st.quat).clone();
    const spread = isPlayer ? 0.004 : 0.014 + (1 - owner.ai.skill) * 0.03;
    fwd.x += (Math.random() - 0.5) * spread * 2;
    fwd.y += (Math.random() - 0.5) * spread * 2;
    fwd.z += (Math.random() - 0.5) * spread * 2;
    fwd.normalize();
    const speed = 1180;
    const pos = st.pos.clone().addScaledVector(fwd, 6);
    const vel = fwd.multiplyScalar(speed).addScaledVector(st.vel, 0.25);
    const sprite = new THREE.Sprite(isPlayer ? this.bulletMatP : this.bulletMatE);
    sprite.position.copy(pos);
    const sc = isPlayer ? 3.2 : 3.8;
    sprite.scale.set(sc, sc, 1);
    this.group.add(sprite);
    this.bullets.push({
      pos,
      prev: pos.clone(),
      vel,
      life: 1.5,
      dmg: isPlayer ? this.player.spec.dmg : owner.spec.dmg * 0.85,
      ownerKind: isPlayer ? 'player' : 'bot',
      owner,
      sprite,
      hostile: !isPlayer,
    });
    if (isPlayer) this.audio.gun();
  }

  tryFireMissile(p) {
    if (p.missileCd > 0) return;
    if (!p.lockTarget || p.lockProg < p.spec.lockTime) {
      this.notice('SIN FIJADO · ACERCA LA MIRA AL OBJETIVO', 1.6, 'warn');
      this.audio.warning();
      return;
    }
    if (p.missiles <= 0) {
      this.notice('SIN MISILES', 1.4, 'warn');
      return;
    }
    p.missiles--;
    p.missileCd = 0.6;
    this.spawnMissile(p, p.lockTarget, Math.max(72, Math.round(p.spec.dmg * 4)), 'player');
    this.audio.missile();
    this.emit('missile', { targetId: p.lockTarget.id });
  }

  spawnMissile(owner, target, dmg, ownerKind) {
    const st = owner.state;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(st.quat);
    const pos = st.pos.clone().addScaledVector(fwd, 7);
    const dir = new THREE.Vector3().copy(target.state.pos).sub(pos).normalize();
    const vel = dir.clone().multiplyScalar(300 + Math.max(0, st.speed * 0.5));
    const mesh = new THREE.Mesh(this.missileGeo, ownerKind === 'player' ? this.missileMatP : this.missileMatE);
    mesh.position.copy(pos);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    this.group.add(mesh);
    const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(16, 16, 1);
    glow.position.copy(pos);
    this.group.add(glow);
    this.missiles.push({
      pos,
      prev: pos.clone(),
      vel,
      dir,
      target,
      ownerKind,
      owner,
      dmg,
      life: ownerKind === 'player' ? 8.5 : 7.5,
      age: 0,
      speed: 300 + Math.max(0, st.speed * 0.45),
      maxSpeed: ownerKind === 'player' ? 560 : 470,
      turn: ownerKind === 'player' ? 4.0 : 1.6 + (owner.ai?.skill || 0.5) * 1.1,
      trailT: 0,
      mesh,
      glow,
      glowMat,
      decoyCheck: 0,
    });
  }

  dropFlares(p) {
    if (p.flares <= 0) {
      this.notice('SIN BENGALAS', 1.2, 'warn');
      return;
    }
    p.flares--;
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(p.state.quat);
    for (let i = 0; i < 3; i++) {
      const pos = p.state.pos.clone().addScaledVector(back, 8);
      const vel = new THREE.Vector3((Math.random() - 0.5) * 40, -12 + Math.random() * 8, (Math.random() - 0.5) * 40).addScaledVector(p.state.vel, 0.25);
      this.decoys.push({ pos, vel, life: 2.8, alive: true, kind: 'decoy' });
      this.effects.flare(pos, vel);
    }
    this.audio.hit();
  }

  updateDecoys(dt) {
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.life -= dt;
      d.vel.y -= 16 * dt;
      d.pos.addScaledVector(d.vel, dt);
      if (d.life <= 0) {
        d.alive = false;
        this.decoys.splice(i, 1);
      }
    }
  }

  updateBullets(dt) {
    const p = this.player;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prev.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      b.life -= dt;
      b.sprite.position.copy(b.pos);
      let dead = b.life <= 0;
      if (!dead) {
        if (!b.hostile) {
          // impactos del jugador
          for (const e of this.aliveEnemies()) {
            if (segPointDist(e.state.pos.x, e.state.pos.y, e.state.pos.z, b.prev.x, b.prev.y, b.prev.z, b.pos.x, b.pos.y, b.pos.z) < e.radius) {
              this.damageEntity(e, b.dmg, 'player', b.pos);
              dead = true;
              break;
            }
          }
          if (!dead) {
            for (const g of this.ground) {
              if (!g.alive) continue;
              if (segPointDist(g.state.pos.x, g.state.pos.y, g.state.pos.z, b.prev.x, b.prev.y, b.prev.z, b.pos.x, b.pos.y, b.pos.z) < g.radius + 3) {
                this.damageEntity(g, b.dmg, 'player', b.pos);
                dead = true;
                break;
              }
            }
          }
        } else if (p.alive) {
          if (segPointDist(p.state.pos.x, p.state.pos.y, p.state.pos.z, b.prev.x, b.prev.y, b.prev.z, b.pos.x, b.pos.y, b.pos.z) < 9) {
            this.damagePlayer(b.dmg, b.owner);
            dead = true;
          }
        }
      }
      if (dead) {
        this.group.remove(b.sprite);
        this.bullets.splice(i, 1);
      }
    }
  }

  updateMissiles(dt) {
    const p = this.player;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      m.age += dt;
      m.speed = Math.min(m.maxSpeed, m.speed + 260 * dt);
      // objetivo vivo
      if (m.target && m.target.alive === false) m.target = null;
      if (m.target) {
        const tp = m.target.state ? m.target.state.pos : m.target.pos;
        _v1.copy(m.vel).normalize();
        _v2.copy(tp).sub(m.pos);
        const dist = _v2.length();
        _v2.divideScalar(Math.max(1, dist));
        // señuelos: los misiles enemigos pueden desviarse a una bengala
        if (m.ownerKind !== 'player' && this.decoys.length) {
          for (const d of this.decoys) {
            if (d.alive && d.pos.distanceTo(m.pos) < 240) {
              m.decoyCheck += dt;
              if (m.decoyCheck > 0.35) {
                m.target = d;
                m.decoyCheck = -10;
              }
              break;
            }
          }
        }
        const ang = _v1.angleTo(_v2);
        if (ang > 1e-4) {
          _q1.setFromUnitVectors(_v1, _v2);
          const k = Math.min(1, (m.turn * dt) / ang);
          _q2.identity().slerp(_q1, k);
          _v1.applyQuaternion(_q2);
        }
        m.vel.copy(_v1).multiplyScalar(m.speed);
      } else {
        m.vel.normalize().multiplyScalar(m.speed);
      }

      // avance en subpasos: evita atravesar objetivos a gran velocidad
      const sub = Math.max(1, Math.ceil(dt / 0.012));
      const sdt = dt / sub;
      let dead = m.life <= 0;
      m.prev.copy(m.pos);
      for (let s = 0; s < sub && !dead; s++) {
        _v3.copy(m.pos);
        m.pos.addScaledVector(m.vel, sdt);
        if (m.target) {
          const tp = m.target.state ? m.target.state.pos : m.target.pos;
          const d = m.pos.distanceTo(tp);
          const seg = segPointDist(tp.x, tp.y, tp.z, _v3.x, _v3.y, _v3.z, m.pos.x, m.pos.y, m.pos.z);
          // espoleta de proximidad
          if (d < 34 || seg < 18) {
            dead = true;
            const near = Math.min(d, seg);
            const power = near < 10 ? 1 : Math.max(0.72, 1 - near / 40);
            if (m.target.kind === 'decoy') {
              this.effects.explosion(m.pos, 0.8);
              m.target.alive = false;
            } else {
              this.missileImpact(m, tp, power);
            }
          }
        }
        if (!dead && m.ownerKind === 'player') {
          for (const e of this.aliveEnemies()) {
            if (segPointDist(e.state.pos.x, e.state.pos.y, e.state.pos.z, _v3.x, _v3.y, _v3.z, m.pos.x, m.pos.y, m.pos.z) < e.radius + 6) {
              this.effects.explosion(m.pos, 0.8);
              this.damageEntity(e, m.dmg, 'player', m.pos, true);
              dead = true;
              break;
            }
          }
          if (!dead) {
            for (const g of this.ground) {
              if (!g.alive) continue;
              if (segPointDist(g.state.pos.x, g.state.pos.y, g.state.pos.z, _v3.x, _v3.y, _v3.z, m.pos.x, m.pos.y, m.pos.z) < g.radius + 8) {
                this.effects.explosion(m.pos, 1.0);
                this.damageEntity(g, m.dmg * 1.4, 'player', m.pos, true);
                dead = true;
                break;
              }
            }
          }
        } else if (!dead && p.alive) {
          if (segPointDist(p.state.pos.x, p.state.pos.y, p.state.pos.z, _v3.x, _v3.y, _v3.z, m.pos.x, m.pos.y, m.pos.z) < 16) {
            this.effects.explosion(m.pos, 1.0);
            this.damagePlayer(m.dmg, m.owner);
            dead = true;
          }
        }
      }
      m.mesh.position.copy(m.pos);
      m.glow.position.copy(m.pos);
      m.mesh.quaternion.setFromUnitVectors(_v3.set(0, 0, 1), _v4.copy(m.vel).normalize());
      m.trailT -= dt;
      if (m.trailT <= 0 && !dead) {
        m.trailT = 0.045;
        this.effects.smokeTrail(m.pos, 4.5, 0xdfe3ea, 0.85, 0.4);
      }
      if (dead) {
        if (m.life <= 0 && m.ownerKind === 'player') this.effects.explosion(m.pos, 0.45);
        this.removeMissile(i);
      }
    }
  }

  missileImpact(m, tp, power = 1) {
    this.effects.explosion(m.pos, 0.9);
    if (m.ownerKind === 'player') {
      if (m.target && m.target.kind === 'decoy') return;
      if (m.target) this.damageEntity(m.target, m.dmg * power, 'player', m.pos, true);
    } else if (this.player.alive && m.target === this.player) {
      this.damagePlayer(m.dmg * power, m.owner);
    }
  }

  removeMissile(i) {
    const m = this.missiles[i];
    this.group.remove(m.mesh);
    this.group.remove(m.glow);
    m.glowMat.dispose();
    this.missiles.splice(i, 1);
  }

  damageEntity(target, dmg, fromKind, at, isMissile = false) {
    if (!target.alive) return;
    if (target.kind === 'remote') {
      // en online, el daño lo aplica el cliente del objetivo
      this.effects.sparks(at || target.state.pos, 0xffd27a, 6, 1.2);
      this.audio.hit();
      this.emit('online-hit', { targetId: target.id, dmg, missile: isMissile });
      return;
    }
    target.hp -= dmg;
    if (target.hp > 0) {
      this.effects.sparks(at || target.state.pos, 0xffd27a, 5, 1.1);
      this.audio.hit();
      target.hitT = 0.25;
      return;
    }
    // destruido
    target.alive = false;
    target.hp = 0;
    if (target.kind === 'ground') {
      target.mesh.visible = false;
    } else {
      target.jet.group.visible = false;
      target.respawnIn = target.team === 'racer' ? 2.2 : 3.4 + Math.random() * 1.4;
    }
    this.effects.explosion(target.state.pos, target.kind === 'ground' ? 1.9 : 2.1);
    this.audio.explosion(target.kind === 'ground' ? 1.1 : 1.0);
    if (fromKind === 'player' && target.team === 'enemy') {
      this.player.kills++;
      this.notice(`¡${target.name} DERRIBADO!`, 2.0, 'good');
      this.emit('kill', { victimId: target.id, killer: 'me', victimName: target.name });
    }
  }

  damagePlayer(dmg, from) {
    const p = this.player;
    if (!p.alive || this.phase === 'done') return;
    p.hp -= dmg;
    p.hitFlash = 1;
    p.lastAttacker = from || null;
    this.audio.hit();
    if (p.hp > 0) {
      this.effects.sparks(p.state.pos, 0xffb070, 6, 1.2);
      return;
    }
    this.killPlayer(from);
  }

  killPlayer(from) {
    const p = this.player;
    if (!p.alive) return;
    p.alive = false;
    p.hp = 0;
    p.lockTarget = null;
    p.lockProg = 0;
    p.wasLocked = false;
    p.deaths++;
    p.respawnIn = this.isRace ? 2.8 : 3.6;
    if (this.isRace && this.race) this.race.penalty += 3;
    this.effects.explosion(p.state.pos, 2.4);
    this.audio.explosion(1.4);
    p.jet.group.visible = false;
    if (from && from.kind === 'bot') from.kills++;
    this.emit('kill', { victimId: p.id, killer: from ? from.id : null, killerName: from ? from.name : null, victim: 'me' });
    this.notice('DERRIBADO', 2.4, 'warn');
  }

  crashPlayer() {
    const p = this.player;
    if (!p.alive) return;
    p.alive = false;
    p.hp = 0;
    p.deaths++;
    p.respawnIn = this.isRace ? 2.6 : 3.4;
    if (this.isRace && this.race) this.race.penalty += 3;
    this.effects.explosion(p.state.pos, 2.2);
    this.audio.explosion(1.2);
    p.jet.group.visible = false;
    this.emit('kill', { victimId: p.id, killer: null, killerName: 'TERRENO', victim: 'me' });
    this.notice('¡CHOQUE!', 2.0, 'warn');
  }

  updateRespawns(dt) {
    const p = this.player;
    // jugador
    if (!p.alive) {
      p.respawnIn -= dt;
      if (p.respawnIn <= 0 && this.phase === 'fly') {
        if (this.isRace && this.race && !this.race.finished) {
          const idx = Math.max(0, (this.race.next - 1) % this.gates.length);
          const g = this.gates[idx];
          const dir = this.gates[Math.min(idx + 1, this.gates.length - 1)].dir;
          const x = g.pos.x - dir.x * 40;
          const y = g.pos.y - dir.y * 40;
          const z = g.pos.z - dir.z * 40;
          const yaw = Math.atan2(-dir.x, -dir.z);
          this.placePlayer(x, y, z, yaw, 150);
          if (this.launchT >= 0) this.phase = 'fly';
        } else {
          const s = this.world.spawn;
          let yaw = s.yaw;
          let best = null;
          let bd = Infinity;
          for (const e of this.aliveEnemies()) {
            const d = e.state.pos.distanceToSquared(_v1.set(s.x, s.y, s.z));
            if (d < bd) {
              bd = d;
              best = e;
            }
          }
          if (best) yaw = Math.atan2(-(best.state.pos.x - s.x), -(best.state.pos.z - s.z));
          this.placePlayer(s.x, s.y, s.z, yaw, 205);
        }
        this.emit('respawn');
      }
    }
    // bots
    const killGoal = this.killGoal;
    for (const b of this.bots) {
      if (b.alive) continue;
      if (b.respawnIn === Infinity) continue;
      b.respawnIn -= dt;
      if (b.respawnIn > 0) continue;
      if (b.team === 'racer') {
        if (!this.race || this.race.finished) continue;
        if (b.finished) continue;
        const idx = Math.max(0, (b.gate - 1) % this.gates.length);
        const g = this.gates[idx];
        const dir = b.gate > 0 ? this.gates[(b.gate) % this.gates.length].dir : this.gateDefs[0].dir;
        const yaw = Math.atan2(-dir.x, -dir.z);
        b.state = createFlightState(g.pos.x - dir.x * 30, g.pos.y - dir.y * 30, g.pos.z - dir.z * 30, yaw, 150);
        b.state.throttle = 1;
        b.alive = true;
        b.jet.group.visible = true;
      } else if (b.team === 'enemy') {
        const aliveCount = this.aliveEnemies().length;
        if (isFinite(killGoal) && p.kills + aliveCount >= killGoal) {
          b.respawnIn = Infinity;
          continue;
        }
        this.placeEnemy(b, b.idx, p.state.pos, p.state.yaw || 0);
      }
    }
  }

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
          this.syncBotMesh(b);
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
      this.syncBotMesh(b);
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
  }

  syncBotMesh(b) {
    b.jet.setAB(b.state.ab ? 1 : 0);
    b.jet.group.position.copy(b.state.pos);
    b.jet.group.quaternion.copy(b.state.quat);
  }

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
      r.wasAlive = r.alive;
    }
  }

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
  }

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
  }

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
  }

  completeMission() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.emit('finish', { win: true, time: this.elapsed, kills: this.player.kills, deaths: this.player.deaths, mode: this.config.mode, missionId: this.config.missionId });
  }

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
  }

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
  }

  /** Daño recibido desde otro piloto (online). */
  applyOnlineDamage(dmg, attacker) {
    this.damagePlayer(dmg, attacker);
  }

  /** Suma una baja confirmada por la sala (online). */
  addKill() {
    this.player.kills++;
  }

  addDeath() {
    this.player.deaths++;
  }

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
  }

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

    if (cockpitOn) {
      // ojo del piloto
      _v1.set(0, 1.12, 0.56).applyQuaternion(st.quat).add(st.pos);
      this.cockpit.group.position.copy(_v1);
      this.cockpit.group.quaternion.copy(st.quat);
      cam.position.copy(_v1);
      cam.quaternion.copy(st.quat);
      // vibración mínima con postquemador
      if (st.ab) {
        cam.rotateX((Math.random() - 0.5) * 0.0022);
        cam.rotateY((Math.random() - 0.5) * 0.0022);
      }
      const fovT = 74 + (st.ab ? 2.5 : 0) + clamp(st.speed / p.spec.maxSpeed - 0.8, 0, 0.4) * 8;
      cam.fov += (fovT - cam.fov) * Math.min(1, dt * 4);
      cam.updateProjectionMatrix();
    } else {
      this._chaseCam(dt, 64);
    }
  }

  _chaseCam(dt, baseFov) {
    const cam = this.view.camera;
    const p = this.player;
    const st = p.state;
    const fwd = _v1.set(0, 0, -1).applyQuaternion(st.quat);
    const off = _v2.set(0, 3.15, 12.3).applyQuaternion(st.quat);
    const desired = _v3.copy(st.pos).add(off);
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
    const fovT = baseFov + clamp(st.speed / p.spec.maxSpeed, 0, 1.2) * 10 + (st.ab ? 4 : 0);
    cam.fov += (fovT - cam.fov) * Math.min(1, dt * 4);
    cam.updateProjectionMatrix();
  }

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
      });
    }
  }
}
