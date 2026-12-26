// MachOne — máquina de estados de la aplicación, pantallas, bucle de juego y online.
import { ViewRenderer } from './game/renderer.js';
import { Session } from './game/session.js';
import { Showcase } from './game/showcase.js';
import { Input } from './core/input.js';
import { GameAudio } from './audio/audio.js';
import { getWorld, getWorldAsync, qualityParams, WORLD_META, getHarpiaBytes } from './world/index.js';
import { AIRCRAFT, getAircraft, nextAircraftId } from './game/aircraft.js';
import { CAMPAIGN, missionConfig, quickConfig, raceConfig, TRACKS, QUICK_MAPS, SKILLS, TYPE_LABEL } from './game/missions.js';
import { parseVisorCircuit, customRaceConfig } from './game/visor-circuit.js';
import { getSettings, setSettings, completeMission, saveRecord, isUnlocked } from './core/storage.js';
import { formatTime, escapeHtml, ROMAN } from './core/format.js';
import { drawHud } from './ui/hud.js';
import { hasOnlineConfig } from './net/room.js';
import { makePlayerId } from './net/client.js';
import { normalizeCode } from './net/protocol.js';
import { clamp } from './core/rng.js';
import { createOnlineUI } from './online-ui.js';
import { setupTouch } from './touch-ui.js';

const $ = (id) => document.getElementById(id);

const TIPS = [
  'El postquemador gasta más combustible cuanto más aguantas… pero corre que da gusto.',
  'Si suena el fijado, el misil va solo. Tú solo pulsa MISIL.',
  'Las bengalas engañan a misiles enemigos. Suéltalas cuando oigas el aviso.',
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
  fps: { acc: 0, n: 0, t: 0, degrade: 0, cool: 0, dispT: 0, dispN: 0, inst: 0 },
  builtinCircuits: [],
  builtinLoaded: false,
  ui: {
    quick: { map: 'japon', skill: 0.55, enemies: 3, plane: 'halcon' },
    race: { track: 'japon', skill: 0.55, racers: 3, plane: 'halcon', custom: null, customMsg: '', customError: false },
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

const onlineUI = createOnlineUI({ app, $, chipItems, ensureShowcase, startGame, showResults, callsign });
const {
  duelMaps, raceMaps, renderOnlineHome, createRoom, joinRoom, connectRoom, wireRoom, leaveRoom,
  renderLobby, onLobbySettingClick, hostStartOnline, startOnlineMatch, finishOnlineDuel,
  handleOnlineFinish, showOnlineResults,
} = onlineUI;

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
  syncFpsHud();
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
    try {
      await getWorldAsync('harpia', qualityParams(activeTier()));
      app.harpiaBytes = getHarpiaBytes();
    } catch { /* sin heightmap: terreno plano */ }
  }
  // Descarga el escenario pedido (Japon ya va en el paquete inicial) antes de montar la partida.
  try {
    await getWorldAsync(mapKey, qualityParams(activeTier()));
  } catch { /* se usará el que haya en caché */ }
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
  renderCustomCircuits();
}

// ---------- Circuitos propios (JSON del visor) ----------
function circuitUrl(file) {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  return `${base}circuitos/${file}`;
}

async function loadBuiltinCircuits() {
  if (app.builtinLoaded) return;
  app.builtinLoaded = true;
  try {
    const res = await fetch(circuitUrl('index.json'));
    if (!res.ok) throw new Error('index');
    const idx = await res.json();
    const list = [];
    for (const it of idx.circuitos || []) {
      try {
        const r = await fetch(circuitUrl(it.file));
        if (!r.ok) continue;
        const parsed = parseVisorCircuit(await r.text());
        if (parsed.ok) {
          list.push({ ...parsed.circuit, name: it.name || parsed.circuit.name, id: `repo:${it.file}:${parsed.circuit.id}`, sourceName: it.file });
        }
      } catch {
        /* circuito del repo ilegible: se omite */
      }
    }
    app.builtinCircuits = list;
  } catch {
    app.builtinCircuits = [];
    app.builtinLoaded = false;
  }
  if (app.screen === 'races') renderCustomCircuits();
}

