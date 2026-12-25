// MachOne — máquina de estados de la aplicación, pantallas, bucle de juego y online.
import { ViewRenderer } from './game/renderer.js';
import { Session } from './game/session.js';
import { Showcase } from './game/showcase.js';
import { Input } from './core/input.js';
import { GameAudio } from './audio/audio.js';
import { getWorld, qualityParams, WORLD_META, preloadWorlds, getHarpiaBytes } from './world/index.js';
import { AIRCRAFT, getAircraft, nextAircraftId } from './game/aircraft.js';
import { CAMPAIGN, missionConfig, quickConfig, raceConfig, TRACKS, QUICK_MAPS, SKILLS, TYPE_LABEL } from './game/missions.js';
import { getSettings, setSettings, completeMission, saveRecord, isUnlocked } from './core/storage.js';
import { formatTime, escapeHtml, ROMAN } from './core/format.js';
import { drawHud } from './ui/hud.js';
import { RoomClient, hasOnlineConfig } from './net/room.js';
import { makePlayerId } from './net/client.js';
import { normalizeCode, isValidCode, makeRoomCode, courseSeed, directLink, rankDuelists, rankRacers, seedFromCode, MAX_PILOTS } from './net/protocol.js';
import { clamp } from './core/rng.js';

const $ = (id) => document.getElementById(id);

const TIPS = [
  'El postquemador gasta más combustible cuanto más aguantas… pero corre que da gusto.',
  'Si suena el fijado, el misil va solo. Tú solo pulsa MISIL.',
  'Las bengalas engañan a los misiles enemigos. Suéltalas cuando oigas el aviso.',
  'En el cañón, las puertas están a ras del río. No mires las paredes.',
  'Nueva York de noche es más bonita desde arriba… y más peligrosa de noche.',
  'Cuando pierdas velocidad, el morro se cae. Baja el morro y acelera para salir de la pérdida.',
  'Puedes cambiar entre cabina y persecución con la tecla V.',
  'Cada caza vuela distinto. Prueba el X-9 Arpía si te gusta lo salvaje.',
];

let isTouch = false;

const app = {
  ready: false,
  screen: 'menu',
  paused: false,
  resultsOpen: false,
  renderer: null,
  input: null,
  audio: null,
  session: null,
  showcase: null,
  config: null,
  meta: null,
  lastResults: null,
  hudCtx: null,
  autoTier: 'alta',
  fps: { acc: 0, n: 0, t: 0, degrade: 0 },
  ui: {
    quick: { map: 'japon', skill: 0.55, enemies: 3, plane: 'halcon' },
    race: { track: 'japon', skill: 0.55, racers: 3, plane: 'halcon' },
    hangar: { id: 'halcon' },
    online: { mode: 'duel', map: 'japon', plane: 'halcon' },
  },
  online: {
    room: null,
    code: '',
    myId: makePlayerId(),
    name: '',
    plane: 'halcon',
    players: [],
    lobby: { mode: 'duel', mapKey: 'japon', killGoal: 8, gates: 8, timeLimit: 240 },
    match: null,
    lobbyAcc: 0,
    netAcc: 0,
    raceTimer: null,
  },
};

function detectTier() {
  const mem = navigator.deviceMemory || 4;
  const cores = navigator.hardwareConcurrency || 4;
  if (isTouch) return mem >= 6 && cores >= 6 ? 'media' : 'baja';
  return 'alta';
}

function activeTier() {
  const p = new URLSearchParams(location.search).get('calidad');
  if (p === 'alta' || p === 'media' || p === 'baja') return p;
  const q = getSettings().quality;
  return q === 'auto' ? app.autoTier : q;
}

function setLoading(pct, tip) {
  const fill = $('load-bar-fill');
  if (fill) fill.style.width = `${pct}%`;
  if (tip) $('load-tip').textContent = tip;
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------- Pantallas ----------
const ALL_SCREENS = ['menu', 'campaign', 'quick', 'races', 'hangar', 'options', 'online'];

function showScreen(name) {
  app.screen = name;
  $('app').classList.toggle('in-play', name === 'play');
  for (const s of ALL_SCREENS) {
    const el = $(`screen-${s}`);
    if (el) el.classList.toggle('active', s === name);
  }
  const inPlay = name === 'play';
  $('hud').classList.toggle('hidden', !inPlay);
  $('btn-pause').classList.toggle('hidden', !inPlay);
  $('touch').classList.toggle('hidden', !(inPlay && isTouch));
  if (!inPlay) {
    ensureShowcase(mapKeyForScreen(name), planeForScreen(name));
  }
}

function mapKeyForScreen(name) {
  if (name === 'quick') return app.ui.quick.map;
  if (name === 'races') return (TRACKS.find((t) => t.id === app.ui.race.track) || TRACKS[0]).map;
  if (name === 'online') return app.online.lobby?.mapKey || app.ui.online.map || 'japon';
  if (name === 'hangar' || name === 'menu') return 'japon';
  return 'japon';
}

function planeForScreen(name) {
  if (name === 'hangar') return app.ui.hangar.id;
  if (name === 'quick') return app.ui.quick.plane;
  if (name === 'races') return app.ui.race.plane;
  if (name === 'online') return app.ui.online.plane;
  return getSettings().plane;
}

function ensureShowcase(mapKey, planeId) {
  // Solo el menú principal tiene fondo 3D visible: las subpantallas son opacas.
  if (app.screen !== 'menu') return;
  if (!app.showcase) app.showcase = new Showcase(app.renderer);
  const key = WORLD_META[mapKey] ? mapKey : 'japon';
  app.showcase.show(key, planeId, qualityParams(activeTier()));
}

/** Espera al heightmap de Harpia si el mapa elegido lo necesita (el loader es async). */
function needsHarpia(mapKey) {
  return mapKey === 'harpia';
}
async function readyWorld(mapKey) {
  if (needsHarpia(mapKey)) {
    try { await preloadWorlds(); } catch { /* sin heightmap: terreno plano */ }
  try { app.harpiaBytes = getHarpiaBytes(); } catch { /* sin heightmap */ }
  }
}

function stopShowcase() {
  if (app.showcase) app.showcase.stop();
}

// ---------- Utilidades de UI ----------
function chipItems(container, items, activeValue, onPick) {
  container.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button');
    b.className = 'chip' + (it.v === activeValue ? ' active' : '');
    b.dataset.v = String(it.v);
    b.innerHTML = `${escapeHtml(it.l)}${it.sub ? `<small>${escapeHtml(it.sub)}</small>` : ''}`;
    b.addEventListener('click', () => {
      app.audio.uiClick();
      onPick(it.v);
    });
    container.appendChild(b);
  }
}

function planeLabel(id) {
  const a = getAircraft(id);
  return `${a.name} · ${a.role}`;
}

