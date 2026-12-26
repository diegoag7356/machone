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
}
