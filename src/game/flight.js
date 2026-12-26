// Física de vuelo arcade con inercia, postquemador y pérdida.
// Convención: el morro mira a -Z, +X es la derecha y +Y arriba.
import * as THREE from 'three';
import { clamp } from '../core/rng.js';

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _t = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();

export const PHYS = {
  abMinThrottle: 0.5,
  throttleRate: 0.95,
  inertia: 4.2,
  gravity: 9.81,
  brakeDrag: 3.0,
  stallSag: 13,
  stallPitchDrop: 1.25,
  // Fase 9: sustentación, viento y pérdida de energía al tirar fuerte
  pullLimit: 0.62,
  pullDrag: 30,
  pullSag: 4.5,
  pullNoseDrop: 0.2,
  windSpeed: 9,
};

/** Convierte las estadísticas 1..10 del avión en parámetros de vuelo. */
export function deriveSpec(jet) {
  const s = jet.stats;
  const maxSpeed = 212 + s.vel * 11; // m/s con postquemador
  const accelAB = 34 + s.vel * 2.15;
  const accelMil = 8 + s.vel * 0.58;
  return {
    id: jet.id,
    maxSpeed,
    accelAB,
    accelMil,
    dragK: accelAB / (maxSpeed * maxSpeed),
    stallSpeed: 64 - s.agi * 1.25,
    pitchRate: 0.6 + s.agi * 0.048,
    rollRate: 1.5 + s.agi * 0.1,
    yawRate: 0.32 + s.agi * 0.02,
    turnRate: 0.24 + s.agi * 0.026,
    hp: 70 + s.arm * 9,
    dmg: 5 + s.fue * 1.25,
    fireRate: 13 + s.fue * 0.9,
    missiles: 4 + Math.floor(s.mis / 1.4),
    lockTime: Math.max(0.55, 1.3 - s.fue * 0.06),
    flares: 4 + Math.floor(s.arm / 2),
  };
}

export function createFlightState(x = 0, y = 1000, z = 0, yaw = 0, speed = 200) {
  const quat = new THREE.Quaternion().setFromAxisAngle(AXIS_Y, yaw);
  return {
    pos: new THREE.Vector3(x, y, z),
    quat,
    vel: new THREE.Vector3(0, 0, -1).applyQuaternion(quat).multiplyScalar(speed),
    speed,
    throttle: 0.8,
    ab: false,
    stalled: false,
    gLoad: 1,
    yaw,
    pitch: 0,
    roll: 0,
    t: 0,
  };
}

export function copyFlightState(dst, src) {
  dst.pos.copy(src.pos);
  dst.quat.copy(src.quat);
  dst.vel.copy(src.vel);
  dst.speed = src.speed;
  dst.throttle = src.throttle;
  dst.ab = src.ab;
  dst.stalled = src.stalled;
  dst.gLoad = src.gLoad;
  dst.t = src.t || 0;
  return dst;
}

const EMPTY_INPUT = { pitch: 0, roll: 0, yaw: 0, throttle: 0, afterburner: false, brake: false };

/**
 * Avanza la física un paso dt (segundos). Modifica `st` y devuelve el estado.
 * input: { pitch, roll, yaw, throttle, afterburner, brake }
 *  pitch > 0 = morro arriba, roll > 0 = inclinar a la derecha, yaw > 0 = morro a la derecha.
 */