function refreshMenuFoot() {
  const s = getSettings();
  $('menu-pilot').textContent = `Piloto: ${s.callsign || 'sin indicativo'}`;
  $('menu-plane').textContent = `Caza: ${getAircraft(s.plane).name}`;
}

function callsign() {
  const s = getSettings();
  if (s.callsign) return s.callsign;
  const n = Math.floor(10 + Math.random() * 89);
  return `PILOTO-${n}`;
}

// ---------- Campaña ----------
function renderCampaign() {
  const s = getSettings();
  const list = $('mission-list');
  list.innerHTML = '';
  let done = 0;
  CAMPAIGN.forEach((m, i) => {
    const unlocked = isUnlocked(i, CAMPAIGN);
    const rec = s.progress[m.id];
    if (rec?.done) done++;
    const btn = document.createElement('button');
    btn.className = 'mission' + (rec?.done ? ' done' : '');
    btn.disabled = !unlocked;
    const meta = WORLD_META[m.map];
    const tags = [`<span class="tag amber">${TYPE_LABEL[m.type]}</span>`, `<span class="tag">${escapeHtml(meta.name)}</span>`];
    if (m.type === 'race') tags.push(`<span class="tag">${m.gates} puertas</span>`, `<span class="tag">${m.racers} rivales</span>`);
    else {
      if (m.enemies) tags.push(`<span class="tag red">${m.enemies} cazas</span>`);
      if (m.groundTargets) tags.push(`<span class="tag red">${m.groundTargets} blindados</span>`);
      if (m.killGoal && m.killGoal !== m.enemies) tags.push(`<span class="tag">${m.killGoal} derribos</span>`);
    }
    btn.innerHTML = `
      <div class="mission-num">${ROMAN[i]}</div>
      <div class="mission-body">
        <h3>${escapeHtml(m.name)}</h3>
        <p>${escapeHtml(m.brief)}</p>
        <div class="mission-tags">${tags.join('')}</div>
      </div>
      ${unlocked ? '' : '<div class="lock">Completa la misión anterior</div>'}`;
    if (unlocked) btn.addEventListener('click', () => { app.audio.uiClick(); startCampaign(i); });
    list.appendChild(btn);
  });
  $('camp-done').textContent = String(done);
}

function startCampaign(i) {
  const m = CAMPAIGN[i];
  if (!m) return;
  const cfg = missionConfig(m, getSettings().plane);
  startGame(cfg, { kind: 'campaign', mission: m, index: i });
}

// ---------- Duelo rápido ----------
function renderQuick() {
  const u = app.ui.quick;
  $('quick-maps').innerHTML = '';
  chipItems($('quick-maps'), QUICK_MAPS.map((k) => ({ v: k, l: WORLD_META[k].name })), u.map, (v) => { u.map = v; renderQuick(); ensureShowcase(mapKeyForScreen('quick'), u.plane); });
  $('quick-map-desc').textContent = WORLD_META[u.map].desc;
  chipItems($('quick-skill'), SKILLS.map((s) => ({ v: s.v, l: s.l })), u.skill, (v) => { u.skill = v; renderQuick(); });
  chipItems($('quick-enemies'), [2, 3, 4, 5].map((n) => ({ v: n, l: `${n} rivales` })), u.enemies, (v) => { u.enemies = v; renderQuick(); });
  const plane = getAircraft(u.plane);
  $('quick-plane-name').textContent = plane.name;
  $('quick-plane-role').textContent = plane.role;
  const sk = SKILLS.find((s) => s.v === u.skill);
  $('quick-info').innerHTML = `<b>${escapeHtml(WORLD_META[u.map].name)}</b> · ${u.enemies} rivales · dificultad ${sk.l.toLowerCase()} · tu caza: ${escapeHtml(plane.name)}.<br>Meta: 8 derribos o el que más tenga en 5 minutos.`;
}

// ---------- Carreras ----------
function renderRaces() {
  const u = app.ui.race;
  const track = TRACKS.find((t) => t.id === u.track) || TRACKS[0];
  chipItems($('race-tracks'), TRACKS.map((t) => ({ v: t.id, l: t.name })), u.track, (v) => { u.track = v; renderRaces(); ensureShowcase(mapKeyForScreen('races'), u.plane); });
  $('race-track-desc').textContent = track.desc;
  chipItems($('race-skill'), SKILLS.map((s) => ({ v: s.v, l: s.l })), u.skill, (v) => { u.skill = v; renderRaces(); });
  chipItems($('race-racers'), [1, 3, 5].map((n) => ({ v: n, l: `${n} rival${n > 1 ? 'es' : ''}` })), u.racers, (v) => { u.racers = v; renderRaces(); });
  const plane = getAircraft(u.plane);
  $('race-plane-name').textContent = plane.name;
  $('race-plane-role').textContent = plane.role;
  const sk = SKILLS.find((s) => s.v === u.skill);
  const rec = getSettings().records[track.id];
  $('race-info').innerHTML = `<b>${escapeHtml(track.name)}</b> · ${track.gates} puertas · ${u.racers} rivales · dificultad ${sk.l.toLowerCase()}.<br>Tu mejor tiempo: <b>${rec ? formatTime(rec) : '—'}</b>. Salida en el aire, sin catapulta.`;
}

// ---------- Hangar ----------
function renderHangar() {
  const s = getSettings();
  const list = $('hangar-list');
  list.innerHTML = '';
  for (const a of AIRCRAFT) {
    const b = document.createElement('button');
    b.className = 'hangar-item' + (a.id === app.ui.hangar.id ? ' active' : '');
    b.innerHTML = `<b>${escapeHtml(a.name)}</b><span>${escapeHtml(a.role)}</span>${a.id === s.plane ? '<span class="used">▸ en uso</span>' : ''}`;
    b.addEventListener('click', () => {
      app.audio.uiClick();
      app.ui.hangar.id = a.id;
      renderHangar();
      ensureShowcase('japon', a.id);
    });
    list.appendChild(b);
  }
  const a = getAircraft(app.ui.hangar.id);
  $('hangar-role').textContent = a.role;
  $('hangar-name').textContent = a.name;
  $('hangar-desc').textContent = a.desc;
  const rows = [
    ['Velocidad', a.stats.vel],
    ['Agilidad', a.stats.agi],
    ['Blindaje', a.stats.arm],
    ['Fuego', a.stats.fue],
    ['Misiles', a.stats.mis],
  ];
  $('hangar-stats').innerHTML = rows.map(([l, v]) => `<div class="stat-row"><span>${l}</span><div class="stat-bar"><i style="width:${v * 10}%"></i></div><b>${v}</b></div>`).join('');
  const sel = $('hangar-selected');
  sel.textContent = a.id === s.plane ? '✓ Es tu caza actual' : '';
  sel.style.display = a.id === s.plane ? '' : 'none';
}

