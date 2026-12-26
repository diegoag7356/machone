// Efectos visuales ligeros: explosiones, humo, chispas, bengalas, trazadoras, vapor y rocío.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTexture, cloudTexture, ringTexture } from '../world/textures.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _o = new THREE.Object3D();

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.active = [];
    this.poolAdd = [];
    this.poolNorm = [];
    this.light = new THREE.PointLight(0xffa050, 0, 1200, 1.4);
    scene.add(this.light);
    this.lightLife = 0;
    this.lightMax = 1;
    this.lightPeak = 0;
    // Trazadoras: cruz de dos quads alargados a lo largo de Z (se ve desde cualquier ángulo).
    const tga = new THREE.PlaneGeometry(1, 1, 1, 1);
    tga.rotateX(Math.PI / 2); // ancho en X, largo en Z
    const tgb = new THREE.PlaneGeometry(1, 1, 1, 1);
    tgb.rotateY(Math.PI / 2); // ancho en Y, largo en Z
    this.tracerGeo = mergeGeometries([tga, tgb], false) || tga;
    const mkMat = (color) =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
    this.tracerMatP = mkMat(0xffe07a);
    this.tracerMatE = mkMat(0xff6a3a);
    // Fase 7: trazadoras instanciadas (2 draw calls en total, una por bando, en vez de uno por bala).
    this.tracerMax = 192;
    this.tracerP = null;
    this.tracerE = null;
    this.tracerSlotsP = [];
    this.tracerSlotsE = [];
    this.lowFx = false;
    this.debrisGeo = new THREE.TetrahedronGeometry(1, 0);
    this.debrisMat = new THREE.MeshBasicMaterial({ color: 0x2a2622 });
    this.debris = [];
    this.debrisPool = [];
  }

  _acquire(additive) {
    const pool = additive ? this.poolAdd : this.poolNorm;
    let s = pool.pop();
    if (!s) {
      const mat = new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false });
      s = new THREE.Sprite(mat);
      s.frustumCulled = true;
    }
    this.scene.add(s);
    return s;
  }

  _release(s, additive) {
    this.scene.remove(s);
    (additive ? this.poolAdd : this.poolNorm).push(s);
  }

  spawn({ pos, vel = [0, 0, 0], life = 0.6, size0 = 6, size1 = 16, color = 0xffffff, opacity = 1, additive = true, tex = 'glow', drag = 0, gravity = 0, fadePow = 1, rot = null, grow = 0.5, spin = 0 }) {
    // Presupuesto de partículas en calidad baja: los mismos efectos con menos sprites vivos (menos draw calls).
    if (this.lowFx && this.active.length >= 18) return null;
    const s = this._acquire(additive);
    const m = s.material;
    m.map = tex === 'cloud' ? cloudTexture(0) : tex === 'cloud1' ? cloudTexture(1) : tex === 'cloud2' ? cloudTexture(2) : tex === 'ring' ? ringTexture() : glowTexture();
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.color.setHex(color);
    m.opacity = opacity;
    m.rotation = rot == null ? Math.random() * Math.PI * 2 : rot;
    m.needsUpdate = true;
    s.position.set(pos[0], pos[1], pos[2]);
    s.scale.set(size0, size0, 1);
    this.active.push({ s, vx: vel[0], vy: vel[1], vz: vel[2], life, max: life, size0, size1, opacity, additive, drag, gravity, fadePow, grow, spin });
    return s;
  }

  // ---------- Trazadoras (instanciadas) ----------
  _initTracers(hostile) {
    const inst = new THREE.InstancedMesh(this.tracerGeo, hostile ? this.tracerMatE : this.tracerMatP, this.tracerMax);
    inst.name = hostile ? 'tracers-enemy' : 'tracers-player';
    inst.frustumCulled = false;
    inst.count = 0;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(inst);
    if (hostile) this.tracerE = inst;
    else this.tracerP = inst;
  }

  /** Reserva una plaza de trazadora; el objeto devuelto es un identificador ligero. */
  acquireTracer(hostile) {
    if (hostile && !this.tracerE) this._initTracers(true);
    if (!hostile && !this.tracerP) this._initTracers(false);
    const slot = { hostile, active: true, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), sx: 1, sz: 10 };
    (hostile ? this.tracerSlotsE : this.tracerSlotsP).push(slot);
    return slot;
  }

  releaseTracer(slot) {
    if (slot) slot.active = false;
  }

  /** Coloca una trazadora entre dos puntos (cola -> cabeza). */
  placeTracer(slot, tail, head, width = 0.75) {
    if (!slot) return;
    _mid.copy(tail).add(head).multiplyScalar(0.5);
    _dir.copy(head).sub(tail);
    const len = _dir.length();
    if (len < 0.001) return;
    _o.position.copy(_mid);
    _o.lookAt(head);
    slot.pos.copy(_mid);
    slot.quat.copy(_o.quaternion);
    slot.sx = width;
    slot.sz = Math.max(8, Math.min(46, len * 1.35));
  }

  /** Vuelca las plazas activas en la matriz de instancias (una vez por fotograma). */
  _flushTracers() {
    for (const hostile of [false, true]) {
      const inst = hostile ? this.tracerE : this.tracerP;
      if (!inst) continue;
      const slots = hostile ? this.tracerSlotsE : this.tracerSlotsP;
      let n = 0;
      for (let i = 0; i < slots.length && n < this.tracerMax; i++) {
        const s = slots[i];
        if (!s.active) continue;
        _scale.set(s.sx, s.sx, s.sz);
        _mat.compose(s.pos, s.quat, _scale);
        inst.setMatrixAt(n++, _mat);
        slots[n - 1] = s;
      }
      slots.length = n;
      inst.count = n;
      if (n > 0) inst.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------- Explosiones ----------
  explosion(pos, scale = 1) {
    const p = [pos.x, pos.y, pos.z];
    // destello inicial (contenido: se ve el fuego sin quemar la pantalla)
    this.spawn({ pos: p, life: 0.13, size0: 12 * scale, size1: 38 * scale, color: 0xffe2a4, opacity: 0.85 });
    // núcleo incandescente (muy corto, se ve desde lejos)
    const nCore = this.lowFx ? 1 : 4;
    for (let i = 0; i < nCore; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawn({
        pos: [p[0], p[1], p[2]],
        vel: [Math.cos(a) * rnd(4, 16) * scale, rnd(-6, 12) * scale, Math.sin(a) * rnd(4, 16) * scale],
        life: rnd(0.16, 0.28),
        size0: rnd(9, 13) * scale,
        size1: rnd(18, 28) * scale,
        color: i % 2 ? 0xffd98c : 0xff9a3c,
        opacity: 0.82,
        drag: 1.6,
        fadePow: 0.9,
      });
    }
    // bola de fuego: muchos puffs medianos en vez de un disco gigante
    const nFire = this.lowFx ? 3 : 18;
    for (let i = 0; i < nFire; i++) {
      const a = Math.random() * Math.PI * 2;
      const b = rnd(-0.7, 1.0);
      const sp = rnd(9, 36) * scale;
      this.spawn({
        pos: [p[0] + (Math.random() - 0.5) * 4 * scale, p[1] + (Math.random() - 0.5) * 4 * scale, p[2] + (Math.random() - 0.5) * 4 * scale],
        vel: [Math.cos(a) * sp, b * sp, Math.sin(a) * sp],
        life: rnd(0.3, 0.8),
        size0: rnd(6, 11) * scale,
        size1: rnd(14, 25) * scale,
        color: i % 3 === 0 ? 0xffdf8a : i % 3 === 1 ? 0xff8a34 : 0xff5a1e,
        opacity: 0.92,
        drag: 2.4,
        fadePow: 1.25,
      });
    }
    // humo negro persistente
    const nSmoke = this.lowFx ? 2 : 16;
    for (let i = 0; i < nSmoke; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rnd(3, 15) * scale;
      this.spawn({
        pos: [p[0] + (Math.random() - 0.5) * 6 * scale, p[1] + rnd(-2, 4) * scale, p[2] + (Math.random() - 0.5) * 6 * scale],
        vel: [Math.cos(a) * sp, rnd(2, 10), Math.sin(a) * sp],
        life: rnd(1.4, 3.0),
        size0: 9 * scale,
        size1: rnd(34, 64) * scale,
        color: i % 3 === 0 ? 0x1c1c20 : 0x33353a,
        opacity: 0.68,
        additive: false,
        tex: i % 2 ? 'cloud1' : 'cloud2',
        drag: 1.1,
        fadePow: 1.3,
      });
    }
    // chispas y restos
    if (!this.lowFx) this.sparks(pos, 0xffd27a, Math.round(10 * scale), 1.2 * scale);
    this._debris(p, scale);
    // ascuas que salen despedidas y caen
    const nEmber = this.lowFx ? 0 : 8;
    for (let i = 0; i < nEmber; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rnd(16, 46) * scale;
      this.spawn({
        pos: [p[0], p[1], p[2]],
        vel: [Math.cos(a) * sp, rnd(-8, 30) * scale, Math.sin(a) * sp],
        life: rnd(0.55, 1.15),
        size0: 4.2 * scale,
        size1: 1.6 * scale,
        color: 0xffb050,
        opacity: 0.95,
        drag: 0.7,
        gravity: 16,
        fadePow: 0.7,
      });
    }
    // doble onda de choque: una rápida y otra amplia que se abre despacio
    this.spawn({ pos: p, life: 0.28, size0: 8 * scale, size1: 60 * scale, color: 0xffe2b0, opacity: 0.42, tex: 'ring', grow: 0.6 });
    if (!this.lowFx) this.spawn({ pos: p, life: 0.55, size0: 12 * scale, size1: 110 * scale, color: 0xffd9a0, opacity: 0.18, tex: 'ring', grow: 0.75 });
    this.light.position.set(p[0], p[1] + 4, p[2]);
    // luz de la explosión: alumbra sin teñir toda la vista durante medio segundo
    this.lightPeak = 30 * scale;
    this.light.intensity = this.lightPeak;
    this.lightLife = 0.24;
    this.lightMax = 0.24;
  }

  _debris(p, scale) {
    const n = this.lowFx ? 1 : 7;
    for (let i = 0; i < n; i++) {
      let m = this.debrisPool.pop();
      if (!m) m = new THREE.Mesh(this.debrisGeo, this.debrisMat);
      this.scene.add(m);
      m.position.set(p[0], p[1], p[2]);
      const s = rnd(0.35, 0.9) * scale;
      m.scale.setScalar(s);
      this.debris.push({
        m,
        vx: rnd(-34, 34) * scale,
        vy: rnd(-6, 34) * scale,
        vz: rnd(-34, 34) * scale,
        rx: rnd(-7, 7),
        ry: rnd(-7, 7),
        life: rnd(0.7, 1.5),
        max: 1.5,
      });
    }
  }

  sparks(pos, color = 0xffd27a, n = 5, scale = 1) {
    const p = [pos.x, pos.y, pos.z];
    for (let i = 0; i < n; i++) {
      this.spawn({
        pos: p,
        vel: [rnd(-30, 30) * scale, rnd(-18, 30) * scale, rnd(-30, 30) * scale],
        life: rnd(0.15, 0.42),
        size0: 3 * scale,
        size1: 8 * scale,
        color,
        opacity: 1,
        drag: 1.5,
        gravity: 10,
      });
    }
  }

  /** Impacto de bala o misil pequeño: chispa + destello + humo. */
  impact(pos, color = 0xffd27a, scale = 1) {
    const p = [pos.x, pos.y, pos.z];
    this.spawn({ pos: p, life: 0.1, size0: 8 * scale, size1: 22 * scale, color: 0xfff0c8, opacity: 0.9 });
    this.sparks(pos, color, 6, 1.2 * scale);
    this.spawn({ pos: p, vel: [rnd(-4, 4), rnd(2, 7), rnd(-4, 4)], life: 0.7, size0: 5 * scale, size1: 20 * scale, color: 0x5a5a60, opacity: 0.5, additive: false, tex: 'cloud1', drag: 1.4 });
  }

  smokeTrail(pos, size = 8, color = 0xbfc4cc, life = 1.0, opacity = 0.42, vel = null) {
    // En calidad baja la estela de los misiles sale más espaciada (1 sprite por cada 6 llamadas) y dura menos.
    if (this.lowFx) {
      this._trailN = (this._trailN || 0) + 1;
      if (this._trailN % 6 !== 0) return;
      life = Math.min(life, 0.2);
    }
    this.spawn({
      pos: [pos.x, pos.y, pos.z],
      vel: vel || [rnd(-3, 3), rnd(1, 5), rnd(-3, 3)],
      life,
      size0: size,
      size1: size * 3.6,
      color,
      opacity,
      additive: false,
      tex: Math.random() < 0.5 ? 'cloud' : 'cloud2',
      drag: 0.4,
      rot: Math.random() * 6.28,
      spin: rnd(-0.6, 0.6),
    });
  }

  /** Estela de vapor fina (alta G, transónico, puntas de ala). */
  vapor(pos, size = 2.5, opacity = 0.42, vel = null) {
    this.spawn({
      pos: [pos.x, pos.y, pos.z],
      vel: vel || [0, 0, 0],
      life: rnd(0.35, 0.6),
      size0: size,
      size1: size * 4.5,
      color: 0xffffff,
      opacity,
      additive: false,
      tex: 'cloud1',
      drag: 0.8,
      rot: Math.random() * 6.28,
      spin: rnd(-0.4, 0.4),
    });
  }

  /** Cono de vapor alrededor del fuselaje (transónico). */
  vaporCone(pos, radius = 4, opacity = 0.5) {
    this.spawn({
      pos: [pos.x, pos.y, pos.z],
      life: 0.2,
      size0: radius * 1.6,
      size1: radius * 3.4,
      color: 0xffffff,
      opacity,
      additive: false,
      tex: 'cloud1',
      rot: Math.random() * 6.28,
    });
  }

  /** Rocío de mar o polvo al volar bajo. */
  spray(pos, color = 0xdfeaf2, scale = 1) {
    const p = [pos.x, pos.y, pos.z];
    this.spawn({
      pos: p,
      vel: [rnd(-10, 10), rnd(1, 7) * scale, rnd(-10, 10)],
      life: rnd(0.5, 1.1),
      size0: 7 * scale,
      size1: 34 * scale,
      color,
      opacity: 0.42,
      additive: false,
      tex: Math.random() < 0.5 ? 'cloud' : 'cloud1',
      drag: 1.1,
      gravity: 3,
      rot: Math.random() * 6.28,
    });
  }

  /** Humo y fuego de un avión dañado (se llama desde el motor). */
  damagePlume(pos, vel, severity, fire = 0, time = 0) {
    const s = Math.max(0.2, severity);
    const dark = Math.round(40 + (1 - s) * 60);
    this.spawn({
      pos: [pos.x + rnd(-1.5, 1.5), pos.y + rnd(-1, 1), pos.z + rnd(-1.5, 1.5)],
      vel: [vel.x * 0.05 + rnd(-4, 4), vel.y * 0.05 + rnd(1, 7), vel.z * 0.05 + rnd(-4, 4)],
      life: rnd(0.8, 1.7),
      size0: 5 + severity * 5,
      size1: 24 + severity * 26,
      color: (dark << 16) | (dark << 8) | (dark + 4),
      opacity: 0.32 + severity * 0.34,
      additive: false,
      tex: Math.random() < 0.5 ? 'cloud1' : 'cloud2',
      drag: 0.9,
      rot: Math.random() * 6.28,
      spin: rnd(-0.5, 0.5),
    });
    if (fire > 0.05) {
      const f = 0.5 + 0.5 * Math.sin(time * 31 + pos.x);
      this.spawn({
        pos: [pos.x + rnd(-1, 1), pos.y + rnd(-0.6, 0.8), pos.z + rnd(-1, 1)],
        vel: [vel.x * 0.12 + rnd(-3, 3), vel.y * 0.12 + rnd(0, 5), vel.z * 0.12 + rnd(-3, 3)],
        life: rnd(0.18, 0.4),
        size0: (5 + 5 * fire) * (0.7 + f * 0.5),
        size1: 3 + 4 * fire,
        color: f > 0.5 ? 0xffb040 : 0xff6a20,
        opacity: 0.85 * fire,
        additive: true,
        drag: 0.6,
        fadePow: 0.8,
      });
    }
  }

  /** Fogonazo de boca de cañón. */
  muzzle(pos, vel) {
    this.spawn({ pos: [pos.x, pos.y, pos.z], vel: [vel.x * 0.4, vel.y * 0.4, vel.z * 0.4], life: 0.07, size0: 5.5, size1: 1.5, color: 0xfff0b0, opacity: 0.95, drag: 0.5 });
  }

  flare(pos, vel) {
    this.spawn({ pos: [pos.x, pos.y, pos.z], vel: [vel.x + rnd(-14, 14), vel.y + rnd(-10, 4), vel.z + rnd(-14, 14)], life: 2.6, size0: 10, size1: 5, color: 0xfff2c8, opacity: 1, drag: 1.4, gravity: 26, fadePow: 0.6 });
    this.spawn({ pos: [pos.x, pos.y, pos.z], vel: [vel.x + rnd(-6, 6), vel.y + rnd(-4, 4), vel.z + rnd(-6, 6)], life: 1.6, size0: 5, size1: 16, color: 0xffd0a0, opacity: 0.5, drag: 1.5, gravity: 20, additive: false, tex: 'cloud1' });
    this.lightPeak = Math.max(this.lightPeak, 10);
    this.lightLife = Math.max(this.lightLife, 0.1);
    this.lightMax = Math.max(this.lightMax, 0.1);
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.life -= dt;
      if (p.life <= 0) {
        this._release(p.s, p.additive);
        this.active.splice(i, 1);
        continue;
      }
      const t = 1 - p.life / p.max;
      if (p.drag) {
        const f = Math.exp(-p.drag * dt);
        p.vx *= f;
        p.vy *= f;
        p.vz *= f;
      }
      p.vy -= p.gravity * dt;
      p.s.position.x += p.vx * dt;
      p.s.position.y += p.vy * dt;
      p.s.position.z += p.vz * dt;
      const size = p.size0 + (p.size1 - p.size0) * Math.pow(t, p.grow);
      p.s.scale.set(size, size, 1);
      if (p.spin) p.s.material.rotation += p.spin * dt;
      p.s.material.opacity = p.opacity * Math.pow(1 - t, p.fadePow);
    }
    // restos sólidos
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.m);
        this.debrisPool.push(d.m);
        this.debris.splice(i, 1);
        continue;
      }
      d.vy -= 22 * dt;
      d.m.position.x += d.vx * dt;
      d.m.position.y += d.vy * dt;
      d.m.position.z += d.vz * dt;
      d.m.rotation.x += d.rx * dt;
      d.m.rotation.y += d.ry * dt;
    }
    this._flushTracers();
    if (this.lightLife > 0) {
      this.lightLife -= dt;
      const f = Math.max(0, this.lightLife / this.lightMax);
      this.light.intensity = this.lightPeak * f * f;
      if (this.lightLife <= 0) {
        this.light.intensity = 0;
        this.lightPeak = 0;
        this.lightMax = 1;
      }
    }
  }

  /** Pasa los efectos vivos y la luz a otra escena sin perder partículas, bengalas ni trazadoras. */
  setScene(scene) {
    if (!scene || scene === this.scene) return;
    this.scene = scene;
    scene.add(this.light);
    for (const p of this.active) scene.add(p.s);
    for (const d of this.debris) scene.add(d.m);
    if (this.tracerP) scene.add(this.tracerP);
    if (this.tracerE) scene.add(this.tracerE);
  }

  dispose() {
    for (const p of this.active) this._release(p.s, p.additive);
    this.active.length = 0;
    for (const d of this.debris) this.scene.remove(d.m);
    this.debris.length = 0;
    for (const inst of [this.tracerP, this.tracerE]) {
      if (inst) this.scene.remove(inst);
    }
    this.tracerP = null;
    this.tracerE = null;
    this.tracerSlotsP.length = 0;
    this.tracerSlotsE.length = 0;
    this.tracerGeo.dispose();
    this.debrisGeo.dispose();
    this.debrisMat.dispose();
    this.scene.remove(this.light);
  }
}
