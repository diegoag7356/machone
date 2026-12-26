// Escena del visor (/visor): mundo + avión + anillos, cámara de órbita y vuelo libre.
import * as THREE from 'three';
import { ViewRenderer } from './game/renderer.js';
import { getWorld, qualityParams, preloadWorlds } from './world/index.js';
import { buildJet } from './game/jetmodel.js';
import { getAircraft } from './game/aircraft.js';
import { clamp } from './core/rng.js';
import { ringDir } from './game/visor-format.js';

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

function ringLabelTexture(n) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.beginPath();
  g.arc(64, 64, 54, 0, Math.PI * 2);
  g.fillStyle = 'rgba(4, 16, 27, 0.88)';
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = '#6dffa6';
  g.stroke();
  g.fillStyle = '#e8f5ef';
  g.font = 'bold 72px "Bebas Neue", "Rajdhani", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class VisorScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.stage = canvas.parentElement || canvas;
    this.renderer = new ViewRenderer(canvas);
    this.camera = this.renderer.camera;
    this.isTouch = typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0));
    this.tier = this.isTouch ? 'media' : 'alta';
    this.q = qualityParams(this.tier);
    this.mode = 'plane';
    this.world = null;
    this.worldKey = null;
    this.plane = null;
    this.planeDef = null;
    this.planeId = null;
    this.ringGroup = null;
    this.rings = [];
    this.selectedRing = -1;
    this.basePos = new THREE.Vector3(0, 1000, 0);
    this.baseYaw = 0;
    this.adjust = { escala: 1, altura: 0, orientacion: { pitch: 0, yaw: 0, roll: 0 } };
    this.orbit = { az: 2.35, el: 0.34, dist: 46 };
    this.autoRotate = false;
    this.fly = { pos: new THREE.Vector3(0, 1200, 1400), yaw: 0, pitch: -0.5, speed: 170 };
    this.held = { fwd: false, back: false, left: false, right: false, up: false, down: false };
    this.keys = new Set();
    this.time = 0;
    this.attachInput();
  }

  // ---------- Mundo ----------
  async loadWorld(key) {
    if (this.world && this.worldKey === key) return;
    if (key === 'harpia') {
      try {
        await preloadWorlds();
      } catch (e) {
        console.warn('[visor] heightmap Harpia', e);
      }
    }
    const world = getWorld(key, this.q);
    this.world = world;
    this.worldKey = key;
    this.renderer.setWorld(world, this.q);
    this.resize();
    const sp = world.spawn || { x: 0, y: 1000, z: 0, yaw: 0 };
    this.basePos.set(sp.x, sp.y, sp.z);
    this.baseYaw = sp.yaw || 0;
    this.rings = [];
    this.selectedRing = -1;
    this.ringGroup = new THREE.Group();
    this.ringGroup.name = 'visor-rings';
    world.scene.add(this.ringGroup);
    if (this.plane) world.scene.add(this.plane.group);
    this.resetFly();
    this.applyPlane();
    this.applyRings();
  }

  // ---------- Avión ----------
  setAircraft(id) {
    if (this.world && this.plane) this.world.scene.remove(this.plane.group);
    const def = getAircraft(id);
    this.planeId = def.id;
    this.planeDef = def;
    this.plane = buildJet(def, { enemy: false, roundel: def.visual.roundel === 'none' ? 'mx' : null });
    this.plane.setAB(0.1);
    this.orbit.dist = clamp(def.visual.len * 2.7, 36, 95);
    if (this.world) this.world.scene.add(this.plane.group);
    this.applyPlane();
  }

  setAdjust(patch) {
    this.adjust = {
      ...this.adjust,
      ...patch,
      orientacion: { ...this.adjust.orientacion, ...(patch.orientacion || {}) },
    };
    this.applyPlane();
  }

  applyPlane() {
    if (!this.plane) return;
    const g = this.plane.group;
    g.scale.setScalar(this.adjust.escala);
    g.position.set(this.basePos.x, this.basePos.y + this.adjust.altura, this.basePos.z);
    const o = this.adjust.orientacion;
    const deg = Math.PI / 180;
    g.quaternion.setFromEuler(new THREE.Euler(o.pitch * deg, this.baseYaw + o.yaw * deg, o.roll * deg, 'YXZ'));
  }

  // ---------- Anillos ----------
  addRing(pos, quat, radio) {
    const q = quat.clone().normalize();
    this.rings.push({ pos: [pos.x, pos.y, pos.z], rot: [q.x, q.y, q.z, q.w], radio });
    this.applyRings();
    return this.rings.length;
  }

  removeLastRing() {
    this.rings.pop();
    if (this.selectedRing >= this.rings.length) this.selectedRing = -1;
    this.applyRings();
  }

  clearRings() {
    this.rings.length = 0;
    this.selectedRing = -1;
    this.applyRings();
  }

  /** Selecciona un anillo (-1 para quitar la selección). */
  selectRing(i) {
    if (!Number.isInteger(i) || i < 0 || i >= this.rings.length) {
      this.selectedRing = -1;
      this.applyRings();
      return null;
    }
    this.selectedRing = i;
    this.applyRings();
    return this.rings[i];
  }

  /** Lleva la cámara de vuelo justo detrás del anillo, mirando a través de él. */
  focusRing(i) {
    const r = this.rings[i];
    if (!r) return null;
    this.selectedRing = i;
    this.applyRings();
    const rd = ringDir(r);
    const dir = new THREE.Vector3(rd[0], rd[1], rd[2]);
    this.fly.yaw = Math.atan2(-dir.x, -dir.z);
    this.fly.pitch = clamp(Math.asin(clamp(dir.y, -1, 1)), -1.45, 1.45);
    // Distancia proporcional al radio: el anillo se ve grande pero no se come la pantalla.
    this.fly.pos.fromArray(r.pos).addScaledVector(dir, -Math.min(170, Math.max(85, r.radio * 3.4)));
    this.fly.pos.y += 5;
    this.clampFly();
    return r;
  }

  /** Mueve el anillo seleccionado al punto de la mira (al que apunta la cámara). */
  relocateRing(i) {
    const r = this.rings[i];
    if (!r || !this.world) return null;
    const { hit, dir } = this.aimPoint(r.radio);
    const q = new THREE.Quaternion().setFromUnitVectors(Z_AXIS, dir);
    r.pos = [hit.x, hit.y, hit.z];
    r.rot = [q.x, q.y, q.z, q.w];
    this.applyRings();
    return r;
  }

  /** Cambia el radio del anillo seleccionado manteniéndolo por encima del terreno. */
  setRingRadio(i, radio) {
    const r = this.rings[i];
    if (!r) return null;
    const rad = clamp(Number(radio) || 28, 8, 60);
    r.radio = rad;
    if (this.world) {
      const gy = this.world.groundY(r.pos[0], r.pos[2]);
      const minY = gy + Math.max(40, rad + 20);
      if (r.pos[1] < minY) r.pos[1] = minY;
    }
    this.applyRings();
    return r;
  }

  applyRings() {
    if (!this.ringGroup) return;
    for (const child of [...this.ringGroup.children]) {
      this.ringGroup.remove(child);
      child.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      });
    }
    this.rings.forEach((r, i) => {
      const sel = i === this.selectedRing;
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r.radio, sel ? 2.2 : 1.7, 8, 36), new THREE.MeshBasicMaterial({ color: sel ? 0x4ad8ff : 0xff6a2a }));
      g.add(ring);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(r.radio * 0.8, 0.45, 6, 28), new THREE.MeshBasicMaterial({ color: sel ? 0xd9f6ff : 0xffd9a0 }));
      g.add(inner);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringLabelTexture(i + 1), transparent: true, depthWrite: false }));
      label.scale.set(26, 26, 1);
      label.position.set(0, r.radio + Math.max(6, r.radio * 0.35), 0);
      g.add(label);
      g.position.fromArray(r.pos);
      g.quaternion.fromArray(r.rot);
      this.ringGroup.add(g);
    });
  }

  /** Punto del terreno (o del aire) al que apunta la cámara, con holgura para el radio dado. */
  aimPoint(radio) {
    const dir = _v1.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize().clone();
    const origin = this.camera.position;
    const clearance = Math.max(40, radio + 20);
    const p = new THREE.Vector3();
    let hit = null;
    for (let t = 0; t <= 14000; ) {
      p.copy(origin).addScaledVector(dir, t);
      const gy = this.world.groundY(p.x, p.z);
      if (p.y <= gy + clearance) {
        // afina el impacto con el terreno real
        p.y = gy + clearance;
        hit = p.clone();
        break;
      }
      t += t < 150 ? 6 : t < 1200 ? 30 : 120;
    }
    if (!hit) hit = origin.clone().addScaledVector(dir, 650);
    return { hit, dir };
  }

  /** Coloca un anillo en el primer punto del terreno al que mira la cámara, mirando hacia delante. */
  placeRing(radio) {
    if (!this.world) return null;
    const { hit, dir } = this.aimPoint(radio);
    const q = new THREE.Quaternion().setFromUnitVectors(Z_AXIS, dir);
    this.addRing(hit, q, radio);
    // el anillo recién colocado queda seleccionado para retocarlo
    this.selectedRing = this.rings.length - 1;
    this.applyRings();
    return hit;
  }

  // ---------- Cámaras ----------
  resetFly() {
    const b = this.basePos;
    this.fly.pos.set(b.x, b.y + 160, b.z + 620);
    this.fly.yaw = this.baseYaw || 0;
    this.fly.pitch = -0.55;
  }

  setMode(mode) {
    this.mode = mode === 'world' ? 'world' : 'plane';
    if (this.mode === 'world') this.resetFly();
  }

  flyDir(out = new THREE.Vector3()) {
    return out.set(0, 0, -1).applyEuler(new THREE.Euler(this.fly.pitch, this.fly.yaw, 0, 'YXZ'));
  }

  moveFly(amount) {
    if (this.mode !== 'world') return;
    const dir = this.flyDir(_v1);
    this.fly.pos.addScaledVector(dir, amount);
    this.clampFly();
  }

  clampFly() {
    const gy = this.world ? this.world.groundY(this.fly.pos.x, this.fly.pos.z) : 0;
    if (this.fly.pos.y < gy + 10) this.fly.pos.y = gy + 10;
    if (this.fly.pos.y > 9000) this.fly.pos.y = 9000;
  }

  updatePlaneCamera() {
    const cam = this.camera;
    const target = this.plane ? this.plane.group.position : this.basePos;
    const o = this.orbit;
    const ce = Math.cos(o.el);
    cam.position.set(target.x + Math.sin(o.az) * ce * o.dist, target.y + Math.sin(o.el) * o.dist, target.z + Math.cos(o.az) * ce * o.dist);
    cam.up.copy(Y_AXIS);
    cam.lookAt(target);
    if (Math.abs(cam.fov - 42) > 0.01) {
      cam.fov = 42;
      cam.updateProjectionMatrix();
    }
  }

  // ---------- Entrada (ratón y táctil) ----------
  attachInput() {
    const c = this.canvas;
    const pts = new Map();
    let pinch = 0;
    const pinchDist = () => {
      const a = [...pts.values()];
      return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
    };
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* sin captura */
      }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) pinch = pinchDist();
    });
    c.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        if (this.mode === 'plane') {
          this.orbit.az -= dx * 0.008;
          this.orbit.el = clamp(this.orbit.el + dy * 0.006, -0.35, 1.45);
        } else {
          this.fly.yaw -= dx * 0.0045;
          this.fly.pitch = clamp(this.fly.pitch - dy * 0.0045, -1.45, 1.45);
        }
      } else if (pts.size === 2) {
        const d = pinchDist();
        if (pinch > 0 && d > 0) {
          const k = d / pinch;
          if (this.mode === 'plane') this.orbit.dist = clamp(this.orbit.dist / k, 7, 320);
          else this.moveFly((d - pinch) * 2.4);
        }
        pinch = d;
      }
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = 0;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const step = clamp(e.deltaY, -120, 120);
      if (this.mode === 'plane') this.orbit.dist = clamp(this.orbit.dist * (1 + step * 0.0012), 7, 320);
      else this.moveFly(-step * 1.4);
    }, { passive: false });

    // Teclado (escritorio): WASD/flechas para volar, Q/E para bajar/subir, R para girar solo.
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
      this.keys.add(e.code);
      if (this.mode === 'plane') {
        if (e.code === 'ArrowLeft') this.orbit.az -= 0.12;
        if (e.code === 'ArrowRight') this.orbit.az += 0.12;
        if (e.code === 'ArrowUp') this.orbit.el = clamp(this.orbit.el + 0.06, -0.35, 1.45);
        if (e.code === 'ArrowDown') this.orbit.el = clamp(this.orbit.el - 0.06, -0.35, 1.45);
        if (e.code === 'KeyR') this.autoRotate = !this.autoRotate;
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  hold(name, on) {
    if (name in this.held) this.held[name] = !!on;
  }

  // ---------- Bucle ----------
  update(dt) {
    this.time += dt;
    const cam = this.camera;
    if (this.mode === 'plane') {
      if (this.autoRotate) this.orbit.az += dt * 0.4;
      this.updatePlaneCamera();
    } else {
      const k = this.keys;
      const f = (this.held.fwd || k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (this.held.back || k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
      const s = (this.held.right || k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (this.held.left || k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const u = (this.held.up || k.has('KeyE') || k.has('Space') ? 1 : 0) - (this.held.down || k.has('KeyQ') || k.has('KeyC') ? 1 : 0);
      const speed = this.fly.speed * (k.has('ShiftLeft') || k.has('ShiftRight') ? 2.4 : 1);
      if (f || s || u) {
        const fwd = this.flyDir(_v1);
        const right = _v2.set(1, 0, 0).applyEuler(new THREE.Euler(0, this.fly.yaw, 0, 'YXZ'));
        this.fly.pos.addScaledVector(fwd, f * speed * dt).addScaledVector(right, s * speed * dt);
        this.fly.pos.y += u * speed * dt;
        this.clampFly();
      }
      cam.position.copy(this.fly.pos);
      cam.quaternion.setFromEuler(new THREE.Euler(this.fly.pitch, this.fly.yaw, 0, 'YXZ'));
      if (Math.abs(cam.fov - 62) > 0.01) {
        cam.fov = 62;
        cam.updateProjectionMatrix();
      }
    }
    // Etiquetas de anillo con tamaño aparente constante y acotado (legibles sin tapar la vista).
    if (this.ringGroup) {
      const k = 2 * Math.tan((cam.fov * Math.PI / 180) / 2);
      for (const g of this.ringGroup.children) {
        const label = g.children[g.children.length - 1];
        if (!label || !label.isSprite) continue;
        const d = cam.position.distanceTo(g.position);
        const sz = clamp(d * k * 0.075, 3, 46);
        label.scale.set(sz, sz, 1);
      }
    }
    if (this.plane) {
      const g = this.plane.group;
      g.position.set(this.basePos.x, this.basePos.y + this.adjust.altura, this.basePos.z);
      this.plane.update(dt, this.time);
    }
    if (this.world) {
      const focus = this.mode === 'plane' && this.plane ? this.plane.group.position : cam.position;
      this.world.update(dt, this.time, cam, focus);
    }
  }

  resize() {
    const w = Math.max(1, this.stage.clientWidth || window.innerWidth);
    const h = Math.max(1, this.stage.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
  }

  render(dt) {
    this.renderer.render(dt);
  }
}