// ---------- Opciones ----------
function renderOptions() {
  const s = getSettings();
  $('opt-callsign').value = s.callsign || '';
  const snd = $('opt-sound');
  snd.textContent = s.sound ? 'SÍ' : 'NO';
  snd.classList.toggle('off', !s.sound);
  chipItems($('opt-quality'), [
    { v: 'auto', l: 'Auto' },
    { v: 'alta', l: 'Alta' },
    { v: 'media', l: 'Media' },
    { v: 'baja', l: 'Baja' },
  ], s.quality, (v) => {
    setSettings({ quality: v });
    app.fps.degrade = 0;
    renderOptions();
    if (app.session && app.config) applyQualityLive();
    else if (app.screen !== 'play') ensureShowcase(mapKeyForScreen(app.screen), planeForScreen(app.screen));
  });
  $('opt-sens').value = String(s.sensitivity);
  $('opt-sens-val').textContent = Number(s.sensitivity).toFixed(1);
  const inv = $('opt-invert');
  inv.textContent = s.invertY ? 'SÍ' : 'NO';
  inv.classList.toggle('off', !s.invertY);
}

// ---------- Online: pantalla previa ----------
function duelMaps() {
  return ['japon', 'nyc', 'nyc-noche', 'tormenta', 'harpia'];
}
function raceMaps() {
  return ['japon', 'nyc', 'nyc-noche', 'canon', 'harpia'];
}

function renderOnlineHome() {
  const u = app.ui.online;
  $('online-home').classList.remove('hidden');
  $('online-lobby').classList.add('hidden');
  $('online-name').value = getSettings().callsign || '';
  chipItems($('online-mode'), [{ v: 'duel', l: 'Duelo' }, { v: 'race', l: 'Carrera' }], u.mode, (v) => {
    u.mode = v;
    const maps = v === 'race' ? raceMaps() : duelMaps();
    if (!maps.includes(u.map)) u.map = 'japon';
    renderOnlineHome();
  });
  const maps = u.mode === 'race' ? raceMaps() : duelMaps();
  chipItems($('online-maps'), maps.map((k) => ({ v: k, l: WORLD_META[k].name })), u.map, (v) => {
    u.map = v;
    renderOnlineHome();
  });
  const plane = getAircraft(u.plane);
  $('online-plane-name').textContent = plane.name;
  $('online-plane-role').textContent = plane.role;
  $('online-create').disabled = !hasOnlineConfig;
  $('online-join').disabled = !hasOnlineConfig;
  if (!hasOnlineConfig) $('online-msg').textContent = 'El online no está configurado en esta versión (faltan las claves de Supabase).';
  else $('online-msg').textContent = '';
}

function onlineName() {
  const el = $('online-name');
  const v = (el && el.value.trim()) || getSettings().callsign || callsign();
  const name = v.slice(0, 14).toUpperCase();
  setSettings({ callsign: name });
  return name;
}

async function createRoom() {
  if (!hasOnlineConfig) return;
  const name = onlineName();
  app.online.name = name;
  app.online.plane = getSettings().plane;
  const code = makeRoomCode();
  app.online.lobby = {
    mode: app.ui.online.mode,
    mapKey: app.ui.online.map,
    killGoal: 8,
    gates: 8,
    timeLimit: 240,
  };
  await connectRoom(code, true);
}

async function joinRoom(rawCode) {
  if (!hasOnlineConfig) return;
  const code = normalizeCode(rawCode);
  if (!isValidCode(code)) {
    $('online-msg').textContent = 'Código no válido. Debe tener 5 o 6 letras o números (sin O, I, L, 0 ni 1).';
    return;
  }
  app.online.name = onlineName();
  app.online.plane = getSettings().plane;
  await connectRoom(code, false);
}

async function connectRoom(code, asHost) {
  if (app.online.room) await leaveRoom(false);
  const msg = $('online-msg');
  msg.textContent = 'Conectando con la sala…';
  const room = new RoomClient({
    code,
    me: { id: app.online.myId, name: app.online.name, plane: app.online.plane },
    asHost,
  });
  app.online.room = room;
  app.online.code = code;
  app.online.players = [];
  wireRoom(room);
  try {
    await room.connect();
  } catch (e) {
    msg.textContent = 'No se pudo conectar. Revisa la conexión e inténtalo otra vez.';
    try {
      await room.leave();
    } catch {
      /* ignorar */
    }
    app.online.room = null;
    return;
  }
  msg.textContent = '';
  $('online-home').classList.add('hidden');
  $('online-lobby').classList.remove('hidden');
  app.online.players = room.players;
  if (room.isHost) room.broadcastLobby(app.online.lobby);
  renderLobby();
  if (!asHost) {
    // pedir la configuración al anfitrión
    room.send('hello', { id: app.online.myId });
  }
}

function wireRoom(room) {
  const o = app.online;
  room.on('players', (players) => {
    o.players = players;
    if (app.screen === 'online') renderLobby();
    if (room.isHost) room.broadcastLobby(o.lobby);
  });
  room.on('lobby', (lobby) => {
    if (room.isHost) return;
    o.lobby = { ...o.lobby, ...lobby };
    if (app.screen === 'online') renderLobby();
  });
  room.on('hello', () => {
    if (room.isHost) room.broadcastLobby(o.lobby);
  });
  room.on('start', (payload) => {
    if (app.screen === 'play') return;
    startOnlineMatch(payload?.lobby || o.lobby, payload?.seed);
  });
  room.on('st', (payload) => {
    if (app.session && app.session.isOnline) app.session.applyNetState(payload);
  });
  room.on('hit', (payload) => {
    if (app.session && app.session.isOnline && payload && payload.to === o.myId) {
      app.session.applyOnlineDamage(payload.dmg || 10, { id: payload.from, kind: 'remote', name: nameOf(payload.from) });
    }
  });
  room.on('kill', (payload) => {
    if (!payload || !app.session || !app.session.isOnline) return;
    const s = app.session;
    if (payload.killer === o.myId) {
      s.addKill();
    } else {
      const r = s.remotes.get(payload.killer);
      if (r) r.kills = (r.kills || 0) + 1;
    }
    if (o.match && o.match.mode === 'duel' && !o.match.finished) {
      const st = s.getStandings();
      if (st[0] && st[0].kills >= (o.lobby.killGoal || 8)) finishOnlineDuel();
    }
  });
  room.on('fin', (payload) => {
    if (!payload || !o.match) return;
    o.match.finishedPeers[payload.id] = payload.time;
    const r = app.session?.remotes.get(payload.id);
    if (r) {
      r.finished = true;
      r.finishTime = payload.time;
    }
    if (Object.keys(o.match.finishedPeers).length >= o.match.playersCount) showOnlineResults();
  });
  room.on('status', (st) => {
    if (st === 'reconnecting' && app.screen === 'online') {
      const el = $('lobby-hint');
      if (el) el.textContent = 'Reconectando…';
    }
  });
}