export function stepFlight(st, input = EMPTY_INPUT, dt, spec) {
  if (dt <= 0) return st;
  dt = Math.min(dt, 0.05);
  const inp = input || EMPTY_INPUT;

  // Acelerador
  const thrIn = clamp(inp.throttle || 0, -1, 1);
  st.throttle = clamp(st.throttle + thrIn * PHYS.throttleRate * dt, 0, 1);
  const ab = !!inp.afterburner && st.throttle > PHYS.abMinThrottle;
  st.ab = ab;

  const stall = spec.stallSpeed;
  const stalled = st.speed < stall;
  st.stalled = stalled;

  // Autoridad de control: poca a baja velocidad, algo menor a tope
  const speedNorm = clamp(st.speed / spec.maxSpeed, 0, 1.2);
  let authority = clamp(st.speed / (stall * 1.55), 0.12, 1);
  if (stalled) authority *= 0.5;

  const q = st.quat;
  _f.set(0, 0, -1).applyQuaternion(q);
  _r.set(1, 0, 0).applyQuaternion(q);

  const pitchIn = clamp(inp.pitch || 0, -1, 1);
  const rollIn = clamp(inp.roll || 0, -1, 1);
  const yawIn = clamp(inp.yaw || 0, -1, 1);

  const pitchRate = spec.pitchRate * authority * (1.15 - 0.3 * speedNorm);
  const rollRate = spec.rollRate * authority;
  // Giro coordinado: el morro entra hacia el lado de la inclinación. Recto no gira: no se gira en el sitio.
  const bankTurn = _r.y * spec.turnRate * authority * 1.2;
  // Tirar demasiado fuerte cuesta sustentación y velocidad (aviso físico, no pérdida total).
  const highPull = clamp((Math.max(0, pitchIn) - PHYS.pullLimit) / (1 - PHYS.pullLimit), 0, 1) * authority;

  let dPitch = pitchIn * pitchRate * dt - highPull * PHYS.pullNoseDrop * dt;
  // Pérdida: el morro cae con claridad; si sueltas el mando (pitch <= 0.25) la caída ayuda a recuperar velocidad.
  if (stalled) dPitch += -PHYS.stallPitchDrop * dt * (pitchIn > 0.25 ? 1 : 1.35);
  const dRoll = -rollIn * rollRate * dt;
  // El pedal solo es timón: guiñada pequeña, nunca un giro sobre el eje vertical.
  const dYaw = -yawIn * spec.yawRate * authority * 0.25 * dt + bankTurn * dt;

  q.multiply(_q1.setFromAxisAngle(AXIS_X, dPitch));
  q.multiply(_q2.setFromAxisAngle(AXIS_Z, dRoll));
  q.multiply(_q3.setFromAxisAngle(AXIS_Y, dYaw));
  q.normalize();

  _f.set(0, 0, -1).applyQuaternion(q);
  _r.set(1, 0, 0).applyQuaternion(q);

  // Empuje, freno aerodinámico y gravedad
  const thrust = ab ? spec.accelAB : spec.accelMil * st.throttle;
  let drag = spec.dragK * st.speed * st.speed;
  if (inp.brake) drag += PHYS.brakeDrag * (st.speed / spec.maxSpeed) * 9;
  // Tirar fuerte: más resistencia inducida (el avión pierde energía en el giro).
  drag += highPull * PHYS.pullDrag * (0.35 + 0.65 * speedNorm);
  const gravity = -PHYS.gravity * _f.y * 0.82;
  // En pérdida y con el mando suelto, el morro abajo devuelve algo de energía (recuperación sola).
  const recover = stalled && pitchIn <= 0.25 && _f.y < 0 ? PHYS.gravity * -_f.y * 0.45 : 0;
  st.speed = clamp(st.speed + (thrust - drag + gravity + recover) * dt, 24, spec.maxSpeed * 1.3);

  // Viento: deriva lateral suave y cambiante que afecta al rumbo sobre el suelo, no al morro.
  st.t = (st.t || 0) + dt;
  const windX = Math.sin(st.t * 0.13 + st.pos.z * 0.00025) * PHYS.windSpeed;
  const windZ = Math.cos(st.t * 0.1 + st.pos.x * 0.00025) * PHYS.windSpeed * 0.6;

  // Inercia: la velocidad tiende al vector del morro, no va pegada a él
  _t.copy(_f).multiplyScalar(st.speed);
  _t.x += windX;
  _t.z += windZ;
  const k = 1 - Math.exp(-PHYS.inertia * dt);
  st.vel.lerp(_t, k);
  if (stalled) st.vel.y -= PHYS.stallSag * dt * (1 - st.speed / stall);
  // Pérdida de sustentación al tirar demasiado fuerte
  if (highPull > 0) st.vel.y -= highPull * PHYS.pullSag * dt;

  st.pos.addScaledVector(st.vel, dt);

  // Ángulos para HUD y lógica
  st.yaw = Math.atan2(-_f.x, -_f.z);
  st.pitch = Math.asin(clamp(_f.y, -1, 1));
  st.roll = Math.atan2(-_r.y, Math.sqrt(Math.max(0, 1 - _r.y * _r.y)));
  st.gLoad = 1 + Math.abs(pitchIn) * 3.2 * speedNorm + Math.abs(rollIn) * 0.4;
  return st;
}

/** Distancia mínima entre un punto y un segmento. */
export function segPointDist(px, py, pz, ax, ay, az, bx, by, bz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (len2 > 1e-9) {
    t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / len2;
    t = clamp(t, 0, 1);
  }
  const dx = px - (ax + abx * t);
  const dy = py - (ay + aby * t);
  const dz = pz - (az + abz * t);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
