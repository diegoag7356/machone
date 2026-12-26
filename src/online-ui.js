// MachOne — pantalla online, salas y conexión (extraído de app.js).
import { WORLD_META } from './world/index.js';
import { getAircraft } from './game/aircraft.js';
import { getSettings, setSettings } from './core/storage.js';
import { formatTime, escapeHtml } from './core/format.js';
import { RoomClient, hasOnlineConfig } from './net/room.js';
import { normalizeCode, isValidCode, makeRoomCode, courseSeed, directLink, rankDuelists, rankRacers, seedFromCode, MAX_PILOTS } from './net/protocol.js';

export function createOnlineUI({ app, $, chipItems, ensureShowcase, startGame, showResults, callsign }) {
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
    // Alguien se va a mitad de partida: se quita su avión, se avisa y se ajusta el recuento.
    const dropRemote = (id, name) => {
      const s = app.session;
      if (!s || !s.isOnline) return;
      const r = s.remotes.get(id);
      if (!r) return;
      r.jet.group.visible = false;
      s.group.remove(r.jet.group);
      s.remotes.delete(id);
      s.notice(`${name || r.name || 'RIVAL'} SALIÓ DE LA PARTIDA`, 3.2, 'warn');
      if (o.match) {
        o.match.playersCount = Math.max(1, (o.match.playersCount || 1) - 1);
        if (o.match.mode === 'race' && Object.keys(o.match.finishedPeers).length >= o.match.playersCount) showOnlineResults();
      }
    };
    room.on('players', (players) => {
      o.players = players;
      if (app.session && app.session.isOnline) {
        const ids = new Set(players.map((p) => p.id));
        for (const id of [...app.session.remotes.keys()]) if (!ids.has(id)) dropRemote(id);
      }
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
    room.on('bye', (payload) => {
      if (payload && payload.id) dropRemote(payload.id, nameOf(payload.id));
    });
    room.on('host', () => {
      // Si se va el anfitrión, el siguiente piloto más antiguo toma el mando y reparte la configuración.
      if (room.isHost) room.broadcastLobby(o.lobby);
      if (app.screen === 'online') renderLobby();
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

  return {
    duelMaps,
    raceMaps,
    renderOnlineHome,
    createRoom,
    joinRoom,
    connectRoom,
    wireRoom,
    leaveRoom,
    renderLobby,
    onLobbySettingClick,
    hostStartOnline,
    startOnlineMatch,
    finishOnlineDuel,
    handleOnlineFinish,
    showOnlineResults,
  };
}