function nameOf(id) {
  const p = app.online.players.find((x) => x.id === id);
  return p ? p.name : 'RIVAL';
}

async function leaveRoom(goHome = true) {
  if (app.online.raceTimer) {
    clearTimeout(app.online.raceTimer);
    app.online.raceTimer = null;
  }
  const room = app.online.room;
  app.online.room = null;
  app.online.match = null;
  app.online.players = [];
  if (room) {
    try {
      await room.send('bye', { id: app.online.myId });
    } catch {
      /* ignorar */
    }
    try {
      await room.leave();
    } catch {
      /* ignorar */
    }
  }
  if (goHome) {
    $('online-lobby').classList.add('hidden');
    $('online-home').classList.remove('hidden');
    renderOnlineHome();
  }
}

function renderLobby() {
  const o = app.online;
  const room = o.room;
  if (!room) return;
  $('lobby-code').textContent = o.code;
  $('lobby-link').value = directLink(o.code, location.origin + location.pathname);
  $('lobby-count').textContent = `${o.players.length}/${MAX_PILOTS}`;
  const isHost = room.isHost;
  $('lobby-hint').textContent = isHost
    ? 'Comparte el código o el enlace. Tú decides el modo y cuándo empezar.'
    : 'Estás dentro. El anfitrión elige modo y zona; espera a que empiece.';
  const list = $('lobby-players');
  list.innerHTML = '';
  for (const p of o.players) {
    const li = document.createElement('li');
    if (p.id === o.myId) li.className = 'me';
    const isFirst = p.id === room.hostId;
    li.innerHTML = `<span class="swatch"></span><span>${escapeHtml(p.name || 'PILOTO')}</span>
      ${p.id === o.myId ? '<span class="me-badge">TÚ</span>' : ''}
      ${isFirst ? '<span class="host-badge">ANFITRIÓN</span>' : ''}
      <span class="plane-name">${escapeHtml(getAircraft(p.plane || 'halcon').name)}</span>`;
    list.appendChild(li);
  }
  const lobby = o.lobby;
  const modeItems = [{ v: 'duel', l: 'Duelo' }, { v: 'race', l: 'Carrera' }];
  chipItems($('lobby-mode'), modeItems, lobby.mode, () => {});
  const maps = lobby.mode === 'race' ? raceMaps() : duelMaps();
  chipItems($('lobby-maps'), maps.map((k) => ({ v: k, l: WORLD_META[k].name })), lobby.mapKey, () => {});
  chipItems($('lobby-goal'), [{ v: 5, l: '5' }, { v: 8, l: '8' }, { v: 12, l: '12' }], lobby.killGoal || 8, () => {});
  chipItems($('lobby-gates'), [{ v: 6, l: '6' }, { v: 8, l: '8' }, { v: 10, l: '10' }], lobby.gates || 8, () => {});
  $('lobby-goal-block').classList.toggle('hidden', lobby.mode !== 'duel');
  $('lobby-gates-block').classList.toggle('hidden', lobby.mode !== 'race');
  $('lobby-settings').classList.toggle('disabled', !isHost);
  const startBtn = $('lobby-start');
  startBtn.classList.toggle('hidden', !isHost);
  $('lobby-status').innerHTML = isHost
    ? `<b>${o.players.length}</b> piloto${o.players.length === 1 ? '' : 's'} en la sala · modo <b>${lobby.mode === 'race' ? 'carrera' : 'duelo'}</b> en <b>${escapeHtml(WORLD_META[lobby.mapKey]?.name || lobby.mapKey)}</b>.`
    : 'Esperando a que el anfitrión empiece la partida…';
  if (app.screen === 'online') {
    ensureShowcase(lobby.mapKey, o.plane);
  }
}

function onLobbySettingClick(e) {
  const chip = e.target.closest('.chip');
  const o = app.online;
  if (!chip || !o.room || !o.room.isHost) return;
  const block = chip.closest('.opt-block');
  if (!block) return;
  const val = chip.dataset.v;
  if (block.id === 'lobby-mode' || block.querySelector('#lobby-mode')) o.lobby.mode = val;
  else if (block.querySelector('#lobby-maps')) o.lobby.mapKey = val;
  else if (block.querySelector('#lobby-goal')) o.lobby.killGoal = Number(val);
  else if (block.querySelector('#lobby-gates')) o.lobby.gates = Number(val);
  const maps = o.lobby.mode === 'race' ? raceMaps() : duelMaps();
  if (!maps.includes(o.lobby.mapKey)) o.lobby.mapKey = 'japon';
  app.audio.uiClick();
  o.room.broadcastLobby(o.lobby);
  renderLobby();
}

function hostStartOnline() {
  const o = app.online;
  if (!o.room || !o.room.isHost) return;
  const seed = courseSeed(o.code, 'race');
  o.room.broadcastStart({ lobby: o.lobby, seed });
  startOnlineMatch(o.lobby, seed);
}

function startOnlineMatch(lobby, seed) {
  const o = app.online;
  if (app.screen === 'play' || !o.room) return;
  const isRace = lobby.mode === 'race';
  const players = o.room.players.map((p) => ({ id: p.id, name: p.name || 'PILOTO', plane: p.plane || 'halcon' }));
  if (!players.find((p) => p.id === o.myId)) players.push({ id: o.myId, name: o.name || callsign(), plane: getSettings().plane });
  const mapKey = lobby.mapKey || 'japon';
  const config = {
    mode: isRace ? 'online-race' : 'online-duel',
    missionName: isRace ? 'Carrera online' : 'Duelo online',
    mapKey,
    planeId: getSettings().plane,
    seed: isRace ? seed || courseSeed(o.code, 'race') : seedFromCode(o.code, 'duel'),
    gates: isRace ? lobby.gates || 8 : 0,
    laps: isRace ? 1 : 0,
    racers: 0,
    killGoal: isRace ? Infinity : lobby.killGoal || 8,
    timeLimit: isRace ? 0 : lobby.timeLimit || 240,
    online: { myId: o.myId, players },
    start: isRace ? 'course' : 'carrier',
  };
  o.match = { mode: lobby.mode, killGoal: lobby.killGoal || 8, timeLimit: lobby.timeLimit || 240, finished: false, finishedPeers: {}, playersCount: players.length };
  if (o.raceTimer) {
    clearTimeout(o.raceTimer);
    o.raceTimer = null;
  }
  startGame(config, { kind: 'online', lobby: { ...lobby } });
}

function finishOnlineDuel() {
  const o = app.online;
  if (!o.match || o.match.finished) return;
  o.match.finished = true;
  if (app.session) app.session.phase = 'done';
  app.input.setEnabled(false);
  app.input.exitLock();
  showOnlineResults();
}