function renderCustomCircuits() {
  const u = app.ui.race;
  const list = $('race-custom-list');
  if (!list) return;
  chipItems(
    list,
    app.builtinCircuits.map((c) => ({ v: c.id, l: c.name, sub: `${WORLD_META[c.worldKey].name} · ${getAircraft(c.planeId).name}` })),
    u.custom ? u.custom.id : null,
    (id) => {
      const c = app.builtinCircuits.find((x) => x.id === id);
      if (!c) return;
      u.custom = u.custom && u.custom.id === id ? null : c;
      u.customMsg = '';
      u.customError = false;
      renderRaces();
    }
  );
  const desc = $('race-custom-desc');
  const btn = $('race-custom-start');
  if (u.custom) {
    desc.classList.remove('err');
    desc.textContent = `Elegido: ${u.custom.name} · ${WORLD_META[u.custom.worldKey].name} · ${getAircraft(u.custom.planeId).name} · ${u.custom.ringCount} anillos. Al jugar se usa el mundo y el avión del JSON.`;
    btn.disabled = false;
  } else if (u.customMsg) {
    desc.textContent = u.customMsg;
    desc.classList.toggle('err', !!u.customError);
    btn.disabled = true;
  } else {
    desc.classList.remove('err');
    desc.textContent = 'Carga un JSON exportado en /visor o elige un circuito del repositorio.';
    btn.disabled = true;
  }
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
    app.fps.cool = 0;
    renderOptions();
    if (app.session && app.config) applyQualityLive();
    else if (app.screen !== 'play') ensureShowcase(mapKeyForScreen(app.screen), planeForScreen(app.screen));
  });
  $('opt-sens').value = String(s.sensitivity);
  $('opt-sens-val').textContent = Number(s.sensitivity).toFixed(1);
  const inv = $('opt-invert');
  inv.textContent = s.invertY ? 'SÍ' : 'NO';
  inv.classList.toggle('off', !s.invertY);
  const fpsBtn = $('opt-fps');
  if (fpsBtn) {
    fpsBtn.textContent = s.showFps ? 'SÍ' : 'NO';
    fpsBtn.classList.toggle('off', !s.showFps);
  }
  const tsBtn = $('opt-touch-size');
  if (tsBtn) {
    tsBtn.textContent = s.controlsSize === 'grande' ? 'GRANDE' : 'NORMAL';
    tsBtn.classList.toggle('on', s.controlsSize === 'grande');
  }
}

function showTouchHelp() {
  const ov = $('touch-help-overlay');
  if (!ov) return;
  app.helpBackPaused = false;
  if (app.screen === 'play' && !app.paused && !app.resultsOpen) {
    app.paused = true;
    app.helpBackPaused = true;
    app.input.setEnabled(false);
    app.audio.stopEngine();
  }
  ov.classList.remove('hidden');
}

function closeTouchHelp() {
  const ov = $('touch-help-overlay');
  if (!ov) return;
  ov.classList.add('hidden');
  setSettings({ seenTouchHelp: true });
  if (app.helpBackPaused && app.screen === 'play' && !app.resultsOpen) {
    app.paused = false;
    app.input.setEnabled(true);
    app.audio.resume();
    app.audio.startEngine();
  }
  app.helpBackPaused = false;
}

function applyControlSize() {
  const t = $('touch');
  if (t) t.classList.toggle('touch-grande', getSettings().controlsSize === 'grande');
}

function syncFpsHud() {
  const el = $('fps');
  if (!el) return;
  const show = app.screen === 'play' && !!getSettings().showFps;
  el.classList.toggle('hidden', !show);
  if (show) {
    app.fps.dispT = 0;
    app.fps.dispN = 0;
    el.textContent = app.fps.inst ? `${Math.round(app.fps.inst)} FPS` : '— FPS';
  }
}

