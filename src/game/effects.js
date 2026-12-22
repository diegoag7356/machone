// Efectos visuales ligeros: explosiones, humo, chispas, bengalas y estelas.
import * as THREE from 'three';
import { glowTexture, cloudTexture, ringTexture } from '../world/textures.js';

const rnd = (a, b) => a + Math.random() * (b - a);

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

  spawn({ pos, vel = [0, 0, 0], life = 0.6, size0 = 6, size1 = 16, color = 0xffffff, opacity = 1, additive = true, tex = 'glow', drag = 0, gravity = 0, fadePow = 1 }) {
    const s = this._acquire(additive);
    const m = s.material;
    m.map = tex === 'cloud' ? cloudTexture(0) : tex === 'ring' ? ringTexture() : glowTexture();
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.color.setHex(color);
    m.opacity = opacity;
    m.rotation = Math.random() * Math.PI * 2;
    m.needsUpdate = true;
    s.position.set(pos[0], pos[1], pos[2]);
    s.scale.set(size0, size0, 1);
    this.active.push({ s, vx: vel[0], vy: vel[1], vz: vel[2], life, max: life, size0, size1, opacity, additive, drag, gravity, fadePow });
    return s;
  }

  explosion(pos, scale = 1) {
    const p = [pos.x, pos.y, pos.z];
    this.spawn({ pos: p, life: 0.16, size0: 16 * scale, size1: 70 * scale, color: 0xfff0c0, opacity: 1 });
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const b = rnd(-0.6, 0.9);
      const sp = rnd(14, 42) * scale;
      this.spawn({
        pos: p,
        vel: [Math.cos(a) * sp, b * sp, Math.sin(a) * sp],
        life: rnd(0.35, 0.8),
        size0: rnd(14, 24) * scale,
        size1: rnd(36, 56) * scale,
        color: i % 2 ? 0xff7a2a : 0xffb347,
        opacity: 0.95,
        drag: 2.2,
      });
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rnd(6, 22) * scale;
      this.spawn({
        pos: p,
        vel: [Math.cos(a) * sp, rnd(2, 14), Math.sin(a) * sp],
        life: rnd(1.0, 2.2),
        size0: 18 * scale,
        size1: rnd(50, 80) * scale,
        color: 0x2a2a2e,
        opacity: 0.62,
        additive: false,
        tex: 'cloud',
        drag: 1.2,
      });
    }
    this.spawn({ pos: p, life: 0.32, size0: 12 * scale, size1: 110 * scale, color: 0xffd9a0, opacity: 0.55, tex: 'ring' });
    this.light.position.set(p[0], p[1] + 4, p[2]);
    this.lightPeak = 60 * scale;
    this.light.intensity = this.lightPeak;
    this.lightLife = 0.32;
    this.lightMax = 0.32;
  }

  sparks(pos, color = 0xffd27a, n = 5, scale = 1) {
    const p = [pos.x, pos.y, pos.z];
    for (let i = 0; i < n; i++) {
      this.spawn({
        pos: p,
        vel: [rnd(-28, 28) * scale, rnd(-18, 28) * scale, rnd(-28, 28) * scale],
        life: rnd(0.15, 0.4),
        size0: 3 * scale,
        size1: 8 * scale,
        color,
        opacity: 1,
        drag: 1.5,
      });
    }
  }

  smokeTrail(pos, size = 8, color = 0xbfc4cc, life = 1.0, opacity = 0.42) {
    this.spawn({ pos: [pos.x, pos.y, pos.z], life, size0: size, size1: size * 3.4, color, opacity, additive: false, tex: 'cloud', drag: 0.4, vel: [rnd(-3, 3), rnd(1, 5), rnd(-3, 3)] });
  }

  flare(pos, vel) {
    this.spawn({ pos: [pos.x, pos.y, pos.z], vel: [vel.x + rnd(-14, 14), vel.y + rnd(-10, 4), vel.z + rnd(-14, 14)], life: 2.6, size0: 9, size1: 5, color: 0xfff2c8, opacity: 1, drag: 1.4, gravity: 26, fadePow: 0.6 });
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
      const size = p.size0 + (p.size1 - p.size0) * Math.sqrt(t);
      p.s.scale.set(size, size, 1);
      p.s.material.opacity = p.opacity * Math.pow(1 - t, p.fadePow);
    }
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

  dispose() {
    for (const p of this.active) this._release(p.s, p.additive);
    this.active.length = 0;
    this.scene.remove(this.light);
  }
}