function handleOnlineFinish(payload) {
  const o = app.online;
  if (!o.match) return;
  if (payload.mode === 'race') {
    o.match.finishedPeers[o.myId] = payload.time;
    if (o.room) o.room.send('fin', { id: o.myId, time: payload.time });
    if (Object.keys(o.match.finishedPeers).length >= o.match.playersCount) {
      showOnlineResults();
    } else {
      o.raceTimer = setTimeout(() => {
        o.raceTimer = null;
        showOnlineResults();
      }, 9000);
      app.session.notice('META · ESPERANDO A LOS DEMÁS…', 4, 'good');
    }
  }
}

function showOnlineResults() {
  const o = app.online;
  if (!o.match || o.match.resultsShown || !app.session) return;
  o.match.resultsShown = true;
  if (o.raceTimer) {
    clearTimeout(o.raceTimer);
    o.raceTimer = null;
  }
  if (o.lobby.mode === 'duel' && !o.match.finished) {
    o.match.finished = true;
    app.session.phase = 'done';
  }
  app.input.setEnabled(false);
  app.input.exitLock();
  const s = app.session;
  let rows = s.getStandings();
  const isRace = o.match.mode === 'race';
  if (isRace) rows = rankRacers(rows);
  else rows = rankDuelists(rows);
  const me = rows.findIndex((r) => r.me);
  const win = me === 0;
  const table = [rows.map((r) => ({
    name: r.me ? 'TÚ' : r.name,
    value: isRace ? (r.finished && r.time != null ? formatTime(r.time) : `P${r.gate}`) : `${r.kills} bajas`,
    extra: isRace ? '' : `${r.deaths} muertes`,
    me: r.me,
  }))];
  showResults({
    kicker: isRace ? 'CARRERA ONLINE' : 'DUELO ONLINE',
    title: win ? '¡GANAS TÚ!' : `${me + 1}º PUESTO`,
    sub: isRace ? 'Circuito compartido por código de sala.' : `Primero en llegar a ${o.match.killGoal} derribos.`,
    stats: [
      { label: 'Posición', value: `${me + 1}º` },
      { label: 'Bajas', value: s.player.kills },
      { label: 'Muertes', value: s.player.deaths },
      { label: 'Pilotos', value: rows.length },
    ],
    table,
    tableHead: isRace ? ['#', 'Piloto', 'Tiempo'] : ['#', 'Piloto', 'Bajas', 'Muertes'],
    win,
    next: false,
    retry: false,
    exitLabel: 'SALIR DE LA SALA',
    online: true,
  });
}

// ---------- Juego ----------
/** Aplica la calidad gráfica al vuelo: reconstruye mundo y render sin tocar la partida. */
function applyQualityLive() {
  const s = app.session;
  if (!s || !app.config) return false;
  const q = qualityParams(activeTier());
  const world = getWorld(s.world.key, q);
  s.setWorld(world);
  app.renderer.setWorld(world, q);
  app.renderer.setSize(window.innerWidth, window.innerHeight);
  app.fps.degrade = 0;
  app.fps.acc = 0;
  app.fps.n = 0;
  app.fps.t = 0;
  s.notice(`CALIDAD: ${activeTier().toUpperCase()}`, 1.8);
  return true;
}

function setFade(on) {
  const el = $('fade');
  if (!el) return Promise.resolve();
  if (on) {
    el.classList.add('on');
    return new Promise((r) => setTimeout(r, 130));
  }
  el.classList.remove('on');
  return new Promise((r) => setTimeout(r, 300));
}

/** Cortina rápida: monta la partida (mundo, shaders, sesión) y la descubre ya rodando, sin tirones. */
function startGame(config, meta) {
  if (app._starting) return;
  app._starting = true;
  Promise.resolve(readyWorld(config.mapKey)).then(() => setFade(true)).then(() => {
    try {
      buildGame(config, meta);
      try {
        // precompila materiales y sube texturas con la cortina puesta
        app.renderer.renderer.compile(app.session.world.scene, app.renderer.camera);
        app.renderer.render(0.016);
      } catch {
        /* sin precompilado: el primer fotograma lo hace igual */
      }
    } finally {
      app._starting = false;
      setFade(false);
    }
  }).catch((err) => {
    console.error('No se pudo iniciar la partida', err);
    app._starting = false;
    const el = $('fade');
    if (el) el.classList.remove('on');
  });
}

function buildGame(config, meta) {
  stopShowcase();
  closeOverlays();
  app.optionsBack = null;
  if (app.session) {
    app.session.dispose();
    app.session = null;
  }
  const q = qualityParams(activeTier());
  const world = getWorld(config.mapKey, q);
  app.renderer.setWorld(world, q);
  app.renderer.setSize(window.innerWidth, window.innerHeight);
  app.config = config;
  app.meta = meta || {};
  app.resultsOpen = false;
  app.paused = false;
  app.showcases = null;
  app.session = new Session({
    world,
    view: app.renderer,
    input: app.input,
    audio: app.audio,
    settings: getSettings(),
    config,
    onEvent: onSessionEvent,
  });
  showScreen('play');
  $('touch').classList.toggle('hidden', !isTouch);
  app.input.setEnabled(true);
  app.input.sensitivity = getSettings().sensitivity;
  app.input.invertY = getSettings().invertY;
  if (!isTouch) {
    app.input.requestLock();
    document.body.classList.add('playing');
  }
  app.audio.resume();
  app.audio.startEngine();
  app.fps.degrade = 0;
  app.fps.acc = 0;
  app.fps.n = 0;
  app.fps.t = 0;
}

function onSessionEvent(type, payload) {
  const o = app.online;
  switch (type) {
    case 'finish': {
      if (app.session && app.session.isOnline && o.match) handleOnlineFinish(payload);
      else handleLocalFinish(payload);
      break;
    }
    case 'online-hit': {
      if (o.room) o.room.send('hit', { to: payload.targetId, from: o.myId, dmg: Math.round(payload.dmg) });
      break;
    }
    case 'kill': {
      if (o.match && app.session && app.session.isOnline && payload.victim === 'me') {
        if (o.room) o.room.send('kill', { killer: payload.killer, victim: o.myId, killerName: payload.killerName || 'RIVAL' });
      }
      break;
    }
    case 'pause-request': {
      if (app.screen === 'play' && !app.paused) pauseGame();
      break;
    }
    case 'view': {
      setSettings({ _view: payload });
      break;
    }
    default:
      break;
  }
}

