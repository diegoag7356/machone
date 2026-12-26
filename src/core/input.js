// Entrada unificada: ratón bloqueado (virtual stick), teclado y táctil.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const PITCH_KEYS_UP = ['KeyW', 'ArrowUp'];
const PITCH_KEYS_DOWN = ['KeyS', 'ArrowDown'];
const ROLL_LEFT = ['KeyA', 'ArrowLeft'];
const ROLL_RIGHT = ['KeyD', 'ArrowRight'];
const YAW_LEFT = ['KeyQ'];
const YAW_RIGHT = ['KeyE'];

// teclas que producen eventos de un solo disparo
const PRESS_KEYS = {
  KeyX: 'missile',
  KeyF: 'flare',
  KeyV: 'view',
  KeyC: 'target',
  Tab: 'target',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'sound',
  Enter: 'missileAlt',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.enabled = false;
    this.sensitivity = 1;
    this.invertY = false;
    this.locked = false;
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseFire = false;
    this.touchStick = { x: 0, y: 0, active: false };
    this.touchAb = false;
    this.touchFire = false;
    this.touchSens = 'normal';
    this.pressed = new Set();
    this.dragging = false;
    this.onPauseRequest = null;
    this.onLockChange = null;
    this._bind();
  }

  _bind() {
    this._onKeyDown = (e) => {
      if (!this.enabled) return;
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat && PRESS_KEYS[e.code]) this.pressed.add(PRESS_KEYS[e.code]);
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onMouseMove = (e) => {
      if (!this.enabled) return;
      if (this.locked || this.dragging) {
        const s = 0.0022 * this.sensitivity;
        this.mouseX = clamp(this.mouseX + e.movementX * s, -1, 1);
        this.mouseY = clamp(this.mouseY + e.movementY * s, -1, 1);
      }
    };
    this._onMouseDown = (e) => {
      if (!this.enabled) return;
      if (!this.locked && e.target === this.canvas) {
        this.requestLock();
        this.dragging = true;
        return;
      }
      if (e.button === 0) this.mouseFire = true;
      if (e.button === 2) this.pressed.add('missile');
      e.preventDefault();
    };
    this._onMouseUp = (e) => {
      if (e.button === 0) this.mouseFire = false;
      if (e.button === 0) this.dragging = false;
    };
    this._onContext = (e) => e.preventDefault();
    this._onLockChange = () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.onLockChange) this.onLockChange(this.locked);
      if (!this.locked && this.enabled && this.onPauseRequest) this.onPauseRequest();
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    this.canvas.addEventListener('contextmenu', this._onContext);
    document.addEventListener('pointerlockchange', this._onLockChange);
  }

  requestLock() {
    try {
      if (this.canvas.requestPointerLock) {
        const p = this.canvas.requestPointerLock();
        if (p && p.catch) p.catch(() => {});
      }
    } catch {
      /* sin pointer lock: se usa arrastre */
    }
  }

  exitLock() {
    try {
      if (document.pointerLockElement) document.exitPointerLock();
    } catch {
      /* ignorar */
    }
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) {
      this.keys.clear();
      this.mouseFire = false;
      this.dragging = false;
      this.mouseX = 0;
      this.mouseY = 0;
      this.touchStick.x = 0;
      this.touchStick.y = 0;
      this.touchAb = false;
      this.touchFire = false;
      this.pressed.clear();
      this.exitLock();
    }
  }

  recenter() {
    this.mouseX = 0;
    this.mouseY = 0;
  }

  press(action) {
    this.pressed.add(action);
  }

  consume(action) {
    if (this.pressed.has(action)) {
      this.pressed.delete(action);
      return true;
    }
    return false;
  }

  /** Devuelve los ejes combinados ratón + teclado + táctil. */
  read() {
    const k = this.keys;
    let pitch = this.mouseY * this.sensitivity;
    let roll = this.mouseX * this.sensitivity;
    if (this.invertY) pitch = -pitch;
    let yaw = 0;
    for (const c of PITCH_KEYS_UP) if (k.has(c)) pitch += 1;
    for (const c of PITCH_KEYS_DOWN) if (k.has(c)) pitch -= 1;
    for (const c of ROLL_LEFT) if (k.has(c)) roll -= 1;
    for (const c of ROLL_RIGHT) if (k.has(c)) roll += 1;
    for (const c of YAW_LEFT) if (k.has(c)) yaw -= 1;
    for (const c of YAW_RIGHT) if (k.has(c)) yaw += 1;
    if (this.touchStick.active) {
      // Sensibilidad del joystick táctil: suave 0.6, normal 0.8, rápida 1.0 (siempre dentro del tope del eje).
      const ts = this.touchSens === 'suave' ? 0.6 : this.touchSens === 'rapida' ? 1.0 : 0.8;
      pitch += -this.touchStick.y * ts;
      roll += this.touchStick.x * ts;
      // El joystick táctil solo manda cabeceo y alabeo: el giro sale del banqueo, como en el resto de mandos.
    }
    let throttle = 0;
    if (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyR')) throttle += 1;
    if (k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyT')) throttle -= 1;
    const afterburner = k.has('Space') || this.touchAb;
    const brake = k.has('KeyB');
    const firing = k.has('mouseFire') || k.has('KeyJ') || this.touchFire;
    return {
      pitch: clamp(pitch, -1, 1),
      roll: clamp(roll, -1, 1),
      yaw: clamp(yaw, -1, 1),
      throttle,
      afterburner,
      brake,
      firing,
    };
  }
}
