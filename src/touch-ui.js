// MachOne — controles táctiles (joystick y botones) extraídos de app.js.
import { getSettings, setSettings } from './core/storage.js';

export function setupTouch(app, $) {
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

  // Opciones: sensibilidad del joystick táctil (suave / normal / rápida), guardada en localStorage.
  const grid = document.querySelector('#screen-options .opts-grid');
  if (grid && !document.getElementById('opt-touch-sens')) {
    const field = document.createElement('div');
    field.className = 'field';
    field.innerHTML = '<span>Sensibilidad del joystick táctil</span><div class="chips" id="opt-touch-sens"></div>';
    grid.appendChild(field);
    const cont = field.querySelector('#opt-touch-sens');
    const items = [{ v: 'suave', l: 'Suave' }, { v: 'normal', l: 'Normal' }, { v: 'rapida', l: 'Rápida' }];
    const paint = () => {
      const cur = getSettings().touchSens || 'normal';
      cont.innerHTML = '';
      for (const it of items) {
        const b = document.createElement('button');
        b.className = 'chip' + (it.v === cur ? ' active' : '');
        b.dataset.v = it.v;
        b.textContent = it.l;
        b.addEventListener('click', () => {
          app.audio.uiClick();
          setSettings({ touchSens: it.v });
          app.input.touchSens = it.v;
          paint();
        });
        cont.appendChild(b);
      }
    };
    paint();
  }
  app.input.touchSens = getSettings().touchSens || 'normal';

  // ---------- Opciones: modo ahorro (además de Baja) ----------
  // Se guarda como quality 'baja' + saverMode true; la app aplica la calidad en vivo con su propio chip Baja.
  const qCont = $('opt-quality');
  if (qCont) {
    let picking = false;
    // Al pulsar otro chip (Auto/Alta/Media/Baja) se apaga el modo ahorro antes de que la app aplique la calidad.
    qCont.addEventListener('click', (e) => {
      if (picking) return;
      const b = e.target.closest && e.target.closest('.chip');
      if (!b || b.dataset.v === 'ahorro') return;
      if (getSettings().saverMode) setSettings({ saverMode: false });
    }, true);
    const syncChips = () => {
      const on = !!getSettings().saverMode;
      let mine = qCont.querySelector('.chip[data-v="ahorro"]');
      const base = qCont.querySelector('.chip[data-v="baja"]');
      if (!base) return;
      if (!mine) {
        mine = document.createElement('button');
        mine.className = 'chip';
        mine.dataset.v = 'ahorro';
        mine.textContent = 'Ahorro';
        mine.title = 'Sin bloom, sombras ni cáusticas; menos nubes y follaje';
        mine.addEventListener('click', (e) => {
          e.stopPropagation();
          app.audio.uiClick();
          setSettings({ saverMode: true });
          // El chip Baja de la app guarda quality 'baja' y aplica la calidad en vivo (con saverMode activo da ahorro).
          picking = true;
          qCont.querySelector('.chip[data-v="baja"]')?.click();
          picking = false;
          syncChips();
        });
        base.after(mine);
      }
      for (const b of qCont.querySelectorAll('.chip')) {
        if (b.dataset.v === 'ahorro') b.classList.toggle('active', on);
        else if (on && b.classList.contains('active')) b.classList.remove('active');
      }
    };
    syncChips();
    new MutationObserver(syncChips).observe(qCont, { childList: true });
  }

  // ---------- Contador de FPS: añade la calidad en uso y el escalón de degradado ----------
  const fpsEl = document.getElementById('fps');
  if (fpsEl) {
    const paintFps = () => {
      const txt = fpsEl.textContent || '';
      if (!txt || txt === '— FPS') return;
      const base = txt.split(' · ')[0].trim();
      const tier = (app.renderer && app.renderer.quality && app.renderer.quality.tier) || '?';
      const label = getSettings().saverMode && tier === 'baja' ? 'AHORRO' : String(tier).toUpperCase();
      const deg = (app.fps && app.fps.degrade) || 0;
      const out = `${base} · ${label} · DEG ${deg}`;
      if (fpsEl.textContent !== out) fpsEl.textContent = out;
    };
    new MutationObserver(paintFps).observe(fpsEl, { childList: true, characterData: true, subtree: true });
    setInterval(paintFps, 400);
  }
}