function handleLocalFinish(payload) {
  const { config: cfg, meta, session: s } = app;
  const p = s.player;
  const win = !!payload.win;
  let kicker = 'RESULTADO';
  let title = win ? '¡MISIÓN CUMPLIDA!' : 'MISIÓN FALLIDA';
  let sub = '';
  const stats = [];
  let table = null;
  let tableHead = null;
  let next = false;
  let retry = true;
  const isRace = cfg.mode === 'race';
  if (isRace) {
    const trackId = cfg.trackId || meta.track?.id || (meta.mission ? meta.mission.map : 'japon');
    kicker = 'CARRERA TERMINADA';
    title = win ? '¡VICTORIA!' : `${payload.position}º PUESTO`;
    sub = `${meta.mission ? meta.mission.name : cfg.missionName.replace('Carrera · ', '')}${payload.penalty ? ` · penalización +${payload.penalty.toFixed(0)} s` : ''}.`;
    stats.push({ label: 'Tiempo', value: formatTime(payload.time) }, { label: 'Posición', value: `${payload.position}º` }, { label: 'Caídas', value: p.deaths }, { label: 'Caza', value: p.jetDef.name });
    const rows = [{ name: 'TÚ', finished: true, time: payload.time, me: true }];
    for (const b of s.bots) if (b.team === 'racer') rows.push({ name: b.name, finished: b.finished, time: b.finishTime, me: false });
    rows.sort((a, b) => {
      if (a.finished && b.finished) return a.time - b.time;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return 0;
    });
    table = [rows.map((r) => ({ name: r.name, value: r.finished ? formatTime(r.time) : 'Sin terminar', extra: '', me: r.me }))];
    tableHead = ['#', 'Piloto', 'Tiempo'];
    if (win) saveRecord(trackId, payload.time);
    if (meta.kind === 'campaign' && win) {
      completeMission(meta.mission.id, 1);
      next = meta.index < CAMPAIGN.length - 1;
    }
    retry = true;
  } else {
    kicker = meta.kind === 'campaign' ? `MISIÓN ${ROMAN[meta.index]} · ${meta.mission.name}` : 'DUELO RÁPIDO';
    const lastMission = meta.kind === 'campaign' && meta.index === CAMPAIGN.length - 1;
    title = win ? '¡MISIÓN CUMPLIDA!' : 'MISIÓN FALLIDA';
    sub = win
      ? meta.kind === 'campaign'
        ? lastMission
          ? 'Campaña completada. El cielo es tuyo, piloto.'
          : 'Siguiente misión desbloqueada. El cielo es tuyo, piloto.'
        : 'Buen vuelo. ¿Otra ronda?'
      : 'Se acabó el tiempo. Prueba otra vez, que ya casi lo tienes.';
    stats.push({ label: 'Derribos', value: p.kills }, { label: 'Muertes', value: p.deaths }, { label: 'Tiempo', value: formatTime(payload.time) }, { label: 'Caza', value: p.jetDef.name });
    if (meta.kind === 'campaign') {
      if (win) {
        completeMission(meta.mission.id, p.kills);
        next = meta.index < CAMPAIGN.length - 1;
      }
    }
  }
  showResults({ kicker, title, sub, stats, table, tableHead, win, next, retry, exitLabel: 'MENÚ', online: false });
}

function showResults({ kicker, title, sub, stats, table, tableHead, win, next, retry, exitLabel, online }) {
  app.resultsOpen = true;
  app.lastResults = { next, retry, online };
  $('res-kicker').textContent = kicker;
  $('res-title').textContent = title;
  $('res-title').style.color = win ? '#6dffa6' : '#ff9c90';
  $('res-sub').textContent = sub;
  $('res-stats').innerHTML = stats.map((st) => `<div class="res-stat"><span>${escapeHtml(st.label)}</span><b>${escapeHtml(String(st.value))}</b></div>`).join('');
  const tbl = $('res-table');
  if (table && table[0]) {
    tbl.classList.remove('hidden');
    const rows = table[0];
    const head = tableHead || ['#', 'Piloto', 'Resultado'];
    let html = `<div class="res-row head">${head.map((h) => `<span>${escapeHtml(h)}</span>`).join('')}</div>`;
    rows.forEach((r, i) => {
      const cls = 'res-row' + (r.me ? ' me' : '');
      if (head.length === 3) html += `<div class="${cls}"><span class="pos">${i + 1}</span><span>${escapeHtml(r.name)}</span><span>${escapeHtml(r.value)}</span></div>`;
      else if (head.length === 4) html += `<div class="${cls}"><span class="pos">${i + 1}</span><span>${escapeHtml(r.name)}</span><span>${escapeHtml(r.value)}</span><span>${escapeHtml(r.extra || '')}</span></div>`;
      else html += `<div class="${cls}"><span class="pos">${i + 1}</span><span>${escapeHtml(r.name)}</span><span>${escapeHtml(r.value)}</span></div>`;
    });
    tbl.innerHTML = html;
  } else {
    tbl.classList.add('hidden');
    tbl.innerHTML = '';
  }
  $('res-next').classList.toggle('hidden', !next);
  $('res-retry').classList.toggle('hidden', retry === false);
  $('res-exit').textContent = exitLabel || 'MENÚ';
  $('results-overlay').classList.remove('hidden');
  app.input.setEnabled(false);
  app.input.exitLock();
  app.audio.stopEngine();
  if (app.screen === 'play' && app.session) drawHudOnce();
}

function closeOverlays() {
  $('pause-overlay').classList.add('hidden');
  $('results-overlay').classList.add('hidden');
  app.resultsOpen = false;
  app.paused = false;
}

function pauseGame() {
  if (app.screen !== 'play' || app.paused || app.resultsOpen) return;
  app.paused = true;
  app.input.setEnabled(false);
  app.audio.stopEngine();
  $('pause-sub').textContent = app.config?.missionName ? `${app.config.missionName} · el combate sigue ahí fuera.` : 'El combate sigue ahí fuera.';
  $('pause-overlay').classList.remove('hidden');
}

function resumeGame() {
  if (app.screen !== 'play') return;
  app.paused = false;
  app.input.setEnabled(true);
  $('pause-overlay').classList.add('hidden');
  if (!isTouch) app.input.requestLock();
  app.audio.resume();
  app.audio.startEngine();
}

function restartGame() {
  if (!app.config) return;
  startGame({ ...app.config, seed: app.config.mode === 'race' || app.config.mode === 'online-race' ? app.config.seed : Math.floor(Math.random() * 1e9) }, app.meta);
}

async function exitToMenu() {
  closeOverlays();
  app.input.setEnabled(false);
  app.audio.stopEngine();
  if (app.session) {
    app.session.dispose();
    app.session = null;
  }
  const wasOnline = !!(app.meta && app.meta.kind === 'online') || app.screen === 'play' && app.online.match;
  app.online.match = null;
  if (wasOnline && app.online.room) await leaveRoom(true);
  app.config = null;
  app.meta = null;
  app.resultsOpen = false;
  showScreen('menu');
  refreshMenuFoot();
  app.audio.resume();
}

