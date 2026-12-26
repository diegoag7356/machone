// Visor de desarrollo (/visor): inspecciona aviones y mundos, coloca anillos y exporta JSON.
import './visor.css';
import { VisorScene } from './visor-scene.js';
import { AIRCRAFT, getAircraft } from './game/aircraft.js';
import { deriveSpec } from './game/flight.js';
import { WORLD_META } from './world/index.js';
import { buildVisorExport, visorSummary, DEFAULT_RING_RADIUS } from './game/visor-format.js';

const WORLDS = ['japon', 'nyc', 'nyc-noche', 'canon', 'tormenta', 'harpia'];
const FLIGHT_FIELDS = [
  ['maxSpeed', 'Velocidad máx. (m/s)'],
  ['accelAB', 'Aceleración postquemador'],
  ['accelMil', 'Aceleración militar'],
  ['stallSpeed', 'Velocidad de pérdida'],
  ['pitchRate', 'Cabeceo'],
  ['rollRate', 'Alabeo'],
  ['yawRate', 'Guiñada'],
  ['turnRate', 'Giro'],
  ['hp', 'Salud'],
  ['dmg', 'Daño'],
  ['fireRate', 'Cadencia'],
  ['missiles', 'Misiles'],
  ['lockTime', 'Fijado (s)'],
  ['flares', 'Bengalas'],
];

const TEMPLATE = `
  <div id="visor-top">
    <div class="v-title">MACHONE <span>VISOR</span></div>
    <div class="v-tabs">
      <button class="v-tab active" data-mode="plane">AVIÓN</button>
      <button class="v-tab" data-mode="world">MUNDO</button>
    </div>
    <label class="v-pick">Avión <select id="v-plane"></select></label>
    <label class="v-pick">Mundo <select id="v-world"></select></label>
  </div>
  <div id="visor-stage"><canvas id="visor-canvas"></canvas><div id="v-cross" class="hidden" aria-hidden="true"></div></div>
  <div id="visor-panel">
    <div id="v-plane-panel">
      <div class="v-row">
        <button id="v-auto" class="v-btn">Girar solo: NO</button>
        <span class="v-hint">Arrastra para orbitar. Rueda o pinza para acercar.</span>
      </div>
      <div class="v-grid">
        <label>Escala <input id="v-escala" type="range" min="0.5" max="2" step="0.05" value="1" /><output id="v-escala-o">1.00</output></label>
        <label>Altura <input id="v-altura" type="range" min="-40" max="80" step="1" value="0" /><output id="v-altura-o">0 m</output></label>
        <label>Guiñada <input id="v-yaw" type="range" min="-180" max="180" step="1" value="0" /><output id="v-yaw-o">0°</output></label>
        <label>Cabeceo <input id="v-pitch" type="range" min="-60" max="60" step="1" value="0" /><output id="v-pitch-o">0°</output></label>
        <label>Alabeo <input id="v-roll" type="range" min="-90" max="90" step="1" value="0" /><output id="v-roll-o">0°</output></label>
      </div>
      <p id="v-real" class="v-hint"></p>
      <details id="v-flight"><summary>Valores de vuelo</summary><div id="v-vuelo" class="v-flight-grid"></div></details>
    </div>
    <div id="v-world-panel" class="hidden">
      <p class="v-hint">Arrastra para mirar. Pellizca, usa la rueda o mantén pulsados los botones para volar sobre el terreno.</p>
      <div class="v-move">
        <button class="v-hold" data-hold="up">SUBIR</button>
        <button class="v-hold" data-hold="fwd">AVANZAR</button>
        <button class="v-hold" data-hold="back">ATRÁS</button>
        <button class="v-hold" data-hold="down">BAJAR</button>
      </div>
      <div class="v-row">
        <label class="v-radio">Radio <input id="v-radio" type="range" min="8" max="60" step="1" value="28" /><output id="v-radio-o">28 m</output></label>
      </div>
      <div class="v-ring-btns">
        <button id="v-add-ring" class="v-btn primary">COLOCAR ANILLO</button>
        <button id="v-del-ring" class="v-btn">QUITAR ÚLTIMO</button>
        <button id="v-clear-rings" class="v-btn danger">BORRAR TODOS</button>
      </div>
      <div class="v-ring-edit">
        <p class="v-hint">Toca un anillo de la lista para ir a él, recolocarlo en la mira o cambiar su radio.</p>
        <div class="v-row">
          <label class="v-radio">Radio del anillo <input id="v-ring-radio" type="range" min="8" max="60" step="1" value="28" disabled /><output id="v-ring-radio-o">—</output></label>
        </div>
        <div class="v-ring-btns">
          <button id="v-focus-ring" class="v-btn" disabled>IR AL ANILLO</button>
          <button id="v-relocate-ring" class="v-btn" disabled>RECOLOCAR EN LA MIRA</button>
          <button id="v-deselect-ring" class="v-btn" disabled>QUITAR SELECCIÓN</button>
        </div>
      </div>
      <ol id="v-ring-list" class="v-ring-list"></ol>
    </div>
    <div class="v-json-head">
      <span id="v-summary">—</span>
      <button id="v-copy" class="v-btn">COPIAR</button>
      <button id="v-save" class="v-btn primary">GUARDAR JSON</button>
    </div>
    <textarea id="v-json" readonly spellcheck="false"></textarea>
  </div>
`;