// ---------- Juego ----------
/** Aplica la calidad gráfica al vuelo: reconstruye mundo y render sin tocar la partida. */
function applyQualityLive() {
  const s = app.session;
  if (!s || !app.config) return false;
  const tier = activeTier();
  const q = qualityParams(tier);
  const apply = (world) => {
    if (app.session !== s) return;
    s.setWorld(world);
    if (s.effects) s.effects.lowFx = tier === 'baja';
    app.renderer.setWorld(world, q);
    app.renderer.setSize(window.innerWidth, window.innerHeight);
    app.fps.degrade = 0;
    app.fps.cool = 0;
    app.fps.acc = 0;
    app.fps.n = 0;
    app.fps.t = 0;
    s.notice(`CALIDAD: ${tier.toUpperCase()}`, 1.8);
  };
  try {
    apply(getWorld(s.world.key, q));
  } catch {
    // Escenario aún no descargado en esta calidad: se pide y se aplica al llegar.
    getWorldAsync(s.world.key, q).then(apply).catch(() => {});
  }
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
  applyControlSize();
  if (isTouch && !getSettings().seenTouchHelp) setTimeout(showTouchHelp, 450);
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
    sub = `${meta.mission ? meta.mission.name : cfg.missionName.replace(/^(Carrera|Circuito) · /, '')}${payload.penalty ? ` · penalización +${payload.penalty.toFixed(0)} s` : ''}.`;
    const raceScore = Math.max(0, Math.round(1000 - payload.time * 4 - p.deaths * 60));
    stats.push({ label: 'Tiempo', value: formatTime(payload.time) }, { label: 'Posición', value: `${payload.position}º` }, { label: 'Derribos', value: p.kills }, { label: 'Caídas', value: p.deaths }, { label: 'Puntos', value: raceScore }, { label: 'Caza', value: p.jetDef.name });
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
    const duelScore = Math.max(0, p.kills * 100 + Math.round(Math.max(0, 180 - payload.time) * 2) - p.deaths * 25);
    stats.push({ label: 'Derribos', value: p.kills }, { label: 'Muertes', value: p.deaths }, { label: 'Tiempo', value: formatTime(payload.time) }, { label: 'Puntos', value: duelScore }, { label: 'Caza', value: p.jetDef.name });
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
  $('touch-help-overlay').classList.add('hidden');
  app.helpBackPaused = false;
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
  const dpr = Math.min(window.devicePixelRatio || 1, isTouch ? 1.15 : 1.6);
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
  const f = app.fps;
  const s = getSettings();
  // Medida instantánea (0.5 s) para el contador opcional
  f.dispT += dt;
  f.dispN++;
  if (f.dispT >= 0.5) {
    f.inst = f.dispN / f.dispT;
    f.dispT = 0;
    f.dispN = 0;
    if (s.showFps) {
      const el = $('fps');
      if (el) el.textContent = `${Math.round(f.inst)} FPS`;
    }
  }
  // No se toca la calidad si el jugador la fijó en Opciones o por URL (?calidad=alta|media|baja).
  if (s.quality !== 'auto') return;
  const forced = new URLSearchParams(location.search).get('calidad');
  if (forced === 'alta' || forced === 'media' || forced === 'baja') return;
  // Margen de calentamiento: los primeros segundos de partida no cuentan (shaders, catapulta, primer vuelo).
  if (app.session && app.session.time < 3.5) {
    f.acc = 0;
    f.n = 0;
    f.t = 0;
    return;
  }
  // Media (2.5 s) para la calidad adaptativa; en táctil exige más para no bajar de 60.
  f.acc += dt;
  f.n++;
  f.t += dt;
  if (f.t >= 2.5) {
    const fps = f.n / f.acc;
    f.acc = 0;
    f.n = 0;
    f.t = 0;
    const target = isTouch ? 52 : 36;
    if (fps < target) {
      if (f.cool > 0) {
        // Espera entre escalones para no encadenar degradadas por una racha puntual.
        f.cool -= 2.5;
      } else if (f.degrade < 3) {
        // Baja un escalón cada vez. Si el paso no se aplica (calentamiento), no se gasta el escalón.
        if (app.renderer.degrade(f.degrade + 1) !== false) {
          f.degrade++;
          f.cool = 5;
        }
      }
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
      if (go === 'races') { renderRaces(); loadBuiltinCircuits(); }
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
  // Circuito propio: cargar JSON exportado por el visor
  $('race-custom-file').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    const u = app.ui.race;
    if (!f) return;
    app.audio.resume();
    app.audio.uiClick();
    try {
      if (f.size > 512 * 1024) {
        u.custom = null;
        u.customMsg = `No se pudo cargar "${f.name}": el archivo es demasiado grande para ser un circuito (máx. 512 KB).`;
        u.customError = true;
      } else {
        const res = parseVisorCircuit(await f.text());
        if (res.ok) {
          u.custom = { ...res.circuit, id: `archivo:${f.name}:${res.circuit.id}`, sourceName: f.name };
          u.customMsg = '';
          u.customError = false;
        } else {
          u.custom = null;
          u.customMsg = `No se pudo cargar "${f.name}": ${res.error}`;
          u.customError = true;
        }
      }
    } catch {
      u.custom = null;
      u.customMsg = `No se pudo leer "${f.name}".`;
      u.customError = true;
    }
    renderRaces();
  });
  $('race-custom-start').addEventListener('click', () => {
    const u = app.ui.race;
    const c = u.custom;
    if (!c) return;
    app.audio.resume();
    app.audio.uiClick();
    const cfg = customRaceConfig(c, { skill: u.skill, racers: u.racers });
    const track = { id: cfg.trackId, name: c.name, map: c.worldKey, gates: c.gates.length, desc: `Circuito propio · ${c.ringCount} anillos · ${WORLD_META[c.worldKey].name}` };
    startGame(cfg, { kind: 'race', track, custom: true });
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
  $('opt-fps').addEventListener('click', () => {
    const s = getSettings();
    setSettings({ showFps: !s.showFps });
    app.audio.uiClick();
    renderOptions();
    syncFpsHud();
  });
  $('opt-touch-size').addEventListener('click', () => {
    const s = getSettings();
    setSettings({ controlsSize: s.controlsSize === 'grande' ? 'normal' : 'grande' });
    app.audio.uiClick();
    renderOptions();
    applyControlSize();
  });
  $('opt-touch-help').addEventListener('click', () => {
    app.audio.uiClick();
    showTouchHelp();
  });
  $('touch-help-close').addEventListener('click', () => {
    app.audio.uiClick();
    closeTouchHelp();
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
    setupTouch(app, $);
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
  applyControlSize();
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