function toggleSound() {
  const s = getSettings();
  const next = !s.sound;
  setSettings({ sound: next });
  app.audio.setEnabled(next);
  if (next && app.screen === 'play' && !app.paused) app.audio.startEngine();
  if (app.session) app.session.notice(next ? 'SONIDO ACTIVADO' : 'SONIDO SILENCIADO', 1.4);
}

// ---------- Bucle ----------
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  app.renderer.setSize(w, h);
  const hud = $('hud');
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  hud.width = Math.round(w * dpr);
  hud.height = Math.round(h * dpr);
  app.hudCtx = hud.getContext('2d');
  app.hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawHudOnce() {
  const ctx = app.hudCtx;
  if (!ctx || !app.session) return;
  drawHud(ctx, window.innerWidth, window.innerHeight, app.session, app.renderer.camera);
}

function checkFps(dt) {
  if (getSettings().quality !== 'auto') return;
  const f = app.fps;
  f.acc += dt;
  f.n++;
  f.t += dt;
  if (f.t >= 2.5) {
    const fps = f.n / f.acc;
    f.acc = 0;
    f.n = 0;
    f.t = 0;
    if (fps < 25 && f.degrade < 2) {
      f.degrade++;
      app.renderer.degrade(f.degrade);
    }
  }
}

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;

  if (app.screen === 'play' && app.session) {
    if (!app.paused) {
      if (!app.resultsOpen) {
        if (app.input.consume('pause')) pauseGame();
        if (app.input.consume('sound')) toggleSound();
      }
      app.session.update(dt);
      const o = app.online;
      if (o.match && o.room && app.session.isOnline && !app.paused) {
        o.netAcc += dt;
        if (o.netAcc >= 0.1) {
          o.netAcc = 0;
          o.room.sendState(app.session.getNetState());
        }
        if (o.match.mode === 'duel' && !o.match.finished && app.session.elapsed > o.match.timeLimit) finishOnlineDuel();
      }
      if (!app.resultsOpen) drawHudOnce();
      checkFps(dt);
    }
  } else {
    if (app.screen === 'menu' && app.showcase) app.showcase.update(dt);
    if (app.screen === 'online' && app.online.room && app.online.room.isHost) {
      app.online.lobbyAcc += dt;
      if (app.online.lobbyAcc > 1.6) {
        app.online.lobbyAcc = 0;
        app.online.room.broadcastLobby(app.online.lobby);
      }
    }
  }
  if (app.screen === 'play' || app.screen === 'menu') app.renderer.render(dt);
}

// ---------- Controles táctiles ----------
function setupTouch() {
  const stick = $('stick');
  const knob = $('stick-knob');
  let pid = null;
  let cx = 0;
  let cy = 0;
  const R = 52;
  const start = (e) => {
    if (pid !== null) return;
    pid = e.pointerId;
    const r = stick.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    stick.setPointerCapture?.(e.pointerId);
    move(e);
    e.preventDefault();
  };
  const move = (e) => {
    if (e.pointerId !== pid) return;
    let dx = (e.clientX - cx) / R;
    let dy = (e.clientY - cy) / R;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    app.input.touchStick.x = dx;
    app.input.touchStick.y = dy;
    app.input.touchStick.active = true;
    knob.style.transform = `translate(${dx * R * 0.82}px, ${dy * R * 0.82}px)`;
    e.preventDefault();
  };
  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    app.input.touchStick.x = 0;
    app.input.touchStick.y = 0;
    app.input.touchStick.active = false;
    knob.style.transform = 'translate(0px, 0px)';
  };
  stick.addEventListener('pointerdown', start);
  stick.addEventListener('pointermove', move);
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);
  stick.addEventListener('pointerleave', end);

  const hold = (id, on, off) => {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.classList.add('down');
      on();
    });
    const up = (e) => {
      e.preventDefault();
      el.classList.remove('down');
      if (off) off();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  };
  hold('t-fire', () => { app.input.touchFire = true; }, () => { app.input.touchFire = false; });
  hold('t-ab', () => { app.input.touchAb = true; }, () => { app.input.touchAb = false; });
  hold('t-missile', () => app.input.press('missile'));
  hold('t-flare', () => app.input.press('flare'));
  hold('t-view', () => app.input.press('view'));
}