export async function initVisor() {
  const loading = document.getElementById('loading');
  if (loading) loading.classList.add('hidden');
  const app = document.getElementById('app');
  if (app) app.classList.add('hidden');
  document.body.classList.add('visor-body');

  const root = document.createElement('div');
  root.id = 'visor-root';
  root.innerHTML = TEMPLATE;
  document.body.appendChild(root);
  const $ = (id) => document.getElementById(id);

  const canvas = $('visor-canvas');
  const scene = new VisorScene(canvas);

  // Catálogo de aviones y mundos
  for (const a of AIRCRAFT) {
    const o = document.createElement('option');
    o.value = a.id;
    o.textContent = `${a.name} · ${a.role}`;
    $('v-plane').appendChild(o);
  }
  for (const k of WORLDS) {
    const o = document.createElement('option');
    o.value = k;
    o.textContent = (WORLD_META[k] && WORLD_META[k].name) || k;
    $('v-world').appendChild(o);
  }

  const state = {
    worldKey: 'harpia',
    planeId: 'halcon',
    mode: 'plane',
    adjust: { escala: 1, altura: 0, orientacion: { pitch: 0, yaw: 0, roll: 0 } },
    vuelo: {},
    radio: DEFAULT_RING_RADIUS,
    selectedRing: -1,
  };
  $('v-plane').value = state.planeId;
  $('v-world').value = state.worldKey;
  $('v-radio').value = String(state.radio);
  $('v-radio-o').textContent = `${state.radio} m`;

  function showReal(id) {
    const r = getAircraft(id).real;
    $('v-real').textContent = r ? `Real: Mach ${r.mach} · ${r.speedKmh.toLocaleString('es-ES')} km/h · ${r.engines}` : '';
  }
  showReal(state.planeId);

  function resetVuelo(id) {
    const spec = deriveSpec(getAircraft(id));
    state.vuelo = {};
    const box = $('v-vuelo');
    box.innerHTML = '';
    for (const [key, label] of FLIGHT_FIELDS) {
      const v = Number.isFinite(spec[key]) ? spec[key] : 0;
      state.vuelo[key] = v;
      const row = document.createElement('label');
      row.innerHTML = `<span>${label}</span><input type="number" step="any" data-k="${key}" value="${Number(v.toFixed(3))}" />`;
      const inp = row.querySelector('input');
      inp.addEventListener('input', () => {
        const n = Number(inp.value);
        if (Number.isFinite(n)) state.vuelo[key] = n;
        refreshJson();
      });
      box.appendChild(row);
    }
  }

  function exportObject() {
    return buildVisorExport({
      world: state.worldKey,
      aircraftId: state.planeId,
      aircraft: { ...state.adjust, vuelo: state.vuelo },
      rings: scene.rings,
    });
  }

  function currentJson() {
    return JSON.stringify(exportObject(), null, 2);
  }

  function refreshJson() {
    const data = exportObject();
    $('v-json').value = JSON.stringify(data, null, 2);
    $('v-summary').textContent = visorSummary(data);
  }

  function setMode(mode) {
    state.mode = mode === 'world' ? 'world' : 'plane';
    document.querySelectorAll('.v-tab').forEach((t) => t.classList.toggle('active', t.dataset.mode === state.mode));
    $('v-plane-panel').classList.toggle('hidden', state.mode !== 'plane');
    $('v-world-panel').classList.toggle('hidden', state.mode !== 'world');
    $('v-cross').classList.toggle('hidden', state.mode !== 'world');
    scene.setMode(state.mode);
  }

  function selectRing(i, focus = false) {
    if (!Number.isInteger(i) || i < 0 || i >= scene.rings.length) {
      state.selectedRing = -1;
      scene.selectRing(-1);
    } else {
      state.selectedRing = i;
      scene.selectRing(i);
      if (focus) {
        if (state.mode !== 'world') setMode('world');
        scene.focusRing(i);
      }
    }
    refreshRingSelection();
  }

  function refreshRingSelection() {
    const i = state.selectedRing;
    const has = i >= 0 && i < scene.rings.length;
    const r = has ? scene.rings[i] : null;
    const slider = $('v-ring-radio');
    slider.disabled = !has;
    $('v-focus-ring').disabled = !has;
    $('v-relocate-ring').disabled = !has;
    $('v-deselect-ring').disabled = !has;
    if (has) {
      slider.value = String(Math.round(r.radio));
      $('v-ring-radio-o').textContent = `${Math.round(r.radio)} m`;
    } else {
      $('v-ring-radio-o').textContent = '—';
    }
    document.querySelectorAll('#v-ring-list .v-ring-row').forEach((el) => el.classList.toggle('selected', Number(el.dataset.i) === i));
  }

  function refreshRingList() {
    const list = $('v-ring-list');
    list.innerHTML = '';
    scene.rings.forEach((r, i) => {
      const li = document.createElement('li');
      const p = r.pos.map((v) => Math.round(v));
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'v-ring-row' + (i === state.selectedRing ? ' selected' : '');
      b.dataset.i = String(i);
      b.innerHTML = `<b>${i + 1}</b><span>x ${p[0]} · y ${p[1]} · z ${p[2]}</span><em>radio ${Math.round(r.radio)} m</em>`;
      b.addEventListener('click', () => selectRing(i, true));
      li.appendChild(b);
      list.appendChild(li);
    });
    refreshRingSelection();
  }

  function syncAdjust() {
    scene.setAdjust(state.adjust);
    $('v-escala-o').textContent = Number(state.adjust.escala).toFixed(2);
    $('v-altura-o').textContent = `${Math.round(state.adjust.altura)} m`;
    $('v-yaw-o').textContent = `${Math.round(state.adjust.orientacion.yaw)}°`;
    $('v-pitch-o').textContent = `${Math.round(state.adjust.orientacion.pitch)}°`;
    $('v-roll-o').textContent = `${Math.round(state.adjust.orientacion.roll)}°`;
    refreshJson();
  }

  function refreshAll() {
    if (state.selectedRing >= scene.rings.length) state.selectedRing = -1;
    refreshRingList();
    refreshJson();
  }

  // ---------- Controles del panel ----------
  document.querySelectorAll('.v-tab').forEach((tab) => {
    tab.addEventListener('click', () => setMode(tab.dataset.mode));
  });

  $('v-auto').addEventListener('click', () => {
    scene.autoRotate = !scene.autoRotate;
    $('v-auto').textContent = `Girar solo: ${scene.autoRotate ? 'SÍ' : 'NO'}`;
    $('v-auto').classList.toggle('on', scene.autoRotate);
  });

  $('v-plane').addEventListener('change', (e) => {
    state.planeId = e.target.value;
    scene.setAircraft(state.planeId);
    resetVuelo(state.planeId);
    showReal(state.planeId);
    refreshAll();
  });

  $('v-world').addEventListener('change', async (e) => {
    const key = e.target.value;
    const sel = $('v-world');
    sel.disabled = true;
    $('v-summary').textContent = 'Cargando mundo…';
    try {
      await scene.loadWorld(key);
      state.worldKey = key;
      state.selectedRing = -1;
    } catch (err) {
      console.error('[visor] mundo', err);
      $('v-summary').textContent = `No se pudo cargar ${key}`;
      sel.value = state.worldKey;
    } finally {
      sel.disabled = false;
      refreshAll();
    }
  });

  const sliders = [
    ['v-escala', (v) => { state.adjust.escala = Number(v); }],
    ['v-altura', (v) => { state.adjust.altura = Number(v); }],
    ['v-yaw', (v) => { state.adjust.orientacion.yaw = Number(v); }],
    ['v-pitch', (v) => { state.adjust.orientacion.pitch = Number(v); }],
    ['v-roll', (v) => { state.adjust.orientacion.roll = Number(v); }],
  ];
  for (const [id, apply] of sliders) {
    $(id).addEventListener('input', (e) => {
      apply(e.target.value);
      syncAdjust();
    });
  }

  $('v-radio').addEventListener('input', (e) => {
    state.radio = Number(e.target.value);
    $('v-radio-o').textContent = `${state.radio} m`;
  });

  // Botones de movimiento (mantener pulsado)
  document.querySelectorAll('.v-hold').forEach((btn) => {
    const name = btn.dataset.hold;
    const on = (e) => {
      e.preventDefault();
      btn.classList.add('down');
      scene.hold(name, true);
    };
    const off = () => {
      btn.classList.remove('down');
      scene.hold(name, false);
    };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('lostpointercapture', off);
  });

  $('v-add-ring').addEventListener('click', () => {
    scene.placeRing(state.radio);
    state.selectedRing = scene.selectedRing;
    refreshAll();
  });
  $('v-del-ring').addEventListener('click', () => {
    scene.removeLastRing();
    refreshAll();
  });
  $('v-clear-rings').addEventListener('click', () => {
    scene.clearRings();
    state.selectedRing = -1;
    refreshAll();
  });
  $('v-focus-ring').addEventListener('click', () => selectRing(state.selectedRing, true));
  $('v-deselect-ring').addEventListener('click', () => selectRing(-1));
  $('v-relocate-ring').addEventListener('click', () => {
    if (state.selectedRing < 0) return;
    scene.relocateRing(state.selectedRing);
    refreshAll();
  });
  $('v-ring-radio').addEventListener('input', (e) => {
    if (state.selectedRing < 0) return;
    scene.setRingRadio(state.selectedRing, Number(e.target.value));
    refreshAll();
  });

  $('v-save').addEventListener('click', () => {
    const json = currentJson();
    const name = `visor-${state.worldKey}-${state.planeId}.json`;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    $('v-save').textContent = 'JSON GUARDADO';
    setTimeout(() => {
      $('v-save').textContent = 'GUARDAR JSON';
    }, 1400);
  });

  $('v-copy').addEventListener('click', async () => {
    const ta = $('v-json');
    try {
      await navigator.clipboard.writeText(ta.value);
    } catch {
      ta.focus();
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        /* sin portapapeles: el texto queda seleccionado */
      }
    }
    $('v-copy').textContent = 'COPIADO';
    setTimeout(() => {
      $('v-copy').textContent = 'COPIAR';
    }, 1200);
  });

  window.addEventListener('resize', () => scene.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => scene.resize(), 200));

  // ---------- Arranque ----------
  await scene.loadWorld(state.worldKey);
  scene.setAircraft(state.planeId);
  resetVuelo(state.planeId);
  syncAdjust();
  refreshAll();

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    scene.update(dt);
    scene.render(dt);
  }
  requestAnimationFrame(frame);
  window.__visor = { scene, state, exportObject, currentJson, selectRing, setMode };
}
