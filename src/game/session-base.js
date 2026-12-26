// Sesión de juego: vuelo del jugador, bots, armas, puertas, objetivos, cámara, cabina y online.
import * as THREE from 'three';
import { buildJet } from './jetmodel.js';
import { getAircraft, AIRCRAFT, ENEMY_POOL } from './aircraft.js';
import { deriveSpec, createFlightState, stepFlight, segPointDist } from './flight.js';
import { Effects } from './effects.js';
import { createCockpit } from './cockpit.js';
import { buildCourse, courseStart, liftGates } from './course.js';
import { clamp, mulberry32 } from '../core/rng.js';
import { glowTexture } from '../world/textures.js';
import { formatClock } from '../core/format.js';
import { computeShake, shakeOffsets, vaporIntensity, engineDamage, sprayIntensity } from './immersion.js';
import { restMethods } from './session-rest.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
  harpia: { x: 0, z: 0, r: 220 },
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
    // En calidad baja los efectos usan menos sprites (menos draw calls en combate).
    this.effects.lowFx = !!(view && view.quality && view.quality.tier === 'baja');

    this.time = 0;
    this.elapsed = 0;
    this.phase = 'fly';
    this.launchT = 0;
    this.viewMode = config.startView || 'cockpit';
    this.vaporT = 0;
    this.sprayT = 0;
    this.dmgT = 0;
    this.chasePos = new THREE.Vector3(0, 0, 0);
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
    // Un solo material de brillo para todos los misiles (antes se creaba uno por misil).
    this.missileGlowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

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
    const custom = Array.isArray(this.config.gateDefs) && this.config.gateDefs.length > 0;
    const defs = custom
      ? this.config.gateDefs.map((d) => ({ pos: [...d.pos], dir: [...d.dir], radio: d.radio }))
      : liftGates(buildCourse(courseKey(this.world), this.config.gates, this.config.seed || 1), (x, z) => this.world.groundY(x, z));
    this.gateDefs = defs;
    // Geometrías fusionadas por radio (aro + postes + lámparas en un solo mesh) y cacheadas por sesión.
    const geoCache = new Map();
    const gateGeo = (radius, isFinish) => {
      const key = `${radius.toFixed(2)}:${isFinish ? 1 : 0}`;
      if (geoCache.has(key)) return geoCache.get(key);
      const parts = [new THREE.TorusGeometry(radius, isFinish ? 2.0 : 1.5, 8, 32).toNonIndexed()];
      for (const sx of [-1, 1]) {
        const post = new THREE.CylinderGeometry(0.9, 0.9, 14, 6).toNonIndexed();
        post.translate(sx * (radius + 2), 0, 0);
        parts.push(post);
        const lamp = new THREE.SphereGeometry(2.2, 8, 6).toNonIndexed();
        lamp.translate(sx * (radius + 2), 0, 0);
        parts.push(lamp);
      }
      const merged = mergeGeometries(parts, false) || parts[0];
      for (const p of parts) if (p !== merged) p.dispose();
      geoCache.set(key, merged);
      return merged;
    };
    const beaconMatFin = new THREE.MeshBasicMaterial({ color: 0x9dffc4, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff7a4a, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    defs.forEach((d, i) => {
      const isFinish = i === defs.length - 1;
      const baseRadius = Number.isFinite(d.radio) ? d.radio : isFinish ? 32 : 28;
      const radius = isFinish ? Math.max(16, baseRadius) : Math.max(8, baseRadius);
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: isFinish ? 0x6dffaf : 0xff5a2a, toneMapped: true });
      const ring = new THREE.Mesh(gateGeo(radius, isFinish), mat);
      g.add(ring);
      // 4 balizas fusionadas en un solo mesh (material compartido, sin sprites)
      const bParts = [];
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        const s = new THREE.SphereGeometry(2.6, 6, 4).toNonIndexed();
        s.translate(Math.cos(a) * radius, Math.sin(a) * radius, 0);
        bParts.push(s);
      }
      const beaconGeo = mergeGeometries(bParts, false) || bParts[0];
      for (const p of bParts) if (p !== beaconGeo) p.dispose();
      const beacons = new THREE.Mesh(beaconGeo, isFinish ? beaconMatFin : beaconMat);
      beacons.renderOrder = 2;
      g.add(beacons);
      const pos = new THREE.Vector3(...d.pos);
      const dir = new THREE.Vector3(...d.dir).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      g.position.copy(pos);
      g.quaternion.copy(q);
      this.group.add(g);
      this.gates.push({ pos, dir, radius, mesh: g, mat, ring, isFinish, def: d });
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
      this.updateTrails(dt);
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
    // Golpe de viento al salir disparado de la catapulta (una sola vez).
    if (this.launchT <= dt * 1.5 && this.audio.whoosh) this.audio.whoosh();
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
    p.jet.update?.(dt, this.time);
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
    p.jet.setControls?.(p.state.ab && this.phase !== 'fly' ? 0 : axes.pitch, axes.roll, axes.yaw);
    p.jet.update?.(dt, this.time);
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
    const hostile = !isPlayer;
    const mesh = this.effects.acquireTracer(hostile);
    this.effects.placeTracer(mesh, pos, _v2.copy(pos).add(vel), hostile ? 1.6 : 1.35);
    this.bullets.push({
      pos,
      prev: pos.clone(),
      vel,
      life: 1.5,
      dmg: isPlayer ? this.player.spec.dmg : owner.spec.dmg * 0.85,
      ownerKind: isPlayer ? 'player' : 'bot',
      owner,
      mesh,
      hostile,
    });
    if (isPlayer) {
      // fogonazo en la boca del cañón (se ve desde la cabina)
      this.effects.muzzle(pos, st.vel);
      this.audio.gun();
    }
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
    this.effects.sparks(pos, ownerKind === 'player' ? 0xffe0a0 : 0xff9a6a, 5, 1.3);
    const glow = new THREE.Sprite(this.missileGlowMat);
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
      beep: 0.25,
      mesh,
      glow,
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
      this.effects.placeTracer(b.mesh, b.prev, b.pos, b.hostile ? 1.6 : 1.35);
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
        this.effects.releaseTracer(b.mesh, b.hostile);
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
        m.trailT = 0.032;
        this.effects.smokeTrail(m.pos, 4.8, 0xe4e8ee, 0.95, 0.42);
      }
      // pitido intermitente si el misil va a por el jugador
      if (!dead && m.ownerKind !== 'player' && m.target === p && p.alive) {
        m.beep -= dt;
        if (m.beep <= 0) {
          m.beep = 0.32;
          this.audio.warning();
        }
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
    this.missiles.splice(i, 1);
  }

  damageEntity(target, dmg, fromKind, at, isMissile = false) {
    if (!target.alive) return;
    if (target.kind === 'remote') {
      // en online, el daño lo aplica el cliente del objetivo
      this.effects.impact(at || target.state.pos, 0xffd27a, 1.35);
      this.audio.hit();
      this.emit('online-hit', { targetId: target.id, dmg, missile: isMissile });
      return;
    }
    target.hp -= dmg;
    if (target.hp > 0) {
      this.effects.impact(at || target.state.pos, 0xffd27a, isMissile ? 1.6 : 1.1);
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
      this.effects.impact(p.state.pos, 0xffb070, 1.3);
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
}

Object.assign(Session.prototype, restMethods);