// ---------- Eventos de UI ----------
function bindUI() {
  document.querySelectorAll('[data-go]').forEach((el) => {
    el.addEventListener('click', async () => {
      app.audio.resume();
      app.audio.uiClick();
      const go = el.dataset.go;
      if (go === 'menu' && app.optionsBack === 'pause' && app.session && app.config) {
        // Volver de Opciones a la pausa de la partida en curso
        app.optionsBack = null;
        showScreen('play');
        $('pause-overlay').classList.remove('hidden');
        return;
      }
      if (go === 'options' && app.screen !== 'play' && app.screen !== 'options') app.optionsBack = null;
      if (go === 'menu') {
        if (app.online.room && app.screen === 'online') await leaveRoom(true);
        showScreen('menu');
        refreshMenuFoot();
        return;
      }
      if (go === 'online') {
        if (app.online.room) {
          $('online-home').classList.add('hidden');
          $('online-lobby').classList.remove('hidden');
          showScreen('online');
          renderLobby();
        } else {
          showScreen('online');
          renderOnlineHome();
        }
        return;
      }
      showScreen(go);
      if (go === 'campaign') renderCampaign();
      if (go === 'quick') renderQuick();
      if (go === 'races') renderRaces();
      if (go === 'hangar') renderHangar();
      if (go === 'options') renderOptions();
    });
  });

  // Campaña: nada más que enlazar (los botones se generan)

  // Duelo rápido
  $('quick-plane-prev').addEventListener('click', () => { app.ui.quick.plane = nextAircraftId(app.ui.quick.plane, -1); renderQuick(); ensureShowcase(mapKeyForScreen('quick'), app.ui.quick.plane); });
  $('quick-plane-next').addEventListener('click', () => { app.ui.quick.plane = nextAircraftId(app.ui.quick.plane, 1); renderQuick(); ensureShowcase(mapKeyForScreen('quick'), app.ui.quick.plane); });
  $('quick-start').addEventListener('click', () => {
    const u = app.ui.quick;
    startGame(quickConfig({ mapKey: u.map, skill: u.skill, enemies: u.enemies, planeId: u.plane }), { kind: 'quick' });
  });

  // Carreras
  $('race-plane-prev').addEventListener('click', () => { app.ui.race.plane = nextAircraftId(app.ui.race.plane, -1); renderRaces(); ensureShowcase(mapKeyForScreen('races'), app.ui.race.plane); });
  $('race-plane-next').addEventListener('click', () => { app.ui.race.plane = nextAircraftId(app.ui.race.plane, 1); renderRaces(); ensureShowcase(mapKeyForScreen('races'), app.ui.race.plane); });
  $('race-start').addEventListener('click', () => {
    const u = app.ui.race;
    const track = TRACKS.find((t) => t.id === u.track) || TRACKS[0];
    startGame(raceConfig({ track, skill: u.skill, racers: u.racers, planeId: u.plane }), { kind: 'race', track });
  });

  // Hangar
  $('hangar-select').addEventListener('click', () => {
    setSettings({ plane: app.ui.hangar.id });
    app.audio.lockOn();
    renderHangar();
    refreshMenuFoot();
  });

  // Opciones
  $('opt-callsign').addEventListener('change', (e) => setSettings({ callsign: e.target.value.trim().slice(0, 14).toUpperCase() }));
  $('opt-sound').addEventListener('click', () => {
    const s = getSettings();
    setSettings({ sound: !s.sound });
    app.audio.setEnabled(!s.sound);
    app.audio.resume();
    renderOptions();
  });
  $('opt-sens').addEventListener('input', (e) => {
    setSettings({ sensitivity: Number(e.target.value) });
    $('opt-sens-val').textContent = Number(e.target.value).toFixed(1);
  });
  $('opt-invert').addEventListener('click', () => {
    const s = getSettings();
    setSettings({ invertY: !s.invertY });
    renderOptions();
  });

  // Online
  $('online-mode').addEventListener('click', () => {});
  $('online-msg').textContent = '';
  $('online-create').addEventListener('click', createRoom);
  $('online-join').addEventListener('click', () => joinRoom($('online-code').value));
  $('online-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom($('online-code').value); });
  $('online-code').addEventListener('input', (e) => { e.target.value = normalizeCode(e.target.value); });
  $('online-plane-prev').addEventListener('click', () => { app.ui.online.plane = nextAircraftId(app.ui.online.plane, -1); setSettings({ plane: app.ui.online.plane }); renderOnlineHome(); ensureShowcase(mapKeyForScreen('online'), app.ui.online.plane); });
  $('online-plane-next').addEventListener('click', () => { app.ui.online.plane = nextAircraftId(app.ui.online.plane, 1); setSettings({ plane: app.ui.online.plane }); renderOnlineHome(); ensureShowcase(mapKeyForScreen('online'), app.ui.online.plane); });
  $('lobby-copy').addEventListener('click', async () => {
    const link = $('lobby-link').value;
    try {
      await navigator.clipboard.writeText(link);
      $('lobby-hint').textContent = 'Enlace copiado. Pásalo por el chat de clase 😄';
    } catch {
      $('lobby-link').select();
      $('lobby-hint').textContent = 'Copia el enlace a mano (mantén pulsado sobre el texto).';
    }
  });
  $('lobby-settings').addEventListener('click', onLobbySettingClick);
  $('lobby-start').addEventListener('click', hostStartOnline);
  $('lobby-leave').addEventListener('click', async () => {
    await leaveRoom(true);
  });

  // Pausa
  $('btn-pause').addEventListener('click', () => pauseGame());
  $('pause-resume').addEventListener('click', resumeGame);
  $('pause-restart').addEventListener('click', restartGame);
  $('pause-exit').addEventListener('click', exitToMenu);
  $('pause-options').addEventListener('click', () => {
    if (app.screen !== 'play' || !app.session) return;
    app.optionsBack = 'pause';
    $('pause-overlay').classList.add('hidden');
    showScreen('options');
    renderOptions();
  });

  // Resultados
  $('res-next').addEventListener('click', () => {
    const r = app.lastResults;
    if (r && r.next && app.meta && app.meta.mission) {
      startCampaign(app.meta.index + 1);
    }
  });
  $('res-retry').addEventListener('click', () => {
    if (app.online.match) return;
    restartGame();
  });
  $('res-exit').addEventListener('click', exitToMenu);

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  window.addEventListener('blur', () => {
    if (app.screen === 'play' && !app.paused && !app.resultsOpen) pauseGame();
  });
}

// ---------- Arranque ----------
export async function init() {
  isTouch = window.matchMedia('(pointer: coarse)').matches || (('ontouchstart' in window) && navigator.maxTouchPoints > 0);
  setLoading(6, 'Calentando motores…');
  await nextFrame();

  const canvas = $('game');
  try {
    app.renderer = new ViewRenderer(canvas);
  } catch (e) {
    $('load-tip').textContent = 'Tu navegador no puede abrir WebGL 2. Prueba con Chrome, Edge, Firefox o Safari actualizados.';
    return;
  }
  app.autoTier = app.renderer.software ? 'baja' : detectTier();
  app.input = new Input(canvas);
  app.input.onPauseRequest = () => {
    if (app.screen === 'play' && !app.paused && !app.resultsOpen) pauseGame();
  };
  app.audio = new GameAudio();
  app.audio.setEnabled(getSettings().sound);
  resize();
  $('hud').classList.add('hidden');
  $('load-tip').textContent = 'Pintando el cielo…';
  setLoading(14, 'Pintando el cielo…');
  await nextFrame();
  try {
    setupTouch();
    bindUI();
  } catch (e) {
    console.error('[ui]', e);
  }
  $('load-tip').textContent = 'Llamando a la tripulación…';
  setLoading(26, 'Llamando a la tripulación…');
  await nextFrame();
  try {
    await document.fonts.ready;
  } catch {
    /* sin fuentes personalizadas */
  }
  $('load-tip').textContent = 'Preparando la cubierta del portaviones…';
  setLoading(42, 'Preparando la cubierta del portaviones…');
  await nextFrame();
  try { await preloadWorlds(); } catch { /* sin heightmap: terreno plano */ }
  // Escena de fondo del menú
  try {
    ensureShowcase('japon', getSettings().plane);
  } catch (e) {
    console.error('[showcase]', e);
  }
  setLoading(78, 'Montando la cabina…');
  await nextFrame();
  app.ui.quick.plane = getSettings().plane;
  app.ui.race.plane = getSettings().plane;
  app.ui.hangar.id = getSettings().plane;
  app.ui.online.plane = getSettings().plane;
  app.input.sensitivity = getSettings().sensitivity;
  app.input.invertY = getSettings().invertY;
  setLoading(100, 'Listo para despegar');
  $('load-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  await nextFrame();
  app.ready = true;
  window.__machone = app; // utilidad de depuración y pruebas
  $('app').classList.remove('hidden');
  showScreen('menu');
  refreshMenuFoot();
  last = performance.now();
  requestAnimationFrame(frame);
  setTimeout(() => {
    const l = $('loading');
    if (l) {
      l.classList.add('fade');
      setTimeout(() => l.classList.add('hidden'), 600);
    }
  }, 420);

  // Enlace directo a una sala: ?sala=CODIGO
  const params = new URLSearchParams(location.search);
  const code = normalizeCode(params.get('sala'));
  if (code && hasOnlineConfig) {
    showScreen('online');
    renderOnlineHome();
    $('online-code').value = code;
    setTimeout(() => joinRoom(code), 500);
  }
}
