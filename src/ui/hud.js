// HUD 2D sobre el lienzo: datos de vuelo, objetivo, radar, avisos y marcadores.
import * as THREE from 'three';
import { ctxRoundRect } from './canvas.js';
import { formatClock, formatTime } from '../core/format.js';
import { clamp } from '../core/rng.js';

const _p = new THREE.Vector3();
const _f = new THREE.Vector3();

const GREEN = '#8dffc0';
const AMBER = '#ffc247';
const RED = '#ff5a4a';

function project(v, camera, W, H) {
  _p.copy(v).project(camera);
  return { x: (_p.x * 0.5 + 0.5) * W, y: (-_p.y * 0.5 + 0.5) * H, behind: _p.z > 1 };
}

export function drawHud(ctx, W, H, session, camera) {
  ctx.clearRect(0, 0, W, H);
  if (!session) return;
  const p = session.player;
  const st = p.state;
  const cockpitOn = session.cockpit.group.visible;
  const touch = !!session.uiTouch || (typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  // En móvil el HUD no baja de 0.76 para que textos y líneas se lean en pantalla pequeña.
  const s = clamp(Math.min(W, H) / 760, touch ? 0.76 : 0.62, 1.15);
  const time = session.time;
  const yaw = st.yaw;
  // Sombra oscura barata bajo textos y líneas: se leen sobre cielo claro y sobre el mar.
  ctx.shadowColor = 'rgba(1,8,14,0.88)';
  ctx.shadowBlur = 2;

  // ---------- Viñeta de daño ----------
  if (p.hitFlash > 0.02 || p.hp / p.maxHp < 0.3) {
    const a = Math.max(p.hitFlash * 0.42, p.hp / p.maxHp < 0.3 && p.alive ? 0.16 + 0.08 * Math.sin(time * 8) : 0);
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
    g.addColorStop(0, 'rgba(255,60,40,0)');
    g.addColorStop(1, `rgba(255,50,30,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const speedKts = Math.round(st.speed * 1.94384);
  const altM = Math.round(st.pos.y);
  const hdg = ((Math.round((st.yaw * 180) / Math.PI) % 360) + 360) % 360;

  // ---------- Retícula y escala de cabeceo (vista persecución) ----------
  if (!cockpitOn) {
    const cx = W / 2;
    const cy = H / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-st.roll);
    const ppd = 5.5 * s;
    ctx.lineWidth = Math.max(2.6, 3.4 * s);
    for (let d = -30; d <= 30; d += 10) {
      const y = (st.pitch - (d * Math.PI) / 180) * (180 / Math.PI) * ppd;
      if (Math.abs(y) > H * 0.32) continue;
      ctx.strokeStyle = d === 0 ? 'rgba(157,255,200,0.98)' : 'rgba(141,255,192,0.68)';
      const half = (d === 0 ? 120 : 52) * s;
      ctx.beginPath();
      if (d === 0) {
        ctx.moveTo(-half, y);
        ctx.lineTo(-24 * s, y);
        ctx.moveTo(24 * s, y);
        ctx.lineTo(half, y);
      } else {
        ctx.setLineDash(d < 0 ? [6, 6] : []);
        ctx.moveTo(-half, y);
        ctx.lineTo(-18 * s, y);
        ctx.lineTo(-18 * s, y + (d > 0 ? 9 : -9) * s);
        ctx.moveTo(half, y);
        ctx.lineTo(18 * s, y);
        ctx.lineTo(18 * s, y + (d > 0 ? 9 : -9) * s);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    // retícula
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = Math.max(3, 3.8 * s);
    ctx.beginPath();
    ctx.moveTo(cx - 24 * s, cy);
    ctx.lineTo(cx - 7 * s, cy);
    ctx.moveTo(cx + 7 * s, cy);
    ctx.lineTo(cx + 24 * s, cy);
    ctx.moveTo(cx, cy - 24 * s);
    ctx.lineTo(cx, cy - 7 * s);
    ctx.moveTo(cx, cy + 7 * s);
    ctx.lineTo(cx, cy + 24 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 2.6 * s, 0, Math.PI * 2);
    ctx.fillStyle = GREEN;
    ctx.fill();
    // cintas de velocidad / altitud
    ctx.font = `700 ${Math.round(30 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#eafff2';
    ctx.textAlign = 'right';
    ctx.fillText(String(speedKts), cx - 150 * s, cy - 12 * s);
    ctx.textAlign = 'left';
    ctx.fillText(String(altM), cx + 150 * s, cy - 12 * s);
    ctx.font = `600 ${Math.round(12 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.fillStyle = GREEN;
    ctx.textAlign = 'right';
    ctx.fillText('NUDOS', cx - 150 * s, cy + 12 * s);
    ctx.textAlign = 'left';
    ctx.fillText('METROS', cx + 150 * s, cy + 12 * s);
    // RUMBO en una pastilla arriba al centro: ya no choca con el marcador de objetivo ni con la mira.
    const rt = `RUMBO ${String(hdg).padStart(3, '0')}°`;
    ctx.font = `700 ${Math.round(13 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.textAlign = 'center';
    const rw = Math.max(92 * s, ctx.measureText(rt).width + 24 * s);
    const ryb = 10 * s;
    ctx.fillStyle = 'rgba(5,20,30,0.66)';
    ctxRoundRect(ctx, W / 2 - rw / 2, ryb, rw, 24 * s, 7 * s);
    ctx.fill();
    ctx.strokeStyle = 'rgba(109,255,166,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(157,255,200,0.98)';
    ctx.fillText(rt, W / 2, ryb + 12.5 * s);
  }

  // ---------- Arriba izquierda: misión ----------
  const topPad = 12 * s;
  let y = topPad + (W < 700 ? 46 * s : 0);
  const label = session.config.missionName || (session.isRace ? 'Carrera' : 'Duelo');
  ctx.font = `700 ${Math.round(17 * s)}px Rajdhani, Inter, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const lw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(6,18,28,0.55)';
  ctx.fillRect(10 * s, y - 4 * s, lw + 20 * s, 26 * s);
  ctx.fillStyle = GREEN;
  ctx.fillRect(10 * s, y - 4 * s, 3 * s, 26 * s);
  ctx.fillStyle = '#eafff2';
  ctx.fillText(label, 18 * s, y);
  y += 30 * s;
  ctx.font = `600 ${Math.round(15 * s)}px Rajdhani, Inter, sans-serif`;
  const cfg = session.config;
  if (session.isRace && session.race) {
    const r = session.race;
    const total = r.total;
    const done = Math.min(r.next, total);
    ctx.fillStyle = AMBER;
    ctx.fillText(`PUERTA ${Math.min(done + 1, total)}/${total}`, 14 * s, y);
    y += 22 * s;
    ctx.fillStyle = '#eafff2';
    ctx.fillText(`TIEMPO ${formatTime(session.elapsed + r.penalty)}`, 14 * s, y);
    if (r.penalty > 0) {
      y += 20 * s;
      ctx.fillStyle = RED;
      ctx.fillText(`PENALIZACIÓN +${r.penalty.toFixed(0)} s`, 14 * s, y);
    }
    y += 24 * s;
    const sorted = [{ name: 'TÚ', finished: r.finished, time: r.time, gate: done, me: true }];
    for (const b of session.bots) if (b.team === 'racer') sorted.push({ name: b.name, finished: b.finished, time: b.finishTime, gate: Math.min(b.gate, total), me: false });
    for (const rm of session.remotes.values()) if (rm.team === 'racer') sorted.push({ name: rm.name, finished: rm.finished, time: rm.finishTime, gate: Math.min(rm.gate, total), me: false });
    sorted.sort((a, b) => {
      if (a.finished && b.finished) return a.time - b.time;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.gate - a.gate;
    });
    const myPos = sorted.findIndex((o) => o.me) + 1;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(20 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.fillText(`${myPos}º PUESTO`, 14 * s, y);
    y += 26 * s;
    ctx.font = `600 ${Math.round(13 * s)}px Rajdhani, Inter, sans-serif`;
    sorted.slice(0, 5).forEach((o, i) => {
      ctx.fillStyle = o.me ? GREEN : 'rgba(230,245,238,0.8)';
      const tStr = o.finished ? formatTime(o.time) : `P${Math.min(o.gate + 1, total)}`;
      ctx.fillText(`${i + 1}. ${o.name}  ${tStr}`, 14 * s, y);
      y += 18 * s;
    });
  } else {
    const goal = isFinite(cfg.killGoal) ? cfg.killGoal : null;
    const groundLeft = session.ground.length ? session.ground.filter((g) => g.alive).length : null;
    ctx.fillStyle = '#eafff2';
    ctx.fillText(goal && !session.isOnline ? `DERRIBOS ${p.kills}/${goal}` : `DERRIBOS ${p.kills}`, 14 * s, y);
    y += 21 * s;
    if (groundLeft != null) {
      ctx.fillStyle = AMBER;
      ctx.fillText(`BLINDADOS RESTANTES ${groundLeft}`, 14 * s, y);
      y += 21 * s;
    }
    ctx.fillStyle = 'rgba(200,225,235,0.85)';
    const remain = cfg.timeLimit && !session.isOnline ? cfg.timeLimit - session.elapsed : null;
    ctx.fillText(remain != null ? `TIEMPO ${formatClock(remain)}` : `TIEMPO ${formatClock(session.elapsed)}`, 14 * s, y);
  }

  // ---------- Arriba derecha: estado ----------
  // Zona ocupada por el bloque de estado: los marcadores de objetivo se apartan de ella.
  let statusLeft = 0;
  let statusBottom = 0;
  let rx = W - 100 * s;
  // En táctil el botón de pausa ocupa la esquina superior derecha: bajamos el estado para no taparlo.
  let ry = topPad + (touch ? 48 : 0) + (W < 700 ? 46 * s : 0);
  const hpPct = clamp(p.hp / p.maxHp, 0, 1);
  ctx.textAlign = 'right';
  ctx.font = `700 ${Math.round(16 * s)}px Rajdhani, Inter, sans-serif`;
  ctx.fillStyle = hpPct > 0.5 ? GREEN : hpPct > 0.25 ? AMBER : RED;
  ctx.fillText(`CASCO ${Math.round(hpPct * 100)}%`, rx, ry);
  const bw = 128 * s;
  ctx.fillStyle = 'rgba(6,18,28,0.6)';
  ctx.fillRect(rx - bw, ry + 22 * s, bw, 7 * s);
  ctx.fillStyle = hpPct > 0.5 ? GREEN : hpPct > 0.25 ? AMBER : RED;
  ctx.fillRect(rx - bw, ry + 22 * s, bw * hpPct, 7 * s);
  ry += 40 * s;
  ctx.font = `600 ${Math.round(14 * s)}px Rajdhani, Inter, sans-serif`;
  ctx.fillStyle = '#eafff2';
  if (!session.isRace) {
    ctx.fillText(`MISILES ${p.missiles}   BENGALAS ${p.flares}`, rx, ry);
    ry += 20 * s;
    ctx.fillStyle = 'rgba(200,225,235,0.8)';
    ctx.fillText(`BAJAS ${p.kills} · MUERTES ${p.deaths}`, rx, ry);
    ry += 20 * s;
  } else {
    ctx.fillStyle = 'rgba(200,225,235,0.8)';
    ctx.fillText(`CAÍDAS ${p.deaths}`, rx, ry);
    ry += 20 * s;
  }
  ctx.fillStyle = 'rgba(6,18,28,0.6)';
  ctx.fillRect(rx - bw, ry + 6 * s, bw, 6 * s);
  ctx.fillStyle = st.ab ? '#ff9a4a' : GREEN;
  ctx.fillRect(rx - bw, ry + 6 * s, bw * st.throttle, 6 * s);
  ctx.fillStyle = st.ab ? '#ffb070' : 'rgba(200,225,235,0.8)';
  ctx.fillText(st.ab ? 'POSTQUEMADOR' : `MOTOR ${Math.round(st.throttle * 100)}%`, rx, ry + 24 * s);
  statusLeft = rx - bw - 12 * s;
  statusBottom = ry + 32 * s;

  // ---------- Radar (abajo derecha; en cabina ya está en el MFD) ----------
  const R = 86 * s;
  const rcx = W - R - 18 * s;
  const rcy = H - R - 18 * s;
  if (!cockpitOn && !touch) {
    // En móvil el radar 2D se omite: en cabina ya está en el MFD y en persecución los botones táctiles ocupan esa esquina.
    ctx.save();
    ctx.beginPath();
    ctx.arc(rcx, rcy, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(4,18,12,0.62)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(109,255,166,0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rcx, rcy, R * 0.55, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(109,255,166,0.2)';
    ctx.stroke();
    const range = 5200;
    const toRadar = (x, z) => {
      const dx = x - st.pos.x;
      const dz = z - st.pos.z;
      const fwd = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
      const rgt = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      return [rcx + (rgt / range) * R, rcy - (fwd / range) * R];
    };
    ctx.save();
    ctx.beginPath();
    ctx.arc(rcx, rcy, R - 1, 0, Math.PI * 2);
    ctx.clip();
    for (const e of session.aliveEnemies()) {
      const [ex, ey] = toRadar(e.state.pos.x, e.state.pos.z);
      const isT = e === p.lockTarget;
      ctx.fillStyle = isT ? '#ffffff' : '#ff7a5a';
      ctx.beginPath();
      ctx.arc(ex, ey, (isT ? 4.4 : 3.2) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const g of session.ground) {
      if (!g.alive) continue;
      const [ex, ey] = toRadar(g.state.pos.x, g.state.pos.z);
      ctx.fillStyle = AMBER;
      ctx.fillRect(ex - 3 * s, ey - 3 * s, 6 * s, 6 * s);
    }
    if (session.race && session.gates.length) {
      const g = session.gates[Math.min(session.race.next, session.race.total - 1) % session.gates.length];
      const [gx, gy] = toRadar(g.pos.x, g.pos.z);
      ctx.strokeStyle = '#ffd66b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gx, gy, 5 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = GREEN;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy - 6 * s);
    ctx.lineTo(rcx + 5 * s, rcy + 5 * s);
    ctx.lineTo(rcx, rcy + 2 * s);
    ctx.lineTo(rcx - 5 * s, rcy + 5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = AMBER;
    ctx.font = `700 ${Math.round(12 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', rcx + Math.sin(yaw) * (R - 11 * s), rcy - Math.cos(yaw) * (R - 11 * s));
  }

  // ---------- Marcadores de objetivos ----------
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const enemies = session.aliveEnemies();
  for (const e of enemies) {
    const pr = project(e.state.pos, camera, W, H);
    if (pr.x > statusLeft && pr.y > -40 && pr.y < statusBottom + 16 * s) pr.y = statusBottom + 16 * s;
    if (pr.behind || pr.x < -40 || pr.x > W + 40 || pr.y < -40 || pr.y > H + 40) continue;
    const dist = e.state.pos.distanceTo(st.pos);
    const isT = e === p.lockTarget;
    const col = isT ? '#ffffff' : '#ff8a6a';
    ctx.strokeStyle = col;
    ctx.lineWidth = isT ? 2.6 : 1.8;
    const r = (isT ? 17 : 11) * s;
    ctx.globalAlpha = isT ? 1 : 0.8;
    ctx.beginPath();
    ctx.moveTo(pr.x, pr.y - r);
    ctx.lineTo(pr.x + r, pr.y);
    ctx.lineTo(pr.x, pr.y + r);
    ctx.lineTo(pr.x - r, pr.y);
    ctx.closePath();
    ctx.stroke();
    if (isT) {
      const prog = clamp(p.lockProg / p.spec.lockTime, 0, 1);
      ctx.strokeStyle = prog >= 1 ? GREEN : AMBER;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, r + 7 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = `700 ${Math.round(13 * s)}px Rajdhani, Inter, sans-serif`;
      ctx.fillText(`${e.name || 'CAZA'} · ${(dist / 1000).toFixed(1)} km`, pr.x, pr.y + r + 16 * s);
    } else {
      ctx.fillStyle = 'rgba(255,170,140,0.85)';
      ctx.font = `600 ${Math.round(11.5 * s)}px Rajdhani, Inter, sans-serif`;
      ctx.fillText(`${(dist / 1000).toFixed(1)}`, pr.x, pr.y - r - 9 * s);
    }
    ctx.globalAlpha = 1;
  }
  for (const g of session.ground) {
    if (!g.alive) continue;
    const pr = project(g.state.pos, camera, W, H);
    if (pr.x > statusLeft && pr.y >= -40 && pr.y < statusBottom + 16 * s) pr.y = statusBottom + 16 * s;
    if (pr.behind || pr.x < 0 || pr.x > W || pr.y < 0 || pr.y > H) continue;
    const dist = g.state.pos.distanceTo(st.pos);
    const isT = g === p.lockTarget;
    const sz = (isT ? 14 : 9) * s;
    ctx.strokeStyle = isT ? '#ffffff' : AMBER;
    ctx.lineWidth = isT ? 2.4 : 1.8;
    ctx.strokeRect(pr.x - sz / 2, pr.y - sz / 2, sz, sz);
    ctx.fillStyle = AMBER;
    ctx.font = `600 ${Math.round(11.5 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.fillText(`${isT ? 'BLINDADO · ' : ''}${(dist / 1000).toFixed(1)}`, pr.x, pr.y - sz / 2 - 9 * s);
  }

  // ---------- Puerta siguiente ----------
  if (session.isRace && session.gates.length && session.race && !session.race.finished) {
    const g = session.gates[session.race.next % session.gates.length];
    const pr = project(g.pos, camera, W, H);
    if (pr.x > statusLeft && pr.y > -40 && pr.y < statusBottom + 16 * s) pr.y = statusBottom + 16 * s;
    const dist = g.pos.distanceTo(st.pos);
    ctx.strokeStyle = '#ffd66b';
    ctx.fillStyle = '#ffd66b';
    ctx.lineWidth = 3;
    ctx.font = `700 ${Math.round(15 * s)}px Rajdhani, Inter, sans-serif`;
    if (!pr.behind && pr.x > 30 && pr.x < W - 30 && pr.y > 30 && pr.y < H - 30) {
      const r = 20 * s;
      ctx.beginPath();
      ctx.moveTo(pr.x, pr.y - r);
      ctx.lineTo(pr.x + r, pr.y);
      ctx.lineTo(pr.x, pr.y + r);
      ctx.lineTo(pr.x - r, pr.y);
      ctx.closePath();
      ctx.stroke();
      ctx.fillText(`${Math.round(dist)} m`, pr.x, pr.y + r + 14 * s);
    } else {
      _f.copy(g.pos).sub(st.pos);
      _f.applyQuaternion(camera.quaternion.clone().invert());
      const ang = Math.atan2(_f.x, -_f.y);
      const ax = W / 2 + Math.sin(ang) * Math.min(W, H) * 0.36;
      const ay = H / 2 - Math.cos(ang) * Math.min(W, H) * 0.36;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, -14 * s);
      ctx.lineTo(10 * s, 10 * s);
      ctx.lineTo(0, 4 * s);
      ctx.lineTo(-10 * s, 10 * s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillText(`${Math.round(dist)} m`, ax, ay + 26 * s);
    }
  }

  // ---------- Aviso de misil entrante ----------
  let incoming = null;
  if (p.alive) {
    for (const m of session.missiles) {
      if (m.ownerKind !== 'player' && m.target === p) {
        incoming = m;
        break;
      }
    }
  }
  if (incoming) {
    const blink = Math.sin(time * 16) > 0;
    ctx.fillStyle = blink ? RED : 'rgba(255,90,74,0.45)';
    ctx.font = `400 ${Math.round(52 * s)}px 'Bebas Neue', Rajdhani, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const wy = touch ? H * 0.36 : H * 0.2;
    ctx.fillText('¡MISIL!', W / 2, wy);
    ctx.font = `700 ${Math.round(15 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.fillStyle = '#ffd0c8';
    ctx.fillText(touch ? 'TOCA BENG. PARA SOLTAR BENGALAS' : 'PULSA F / BENG. PARA SOLTAR BENGALAS', W / 2, wy + 38 * s);
  }

  // ---------- Fijado / pérdida ----------
  // En táctil el aviso de fijado sube para no quedar bajo los botones.
  const lockY = touch ? H * 0.56 : cockpitOn ? H * 0.7 : H - 86 * s;
  if (p.alive && !session.isRace) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (p.lockTarget && p.lockProg >= p.spec.lockTime) {
      const blink = Math.sin(time * 10) > -0.3;
      ctx.fillStyle = blink ? GREEN : 'rgba(109,255,166,0.5)';
      ctx.font = `700 ${Math.round(18 * s)}px Rajdhani, Inter, sans-serif`;
      ctx.fillText('FIJADO · LANZA EL MISIL', W / 2, lockY);
    } else if (p.lockTarget) {
      const pct = Math.round((p.lockProg / p.spec.lockTime) * 100);
      ctx.fillStyle = AMBER;
      ctx.font = `700 ${Math.round(16 * s)}px Rajdhani, Inter, sans-serif`;
      ctx.fillText(`FIJANDO ${pct}%`, W / 2, lockY);
    }
    if (st.stalled) {
      const blink = Math.sin(time * 12) > 0;
      ctx.fillStyle = blink ? RED : 'rgba(255,90,74,0.5)';
      ctx.font = `400 ${Math.round(46 * s)}px 'Bebas Neue', Rajdhani, Inter, sans-serif`;
      ctx.fillText('PÉRDIDA', W / 2, H * 0.34);
      ctx.fillStyle = '#ffd0c8';
      ctx.font = `700 ${Math.round(14 * s)}px Rajdhani, Inter, sans-serif`;
      ctx.fillText('BAJA EL MORRO Y ACELERA', W / 2, H * 0.34 + 32 * s);
    }
  }

  // ---------- Avisos ----------
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let ny = touch ? H * 0.64 : cockpitOn ? H * 0.77 : H - 150 * s;
  const now = session.time;
  for (let i = session.notices.length - 1; i >= 0; i--) {
    const n = session.notices[i];
    if (n.until < now) {
      session.notices.splice(i, 1);
      continue;
    }
    const a = clamp((n.until - now) / 0.4, 0, 1);
    const col = n.kind === 'warn' ? '#ffd0c8' : n.kind === 'good' ? '#c9ffdd' : '#eafff2';
    ctx.globalAlpha = a;
    ctx.font = `700 ${Math.round((n.kind === 'warn' ? 19 : 22) * s)}px Rajdhani, Inter, sans-serif`;
    const tw = ctx.measureText(n.text).width;
    ctx.fillStyle = n.kind === 'warn' ? 'rgba(70,14,10,0.72)' : 'rgba(5,20,30,0.72)';
    ctxRoundRect(ctx, W / 2 - tw / 2 - 14 * s, ny - 16 * s, tw + 28 * s, 32 * s, 6 * s);
    ctx.fill();
    ctx.strokeStyle = n.kind === 'warn' ? 'rgba(255,90,74,0.6)' : 'rgba(109,255,166,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.fillText(n.text, W / 2, ny + 1);
    ny -= 40 * s;
  }
  ctx.globalAlpha = 1;

  // ---------- Reaparición / catapulta / ayuda ----------
  if (!p.alive) {
    ctx.fillStyle = 'rgba(255,200,190,0.85)';
    ctx.font = `700 ${Math.round(18 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.fillText(`REAPARECES EN ${Math.max(0, p.respawnIn).toFixed(1)} s`, W / 2, H * 0.62);
  }
  if (p.alive && session.phase === 'launch') {
    ctx.fillStyle = GREEN;
    ctx.font = `400 ${Math.round(58 * s)}px 'Bebas Neue', Rajdhani, sans-serif`;
    ctx.fillText('CATAPULTA', W / 2, H * 0.3);
    ctx.font = `700 ${Math.round(16 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.fillStyle = '#c9ffdd';
    ctx.fillText('POSTQUEMADOR AL MÁXIMO · ¡AGÁRRATE!', W / 2, H * 0.3 + 40 * s);
  }
  if (p.alive && !cockpitOn && !touch) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(190,215,225,0.5)';
    ctx.font = `600 ${Math.round(12 * s)}px Rajdhani, Inter, sans-serif`;
    ctx.fillText('RATÓN: MIRA · CLIC IZQ/J: CAÑÓN · CLIC DER/X: MISIL · F: BENGALAS · V: VISTA · P: PAUSA', 14 * s, H - 14 * s);
  }
}
